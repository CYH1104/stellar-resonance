<script setup lang="ts">
import {computed,onMounted,onBeforeUnmount,ref} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {PersonaLibrary,personaArchiveEntries,samePersona,type PersonaFile} from '../storage/personaLibrary';
import {blankPersona} from '../domain/persona';
import SaveList from './SaveList.vue';
import SaveStatus from './SaveStatus.vue';
const props=defineProps<{w:ViewModel;mode:'new'|'continue';firstSetup?:boolean}>();
defineEmits<{personas:[]}>();
const files=ref<PersonaFile[]>([]),chosen=ref('');
const choices=computed(()=>personaArchiveEntries(files.value,props.w.sessions));
onMounted(async()=>{try{files.value=await new PersonaLibrary().list();const match=choices.value.find(f=>samePersona(f.persona,props.w.newGameDraft.persona));if(match)chosen.value=match.id;}catch{props.w.problem='读取人设失败，请重试';}});
onBeforeUnmount(()=>props.w.stopOpening());
function choose(){props.w.stopOpening();const file=choices.value.find(f=>f.id===chosen.value);Object.assign(props.w.newGameDraft.persona,blankPersona(),file?.persona||{});}
async function create(){
 if(!chosen.value||props.w.creatingGame)return;
 const file=choices.value.find(f=>f.id===chosen.value);if(!file)return;
 const session=await props.w.create(props.w.newGameDraft.title,props.w.newGameDraft.persona,props.w.newGameDraft.opening);
 if(!session||file.id.startsWith('session/'))return;
 try{await new PersonaLibrary().linkSession(file.id,session);}catch(e){props.w.problem='新存档已保存，人设快照保留；关联未完成：'+(e as Error).message;}
}
</script>
<template>
<section v-if="mode==='continue'" class="surface journey-setup"><p class="eyebrow">ARCHIVES / 过往存档</p><h1>过往存档</h1><SaveList :w="w" /><p v-if="w.storageLoadError" role="alert">存档暂时无法读取，已停止覆盖保存。{{w.storageLoadError}}。请保留浏览器数据，更新页面后重试。</p><p v-else-if="!w.sessions.length" class="muted">还没有存档，可以新建或导入。</p><button @click="w.panel='saves'">备份与导入</button></section>
<section v-else class="surface journey-setup student-file-card new-journey-card">
<header class="student-file-heading"><h1>NEW JOURNEY <small>新建存档</small></h1></header>
<div class="student-file-scroll"><p class="muted">{{firstSetup?'为第一次会话设置存档名称，保存后进入聊天。':'选择 user 人设，建立独立的新存档。'}}</p>
<form id="new-persona-form" @submit.prevent="create">
<label>存档名称<input v-model="w.newGameDraft.title" maxlength="80" required :disabled="w.creatingGame" /></label>
<label>选择并绑定 user 人设<select v-model="chosen" required :disabled="w.creatingGame" @change="choose"><option value="">请选择人设</option><option v-for="f in choices" :key="f.id" :value="f.id">{{f.name}}</option></select></label>
<div class="actions"><button type="button" :disabled="w.creatingGame" @click="$emit('personas')">新增 / 编辑 user 人设 →</button></div>
<p class="muted">人设可提前独立保存；建立存档时使用所选人设及头像。已有存档继续保留各自的人设和剧情。</p>
<div v-if="chosen" class="new-persona-preview"><h2>{{w.newGameDraft.persona.name}}</h2><p>{{[w.newGameDraft.persona.primaryGender,w.newGameDraft.persona.secondaryGender,w.newGameDraft.persona.identity].filter(Boolean).join(' · ')}}</p></div>
<label>开场白（可手写或 AI 生成）<textarea v-model="w.newGameDraft.opening" rows="4" maxlength="6000" :disabled="w.creatingGame" placeholder="留空使用学院迎新开场。" /></label>
<div class="opening-assistant">
<label>开场白生成接口（副 API）<select :value="w.openingProfile?.id||''" :disabled="w.workingOpening||w.creatingGame" @change="w.openingProfileId=($event.target as HTMLSelectElement).value"><option v-if="!w.openingProfile" value="" disabled>{{w.openingProfiles.length?'请选择可用的副 API':'请先在 API 设置添加副 API'}}</option><option v-for="profile in w.openingProfiles" :key="profile.id" :value="profile.id">{{profile.name}}</option></select></label>
<label>本次生成要求（可选）<textarea v-model="w.openingRequirements" rows="2" :disabled="w.creatingGame" placeholder="例如：从夜间值班开始，先遇到熟识的同事；不要使用入学开场。" /></label>
<div class="actions"><button type="button" :disabled="!chosen||w.loading||w.creatingGame||w.workingOpening||w.workingPersona||w.backupWorking" @click="w.assistOpening()">{{w.workingOpening?'正在生成开场白…':w.newGameDraft.opening.trim()?'AI 重新生成开场白':'AI 生成开场白'}}</button><button v-if="w.workingOpening" type="button" @click="w.stopOpening()">停止生成</button></div>
<p class="muted">使用上方所选副 API，结合本次要求，参考所选完整 user 人设、内置世界观、内置世界书和新存档默认绑定的世界书，按身份安排开局。重新生成成功后会替换当前开场白。</p>
<p v-if="w.openingNotice" role="status">{{w.openingNotice}}</p><p v-if="w.openingError" role="alert">{{w.openingError}}</p>
</div>
</form></div>
<footer class="student-file-actions"><SaveStatus :status="w.newGameAutoSave.status" :error="w.newGameAutoSave.error" :saved-at="w.newGameAutoSave.lastSaved" /><button v-if="w.newGameAutoSave.error" type="button" @click="w.newGameAutoSave.retry()">重试保存草稿</button><button class="primary" form="new-persona-form" type="submit" :disabled="w.loading||w.creatingGame||w.workingOpening||!chosen||!w.newGameDraft.title.trim()">{{w.creatingGame?'正在建立新存档…':'建立新存档 →'}}</button></footer>
</section></template>
