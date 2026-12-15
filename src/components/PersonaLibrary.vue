<script setup lang="ts">
import {portraitStyleReference} from '../app/portraitStyleReference';
import {usePersonaPortrait} from '../app/usePersonaPortrait';
import {personaPortraitStyles} from '../domain/personaPortrait';
import {registerBackupFlusher} from '../app/backupFlushers';
import {cleanAvatarAppearance} from '../domain/avatarAppearance';
import SaveStatus from './SaveStatus.vue';
import {useAutoSave} from '../app/useAutoSave';
import DismissibleNotice from './DismissibleNotice.vue';
import {accountStorage} from '../storage/accountScope';

import {computed,onMounted,onScopeDispose,ref,watch,defineAsyncComponent} from 'vue';
const NpcGenerator=defineAsyncComponent(()=>import('./NpcGenerator.vue'));
const editorMode=ref<'persona'|'npc'>('persona');
import type {Persona} from '../domain/contracts';
import type {ViewModel} from '../app/useWorkspace';
import {blankPersona,normalizePersona} from '../domain/persona';
import {addedPersonaChars,defaultUserPersonaReferences,userPersonaGenerationContext,mergeUserPersonaDraft} from '../domain/userPersonaGeneration';
import {masterPersonaSummary,setMasterPersona,clearMasterPersona,refreshMasterPersona} from '../domain/masterPersona';
import {writePersonaExtra} from '../domain/personaExtras';
import {PersonaLibrary as Repository,personaId,validatePersonaTextFile,type PersonaFile,personaArchiveEntries,samePersona,resolvePersonaArchiveFile,personaSourceSessionIds,hiddenPersonaSessionIds,hidePersonaSessions} from '../storage/personaLibrary';
import {applyPersonaMedia} from '../storage/personaMedia';
import AutoTextarea from './AutoTextarea.vue';
import PersonaFields from './PersonaFields.vue';
import PersonaImageEditor from './PersonaImageEditor.vue';
const props=defineProps<{sessions:{id:string;name?:string;persona:Persona;updatedAt:string}[];w:ViewModel}>();
const portraitJob=usePersonaPortrait(()=>props.w),withPortrait=ref(false),portraitStyleChoice=ref('二次元插画'),customPortraitStyle=ref('');
const styleReference=ref(''),styleReferenceName=ref(''),referenceBusy=ref(false),styleReferenceInput=ref<HTMLInputElement>();let referenceSequence=0;
async function selectStyleReference(event:Event){const input=event.target as HTMLInputElement,file=input.files?.[0];input.value='';if(!file)return;const sequence=++referenceSequence;referenceBusy.value=true;problem.value='';try{const value=await portraitStyleReference(file);if(sequence!==referenceSequence)return;portraitJob.clear();styleReference.value=value;styleReferenceName.value=file.name;}catch(e){if(sequence===referenceSequence)problem.value=(e as Error).message;}finally{if(sequence===referenceSequence)referenceBusy.value=false;}}
function clearStyleReference(){referenceSequence++;referenceBusy.value=false;portraitJob.clear();styleReference.value='';styleReferenceName.value='';}
const selectedPortraitStyle=computed(()=>portraitStyleChoice.value==='custom'?customPortraitStyle.value:portraitStyleChoice.value);
watch(()=>[editorMode.value,props.w.backupWorking,withPortrait.value],()=>clearStyleReference(),{flush:'sync'});
watch(selectedPortraitStyle,()=>portraitJob.clear(),{flush:'sync'});
onScopeDispose(()=>{referenceSequence++;});
const emit=defineEmits<{use:[persona:Persona];master:[persona:Persona];settings:[];saved:[persona:Persona]}>();
const files=ref<PersonaFile[]>([]),persona=ref<Persona>(blankPersona()),selected=ref(''),source=ref<PersonaFile>(),portrait=ref<Blob>(),avatar=ref<Blob>(),useAsHomeImage=ref(false),busy=ref(false),notice=ref(''),problem=ref(''),importInput=ref<HTMLInputElement>(),wish=ref('');
const references=ref(defaultUserPersonaReferences());
const lengthOpen=ref(false),lengthInput=ref('');
const maxNewChars=computed(()=>lengthInput.value.trim()?Number(lengthInput.value):undefined);
const invalidLength=computed(()=>maxNewChars.value!==undefined&&(!/^\d+$/.test(lengthInput.value.trim())||!Number.isSafeInteger(maxNewChars.value)||maxNewChars.value<1));
const lengthWarning=ref('');
function clearLength(){lengthInput.value='';lengthOpen.value=false;lengthWarning.value='';}
const referenceBooks=computed(()=>props.w.effectiveBooks);
const referencePreset=computed(()=>props.w.presetSets.find(p=>p.id===props.w.currentPreset)?.name||'暂无预设');
const remark=ref('');
const memo=ref(''),avatarAppearance=ref(cleanAvatarAppearance()),sourceSessionIds=ref<string[]>([]);
const repository=new Repository();
watch(()=>JSON.stringify(persona.value),()=>{if(portraitJob.working.value)portraitJob.stop();},{flush:'sync'});
const removing=ref(false);
const hiddenIds=ref(hiddenPersonaSessionIds());
const entries=computed(()=>personaArchiveEntries(files.value,props.sessions,hiddenIds.value));
function editorDraft():PersonaFile{return {id:selected.value,name:persona.value.name,persona:{...persona.value},updatedAt:new Date().toISOString(),remark:remark.value,memo:memo.value,sourceSessionIds:[...sourceSessionIds.value],portrait:portrait.value,avatar:avatar.value,avatarAppearance:cleanAvatarAppearance(avatarAppearance.value),useAsHomeImage:useAsHomeImage.value};}
async function reset(){clearStyleReference();portraitJob.clear();await autoSave.flush();if(autoSave.error.value)return;remark.value='';memo.value='';sourceSessionIds.value=[];selected.value='';source.value=undefined;persona.value=blankPersona();portrait.value=undefined;avatar.value=undefined;avatarAppearance.value=cleanAvatarAppearance();useAsHomeImage.value=false;problem.value='';notice.value='正在新增 user 人设';autoSave.cancel();}
async function select(file:PersonaFile,copy=false){clearStyleReference();portraitJob.clear();await autoSave.flush();if(autoSave.error.value)return;file=resolvePersonaArchiveFile(file,files.value);sourceSessionIds.value=copy?[]:[...new Set([...(file.sourceSessionIds||[]),...(file.id.startsWith('session/')?[file.id.slice(8)]:[]),...props.sessions.filter(s=>samePersona(s.persona,file.persona)).map(s=>s.id)])];remark.value=file.remark||'';memo.value=file.memo||'';source.value=file;selected.value=copy||file.id.startsWith('session/')?personaId():file.id;persona.value={...blankPersona(),...file.persona};portrait.value=file.portrait;avatar.value=file.avatar;avatarAppearance.value=cleanAvatarAppearance(file.avatarAppearance);useAsHomeImage.value=!!file.useAsHomeImage;problem.value='';notice.value=copy?'已载入副本，保存为新人设':'正在编辑「'+file.name+'」';autoSave.cancel();}
async function save(){if(busy.value)return;busy.value=true;problem.value='';try{const value=normalizePersona({...persona.value}),id=selected.value||personaId();selected.value=id;sourceSessionIds.value=personaSourceSessionIds(source.value,props.sessions,sourceSessionIds.value);const result=await repository.saveEditor({...editorDraft(),id,name:value.name,persona:value},source.value?.id===id?source.value:undefined);source.value=result.file;files.value=[result.file,...files.value.filter(f=>f.id!==id)];if(result.warning)throw Error(result.warning);if((useAsHomeImage.value&&portrait.value)||accountStorage.getItem('academy:master-image-file')===id)applyPersonaMedia(source.value!);refreshMasterPersona(value,id,sourceSessionIds.value);notice.value='user 人设已保存';emit('saved',value);return source.value;}catch(e){problem.value=(e as Error).message;}finally{busy.value=false;}}
async function master(){await autoSave.flush();if(autoSave.error.value)return;const file=files.value.find(f=>f.id===selected.value)||(source.value?.id.startsWith('session/')?source.value:undefined)||await save();if(file){setMasterPersona(file.persona,file.id);applyPersonaMedia(file);emit('master',file.persona);notice.value='已设为主人设';}}
async function remove(file:PersonaFile){
 if(!confirm((file.id.startsWith('session/')?'从人设库移除':'删除人设')+'「'+file.name+'」？原会话和剧情保持不变。'))return;
 try{
  await autoSave.flush();if(autoSave.error.value)return;autoSave.cancel();busy.value=true;removing.value=true;
  const resolved=resolvePersonaArchiveFile(file,files.value),isCurrent=source.value?.id===file.id||source.value?.id===resolved.id||selected.value===resolved.id;
  const ids=personaSourceSessionIds(resolved,props.sessions,file.id.startsWith('session/')?[file.id.slice(8)]:[]);
  hidePersonaSessions(ids);hiddenIds.value=hiddenPersonaSessionIds();
  if(!resolved.id.startsWith('session/'))await repository.remove(resolved.id);
  clearMasterPersona(file.id);if(resolved.id!==file.id)clearMasterPersona(resolved.id);for(const id of ids)clearMasterPersona('session/'+id);
  applyPersonaMedia({...resolved,useAsHomeImage:false});files.value=await repository.list();
  if(isCurrent){await reset();await repository.clearDraft();}
  notice.value='已从人设库移除，原会话和剧情保留';
 }catch(e){problem.value=(e as Error).message;}finally{busy.value=false;removing.value=false;}
}
async function importFile(event:Event){const input=event.target as HTMLInputElement,file=input.files?.[0];if(!file)return;try{validatePersonaTextFile(file.name,file.size);const text=(await file.text()).replace(/^\uFEFF/,'');if(!text.trim())throw Error('人设正文不能为空');await reset();const summary=masterPersonaSummary({...blankPersona(),name:'',rawText:text}),nameLine=text.match(/(?:^|\n)\s*(?:姓名|名字)\s*[:：]\s*(.+)/);persona.value={...blankPersona(),name:nameLine?.[1]?.trim()||file.name.replace(/\.(txt|md)$/i,''),rawText:text,identity:summary.department,other:writePersonaExtra('','精神力等级',summary.spiritLevel)};notice.value='已导入，请检查后保存';}catch(e){problem.value=(e as Error).message;}finally{input.value='';}}
async function assist(){
  if(invalidLength.value)return;
  lengthWarning.value='';
  if(props.w.workingPersona||portraitJob.working.value||busy.value||props.w.backupWorking)return;
  problem.value='';notice.value='';const draft=persona.value;
  try{
    const context=userPersonaGenerationContext(references.value,props.w.preferences,props.w.boundWorldbookIds,props.w.currentPreset);
    const limit=maxNewChars.value;
    if(limit!==undefined)context.maxNewChars=limit;
    const result=await props.w.assistPersonaDraft(wish.value,{...draft},context);
    if(persona.value!==draft){notice.value='已切换人设，本次生成结果未覆盖当前表格。';return;}
    if(result){
      const merged=mergeUserPersonaDraft(persona.value,result);
      if(limit!==undefined){
        const added=addedPersonaChars(draft,merged);
        if(added>limit){lengthWarning.value=`本次新增 ${added} 字，超过 ${limit} 字上限，原稿已保留。请调整上限或重试。`;return;}
      }
      persona.value=merged;notice.value='AI 已补齐全部表单与「其他」详细设定，原有内容保留。';if(withPortrait.value)await generatePortrait();}
    else problem.value=props.w.problem||'本次未生成内容，原草稿已保留。';
  }catch(e){problem.value=(e as Error).message;}
  if(props.w.panel==='settings')emit('settings');
}
let portraitStarting=false;
async function generatePortrait(){
  if(portraitStarting||referenceBusy.value)return;
  if(portraitJob.working.value||props.w.workingPersona||busy.value||props.w.backupWorking)return;
  const draft=persona.value,stamp=JSON.stringify(draft),oldPortrait=portrait.value,oldFrame=JSON.stringify(avatarAppearance.value),style=selectedPortraitStyle.value;
  portraitStarting=true;try{
  await autoSave.flush();if(autoSave.error.value){problem.value=autoSave.error.value;return;}
  if(persona.value!==draft||JSON.stringify(persona.value)!==stamp||selectedPortraitStyle.value!==style)return;
  const id=selected.value;
  const reference=styleReference.value;
  const result=await portraitJob.generate({...draft},style,reference||undefined);
  if(styleReference.value!==reference)return;
  if(!result)return;
  if(persona.value!==draft||JSON.stringify(persona.value)!==stamp||selected.value!==id||portrait.value!==oldPortrait||JSON.stringify(avatarAppearance.value)!==oldFrame||selectedPortraitStyle.value!==style||props.w.backupWorking){notice.value='人设或图片已改变，本次结果未覆盖新内容，请重新生成。';return;}
  portrait.value=result;avatar.value=undefined;avatarAppearance.value=cleanAvatarAppearance({size:avatarAppearance.value.size,shape:avatarAppearance.value.shape});
  notice.value='人设图已生成，正在保存；可在下方调整头像构图。';await autoSave.flush();
  if(!autoSave.error.value)notice.value='人设图已保存，可在下方调整头像构图。';
  }finally{portraitStarting=false;}
}
const autoSave=useAutoSave(()=>[persona.value,remark.value,memo.value,portrait.value,avatar.value,avatarAppearance.value,useAsHomeImage.value],async()=>{if(!persona.value.name.trim()){const draft=editorDraft();try{await repository.saveDraft(draft)}catch(e){if(draft.portrait||draft.avatar){const prev=await repository.readDraft();if(!prev?.portrait&&!prev?.avatar)await repository.saveDraft({...draft,portrait:undefined,avatar:undefined});}throw e;}return true;}const file=await save();if(!file)throw Error(problem.value||'人设保存失败');return true;});
onMounted(async()=>{const initialDraft=editorDraft();const untouched=()=>JSON.stringify({...editorDraft(),updatedAt:''})===JSON.stringify({...initialDraft,updatedAt:''})&&portrait.value===initialDraft.portrait&&avatar.value===initialDraft.avatar;try{const state=await repository.readBackupState();files.value=state.files.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));const draft=state.draft;if(draft&&untouched()){selected.value=draft.id;source.value=files.value.find(f=>f.id===draft.id);persona.value={...blankPersona(),...draft.persona};remark.value=draft.remark||'';memo.value=draft.memo||'';sourceSessionIds.value=draft.sourceSessionIds||[];portrait.value=draft.portrait;avatar.value=draft.avatar;avatarAppearance.value=cleanAvatarAppearance(draft.avatarAppearance);useAsHomeImage.value=!!draft.useAsHomeImage;notice.value='已恢复上次编辑的人设草稿';autoSave.cancel();}}catch(e){problem.value=(e as Error).message;}});
registerBackupFlusher(async()=>{await autoSave.flush();if(autoSave.error.value)throw Error(autoSave.error.value);});
import {watch as watchCapacity} from 'vue';const capacity=ref('');
watchCapacity(autoSave.error,async error=>{capacity.value='';if(error)try{const estimate=await navigator.storage?.estimate();if(estimate?.quota&&estimate.usage!==undefined)capacity.value='预计可用 '+Math.max(0,Math.floor((estimate.quota-estimate.usage)/1048576))+' MB';}catch{}});
function rescue(){const {portrait,avatar,...data}=editorDraft();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'text/plain;charset=utf-8'}));a.download='人设文字备份.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
</script>
<template><div><nav class="persona-generator-tabs" aria-label="人物资料类型"><button type="button" :aria-pressed="editorMode==='persona'" @click="editorMode='persona'">user 人设</button><button type="button" :aria-pressed="editorMode==='npc'" @click="editorMode='npc'">NPC 生成器</button></nav><NpcGenerator v-if="editorMode==='npc'" :w="w" :user-personas="entries" @settings="emit('settings')" /><div v-show="editorMode==='persona'" class="persona-entry-layout user-persona-archive">
<aside class="persona-quick-list"><p class="eyebrow">USER PERSONA ARCHIVE</p><h2>user 人设档案</h2><button :disabled="busy||w.backupWorking" @click="reset">＋ 新增人设</button><p v-if="!entries.length" class="muted">还没有人设，填写右侧资料后保存。</p><div v-for="file in entries" :key="file.id" class="persona-archive-item"><button class="persona-quick-entry" :class="{selected:source?.id===file.id}" :disabled="busy||w.backupWorking" @click="select(file)"><span class="persona-archive-name"><strong>{{file.name}}</strong><span v-if="file.remark" class="persona-remark">{{file.remark}}</span></span><small>{{file.persona.identity||'院系未填写'}}</small></button><div v-if="source?.id===file.id" class="persona-archive-expanded"><button :disabled="busy||w.backupWorking" @click="select(file)">编辑当前人设</button><button :disabled="busy||w.backupWorking" @click="select(file,true)">载入为新人设</button><button class="danger" :disabled="busy||w.backupWorking" @click="remove(file)">{{file.id.startsWith('session/')?'从人设库移除':'删除人设'}}</button></div></div></aside>
<section class="surface student-file-card"><header class="student-file-heading"><h1>USER PERSONA <small>{{selected?'编辑人设':'新增人设'}}</small></h1></header><div class="student-file-scroll"><DismissibleNotice :message="problem" error /><DismissibleNotice :message="notice" />
<form id="user-persona-editor" @submit.prevent="autoSave.retry()"><label class="persona-remark-editor">备注<AutoTextarea v-model="remark" rows="1" :disabled="removing||w.workingPersona||w.backupWorking" placeholder="例如：学生版、校外人员版" /><small class="muted">仅用于区分档案，不发送给模型。</small></label><PersonaFields v-model="persona" :disabled="removing||w.workingPersona||w.backupWorking" /><div class="actions persona-import-actions"><button type="button" :disabled="busy||w.backupWorking" @click="importInput?.click()">导入文件</button><input ref="importInput" hidden type="file" accept=".txt,.md,text/plain,text/markdown" @change="importFile" /></div><label>人设备忘录<AutoTextarea v-model="memo" rows="6" :disabled="removing||w.workingPersona||w.backupWorking" placeholder="记录人物细节、创作想法或待办" /><small class="muted">随人设保存到本机档案，不会自动发送给模型。</small></label><section class="persona-portrait-generator" aria-label="AI 人设图片生成"><label class="user-reference-toggle"><input v-model="withPortrait" type="checkbox" :disabled="w.workingPersona||portraitJob.working.value||busy||w.backupWorking" />同时生成人设图</label><div v-if="withPortrait" class="persona-portrait-options"><label>绘图风格<select aria-label="绘图风格" v-model="portraitStyleChoice" :disabled="portraitJob.working.value||w.workingPersona"><option v-for="style in personaPortraitStyles" :key="style" :value="style">{{style}}</option><option value="custom">自定义风格</option></select></label><label v-if="portraitStyleChoice==='custom'">自定义绘图风格<AutoTextarea v-model="customPortraitStyle" rows="2" :maxlength="300" :disabled="portraitJob.working.value||w.workingPersona" placeholder="例如：复古日漫、清透水彩、电影写实肖像" /></label><div class="portrait-style-reference"><label>风格参考图（可选）<input ref="styleReferenceInput" type="file" accept="image/png,image/jpeg,image/webp" aria-label="上传风格参考图" :disabled="portraitJob.working.value||referenceBusy||w.backupWorking" @change="selectStyleReference" /></label><div v-if="styleReference" class="style-reference-preview"><img :src="styleReference" alt="本次生图的风格参考" width="96" height="96" style="object-fit:contain"/><span>{{styleReferenceName}}</span><button type="button" :disabled="portraitJob.working.value" @click="clearStyleReference">移除参考图</button></div><p class="muted">仅借鉴画风、笔触、材质和配色，人物外貌以当前人设为准。参考图仅本次使用，不写入存档；需图片 API 支持图像编辑。</p></div><p class="muted">点击「AI 帮我写」后自动按完成人设生成一张图。已有的人设可直接生图；使用人设文字接口总结外貌，再使用图片 API，可能产生费用。</p><div class="actions"><button type="button" :disabled="portraitJob.working.value||w.workingPersona||busy||w.backupWorking||!selectedPortraitStyle.trim()||referenceBusy" @click="generatePortrait">{{portraitJob.working.value?portraitJob.stage.value:portrait?'重新生成人设图':'生成人设图'}}</button><button v-if="portraitJob.working.value" type="button" @click="portraitJob.stop">停止生图</button></div><p v-if="portraitJob.problem.value" role="alert">{{portraitJob.problem.value}}</p><details v-if="portraitJob.prompt.value"><summary>查看外貌总结与提示词</summary><p class="portrait-prompt">{{portraitJob.appearance.value}}</p><label>图片提示词<AutoTextarea :model-value="portraitJob.prompt.value" rows="5" readonly /></label></details></div></section><PersonaImageEditor v-model:appearance="avatarAppearance" v-model:portrait="portrait" v-model:avatar="avatar" :disabled="busy||w.backupWorking"><template #image-options><label class="toggle persona-home-image"><input v-model="useAsHomeImage" type="checkbox" :disabled="busy||w.backupWorking" />作为主页图片展示（完整原图）</label></template></PersonaImageEditor></form>
<details class="persona-assistant"><summary>AI 帮我写人设</summary>
<div class="user-reference-options">
<label class="user-reference-toggle"><input v-model="references.worldbooks" type="checkbox" :disabled="w.workingPersona||busy||w.backupWorking" />参考世界书</label>
<p v-if="references.worldbooks" class="muted">使用内置世界观、内置世界书及当前绑定世界书的已启用条目：{{referenceBooks.map(b=>b.name).join('、')||'暂无本地绑定世界书'}}。</p>
<label class="user-reference-toggle"><input v-model="references.preset" type="checkbox" :disabled="w.workingPersona||busy||w.backupWorking" />参考预设</label>
<p v-if="references.preset" class="muted">使用当前预设「{{referencePreset}}」已启用的写作与人物规则。</p>
</div><label>描述你想扮演的人物<AutoTextarea v-model="wish" rows="3" :disabled="w.workingPersona||portraitJob.working.value||busy||w.backupWorking" /></label>
<div class="persona-write-actions">
  <button type="button" :disabled="!wish.trim()||invalidLength||w.workingPersona||portraitJob.working.value||busy||w.backupWorking" @click="assist">{{w.workingPersona?'正在填写…':'AI 帮我写'}}</button>
  <button type="button" :aria-expanded="lengthOpen" aria-controls="persona-length-panel" :disabled="w.workingPersona||portraitJob.working.value||busy||w.backupWorking" @click="lengthOpen=!lengthOpen">字数限制{{maxNewChars!==undefined&&!invalidLength?' · '+maxNewChars+' 字':''}}</button>
</div>
<div v-show="lengthOpen" id="persona-length-panel">
  <div class="persona-write-actions">
    <label>最多新增 <input v-model="lengthInput" type="text" inputmode="numeric" placeholder="不限" :aria-invalid="invalidLength" :disabled="w.workingPersona||portraitJob.working.value||busy||w.backupWorking" @input="lengthWarning=''" /> 字</label>
    <button type="button" :disabled="w.workingPersona||portraitJob.working.value||busy||w.backupWorking" @click="clearLength">不限字数</button>
  </div>
  <p class="muted">留空时按人物描述决定篇幅。只计新增文字，含标点和标题，不计空白和原稿。</p>
</div>
<p v-if="invalidLength" role="alert">请输入正整数，或清空字数限制。</p>
<p v-else-if="lengthWarning" role="alert">{{lengthWarning}}</p>
<p class="muted">按你的要求补齐表单，保留已填写内容。成长经历、家庭、关系等写入「其他」。</p></details>
<section class="persona-session-binding"><p class="muted">人设独立保存，无需先有会话。新建存档时选择并绑定人设即可。</p><div class="actions"><button :disabled="busy||!persona.name.trim()" @click="master">设为主人设</button></div></section>
</div><footer class="student-file-actions"><SaveStatus :status="autoSave.status.value" :error="autoSave.error.value" :saved-at="autoSave.lastSaved.value" /><button type="button" @click="autoSave.retry()">立即保存</button><span v-if="autoSave.error.value">{{capacity}}<button type="button" @click="rescue">导出当前文字</button></span><button v-if="autoSave.error.value" class="primary" type="button" @click="autoSave.retry()" :disabled="busy||!persona.name.trim()">{{busy?'正在保存…':selected?'保存选定人设':'保存新人设'}}</button></footer></section>
</div></div></template>

<style scoped>.persona-generator-tabs{display:flex;gap:8px;margin-bottom:16px}.persona-generator-tabs [aria-pressed="true"]{background:var(--primary-soft, #213c50);color:var(--text,#fff)}.persona-archive-name{display:flex;align-items:baseline;flex-wrap:wrap}.persona-remark{margin-left:8px;font-size:12px;font-weight:normal;white-space:pre-wrap;overflow-wrap:anywhere}.persona-remark-editor{display:block;margin:8px 0}.persona-remark-editor small{display:block}</style>




<style scoped>
.persona-write-actions,.persona-write-actions label{display:flex;align-items:center;flex-wrap:wrap;gap:8px}
.persona-write-actions{margin-top:10px}
.persona-write-actions label{flex-direction:row;margin:0}
.persona-write-actions input{width:8em;min-width:0}
.persona-write-actions button[aria-expanded="true"]{border-color:currentColor}
#persona-length-panel p{margin:6px 0 0;line-height:1.6}
.persona-assistant [role="alert"]{color:var(--color-error)}
.user-reference-options{display:grid;gap:12px;margin:18px 0;min-width:0}
.user-reference-toggle{display:flex;flex-direction:row;align-items:center;gap:8px;margin:0}
.user-reference-toggle input{width:auto;flex:none}
.user-reference-options p{margin:0;overflow-wrap:anywhere}
</style>

<style scoped>.persona-portrait-generator{padding:16px 0;border-top:1px solid var(--line,#8884);margin-top:18px}.persona-portrait-options{display:grid;gap:12px;margin-top:14px;min-width:0}.persona-portrait-options select{max-width:100%;width:100%}.portrait-prompt{white-space:pre-wrap;overflow-wrap:anywhere}.persona-portrait-options [role="alert"]{color:var(--color-error);white-space:pre-wrap;overflow-wrap:anywhere}</style>
