<script setup lang="ts">
import {shortcutName,setShortcutLabel,removeShortcut} from '../domain/textShortcuts';
import SaveStatus from './SaveStatus.vue';
import {useAutoSave} from '../app/useAutoSave';
import SpiritPersonaFields from './SpiritPersonaFields.vue';
import {reactive,ref,watch,computed,onScopeDispose} from 'vue';
import {copy} from '../domain/story';
import {configurationEditors} from '../app/configurationEditors';
import {registerBackupFlusher} from '../app/backupFlushers';
import type {ViewModel} from '../app/useWorkspace';
import {blankPersona} from '../domain/persona';
import TheaterSettings from './TheaterSettings.vue';
const props=defineProps<{w:ViewModel}>();const shortcut=ref(''),shortcutLabel=ref('');
const persona=reactive(blankPersona());
let loadId=0;const original=ref('');
watch(()=>props.w.active?.id,async()=>{const n=++loadId,sid=props.w.active?.id;Object.assign(persona,blankPersona(),props.w.active?.persona||{});original.value=JSON.stringify(persona);if(!sid)return;const start=JSON.stringify(persona);try{const saved=await props.w.readEditorDraft('session-persona:'+sid);if(n===loadId&&JSON.stringify(persona)===start&&saved)Object.assign(persona,JSON.parse(saved));}catch(e){props.w.problem=e instanceof Error?e.message:'人设草稿读取失败';}},{immediate:true});
const personaDirty=computed(()=>JSON.stringify(persona)!==original.value);
async function savePersona(){if(!personaDirty.value)return;await props.w.savePersona(copy(persona));original.value=JSON.stringify(persona);await props.w.saveEditorDraft('session-persona:'+props.w.active!.id,null);}
async function discardPersona(){autoSave.cancel();Object.assign(persona,blankPersona(),props.w.active?.persona||{});original.value=JSON.stringify(persona);if(props.w.active)await props.w.saveEditorDraft('session-persona:'+props.w.active.id,null);autoSave.cancel();}
const unregister=configurationEditors()?.('session-persona',{dirty:()=>personaDirty.value,save:savePersona,discard:discardPersona});if(unregister)onScopeDispose(unregister);
function addShortcut(){
 if(props.w.busy||!shortcut.value.trim())return;
 const p=props.w.preferences;
 p.shortcuts.push(shortcut.value);
 setShortcutLabel(p,p.shortcuts.length-1,shortcutLabel.value.trim());
 shortcut.value=shortcutLabel.value='';
}
const autoSave=useAutoSave(()=>persona,async()=>{if(!props.w.active||!personaDirty.value)return true;await props.w.saveEditorDraft('session-persona:'+props.w.active.id,JSON.stringify(persona));return true;},undefined,()=>props.w.loading||props.w.backupWorking);
registerBackupFlusher(async()=>{await autoSave.flush();if(autoSave.error.value)throw Error(autoSave.error.value);});
</script>
<template><section class="surface game-settings-view">
  <header class="panel-heading"><div><p class="eyebrow">SETTINGS / 设置</p><h1>设置</h1></div></header>
  <nav class="actions" aria-label="设置分类"><button :class="{selected:w.settingsTab==='persona'}" @click="w.settingsTab='persona'">人物设置</button><button :class="{selected:w.settingsTab==='theaters'}" @click="w.settingsTab='theaters'">小剧场设置</button><button :class="{selected:w.settingsTab==='shortcuts'}" @click="w.settingsTab='shortcuts'">快捷操作</button></nav>
  <template v-if="w.settingsTab==='persona'">
  <section v-if="w.active" class="subsection"><h2>玩家人设</h2>
    <form @submit.prevent="savePersona">
      <div class="field-grid"><label>姓名<input v-model="persona.name" required maxlength="80" /></label><label>外貌<input v-model="persona.appearance" maxlength="500" /></label></div>
      <div class="field-grid"><label>第一性别<input v-model="persona.primaryGender" maxlength="100" /></label><label>精神力等级<input v-model="persona.mentalPowerLevel" maxlength="100" /></label><label>第二性别<input v-model="persona.secondaryGender" maxlength="100" /></label></div>
      <label>身份（院系/职业）<textarea v-model="persona.identity" maxlength="200" rows="2" placeholder="院系／组织与年级／职位，每个身份写一行" /></label>
      <label>性格<textarea v-model="persona.personality" rows="2" maxlength="1500" /></label>
      <label>背景<textarea v-model="persona.background" rows="3" maxlength="3000" /></label>
      <label>异能<textarea v-model="persona.ability" rows="2" maxlength="2000" /></label>
      <label>精神体<textarea v-model="persona.spiritAnimal" rows="2" maxlength="1500" /></label>
      <SpiritPersonaFields :persona="persona" />
      <label>同人文配对偏好<select v-model="persona.pairingPreference"><option value="">按明确人设判断／暂未指定</option><option value="BL-攻">BL · user 为攻</option><option value="BL-受">BL · user 为受</option><option value="BG">BG</option><option value="GB">GB</option></select></label>
      <label v-if="persona.rawText">原文人设<textarea v-model="persona.rawText" rows="8" maxlength="60000" /></label>
      <label>其他<textarea v-model="persona.other" rows="3" maxlength="3000" /></label>
      <SaveStatus :status="autoSave.status.value" :error="autoSave.error.value" :saved-at="autoSave.lastSaved.value" /><span>草稿仅保存在本机，点击保存人设后生效。</span><button type="submit" :disabled="w.busy">保存人设</button><button type="button" @click="discardPersona">取消修改</button>
    </form>
  </section>

    <p v-if="!w.active" class="empty">请先新建或打开一份存档，再修改该存档的玩家人设。</p>
  </template>
  <TheaterSettings v-else-if="w.settingsTab==='theaters'" :w="w" embedded />
  <template v-else>
  <section class="subsection shortcut-editor">
    <h2>文本快捷按钮</h2>
    <p class="rail-note">按钮显示在剧情输入框上方。备注留空时显示正文摘要，点击只填入原文。</p>
    <div v-for="(s,i) in w.preferences.shortcuts" :key="i" class="shortcut-row">
      <label>按钮显示文本<input :value="w.preferences.shortcutLabels?.[i]||''" :placeholder="shortcutName(w.preferences,i)" :disabled="w.busy" @input="setShortcutLabel(w.preferences,i,($event.target as HTMLInputElement).value)" /></label>
      <button type="button" :disabled="w.busy" :aria-label="`删除快捷按钮 ${i+1}`" @click="removeShortcut(w.preferences,i)">删除</button>
      <label>填入文本<textarea v-model="w.preferences.shortcuts[i]" rows="3" :disabled="w.busy" /></label>
    </div>
    <form class="shortcut-row" @submit.prevent="addShortcut">
      <label>按钮显示文本<input v-model="shortcutLabel" placeholder="例如：课后小剧场" :disabled="w.busy" /></label>
      <button type="submit" :disabled="w.busy||!shortcut.trim()">添加快捷按钮</button>
      <label>填入文本<textarea v-model="shortcut" rows="3" placeholder="点击按钮时填入的完整内容" :disabled="w.busy" /></label>
    </form>
  </section>

    <span role="status">快捷操作修改后，点击上方保存设置</span>
  </template>
</section></template>

<style scoped>
.shortcut-editor .shortcut-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:6px 10px;padding:8px 0}
.shortcut-row+.shortcut-row{border-top:1px solid var(--color-border)}
.shortcut-row label{display:grid;min-width:0;gap:4px;margin:0}
.shortcut-row label:last-child{grid-column:1/-1}
.shortcut-row :is(input,textarea){box-sizing:border-box;width:100%;min-width:0}
.shortcut-row textarea{min-height:4em;resize:vertical}
</style>
