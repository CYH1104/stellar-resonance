<script setup lang="ts">
import {computed,onMounted,onUnmounted,ref,watch} from 'vue';
import DialogShell from './DialogShell.vue';
import {updateEntries} from '../data/updateLog';
import {updateLogChannel,visibleUpdates} from '../domain/updateLog';
import {setUpdateLogMuted,updateLogMuted} from '../app/updateLogReminder';
const props=defineProps<{ready:boolean;channel?:string}>();
const open=ref(false),muted=ref(false),error=ref(''),history=ref(false);let started=false;
const channel=computed(()=>updateLogChannel(props.channel,location.port));
const entries=computed(()=>visibleUpdates(updateEntries,channel.value));
const latest=computed(()=>entries.value[0]);
const earlier=computed(()=>entries.value.slice(1));
function show(){muted.value=updateLogMuted();error.value='';history.value=false;open.value=true;}
function close(){open.value=false;}
function changeReminder(event:Event){const checked=(event.target as HTMLInputElement).checked;try{setUpdateLogMuted(checked);muted.value=checked;error.value='';}catch{(event.target as HTMLInputElement).checked=muted.value;error.value='提醒设置未能保存，请检查浏览器存储权限；仍可关闭窗口。';}}
watch(()=>props.ready,ready=>{if(!ready||started)return;started=true;if(!updateLogMuted())show();},{immediate:true});
onMounted(()=>window.addEventListener('academy:open-update-log',show));
onUnmounted(()=>window.removeEventListener('academy:open-update-log',show));
</script>
<template>
 <Teleport to="body"><DialogShell v-if="open" class="update-log" title="更新日志" @close="close">
  <div class="update-log-body">
   <p class="update-log-intro"><span class="update-log-channel">{{channel==='test'?'9000 · 测试版':channel==='stable'?'8807 · 稳定版':'星穹学院'}}</span><span>看看这次有哪些新变化</span></p>
   <article v-if="latest" class="update-log-latest"><p class="update-log-date"><time :datetime="latest.date">{{latest.date}}</time><span>本次更新</span></p><h3>{{latest.title}}</h3><ul><li v-for="item in latest.items" :key="item">{{item}}</li></ul></article>
   <button data-preview-nav type="button" class="update-log-history-toggle" :aria-expanded="history" aria-controls="update-log-history" @click="history=!history">{{history?'收起':'查看'}}历史更新 <span>{{earlier.length}} 条</span></button>
   <section v-if="history" id="update-log-history" aria-label="历史更新"><p class="update-log-history-note">历史记录追溯至2026年11月，按日期归纳；只展示当前版本已包含的内容。</p><article v-for="entry in earlier" :key="entry.id" class="update-log-entry"><time :datetime="entry.date">{{entry.date}}</time><h3>{{entry.title}}</h3><ul><li v-for="item in entry.items" :key="item">{{item}}</li></ul></article></section>
  </div>
  <p v-if="error" class="update-log-error" role="alert">{{error}}</p>
  <footer class="update-log-footer"><label data-preview-nav><input data-preview-nav type="checkbox" :checked="muted" @change="changeReminder">当天不再提醒</label><button data-preview-nav type="button" @click="close">我知道了</button></footer>
 </DialogShell></Teleport>
</template>
<style scoped>
.update-log{width:min(620px,calc(100vw - 28px));max-width:calc(100vw - 28px);max-height:min(780px,calc(100dvh - 28px));padding:0;border:1px solid #c9d7df;border-radius:20px;background:#f6f8fa;color:#233b4d;box-shadow:0 24px 90px #0a1d3555;overflow:hidden;font:14px/1.75 system-ui,sans-serif;}
.update-log[open]{display:flex;flex-direction:column;}
.update-log::backdrop{background:#0718278c;backdrop-filter:blur(3px);}
.update-log :deep(.dialog-heading){flex:none;margin:0;padding:18px 22px;border-bottom:1px solid #dce4ea;display:flex;justify-content:space-between;align-items:center;gap:12px;}
.update-log :deep(.dialog-heading h2){margin:0;font-size:20px;color:#233b4d;}
.update-log :deep(button){font:inherit;cursor:pointer;}
.update-log :deep(.dialog-heading button){color:#4b6376;background:transparent;border:0;padding:6px 10px;}
.update-log-body{overflow-y:auto;overscroll-behavior:contain;min-height:0;padding:20px 22px;}
.update-log-intro{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin:0 0 18px;color:#5c7284;font-size:12px;}
.update-log-channel{color:#28676b;background:#e1eeec;padding:3px 10px;border-radius:30px;font-weight:650;}
.update-log-latest{padding:18px;background:white;border:1px solid #dae5eb;border-radius:14px;}
.update-log-date{display:flex;align-items:center;gap:12px;margin:0;color:#62788b;font-size:12px;}
.update-log-date span{color:#2c716d;font-weight:600;}
.update-log h3{font-size:16px;margin:8px 0 10px;color:#1f3c50;line-height:1.5;}
.update-log ul{margin:0;padding-left:20px;}
.update-log li+li{margin-top:7px;}
.update-log-history-toggle{width:100%;display:flex;justify-content:space-between;align-items:center;margin-top:18px;padding:12px 2px;color:#2d536d;background:transparent;border:0;border-bottom:1px solid #d6e1e8;}
.update-log-history-toggle span,.update-log-entry time,.update-log-history-note{color:#697d8b;font-size:12px;}
.update-log-entry{padding:18px 2px;border-bottom:1px solid #e0e7ec;}
.update-log-entry:last-child{border-bottom:0;}
.update-log-footer{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 22px max(14px,env(safe-area-inset-bottom));border-top:1px solid #dce4ea;background:#eef3f6;}
.update-log-footer label{display:flex;flex-direction:row;align-items:center;gap:8px;margin:0;white-space:nowrap;color:#526879;font-size:13px;cursor:pointer;}
.update-log-footer input{flex:0 0 16px;width:16px;height:16px;margin:0;padding:0;accent-color:#327d77;}
.update-log-footer button{background:#245267;color:white;border:0;border-radius:9px;padding:8px 18px;white-space:nowrap;}
.update-log-error{margin:0;padding:8px 22px;color:#9c3e31;font-size:12px;}
.update-log :deep(button:focus-visible),.update-log input:focus-visible{outline:2px solid #35887e;outline-offset:3px;}
@media(max-width:480px){.update-log :deep(.dialog-heading){padding:15px 16px;}.update-log-body{padding:16px;}.update-log-latest{padding:14px;}.update-log-footer{padding-left:16px;padding-right:16px;}.update-log-footer button{padding:8px 12px;}}
</style>
