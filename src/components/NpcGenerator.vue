<script setup lang="ts">
import {computed,onMounted,ref} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {useAutoSave} from '../app/useAutoSave';
import {registerBackupFlusher} from '../app/backupFlushers';
import {blankPersona} from '../domain/persona';
import type {Persona} from '../domain/contracts';
import {defaultNpcReferences,npcGenerationContext,mergeNpcPersonaDraft,missingNpcFields} from '../domain/npcGeneration';
import {cleanNpcDraft,type NpcDraft} from '../domain/npcProfile';
import {localNpcs,saveNpcWorldbook,type NpcRecord} from '../domain/npcWorldbooks';
import PersonaFields from './PersonaFields.vue';
import AutoTextarea from './AutoTextarea.vue';
import DismissibleNotice from './DismissibleNotice.vue';
import SaveStatus from './SaveStatus.vue';
const props=defineProps<{w:ViewModel;userPersonas:{id:string;name:string;persona:Persona}[]}>(),emit=defineEmits<{settings:[]}>();
const persona=ref(blankPersona()),wish=ref(''),selected=ref(''),ready=ref(false),saving=ref(false),problem=ref(''),notice=ref('');
const references=ref(defaultNpcReferences());
const referenceBooks=computed(()=>(props.w.preferences.worldbooks||[]).filter(b=>props.w.boundWorldbookIds.includes(b.id)));
const referencePreset=computed(()=>props.w.presetSets.find(p=>p.id===props.w.currentPreset)?.name||'暂无预设');
const missingReference=computed(()=>!!references.value.userPersonaId&&!props.userPersonas.some(p=>p.id===references.value.userPersonaId));
const entries=computed(()=>localNpcs(props.w.preferences.worldbooks));
const locked=computed(()=>!ready.value||saving.value||props.w.workingPersona||props.w.backupWorking);
function draft():NpcDraft{return {version:1,id:selected.value,wish:wish.value,persona:{...persona.value},references:{...references.value}};}
const autosave=useAutoSave(draft,()=>props.w.saveEditorDraft('npc-generator',JSON.stringify(draft())),undefined,()=>!ready.value||saving.value);
registerBackupFlusher(async()=>{await autosave.flush();if(autosave.error.value)throw Error(autosave.error.value);});
onMounted(async()=>{try{const text=await props.w.readEditorDraft('npc-generator');if(text){const value=cleanNpcDraft(JSON.parse(text));selected.value=value.id;persona.value=value.persona;wish.value=value.wish;references.value=value.references||defaultNpcReferences();notice.value='已恢复 NPC 编辑草稿';}autosave.cancel();ready.value=true;}catch(e){problem.value=(e as Error).message;}});
async function select(value?:NpcRecord){
  if(locked.value)return;await autosave.flush();if(autosave.error.value)return;
  selected.value=value?.id||'';persona.value=value?{...value.persona}:blankPersona();wish.value='';problem.value='';notice.value=value?'正在编辑「'+value.persona.name+'」':'填写新的 NPC';await autosave.retry();
}
async function assist(){
  if(locked.value)return;problem.value='';
  if(wish.value.length>2800){problem.value='角色描述请控制在 2800 字以内，表单内容不受此限制。';return;}
  try {
    const context=npcGenerationContext(references.value,props.userPersonas,props.w.preferences,props.w.boundWorldbookIds,props.w.currentPreset);
    const result=await props.w.assistPersonaDraft(wish.value,persona.value,context);
    if(result){const merged=mergeNpcPersonaDraft(persona.value,result),missing=missingNpcFields(merged);if(missing.length)throw Error('AI 人设尚未完整，原草稿已保留。缺少：'+missing.join('、'));persona.value=merged;notice.value='AI 已补齐全部表单与「其他」详细设定，请检查后保存到 NPC 世界书。';}
    else problem.value=props.w.problem||'本次未生成内容，原草稿已保留。';
  }catch(e){problem.value=(e as Error).message;}
  if(props.w.panel==='settings'){await autosave.flush();emit('settings');}
}
async function save(){
  if(locked.value)return;await autosave.flush();if(autosave.error.value)return;
  saving.value=true;problem.value='';
  try{
    if(!persona.value.name.trim())throw Error('请填写 NPC 姓名');
    const id=selected.value||'npc-'+crypto.randomUUID();
    const before=JSON.parse(JSON.stringify(props.w.preferences)),result=saveNpcWorldbook(before.worldbooks||[],id,persona.value);
    const next={...before,worldbooks:result.books,defaultWorldbookIds:[...new Set([...(before.defaultWorldbookIds||[]),result.npc.bookId])]};
    const session=props.w.active,bindings=session?[{id:session.id,before:[...(session.worldbookIds||[])],ids:[...new Set([...(session.worldbookIds||[]),result.npc.bookId])]}]:[];
    await props.w.commitConfiguration(next,{...props.w.credentials},props.w.rememberApiKeys,bindings,{scope:[],origin:{preferences:before,credentials:{...props.w.credentials}}});
    selected.value=id;notice.value='已保存到「'+result.books.find(b=>b.id===result.npc.bookId)!.name+'」。可在终端「添加好友 → 姓名／关系添加」查找 '+result.npc.persona.name+'。';
  }catch(e){problem.value=(e as Error).message;}finally{saving.value=false;await autosave.flush();}
}
</script>
<template><div class="persona-entry-layout npc-generator">
  <aside class="persona-quick-list"><p class="eyebrow">NPC GENERATOR</p><h2>NPC 生成器</h2><button type="button" :disabled="locked" @click="select()">＋ 新增 NPC</button><p v-if="!entries.length" class="muted">保存后，角色会写入本机的 NPC 世界书。</p><button v-for="npc in entries" :key="npc.id" type="button" class="persona-quick-entry" :class="{selected:selected===npc.id}" :disabled="locked" @click="select(npc)"><strong>{{npc.persona.name}}</strong><small>{{npc.persona.identity||'身份未填写'}}{{npc.enabled?'':'（世界书条目已停用）'}}</small></button></aside>
  <section class="surface student-file-card"><header class="student-file-heading"><h1>NPC 生成器 <small>{{selected?'编辑角色':'新增角色'}}</small></h1></header><div class="student-file-scroll"><p v-if="problem||autosave.error.value" class="npc-problem" role="alert">{{problem||autosave.error.value}}</p><DismissibleNotice :message="notice" />
    <form id="npc-generator-editor" @submit.prevent="save"><PersonaFields v-model="persona" subject="NPC" :disabled="locked" /></form>
    <details class="persona-assistant"><summary>AI 帮我写 NPC</summary>
      <div class="npc-reference-options">
        <label>参考 user 人设<select aria-label="参考 user 人设" v-model="references.userPersonaId" :disabled="locked"><option value="">不参考 user 人设</option><option v-if="missingReference" :value="references.userPersonaId">原参考人设已不存在，请重新选择</option><option v-for="(user,index) in userPersonas" :key="user.id" :value="user.id">{{user.name||user.persona.name||'未命名人设'}} · {{user.persona.identity||'身份未填写'}}（{{index+1}}）</option></select></label>
        <label class="npc-reference-toggle"><input v-model="references.worldbooks" type="checkbox" :disabled="locked" />参考世界书</label>
        <p v-if="references.worldbooks" class="muted">使用内置世界观及当前绑定世界书的已启用条目：{{referenceBooks.map(b=>b.name).join('、')||'暂无本地绑定世界书'}}。</p>
        <label class="npc-reference-toggle"><input v-model="references.preset" type="checkbox" :disabled="locked" />参考预设</label>
        <p v-if="references.preset" class="muted">使用当前预设「{{referencePreset}}」已启用的写作与人物规则。</p>
      </div>
      <label>描述这个角色<AutoTextarea v-model="wish" rows="3" :maxlength="2800" :disabled="locked" placeholder="例如：学院图书管理员，性格安静，喜欢收集旧星图" /></label><button type="button" :disabled="locked||!wish.trim()" @click="assist">{{w.workingPersona?'正在填写…':'AI 帮我写'}}</button><button v-if="w.workingPersona" type="button" @click="w.stopPersona()">停止生成</button><p class="muted">保留已填内容，补齐所有空白字段；成长经历、家庭、关系、生活习惯等详细设定写入「其他」。不适用项说明原因。使用人设接口，检查满意后保存。</p></details>
    <p class="muted">保存后自动写入本地 NPC 世界书，并绑定当前会话及新建会话。好友需要在终端发出申请，由角色决定是否接受。</p>
  </div><footer class="student-file-actions"><SaveStatus :status="autosave.status.value" :error="autosave.error.value" :saved-at="autosave.lastSaved.value" /><button v-if="autosave.error.value" type="button" @click="autosave.retry()">重试保存草稿</button><button type="submit" form="npc-generator-editor" class="primary" :disabled="locked||!persona.name.trim()">{{saving?'正在保存…':'保存到 NPC 世界书'}}</button></footer></section>
</div></template>

<style scoped>
.npc-problem{color:var(--color-error);white-space:pre-line;overflow-wrap:anywhere}
.npc-reference-options{display:grid;gap:12px;margin:18px 0;min-width:0}
.npc-reference-options label{min-width:0}
.npc-reference-options select{width:100%;max-width:100%;min-width:0}
.npc-reference-toggle{display:flex;flex-direction:row;align-items:center;gap:8px;margin:0}
.npc-reference-toggle input{width:auto;flex:none}
.npc-reference-options p{margin:0;overflow-wrap:anywhere}
</style>
