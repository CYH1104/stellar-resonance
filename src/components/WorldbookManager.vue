<script setup lang="ts">

import {npcProfileFromExtra} from '../domain/npcProfile';
import {configurationEditors} from '../app/configurationEditors';
import {withoutEmoji} from '../domain/displayText';
import FileImportButton from './FileImportButton.vue';
import LoreScopeEditor from './LoreScopeEditor.vue';
import {computed,ref,watch,onScopeDispose} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {newWorldEntry,worldbookWarnings,worldEntryWarnings,worldEntryGroup,setWorldEntryGroup,WORLD_FILE_LIMIT,type Worldbook,type WorldEntry,type LoreGroup,loreDiagnosticLabel} from '../domain/worldbooks';
import DialogShell from './DialogShell.vue';
import {runWorldbooks} from '../domain/worldbookRunner';
import {sessionLoreContext} from '../app/useWorldbooks';
const props=defineProps<{w:ViewModel}>();
const importSearch=ref('');
const reviewRows=computed(()=>(props.w.worldbookImportPending?.rows||[]).filter(row=>!importSearch.value.trim()||JSON.stringify(row.entry).toLowerCase().includes(importSearch.value.trim().toLowerCase())));
const query=ref(''),entryDraft=ref<WorldEntry>(),entryBookId=ref(''),bookDraft=ref<Worldbook>(),deletingBook=ref<Worldbook>(),deletingEntry=ref<WorldEntry>(),testInput=ref(''),preview=ref<string[]>();
const locked=computed(()=>props.w.busy||props.w.workingMemory||props.w.backupWorking||props.w.loading||props.w.restoreInterrupted);
const book=computed(()=>props.w.currentWorldbook);
const shown=computed(()=>book.value?.entries.filter(e=>!query.value.trim()||(e.title+' '+e.content+' '+e.keys.join(' ')).toLowerCase().includes(query.value.trim().toLowerCase()))||[]);
const warnings=computed(()=>book.value?worldbookWarnings(book.value):[]);
const entrySessionId=ref<string>();
const keyText=ref(''),secondaryText=ref('');
const groupDraft=ref<LoreGroup>({names:[],override:false,weight:100,scoring:null}),groupNames=ref('');
const scopeActors=computed(()=>props.w.state?.characters||props.w.localService?.characters||[]);
const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
watch(()=>book.value?.id,()=>{query.value='';preview.value=undefined;});
async function importFiles(event:Event){const el=event.target as HTMLInputElement;try{for(const file of Array.from(el.files||[])){if(file.size>WORLD_FILE_LIMIT)throw new Error('单份世界书文件不能超过 5MB');props.w.importUserWorldbook(await file.text(),file.name);}}catch(e){props.w.problem=e instanceof Error?e.message:'世界书读取失败';}finally{el.value='';}}
async function editEntry(e?:WorldEntry){if(entryDraft.value)return;if(!book.value)return;entrySessionId.value=props.w.active?.id;entryBookId.value=book.value.id;entryDraft.value=clone(e||newWorldEntry());keyText.value=entryDraft.value.keys.join('\n');secondaryText.value=entryDraft.value.secondaryKeys.join('\n');groupDraft.value=worldEntryGroup(entryDraft.value);groupNames.value=groupDraft.value.names.join(', ');}
function saveEntry(){if(!entryDraft.value)return;if(entrySessionId.value!==props.w.active?.id){props.w.problem='存档已改变，请回到原存档保存条目，或取消此次编辑。';return;}const split=(s:string)=>s.split(/[\n,，]/).map(k=>k.trim()).filter(Boolean);entryDraft.value.keys=split(keyText.value);entryDraft.value.secondaryKeys=split(secondaryText.value);setWorldEntryGroup(entryDraft.value,{...groupDraft.value,names:split(groupNames.value)});props.w.saveWorldEntry(entryBookId.value,clone(entryDraft.value));if(!props.w.problem)entryDraft.value=undefined;}
function isNpc(e:WorldEntry){return !!npcProfileFromExtra(e.extra)||book.value?.name.replace(/\s/g,'')==='NPC世界书';}
function setEnabled(e:WorldEntry,enabled:boolean){if(!locked.value&&book.value&&e.enabled!==enabled)props.w.setWorldEntryEnabled(book.value.id,e.id,enabled);}
function toggle(e:WorldEntry){setEnabled(e,!e.enabled);}
function saveBook(){if(!bookDraft.value)return;props.w.updateWorldbook(clone(bookDraft.value));if(!props.w.problem)bookDraft.value=undefined;}
const testing=ref(false);let testController:AbortController|undefined;
onScopeDispose(()=>testController?.abort());
async function test(){
 testController?.abort();const current=new AbortController();testController=current;testing.value=true;
 const sid=props.w.active?.id;
 try{
  const session=props.w.active,charName=props.w.localService?.narratorName||'群星共振世界卡';
  const ctx=session?sessionLoreContext(session,session.turns.length,testInput.value,session.turns.at(-1)?.id||'preview',charName):{messages:[testInput.value],userName:'user',charName,actors:scopeActors.value,seed:'preview'};
  const books=props.w.worldbooks.filter(b=>props.w.boundWorldbookIds.includes(b.id)),signature=JSON.stringify(books);
  const result=await runWorldbooks(books,ctx,current.signal);
  if(current.signal.aborted||sid!==props.w.active?.id)return;
  if(signature!==JSON.stringify(props.w.worldbooks.filter(b=>props.w.boundWorldbookIds.includes(b.id))))throw Error('世界书设置已改变，请重新测试。');
  preview.value=result.diagnostics.map(d=>`${d.book}／${d.title}：${loreDiagnosticLabel(d.status)}${d.detail?' · '+d.detail:''}`);props.w.problem='';
 }catch(e){if(!current.signal.aborted)props.w.problem=e instanceof Error?e.message:'测试失败';}finally{if(testController===current)testing.value=false;}
}
let drag:{id:string;y:number;moved:boolean;target?:string;after?:boolean}|undefined;let ignoreClick=false;
function dragEntry(e:PointerEvent,id:string){if(locked.value||e.button!==0)return;drag={id,y:e.clientY,moved:false};(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);}
function moveEntry(e:PointerEvent){if(!drag)return;if(Math.abs(e.clientY-drag.y)>5)drag.moved=true;if(!drag.moved)return;document.querySelectorAll('.worldbook-entry.drop-before,.worldbook-entry.drop-after').forEach(e=>e.classList.remove('drop-before','drop-after'));const row=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-world-entry]');if(!row||row.dataset.worldEntry===drag.id)return;const r=row.getBoundingClientRect();drag.target=row.dataset.worldEntry;drag.after=e.clientY>r.top+r.height/2;row.classList.add(drag.after?'drop-after':'drop-before');}
function finishEntry(cancel=false){const d=drag;drag=undefined;document.querySelectorAll('.worldbook-entry.drop-before,.worldbook-entry.drop-after').forEach(e=>e.classList.remove('drop-before','drop-after'));if(!d?.moved)return;ignoreClick=true;setTimeout(()=>ignoreClick=false,180);if(cancel||!d.target||!book.value)return;const copyBook=clone(book.value),from=copyBook.entries.findIndex(e=>e.id===d.id),[entry]=copyBook.entries.splice(from,1),to=copyBook.entries.findIndex(e=>e.id===d.target);copyBook.entries.splice(to+(d.after?1:0),0,entry);props.w.updateWorldbook(copyBook);}
function guardClick(e:MouseEvent){if(ignoreClick){e.preventDefault();e.stopPropagation();}}
async function closeEntry(){entryDraft.value=undefined;}
const unregister=configurationEditors()?.('worldbook-editor',{dirty:()=>!!entryDraft.value||!!bookDraft.value,save:async()=>{saveEntry();saveBook();if(props.w.problem)throw Error(props.w.problem);},discard:async()=>{entryDraft.value=undefined;bookDraft.value=undefined;}});if(unregister)onScopeDispose(unregister);
</script>
<template>
  <section class="surface worldbook-page" @pointermove="moveEntry" @pointerup="finishEntry()" @pointercancel="finishEntry(true)" @click.capture="guardClick">
    <header class="page-heading"><h1>世界书</h1><span class="tag">服务器内置设定已保留</span></header>
    <details v-if="w.worldbookRuntimeWarnings.length" class="worldbook-warning"><summary>最近一次剧情的世界书提示</summary><ul><li v-for="line in w.worldbookRuntimeWarnings" :key="line">{{line}}</li></ul></details>
    <details v-if="w.worldbookRuntimeDiagnostics?.length" class="worldbook-warning"><summary>最近一次请求的用户世界书触发结果</summary><p>这里记录生成请求组装时的结果；不会额外调用模型。测试触发使用当前测试输入，抽选种子不同可能产生不同结果。</p><ul><li v-for="d in w.worldbookRuntimeDiagnostics" :key="d.id">{{d.book}}／{{d.title}}：{{loreDiagnosticLabel(d.status)}}<span v-if="d.detail"> · {{d.detail}}</span></li></ul></details>
    <div class="worldbook-layout">
      <aside class="worldbook-library">
        <h2>我的世界书</h2>
        <div class="actions"><button :disabled="locked" @click="w.addWorldbook()">新建</button><FileImportButton multiple accept=".json,application/json" :disabled="locked" @change="importFiles" /></div>
        <p class="worldbook-scope">{{w.active?'当前存档：'+w.active.name:'新游戏默认使用'}}</p>
        <p class="hint">左侧使用开关仅影响当前存档；勾选「所有存档共用」后，这本书在全部存档生效，取消共用后恢复各档原有选择。普通书的条目开关按存档保存，共用书的条目开关全局生效。内容、关键词等书籍资料仍共用。</p>
        <p v-if="!w.worldbooks.length" class="empty">还没有用户世界书</p>
        <article v-for="b in w.worldbooks" :key="b.id" class="worldbook-library-row" :class="{selected:book?.id===b.id}">
          <label class="toggle"><input type="checkbox" :checked="w.boundWorldbookIds.includes(b.id)" :disabled="locked||b.allSessions" :aria-label="'使用世界书 '+b.name" @change="w.bindWorldbook(b.id,($event.target as HTMLInputElement).checked)" /></label>
          <label class="toggle worldbook-global"><input type="checkbox" :checked="!!b.allSessions" :disabled="locked" :aria-label="'所有存档共用 '+b.name" @change="w.setWorldbookGlobal(b.id,($event.target as HTMLInputElement).checked)" />所有存档共用</label>
          <button class="worldbook-name" @click="w.selectedWorldbookId=b.id">{{withoutEmoji(b.name)}}<small>{{b.entries.length}} 条</small></button>
        </article>
      </aside>
      <div v-if="book" class="worldbook-editor">
        <header class="worldbook-toolbar"><h2>{{withoutEmoji(book.name)}}</h2><div class="actions"><button :disabled="locked" @click="bookDraft=clone(book)">世界书设置</button><button :disabled="locked" @click="w.duplicateWorldbook()">复制</button><button :disabled="locked" @click="w.exportUserWorldbook()">导出</button><button :disabled="locked" @click="deletingBook=book">删除</button></div></header>
        <p v-if="book.entries.some(e=>!e.enabled&&worldEntryGroup(e).names.length)" class="hint">本书有已关闭的包含组条目。group 现已支持；之前导入时关闭的条目会保留关闭状态，请按需手动启用。</p>
        <details v-if="warnings.length" class="worldbook-warning"><summary>兼容提示（{{warnings.length}} 条）</summary><p>以下扩展选项尚未完整接入；条目仍按原开关、常驻或关键词参与触发，原设置保留在导出文件中：</p><ul><li v-for="line in warnings" :key="line">{{line}}</li></ul></details>
        <div class="field-grid"><label>搜索条目<input v-model="query" placeholder="名称、关键词或内容" /></label><div class="actions"><button class="primary" :disabled="locked" @click="editEntry()">增加条目</button></div></div>
        <p v-if="book.entries.some(isNpc)" class="hint worldbook-selection-hint">逐个勾选要加入的 NPC，并点击「保存全部设置并应用」。条目设定参与剧情还需勾选左侧世界书；取消只关闭当前条目，已有剧情和角色记录保留。</p>
        <p v-if="!shown.length" class="empty">{{query?'没有匹配的条目':'还没有条目'}}</p>
        <details v-for="e in shown" :key="e.id" class="worldbook-entry" :data-world-entry="e.id" :class="{'worldbook-disabled':!e.enabled}">
          <summary><button type="button" class="world-entry-drag" aria-label="拖动条目排序" :disabled="locked" @pointerdown.stop="dragEntry($event,e.id)" @click.stop.prevent>≡</button><label class="world-entry-selection" @click.stop @pointerdown.stop @keydown.stop><input type="checkbox" :checked="e.enabled" :disabled="locked" :aria-label="(isNpc(e)?'加入 NPC ':'启用条目 ')+(e.title||'未命名条目')" @change="setEnabled(e,($event.target as HTMLInputElement).checked)" /><span>{{isNpc(e)?'加入':'启用'}}</span></label><span class="world-entry-title">{{e.constant?'常驻 ·':'关键词 ·'}} {{withoutEmoji(e.title||'未命名条目')}}</span><span class="worldbook-entry-meta">{{e.enabled?'已启用':'已关闭'}} · {{e.order}}<span v-if="worldEntryWarnings(e).length"> · 扩展选项提示</span></span></summary>
          <div class="worldbook-entry-body"><p v-if="e.keys.length" class="worldbook-keywords">{{e.keys.join('、')}}</p><p class="worldbook-content">{{e.content||'（空条目）'}}</p><div class="actions"><button :disabled="locked" @click="toggle(e)">{{e.enabled?'关闭':'启用'}}</button><button :disabled="locked" @click="editEntry(e)">编辑</button><button :disabled="locked" @click="deletingEntry=e">删除</button></div></div>
        </details>
        <details class="subsection"><summary>测试触发</summary><label>测试输入<textarea v-model="testInput" rows="3" /></label><button :disabled="testing" @click="test">{{testing?'检查中…':'检查启用的世界书'}}</button><div v-if="preview" role="status"><p v-if="!preview.length">未触发条目</p><ul v-else><li v-for="item in preview" :key="item">{{item}}</li></ul></div></details>
      </div>
    </div>
    <DialogShell v-if="w.worldbookImportPending" :title="'确认世界书条目 · '+w.worldbookImportPending.book.name" @close="w.cancelWorldbookImport()">
      <p>勾选表示关闭该条目；取消勾选保留原开关。疑似问题不代表一定冲突，请查看后决定。所有条目和原文都会保留。</p>
      <p>包含组 group 已支持同组选择；其他暂不支持的设置会单独提示。不会把空关键词改为常驻。<code v-pre>{{char}}</code> 仍代表世界叙述者，指定角色请使用作用范围。</p>
      <div class="actions"><button :disabled="locked" @click="w.worldbookImportPending.disabled=w.worldbookImportPending.rows.map(r=>r.entry.id)">一键全选关闭</button><button :disabled="locked" @click="w.worldbookImportPending.disabled=[]">全部取消勾选</button></div>
      <label class="import-search">搜索条目<input v-model="importSearch" placeholder="名称、关键词或内容" /></label><div class="import-review-list" style="max-height:50vh;overflow:auto;display:grid;gap:16px;padding:4px"><article v-for="row in reviewRows" :key="row.entry.id" class="worldbook-warning"><label class="toggle"><input v-model="w.worldbookImportPending.disabled" :value="row.entry.id" type="checkbox" :disabled="locked" />关闭：{{withoutEmoji(row.entry.title||row.entry.id)}}</label><p>{{row.entry.enabled?'原本开启':'原本关闭'}} · {{row.recommended?'建议保持关闭':'可能需要调整，请核查'}}</p><ul><li v-for="reason in row.reasons" :key="reason">{{reason}}</li></ul><details><summary>查看原文</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">{{row.entry.content}}</pre></details></article></div>
      <div class="actions"><button :disabled="locked" @click="w.cancelWorldbookImport()">取消这份导入</button><button class="primary" :disabled="locked" @click="w.confirmWorldbookImport()">确认并导入（关闭 {{w.worldbookImportPending.disabled.length}} 条）</button></div>
    </DialogShell>
    <DialogShell v-if="bookDraft" title="世界书设置" @close="bookDraft=undefined"><form @submit.prevent="saveBook"><fieldset :disabled="locked"><label>名称<input v-model="bookDraft.name" required maxlength="200" /></label><div class="field-grid"><label>默认扫描深度（消息条数）<input v-model.number="bookDraft.scanDepth" type="number" min="0" max="1000" required /></label><label>本书预算（字符）<input v-model.number="bookDraft.budget" type="number" min="100" max="100000" required /></label></div><label class="toggle"><input v-model="bookDraft.recursive" type="checkbox" />递归触发</label><label class="toggle"><input v-model="bookDraft.caseSensitive" type="checkbox" />区分大小写</label><label class="toggle"><input v-model="bookDraft.wholeWords" type="checkbox" />英文整词匹配</label><LoreScopeEditor v-model="bookDraft.scope" :actors="scopeActors" /><button type="button" @click="saveBook">立即保存</button></fieldset></form></DialogShell>
    <DialogShell v-if="entryDraft" title="世界书条目" @close="closeEntry"><form @submit.prevent="saveEntry"><fieldset :disabled="locked">
      <label>名称<input v-model="entryDraft.title" maxlength="500" /></label><div class="actions"><label class="toggle"><input v-model="entryDraft.enabled" type="checkbox" />启用</label><label class="toggle"><input v-model="entryDraft.constant" type="checkbox" />常驻</label></div>
      <label>主要关键词<textarea v-model="keyText" rows="2" placeholder="一行一个，或使用逗号分隔" /></label><label>次要关键词<textarea v-model="secondaryText" rows="2" /></label>
      <div class="field-grid"><label class="toggle"><input v-model="entryDraft.selective" type="checkbox" />使用次要关键词</label><label>匹配逻辑<select v-model.number="entryDraft.logic"><option :value="0">AND ANY：至少一个次要词</option><option :value="3">AND ALL：全部次要词</option><option :value="2">NOT ANY：没有次要词</option><option :value="1">NOT ALL：次要词不全出现</option></select></label></div>
      <label>内容<textarea v-model="entryDraft.content" rows="10" maxlength="200000" /></label>
      <LoreScopeEditor v-model="entryDraft.scope" inherit :actors="scopeActors" />
      <details><summary>包含组 group</summary><label>组名（多个用逗号分隔）<input v-model="groupNames" maxlength="2000" /></label><label class="toggle"><input v-model="groupDraft.override" type="checkbox" />优先覆盖（按插入顺序由高到低）</label><label>抽选权重<input v-model.number="groupDraft.weight" type="number" min="0" max="10000" required /></label><label>关键词评分<select v-model="groupDraft.scoring"><option :value="null">默认关闭</option><option :value="false">关闭</option><option :value="true">开启</option></select></label><p>同组候选按评分、优先覆盖和权重选择，不会全部发送；同一轮的抽选结果保持稳定。</p></details>
      <div class="field-grid"><label>插入位置<select v-model.number="entryDraft.position"><option :value="0">角色定义之前</option><option :value="1">角色定义之后</option><option :value="4">聊天指定深度</option><option v-if="![0,1,4].includes(entryDraft.position)" :value="entryDraft.position">原文件位置 {{entryDraft.position}}（暂不支持）</option></select></label><label>插入顺序<input v-model.number="entryDraft.order" type="number" min="-100000" max="100000" required /></label><label v-if="entryDraft.position===4">聊天深度<input v-model.number="entryDraft.depth" type="number" min="0" max="1000" required /></label><label v-if="entryDraft.position===4">消息角色<select v-model="entryDraft.role"><option value="system">System</option><option value="user">User</option><option value="assistant">Assistant</option></select></label></div>
      <details><summary>更多触发设置</summary><div class="field-grid"><label>扫描深度（空白使用世界书设置）<input :value="entryDraft.scanDepth??''" type="number" min="0" max="1000" @input="entryDraft.scanDepth=($event.target as HTMLInputElement).value===''?null:Number(($event.target as HTMLInputElement).value)" /></label><label>触发概率 %<input v-model.number="entryDraft.probability" type="number" min="0" max="100" required /></label><label>大小写<select v-model="entryDraft.caseSensitive"><option :value="null">使用世界书设置</option><option :value="true">区分</option><option :value="false">不区分</option></select></label><label>英文整词<select v-model="entryDraft.wholeWords"><option :value="null">使用世界书设置</option><option :value="true">开启</option><option :value="false">关闭</option></select></label></div><label class="toggle"><input v-model="entryDraft.useProbability" type="checkbox" />启用概率</label><label class="toggle"><input v-model="entryDraft.excludeRecursion" type="checkbox" />不被递归激活</label><label class="toggle"><input v-model="entryDraft.preventRecursion" type="checkbox" />本条目不触发后续递归</label><label>从第几层递归开始（0 为立即）<input v-model.number="entryDraft.delayUntilRecursion" type="number" min="0" max="20" required /></label></details>
      <p v-if="worldEntryWarnings(entryDraft).length" class="worldbook-warning">暂不触发：{{worldEntryWarnings(entryDraft).join('、')}}</p><button type="button" @click="saveEntry">立即保存</button>
    </fieldset></form></DialogShell>
    <DialogShell v-if="deletingBook" title="删除世界书？" @close="deletingBook=undefined"><p>删除「{{deletingBook.name}}」及其 {{deletingBook.entries.length}} 条内容，并解除所有存档的绑定。</p><div class="actions"><button @click="deletingBook=undefined">取消</button><button :disabled="locked" @click="w.removeWorldbook(deletingBook.id);deletingBook=undefined">确认删除</button></div></DialogShell>
    <DialogShell v-if="deletingEntry&&book" title="删除条目？" @close="deletingEntry=undefined"><p>{{deletingEntry.title}}</p><div class="actions"><button @click="deletingEntry=undefined">取消</button><button :disabled="locked" @click="w.removeWorldEntry(book.id,deletingEntry.id);deletingEntry=undefined">确认删除</button></div></DialogShell>
  </section>
</template>
<style scoped>
.page-heading,.worldbook-toolbar{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap}.worldbook-layout{display:grid;grid-template-columns:minmax(190px,260px) minmax(0,1fr);gap:1.5rem}.worldbook-library{border-right:1px solid var(--color-border);padding-right:1rem}.worldbook-library-row{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:.5rem;border:1px solid transparent;border-radius:8px;margin:.5rem 0;padding:.3rem}.worldbook-library-row.selected{border-color:var(--color-accent);background:#afcdf710}.worldbook-global{grid-column:2;grid-row:2;font-size:.8rem;margin:0}.worldbook-name{grid-column:2;grid-row:1;text-align:left;flex:1;min-width:0;overflow-wrap:anywhere}.worldbook-name small{display:block;opacity:.65;margin-top:.3rem}.worldbook-upload{display:inline-flex;align-items:center;position:relative;overflow:hidden;border:1px solid var(--color-border);border-radius:6px;padding:.5rem .7rem;cursor:pointer}.worldbook-upload input{position:absolute;opacity:0;inset:0;width:100%;cursor:pointer}.worldbook-scope,.worldbook-entry-meta{font-size:.85rem;opacity:.75}.worldbook-editor{min-width:0}.worldbook-entry{border:1px solid var(--color-border);border-radius:8px;margin:.6rem 0}.worldbook-entry>summary{padding:1rem;cursor:pointer;overflow-wrap:anywhere}.worldbook-entry-meta{float:right;margin-left:.7rem}.worldbook-entry-body{padding:0 1rem 1rem}.worldbook-content{white-space:pre-wrap;overflow-wrap:anywhere;max-height:24rem;overflow:auto;line-height:1.7}.worldbook-disabled{opacity:.6}.worldbook-keywords{color:var(--color-accent)}.worldbook-warning{color:var(--color-muted);margin:.8rem 0;overflow-wrap:anywhere}.worldbook-warning ul{max-height:18rem;overflow:auto}fieldset{border:0;margin:0;padding:0;min-width:0}form label{margin:.7rem 0}summary{cursor:pointer}.worldbook-page :deep(.dialog-shell){max-width:850px}@media(max-width:760px){.worldbook-layout{grid-template-columns:1fr}.worldbook-library{border-right:0;border-bottom:1px solid var(--color-border);padding:0 0 1rem}.worldbook-entry-meta{float:none;display:block;margin:.5rem 0 0}}
#academy-workspace .worldbook-page .worldbook-entry>summary{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;align-items:center;gap:4px 8px;padding:8px 10px}
.world-entry-title{min-width:0;overflow-wrap:anywhere}
#academy-workspace .worldbook-page .world-entry-selection{display:inline-flex;flex-direction:row;align-items:center;gap:5px;width:auto;min-height:32px;margin:0;padding:2px 6px;border:1px solid var(--color-border);border-radius:4px;cursor:pointer;white-space:nowrap;font-size:12px}
#academy-workspace .worldbook-page .world-entry-selection:focus-within{outline:1px solid var(--color-accent);outline-offset:2px}
#academy-workspace .worldbook-page .world-entry-selection input{width:15px;height:15px;min-height:0;margin:0;flex:none;accent-color:var(--color-accent)}
.world-entry-selection:has(input:disabled){cursor:default}
.worldbook-selection-hint{margin:6px 0;font-size:12px;line-height:1.5}
@media(max-width:760px){#academy-workspace .worldbook-page .worldbook-entry-meta{grid-column:3 / -1;margin:0;line-height:1.3}}
</style>
