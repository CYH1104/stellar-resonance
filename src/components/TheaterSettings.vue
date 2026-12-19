<script setup lang="ts">
import {markTheaterLayout} from '../domain/sessionSettings';
import SaveStatus from './SaveStatus.vue';
import {ref,computed,onMounted,onBeforeUnmount} from 'vue';
import {theaterRuleEnabled} from '../domain/theaterRegexBindings';
import {theaterBundle,parseTheaterBundle} from '../domain/theaterBundle';
import type {RegexRule} from '../domain/regex';
import {encodeOfflineTheaterShare,decodeOfflineTheaterShare,maxOfflineShareLength} from '../domain/offlineTheaterShare';
import {HttpGateway} from '../gateway/http';
import {cleanTheaterShare,type TheaterShare} from '../domain/theaterShare';
import DismissibleNotice from './DismissibleNotice.vue';
import type {ViewModel} from '../app/useWorkspace';
import type {TheaterSetting} from '../domain/contracts';
import {libraryEntryFromSetting,theaterSettingFromLibrary,type TheaterLibraryEntry} from '../domain/theaterLibrary';
import {TheaterLibrary,theaterLibraryUpdated,maxTheaterLibraryBytes} from '../storage/theaterLibrary';
import {theaterTemplates} from '../domain/theaters';
const props=defineProps<{w:ViewModel;embedded?:boolean}>();
const shareCode=ref(''),preview=ref<TheaterShare>(),publishing=ref<TheaterSetting>(),sharedCode=ref(''),shareBusy=ref(false),shareError=ref(''),copyNotice=ref(''),legacyOnline=ref(false),libraryError=ref(''),libraryNotice=ref(''),localLibrary=ref<TheaterLibraryEntry[]>([]),libraryBusy=ref(false);
const libraryStore=new TheaterLibrary();
const bindingRules=computed(()=>(props.w.preferences.regexRules||[]).filter(r=>r.placement.includes(7)&&(!r.setId||r.setId===props.w.currentPreset)));
async function loadLibrary(){try{localLibrary.value=await libraryStore.list();}catch(e){libraryError.value=(e as Error).message;}}
const refreshLibrary=()=>{void loadLibrary();};
onMounted(()=>{refreshLibrary();window.addEventListener(theaterLibraryUpdated,refreshLibrary);window.addEventListener('focus',refreshLibrary);});
onBeforeUnmount(()=>{window.removeEventListener(theaterLibraryUpdated,refreshLibrary);window.removeEventListener('focus',refreshLibrary);});
function toggleRegex(s:TheaterSetting,id:string,checked:boolean){const current=s.regexIds??bindingRules.value.filter(r=>theaterRuleEnabled(props.w.theaterSettings||[],s.slot,r.id)).map(r=>r.id);s.regexIds=checked?[...new Set([...current,id])]:current.filter(value=>value!==id);}
const importedRules=ref<RegexRule[]>([]);
function exportJson(s:TheaterSetting){const data=theaterBundle(s,bindingRules.value),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='theater-'+s.slot+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function importJson(event:Event){const input=event.target as HTMLInputElement;try{const f=input.files?.[0];if(!f)return;if(f.size>5000000)throw Error('文件最多5MB');const value=parseTheaterBundle(await f.text());preview.value=value.theater;importedRules.value=value.regexRules;shareError.value='';}catch(e){shareError.value=(e as Error).message;}finally{input.value='';}}
const api=new HttpGateway();
async function lookup(){shareBusy.value=true;shareError.value='';preview.value=undefined;importedRules.value=[];try{const code=shareCode.value.trim();if(legacyOnline.value){if(!/^T[A-Za-z0-9]{9}$/.test(code))throw Error('旧版在线码格式不正确');preview.value=cleanTheaterShare((await api.lookupTheaterShare(code)).template);}else preview.value=decodeOfflineTheaterShare(code);}catch(e){shareError.value=(e as Error).message;}finally{shareBusy.value=false;}}
async function publish(){if(!publishing.value||shareBusy.value)return;shareBusy.value=true;shareError.value='';try{const template=cleanTheaterShare({version:1,...publishing.value});sharedCode.value=encodeOfflineTheaterShare(template);publishing.value=undefined;}catch(e){shareError.value=(e as Error).message;}finally{shareBusy.value=false;}}
async function copyCode(){copyNotice.value='';try{await navigator.clipboard.writeText(sharedCode.value);copyNotice.value='分享码已复制';}catch{copyNotice.value='请在下方文本框选中全文并手动复制';}}
async function importShared(){if(!preview.value||shareBusy.value)return;shareBusy.value=true;const settings=props.w.theaterSettings||=[],slot=Math.max(2,...settings.map(s=>s.slot))+1;if(!Number.isSafeInteger(slot)){shareBusy.value=false;return;}const existingRules=props.w.preferences.regexRules||[],added=importedRules.value.map(r=>({...r,id:crypto.randomUUID(),setId:props.w.currentPreset}));if(existingRules.length+added.length>500){shareError.value='正则规则最多500条';shareBusy.value=false;return;}const {version,...value}=preview.value;props.w.preferences.regexRules=[...existingRules,...added];settings.push({...value,regexIds:added.map(r=>r.id),templateId:value.templateId as TheaterSetting['templateId'],slot,enabled:false});markTheaterLayout(settings);try{props.w.problem='';await props.w.save();if(props.w.problem){props.w.preferences.regexRules=existingRules;settings.splice(settings.findIndex(s=>s.slot===slot),1);shareError.value='导入未保存，请重试。';}else preview.value=undefined;}catch(e){props.w.preferences.regexRules=existingRules;settings.splice(settings.findIndex(s=>s.slot===slot),1);shareError.value=(e as Error).message;}finally{shareBusy.value=false;}}
function nextSlot(settings:TheaterSetting[]){return Math.max(2,...settings.map(s=>s.slot))+1;}
async function saveToLibrary(s:TheaterSetting){
 if(s.slot<3||props.w.busy||shareBusy.value||libraryBusy.value)return;
 libraryBusy.value=true;libraryError.value='';libraryNotice.value='';
 try{
  const entry=libraryEntryFromSetting(s,bindingRules.value,crypto.randomUUID());
  if(!entry)return;
  const existing=await libraryStore.list();
  if(existing.some(e=>JSON.stringify([e.theater,e.regexRules])===JSON.stringify([entry.theater,entry.regexRules]))){libraryNotice.value='本地库中已有相同小剧场';return;}
  await libraryStore.add(entry);await loadLibrary();libraryNotice.value='已加入本机小剧场库';
 }catch(e){libraryError.value=(e as Error).message;}finally{libraryBusy.value=false;}
}
async function addFromLibrary(entry:TheaterLibraryEntry){
 if(props.w.busy||shareBusy.value||libraryBusy.value)return;
 const settings=props.w.theaterSettings||[],slot=nextSlot(settings);
 if(!Number.isSafeInteger(slot)){libraryError.value='小剧场位置无效';return;}
 const previousSettings=settings.slice(),previousRules=props.w.preferences.regexRules||[];
 libraryBusy.value=true;libraryError.value='';libraryNotice.value='';
 try{
  const restored=theaterSettingFromLibrary(entry,slot,props.w.currentPreset);
  if(previousRules.length+restored.rules.length>500)throw Error('正则规则最多500条');
  settings.push(restored.setting);props.w.preferences.regexRules=[...previousRules,...restored.rules];markTheaterLayout(settings);props.w.problem='';await props.w.save();
  if(props.w.problem)throw Error('加入当前存档未保存，请重试。');
  libraryNotice.value='已加入当前存档并保存';
 }catch(e){settings.splice(0,settings.length,...previousSettings);props.w.preferences.regexRules=previousRules;markTheaterLayout(settings);libraryError.value=(e as Error).message;}
 finally{libraryBusy.value=false;}
}
async function removeFromLibrary(entry:TheaterLibraryEntry){
 if(props.w.busy||shareBusy.value||libraryBusy.value)return;
 if(!window.confirm('删除本地库中的「'+entry.theater.title+'」？'))return;
 libraryBusy.value=true;libraryError.value='';libraryNotice.value='';
 try{await libraryStore.remove(entry.id);await loadLibrary();libraryNotice.value='已从本地库删除';}
 catch(e){libraryError.value=(e as Error).message;}finally{libraryBusy.value=false;}
}
async function exportLibrary(){
 libraryError.value='';libraryNotice.value='';
 try{const text=await libraryStore.exportJson(),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='stellar-local-theater-library.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);libraryNotice.value='已导出本地库 JSON';}
 catch(e){libraryError.value=(e as Error).message;}
}
async function importLibrary(event:Event){
 const input=event.target as HTMLInputElement;if(libraryBusy.value)return;
 libraryBusy.value=true;libraryError.value='';libraryNotice.value='';
 try{const file=input.files?.[0];if(!file)return;if(file.size>maxTheaterLibraryBytes)throw Error('文件最多5MB');const result=await libraryStore.importJson(await file.text());await loadLibrary();libraryNotice.value='已导入 '+result.added+' 个小剧场'+(result.skipped?'，保留 '+result.skipped+' 个同 ID 的本地库项':'');}
 catch(e){libraryError.value=(e as Error).message;}finally{libraryBusy.value=false;input.value='';}
}
function template(slot:TheaterSetting,id:string){const value=theaterTemplates.find(t=>t.id===id);if(!value)return;slot.kind=value.kind;slot.title=value.name;slot.instruction=value.instruction;slot.templateId=value.id;}
function removeTheater(s:TheaterSetting){
 const w=props.w,rows=w.theaterSettings;
 if(!rows||s.slot<3||w.busy||shareBusy.value||w.storageStatus==='saving')return;
 const i=rows.findIndex(row=>row.slot===s.slot);
 if(i<0||!window.confirm(`删除位置 ${s.slot}「${s.title}」？保存设置后对当前配置和新档默认生效，已有剧情和其他存档不变。`))return;
 rows.splice(i,1);markTheaterLayout(rows);
 if(publishing.value?.slot===s.slot)publishing.value=undefined;
}
function add(w:ViewModel){const settings=w.theaterSettings||=[];const slot=Math.max(2,...settings.map(s=>s.slot))+1;if(!Number.isSafeInteger(slot))return;settings.push({slot,kind:'custom',enabled:false,title:'自定义小剧场',instruction:''});markTheaterLayout(settings);}
</script>
<template><section :class="embedded?'subsection':'surface'">
  <header class="panel-heading"><div><p class="eyebrow">SIDE STORIES / 小剧场设置</p><h1>小剧场设置</h1></div><SaveStatus :status="w.storageStatus" :saved-at="w.lastSaved" :error="w.storageError" /><button type="button" @click="w.save()">立即保存</button></header>


  <p class="hint"><button type="button" @click="w.panel='settings'">前往 API 设置</button></p>
  <p class="rail-note">{{w.active?'正在设置存档「'+w.active.name+'」的小剧场；保存后，修改的名称、模板、内容要求和增删会用于新档。开关、搭档和正则绑定仅保存在本档。':'正在设置新存档的小剧场默认配置；已有存档不受影响。'}}</p>
  <p class="rail-note">论坛独立，自定义小剧场可按需新增。各项由你自行开关，新增位置默认关闭。</p>
  <button type="button" :disabled="w.busy" @click="add(w)">新增自定义小剧场</button>
  <p class="rail-note">当前开启 {{w.theaterSettings?.filter(s=>s.slot>1&&s.enabled).length||0}} 个小剧场；内容较多时，可到预设页按需调整最大输出 Token。</p><section class="subsection"><h2>本地小剧场库</h2><p class="rail-note">库只保存在当前浏览器，可跨账号、跨存档复用，不随账号或存档上传。当前浏览器共 {{localLibrary.length}} 个小剧场。</p><p class="rail-note">清理浏览器数据或更换设备前，请单独导出本地库 JSON。存档和云端备份不包含本地库；导入本地库只追加新 ID，已有库项保留。</p><button type="button" :disabled="libraryBusy" @click="exportLibrary">导出本地库 JSON</button><label>导入本地库 JSON<input type="file" accept=".json,application/json" :disabled="w.busy||shareBusy||libraryBusy" @change="importLibrary" /></label><DismissibleNotice :message="libraryError" error /><DismissibleNotice :message="libraryNotice" /><p v-if="!localLibrary.length" class="rail-note">本地库为空。先在当前存档新增自定义小剧场，再点击“加入本地库”。</p><article v-for="entry in localLibrary" :key="entry.id" class="list-entry"><header class="panel-heading"><h3>{{entry.theater.title}}</h3><div><button type="button" :disabled="w.busy||shareBusy||libraryBusy" @click="addFromLibrary(entry)">加入当前存档</button><button type="button" :disabled="w.busy||shareBusy||libraryBusy" @click="removeFromLibrary(entry)">删除库项</button></div></header><p class="rail-note">{{entry.theater.kind}}<span v-if="entry.theater.templateId"> · {{entry.theater.templateId}}</span> · {{entry.regexRules.length}} 条显示正则</p><pre style="white-space:pre-wrap">{{entry.theater.instruction}}</pre></article></section>

  <div class="theater-settings-grid"><article v-for="s in w.theaterSettings" :key="s.slot" class="list-entry">
    <header class="panel-heading"><h2>位置 {{s.slot}} · {{s.slot===1?'论坛':s.slot===2?'群聊':'自定义'}}</h2><label class="toggle"><input v-model="s.enabled" type="checkbox" :disabled="w.busy" />开启</label></header>
    <label v-if="s.slot>=3">使用内置模板<select :disabled="w.busy" :value="s.templateId||''" @change="template(s,($event.target as HTMLSelectElement).value)"><option value="" disabled>选择模板或自行编辑</option><option v-for="t in theaterTemplates" :key="t.id" :value="t.id">{{t.name}}</option></select></label>
    <button v-if="s.slot>=3" :disabled="w.busy||shareBusy" @click="publishing={...s};sharedCode=''">分享此小剧场</button>
    <button v-if="s.slot>=3" type="button" :disabled="w.busy" @click="exportJson(s)">导出 JSON（含绑定正则）</button><button v-if="s.slot>=3" type="button" :disabled="w.busy||shareBusy||libraryBusy" @click="saveToLibrary(s)">加入本地库</button>
    <button v-if="s.slot>=3" type="button" :disabled="w.busy||shareBusy||w.storageStatus==='saving'" @click="removeTheater(s)">删除小剧场</button>
    <fieldset class="theater-regex-bindings"><legend>绑定显示正则</legend><label v-for="r in bindingRules" :key="r.id" class="toggle"><input type="checkbox" :checked="theaterRuleEnabled(w.theaterSettings||[],s.slot,r.id)" :disabled="w.busy" @change="toggleRegex(s,r.id,($event.target as HTMLInputElement).checked)" /><span>{{r.scriptName}}</span></label><p v-if="!bindingRules.length" class="rail-note">暂无小剧场显示正则，请先在正则管理中新建。</p><button v-if="bindingRules.length" type="button" :disabled="w.busy" @click="s.regexIds=[]">全部取消</button></fieldset><p class="rail-note">勾选或取消后，点击保存设置；全部取消后，该小剧场不执行显示正则。JSON 导入会一并恢复绑定。</p>
    <label>名称<input v-model="s.title" maxlength="80" :disabled="w.busy" /></label>
    <label v-if="s.slot>=3">小剧场类型<select v-model="s.kind" :disabled="w.busy" @change="s.templateId=undefined"><option value="custom">自定义文字</option><option value="fanfic">user × char 同人文</option><option value="group">群聊消息</option></select></label>
    <label>内容要求<textarea v-model="s.instruction" rows="4" maxlength="4000" :disabled="w.busy" /></label>
    <template v-if="s.kind==='fanfic'"><label>同人文搭档<select v-model="s.charId" :disabled="w.busy"><option value="">根据当前场景选择</option><option v-for="c in w.state?.characters" :key="c.id" :value="c.id">{{c.name}}</option></select></label></template>
  </article></div>
  <section class="subsection"><h2>小剧场分享码 / JSON 导入</h2><label>导入小剧场 JSON（含绑定正则）<input type="file" accept=".json,application/json" :disabled="w.busy||shareBusy" @change="importJson" /></label><p class="rail-note">新分享码在本机生成和解析，模板不上传，可跨设备、跨服务器使用。导入为新位置，默认关闭，不覆盖现有设置。</p><label class="toggle"><input v-model="legacyOnline" type="checkbox" :disabled="shareBusy" @change="preview=undefined" />旧版在线分享码（查询会访问服务器）</label><label>分享码<input v-model="shareCode" :maxlength="maxOfflineShareLength" :disabled="shareBusy" /></label><button :disabled="shareBusy||!shareCode.trim()||w.busy" @click="lookup">查看导入预览</button><DismissibleNotice :message="shareError" error /><article v-if="preview"><h3>{{preview.title}}</h3><p v-if="importedRules.length">同时导入 {{importedRules.length}} 条仅显示正则。</p><p>{{preview.kind}}</p><pre style="white-space:pre-wrap">{{preview.instruction}}</pre><button :disabled="shareBusy||w.busy" @click="importShared">确认导入并保存</button><button @click="preview=undefined">取消</button></article><article v-if="publishing"><h3>确认分享：{{publishing.title}}</h3><pre style="white-space:pre-wrap">{{publishing.instruction}}</pre><p>仅在本机打包名称、类型和内容要求，每次生成不同的随机加密码。密钥随码携带，持有完整码的人均可导入，发出后不能远程撤销。不包含聊天记录、角色绑定和接口信息。</p><button :disabled="shareBusy" @click="publish">生成分享码</button><button :disabled="shareBusy" @click="publishing=undefined">取消</button></article><label v-if="sharedCode">分享码（可选中复制）<textarea :value="sharedCode" readonly rows="5" @focus="($event.target as HTMLTextAreaElement).select()" /><button type="button" @click="copyCode">复制分享码</button><DismissibleNotice :message="copyNotice" /></label></section>
</section></template>

<style scoped>
.theater-regex-bindings{display:flex;flex-direction:column;gap:8px;height:auto;min-height:0;max-height:none;padding:12px;min-width:0}.theater-regex-bindings .toggle{align-items:flex-start;margin:0}.theater-regex-bindings .toggle span{white-space:normal;overflow-wrap:anywhere}.theater-regex-bindings button{align-self:flex-start}
</style>

