<script setup lang="ts">
import {computed} from 'vue';
import type {Session,WorldState} from '../domain/contracts';
import type {HtmlRenderContext} from '../domain/htmlRendering';
import {actorCardVisible} from '../domain/actorCardVisibility';
import {customStatusPanels,type CustomStatusConfig} from '../domain/customStatus';
import ActorCard from './ActorCard.vue';
import CustomStatusSection from './CustomStatusSection.vue';
const props=defineProps<{session:Session;state:WorldState;config?:CustomStatusConfig;context?:HtmlRenderContext;previousContext?:HtmlRenderContext}>();
const actors=computed(()=>props.state.characters.filter(actor=>actor.present&&actorCardVisible(props.session,actor.id)));
const panels=computed(()=>customStatusPanels(props.config).filter(panel=>panel.config.enabled&&(props.config?.appendAllToStory||panel.config.appendToStory)));
</script>
<template><section v-if="config?.appendAllToStory||panels.length" class="story-status-tail" aria-label="本轮状态栏"><p class="eyebrow">本轮状态栏</p><template v-if="config?.appendAllToStory"><details class="tail-actor"><summary>玩家 · {{state.player.name}}</summary><ActorCard :actor="state.player" :characters="state.characters" player /></details><details v-for="actor in actors" :key="actor.id" class="tail-actor"><summary>{{actor.name}}</summary><ActorCard :actor="actor" /></details></template><CustomStatusSection v-for="panel in panels" :key="panel.id" :title="panel.name" :config="panel.config" :context="context" :previous-context="previousContext" /></section></template>
<style scoped>.story-status-tail{display:grid;gap:8px;margin:12px 0;padding:12px;border:1px solid var(--line,#b8b1a6);border-radius:12px}.tail-actor{border:1px solid var(--line,#b8b1a6);border-radius:9px;padding:8px}.tail-actor>summary{cursor:pointer;font-weight:650}.story-status-tail :deep(.actor-card){margin-top:8px}</style>
