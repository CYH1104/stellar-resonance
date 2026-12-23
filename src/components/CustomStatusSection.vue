<script setup lang="ts">
import {computed,ref} from 'vue';
import type {Session} from '../domain/contracts';
import type {HtmlRenderContext} from '../domain/htmlRendering';
import {customStatusDisplay,customStatusValue,type CustomStatusConfig,type CustomStatusField} from '../domain/customStatus';
import {cleanCustomStatusValue} from '../domain/customStatus';
import {applyMvu,type Json} from '../domain/mvu';
import {selected,stateAt} from '../domain/story';
import HtmlMessageFrame from './HtmlMessageFrame.vue';
const props=defineProps<{session?:Session;config?:CustomStatusConfig;title?:string;context?:HtmlRenderContext;previousContext?:HtmlRenderContext;editable?:boolean;save?:()=>Promise<void>}>();
const editors=ref<Record<string,string>>({}),error=ref('');
const fields=computed(()=>props.config?.fields||[]);
function value(field:CustomStatusField){return customStatusValue(props.context?.variables,field.path);}
function previous(field:CustomStatusField){return customStatusValue(props.previousContext?.variables,field.path);}
function isChanged(field:CustomStatusField){return JSON.stringify(value(field))!==JSON.stringify(previous(field));}
function progress(field:CustomStatusField){const current=value(field);if(typeof current!=='number')return 0;const min=field.min??0,max=field.max??100;return max<=min?0:Math.max(0,Math.min(100,(current-min)/(max-min)*100));}
function editValue(field:CustomStatusField){const current=value(field);editors.value={...editors.value,[field.id]:Array.isArray(current)?current.join(','):current===undefined?'':String(current)};error.value='';}
async function commit(field:CustomStatusField){
 try{
  const session=props.session,turn=session?.turns.at(-1),variant=turn&&selected(turn);
  if(!session||!turn||!variant?.outcome)throw Error('请先生成一轮回复，再微调状态。');
  const text=editors.value[field.id]??'',raw=field.kind==='boolean'?text==='true':field.kind==='number'||field.kind==='progress'?Number(text):field.kind==='tags'||field.kind==='list'?text.split(',').map(item=>item.trim()).filter(Boolean):text;
  const value=cleanCustomStatusValue(field,raw),before=stateAt(session,session.turns.length-1),automatic=variant.outcome.mvu||[],overrides=(variant.mvuOverride||[]).filter(operation=>operation.path!==field.path);
  const operation={op:customStatusValue(before,field.path)===undefined?'add':'replace',path:field.path,value:value as Json} as const;
  applyMvu(before,[...automatic,...overrides,operation]);
  variant.mvuOverride=[...overrides,operation];
  editors.value={...editors.value,[field.id]:''};error.value='';await props.save?.();
 }catch(cause){error.value=cause instanceof Error?cause.message:'状态保存失败';}
}
function cancel(field:CustomStatusField){const next={...editors.value};delete next[field.id];editors.value=next;}
</script>
<template><details v-if="config?.enabled&&(editable?config.showSidebar:config.showFloors)" class="custom-status-section" :class="'skin-'+config.skin" :aria-label="title||'自定义状态'">
  <summary><strong>{{title||'自定义状态'}}</strong></summary>
 <HtmlMessageFrame v-if="config.skin==='html'&&config.html" :content="config.html" :context="context" />
 <div v-else class="custom-status-grid"><article v-for="field in fields" :key="field.id" class="custom-status-value" :class="{'changed':isChanged(field)}">
  <span class="custom-status-label">{{field.label}}</span>
  <progress v-if="field.kind==='progress'&&typeof value(field)==='number'" :value="progress(field)" max="100" :aria-label="field.label" />
  <template v-if="field.kind==='tags'||field.kind==='list'">
   <span v-if="!Array.isArray(value(field))||!(value(field) as unknown[]).length" class="custom-status-current">尚未记录</span>
   <div v-else-if="field.kind==='list'" class="custom-status-list"><p v-for="(item,index) in value(field) as string[]" :key="index">{{item}}</p></div>
   <span v-else class="custom-status-tags"><i v-for="(tag,index) in value(field) as string[]" :key="index">{{tag}}</i></span>
  </template>
  <span v-else class="custom-status-current">{{customStatusDisplay(field,value(field))}}</span>
  <span v-if="previous(field)!==undefined&&isChanged(field)" class="custom-status-previous">前轮：{{customStatusDisplay(field,previous(field))}}</span>
  <div v-if="editable&&editors[field.id]!==undefined" class="custom-status-adjust"><input v-if="field.kind!=='boolean'" v-model="editors[field.id]" :type="field.kind==='number'||field.kind==='progress'?'number':'text'" :aria-label="'调整'+field.label"><select v-else v-model="editors[field.id]" :aria-label="'调整'+field.label"><option value="true">是</option><option value="false">否</option></select><button type="button" @click="commit(field)">保存</button><button type="button" @click="cancel(field)">取消</button></div>
  <button v-else-if="editable" type="button" class="custom-status-edit" @click="editValue(field)">微调</button>
 </article></div>
 <p v-if="!fields.length&&config.skin!=='html'" class="empty">还没有状态字段，请打开设置添加。</p><p v-if="error" class="rail-note" role="alert">{{error}}</p>
</details></template>
<style scoped>
.custom-status-section>summary{cursor:pointer;user-select:none;padding:2px 0}.custom-status-section>summary:focus-visible{outline:2px solid var(--accent,#9c7844);outline-offset:3px;border-radius:3px}.custom-status-section[open]>summary{margin-bottom:8px}
.custom-status-list{grid-column:1/-1;display:grid;gap:8px}
.custom-status-list p{margin:0;padding:8px 0;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6;border-bottom:1px solid var(--line,#b8b1a6)}
.custom-status-list p:last-child{border-bottom:0}
</style>
<style scoped>.custom-status-section{margin:10px 0;padding:10px;border:1px solid var(--line,#b8b1a6);border-radius:10px}.custom-status-grid{display:grid;gap:8px}.custom-status-value{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 8px;padding:8px;border-radius:8px;background:color-mix(in srgb,var(--panel,#fffaf3),#777 5%)}.custom-status-value.changed{outline:1px solid #c3a35d}.custom-status-label,.custom-status-previous{grid-column:1/-1;font-size:.85em;opacity:.75}.custom-status-current{font-weight:600}.custom-status-value progress{grid-column:1/-1;width:100%}.custom-status-tags{display:flex;gap:4px;flex-wrap:wrap}.custom-status-tags i{font-style:normal;padding:2px 7px;border-radius:99px;background:#c5a86544}.custom-status-adjust{grid-column:1/-1;display:flex;gap:5px;flex-wrap:wrap}.custom-status-adjust input{min-width:5em;flex:1}.custom-status-edit{justify-self:end}.skin-terminal{background:#10212a;color:#c4e7ef;border-color:#34778a}.skin-terminal .custom-status-value{background:#17333d}.skin-glass{background:#ffffff77;backdrop-filter:blur(12px);box-shadow:0 4px 22px #24354b1c}.skin-archive{font-family:Georgia,'Noto Serif SC',serif;background:#eee5cf;border-color:#9c7844}.skin-archive .custom-status-value{background:#e3d6b8}</style>
