<script setup lang="ts">
import { computed,ref } from 'vue';
import type { ViewModel } from '../app/useWorkspace';
import { encounteredCharacters } from '../domain/story';
import ResizablePanel from './ResizablePanel.vue';
import ActorCard from './ActorCard.vue';
import {actorCardVisible,setActorCardHidden} from '../domain/actorCardVisibility';
import CustomStatusManager from './CustomStatusManager.vue';
import CustomStatusSection from './CustomStatusSection.vue';
import {cleanCustomStatusConfig,customStatusPanels,type CustomStatusConfig} from '../domain/customStatus';
import {dataFromState} from '../domain/mvu';
import {sessionConfigurationPatch} from '../domain/sessionSettings';
const props = defineProps<{w:ViewModel}>();
const opened=ref<string|null>(null);
const editingCustom=ref(false);
const present = computed(() => props.w.state?.characters.filter(actor => actor.present && actorCardVisible(props.w.active,actor.id)) || []);
function hide(id:string){if(!props.w.active)return;setActorCardHidden(props.w.active,id,true);void props.w.save();}
const met=computed(()=>props.w.active?encounteredCharacters(props.w.active):[]);
const statusContext=computed(()=>props.w.state?{variables:dataFromState(props.w.state),messageId:props.w.active?.turns.length||0,user:props.w.active?.persona.name||'',char:'星穹学院'}:{});
async function saveCustom(config:CustomStatusConfig){const session=props.w.active;if(!session)return;const before=session.customStatusConfig?JSON.parse(JSON.stringify(session.customStatusConfig)):undefined;const change={id:session.id,ids:session.worldbookIds||[],before:session.worldbookIds||[],customStatusConfig:cleanCustomStatusConfig(config),beforeCustomStatusConfig:before};Object.assign(session,sessionConfigurationPatch(session,change,props.w.preferences));editingCustom.value=false;await props.w.save();}
</script>
<template>
  <section v-if="w.state" class="status-panel" aria-label="人物状态">
    <header class="rail-heading"><p class="eyebrow">MVU / 人物状态</p><button type="button" @click="editingCustom=true">管理状态面板</button></header>
    <p v-if="w.active?.customStatusConfig?.appendAllToStory" class="rail-note">全部状态栏按每轮状态显示在正文末尾。</p>
    <CustomStatusSection v-for="panel in customStatusPanels(w.active?.customStatusConfig).filter(row=>!w.active?.customStatusConfig?.appendAllToStory&&row.config.enabled&&row.config.showSidebar&&!row.config.appendToStory)" :key="panel.id" :title="panel.name" :session="w.active" :config="panel.config" :context="statusContext" editable :save="w.save" />
    <CustomStatusManager v-if="editingCustom" :config="w.active?.customStatusConfig" :assist="w.assistCustomStatus" @close="editingCustom=false" @save="saveCustom" />
    <details v-if="!w.active?.customStatusConfig?.appendAllToStory" class="actor-collapse player-collapse" open><summary class="theater-collapse-toggle"><span>玩家 · {{w.state.player.name}}</span><span class="collapse-sign" aria-hidden="true"></span></summary><ResizablePanel :preferences="w.preferences" panel-key="player" label="玩家状态卡" :default-height="380"><ActorCard :actor="w.state.player" :characters="met" player /></ResizablePanel></details>
    <template v-if="!w.active?.customStatusConfig?.appendAllToStory"><div class="present-heading"><p class="eyebrow">在场角色</p></div>
    <details v-for="actor in present" :key="actor.id" class="actor-collapse" :open="opened===actor.id" @toggle="event=>{if((event.target as HTMLDetailsElement).open)opened=actor.id;else if(opened===actor.id)opened=null}"><summary class="theater-collapse-toggle"><span>{{actor.name}}</span><span aria-hidden="true">{{opened===actor.id?'−':'+'}}</span></summary><button type="button" @click="hide(actor.id)">隐藏此角色卡片</button><ResizablePanel :preferences="w.preferences" :panel-key="'char-'+actor.id" :label="actor.name+'状态卡'" :default-height="350"><ActorCard :actor="actor" /></ResizablePanel></details>
    <p v-if="!present.length" class="empty">暂无可见的在场角色，可通过顶栏17恢复隐藏卡片。</p></template>
  </section>
</template>
