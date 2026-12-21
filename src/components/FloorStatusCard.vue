<script setup lang="ts">
import {computed,ref,watch} from 'vue';
import type {HtmlRenderContext} from '../domain/htmlRendering';
import {customStatusPanels,type CustomStatusConfig} from '../domain/customStatus';
import CustomStatusSection from './CustomStatusSection.vue';
const props=defineProps<{config?:CustomStatusConfig;context?:HtmlRenderContext;previousContext?:HtmlRenderContext;latest:boolean}>();
const opened=ref(false);
const panels=computed(()=>props.config?.appendAllToStory?[]:customStatusPanels(props.config).filter(panel=>panel.config.enabled&&panel.config.showFloors&&!panel.config.appendToStory));
watch(()=>props.latest,value=>{if(value)opened.value=false;});
function toggle(event:Event){opened.value=(event.target as HTMLDetailsElement).open&&!props.latest;}
</script>
<template><details v-if="panels.length" class="floor-status-card" :open="latest||opened" @toggle="toggle"><summary>本轮状态面板（{{panels.length}}）</summary><template v-if="latest||opened"><CustomStatusSection v-for="panel in panels" :key="panel.id" :title="panel.name" :config="panel.config" :context="context" :previous-context="previousContext" /></template></details></template>
<style scoped>.floor-status-card{margin:10px 0;padding:8px 10px;border:1px solid var(--line,#b8b1a6);border-radius:10px}.floor-status-card>summary{cursor:pointer;font-weight:600}</style>
