<script setup lang="ts">
import {computed,onMounted,ref} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {useAutoSave} from '../app/useAutoSave';
import {registerBackupFlusher} from '../app/backupFlushers';
import {blankPersona,mergePersonaDraft} from '../domain/persona';
import {cleanNpcDraft,type NpcDraft} from '../domain/npcProfile';
import {localNpcs,saveNpcWorldbook,type NpcRecord} from '../domain/npcWorldbooks';
import PersonaFields from './PersonaFields.vue';
import AutoTextarea from './AutoTextarea.vue';
import DismissibleNotice from './DismissibleNotice.vue';
import SaveStatus from './SaveStatus.vue';
const props=defineProps<{w:ViewModel}>(),emit=defineEmits<{settings:[]}>();
const persona=ref(blankPersona()),wish=ref(''),selected=ref(''),ready=ref(false),saving=ref(false),problem=ref(''),notice=ref('');
const entries=computed(()=>localNpcs(props.w.preferences.worldbooks));
const locked=computed(()=>!ready.value||saving.value||props.w.workingPersona||props.w.backupWorking);
function draft():NpcDraft{return {version:1,id:selected.value,wish:wish.value,persona:{...persona.value}};}
const autosave=useAutoSave(draft,()=>props.w.saveEditorDraft('npc-generator',JSON.stringify(draft())),500,()=>!ready.value||saving.value);
registerBackupFlusher(async()=>{await autosave.flush();if(autosave.error.value)throw Error(autosave.error.value);});
onMounted(async()=>{try{const text=await props.w.readEditorDraft('npc-generator');if(text){const value=cleanNpcDraft(JSON.parse(text));selected.value=value.id;persona.value=value.persona;wish.value=value.wish;notice.value='已恢复 NPC 编辑草稿';}autosave.cancel();ready.value=true;}catch(e){problem.value=(e as Error).message;}});
async function select(value?:NpcRecord){
  if(locked.value)return;await autosave.flush();if(autosave.error.value)return;
  selected.value=value?.id||'';persona.value=value?{...value.persona}:blankPersona();wish.value='';problem.value='';notice.value=value?'正在编辑「'+value.persona.name+'」':'填写新的 NPC';await autosave.retry();
}
async function assist(){
  if(locked.value)return;problem.value='';
  if(wish.value.length>2800){problem.value='角色描述请控制在 2800 字以内，表单内容不受此限制。';return;}
  const result=await props.w.assistPersonaDraft('请创作独立 NPC（非玩家），使用下列表单字段。保留已经填写的内容，只补全空白。人物要求：'+wish.value,persona.value);
  if(result){persona.value=mergePersonaDraft(persona.value,result);notice.value='AI 已补全空白，请检查后保存到 NPC 世界书。';}
  else problem.value=props.w.problem||'本次未生成内容，原草稿已保留。';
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
  <section class="surface student-file-card"><header class="student-file-heading"><h1>NPC 生成器 <small>{{selected?'编辑角色':'新增角色'}}</small></h1></header><div class="student-file-scroll"><DismissibleNotice :message="problem||autosave.error.value" error /><DismissibleNotice :message="notice" />
    <form id="npc-generator-editor" @submit.prevent="save"><PersonaFields v-model="persona" subject="NPC" :disabled="locked" /></form>
    <details class="persona-assistant"><summary>AI 帮我写 NPC</summary><label>描述这个角色<AutoTextarea v-model="wish" rows="3" :maxlength="2800" :disabled="locked" placeholder="例如：学院图书管理员，性格安静，喜欢收集旧星图" /></label><button type="button" :disabled="locked||!wish.trim()" @click="assist">{{w.workingPersona?'正在填写…':'AI 帮我写'}}</button><button v-if="w.workingPersona" type="button" @click="w.stopPersona()">停止生成</button><p class="muted">使用人设接口补全空白字段，检查满意后保存。</p></details>
    <p class="muted">保存后自动写入本地 NPC 世界书，并绑定当前会话及新建会话。好友需要在终端发出申请，由角色决定是否接受。</p>
  </div><footer class="student-file-actions"><SaveStatus :status="autosave.status.value" :error="autosave.error.value" :saved-at="autosave.lastSaved.value" /><button v-if="autosave.error.value" type="button" @click="autosave.retry()">重试保存草稿</button><button type="submit" form="npc-generator-editor" class="primary" :disabled="locked||!persona.name.trim()">{{saving?'正在保存…':'保存到 NPC 世界书'}}</button></footer></section>
</div></template>
