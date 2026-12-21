<script setup lang="ts">
import {ref,watch} from 'vue';
import type {HtmlRenderContext} from '../domain/htmlRendering';
import type {CustomStatusConfig} from '../domain/customStatus';
import CustomStatusSection from './CustomStatusSection.vue';
const props=defineProps<{config?:CustomStatusConfig;context?:HtmlRenderContext;previousContext?:HtmlRenderContext;latest:boolean}>();
const opened=ref(false);
watch(()=>props.latest,value=>{if(value)opened.value=false;});
function toggle(event:Event){opened.value=(event.target as HTMLDetailsElement).open&&!props.latest;}
</script>
<template><details v-if="config?.enabled&&config.showFloors" class="floor-status-card" :open="latest||opened" @toggle="toggle"><summary>本轮自定义状态</summary><CustomStatusSection v-if="latest||opened" :config="config" :context="context" :previous-context="previousContext" /></details></template>
<style scoped>.floor-status-card{margin:10px 0;padding:8px 10px;border:1px solid var(--line,#b8b1a6);border-radius:10px}.floor-status-card>summary{cursor:pointer;font-weight:600}</style>
