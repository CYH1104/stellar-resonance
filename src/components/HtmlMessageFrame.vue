<script setup lang="ts">
import {computed,onMounted,onBeforeUnmount,ref,shallowRef,watch} from 'vue';
import {registerShareFrame} from '../app/shareText';
import {htmlRenderDocument,readHtmlTheme,type HtmlRenderContext,type HtmlRenderTheme} from '../domain/htmlRendering';
const props=defineProps<{content:string;context?:HtmlRenderContext;highlighted?:boolean}>();
const container=ref<HTMLDivElement>(),ready=ref(typeof window==='undefined'),frame=ref<HTMLIFrameElement>(),height=ref(180),errors=ref<string[]>([]),raw=ref(false);
const channel='academy-html-'+crypto.randomUUID();
const theme=ref<HtmlRenderTheme>({color:'#20242a',background:'#fffaf3',scheme:'light'});let observer:MutationObserver|undefined,layoutObserver:ResizeObserver|undefined;
const initialContext=shallowRef<HtmlRenderContext>(JSON.parse(JSON.stringify(props.context||{})));
const document=computed(()=>htmlRenderDocument(props.content,channel,initialContext.value,props.highlighted,typeof location==='undefined'?'':location.origin,theme.value));
let unregister:(()=>void)|undefined;
const pending=new Map<string,{resolve:(text:string)=>void;reject:(reason:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
function cancelShares(){for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('内容已经变化，请重新点击分享。'));}pending.clear();}
function shareText():Promise<string>{return new Promise((resolve,reject)=>{
 if(!frame.value?.contentWindow){reject(Error('美化内容尚未就绪，请稍后重试。'));return;}
 const requestId=Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-'),timer=setTimeout(()=>{pending.delete(requestId);reject(Error('读取美化内容超时，请稍后重试。'));},5000);
 pending.set(requestId,{resolve,reject,timer});frame.value.contentWindow.postMessage({channel,kind:'share-text',requestId},'*');
});}
function syncContext(){frame.value?.contentWindow?.postMessage({channel,kind:'context',context:JSON.parse(JSON.stringify(props.context||{}))},'*');}
function updateTheme(){if(!container.value)return;const next=readHtmlTheme(container.value);if(JSON.stringify(next)!==JSON.stringify(theme.value))theme.value=next;}
function message(event:MessageEvent){
 if(event.source!==frame.value?.contentWindow||event.data?.channel!==channel)return;
 if(event.data.kind==='share-text'){
  const p=pending.get(event.data.requestId);if(!p)return;pending.delete(event.data.requestId);clearTimeout(p.timer);
  if(typeof event.data.text==='string')p.resolve(event.data.text);else p.reject(Error('无法读取这段美化内容，请稍后重试。'));return;
 }
 if(event.data.kind==='height'&&typeof event.data.height==='number'&&Number.isFinite(event.data.height))height.value=Math.max(40,Math.min(20000,Math.ceil(event.data.height)));
 if(event.data.kind==='error'&&typeof event.data.message==='string'&&errors.value.length<8&&!errors.value.includes(event.data.message))errors.value.push(event.data.message.slice(0,300));
}
watch(document,cancelShares,{flush:'sync'});
watch(()=>props.content,()=>{errors.value=[];raw.value=false;initialContext.value=JSON.parse(JSON.stringify(props.context||{}));});
watch(()=>props.context,syncContext,{deep:true});
watch(frame,element=>{unregister?.();unregister=element?registerShareFrame(element,shareText):undefined;},{flush:'post'});
function refreshLayout(){syncContext();updateTheme();}
// Resolve the theme before creating the iframe: replacing its initial srcdoc during
// mount can leave Chromium with a zero-sized document until the pane is reopened.
onMounted(()=>{window.addEventListener('message',message);updateTheme();ready.value=true;layoutObserver=new ResizeObserver(refreshLayout);if(container.value)layoutObserver.observe(container.value);observer=new MutationObserver(updateTheme);for(let node:HTMLElement|null=container.value||null;node;node=node.parentElement)observer.observe(node,{attributes:true,attributeFilter:['style','class','data-theme']});});onBeforeUnmount(()=>{unregister?.();cancelShares();window.removeEventListener('message',message);observer?.disconnect();layoutObserver?.disconnect();});
</script>
<template><div ref="container" class="html-message-renderer"><iframe v-if="ready" ref="frame" class="regex-html-frame interactive-html-frame" sandbox="allow-scripts" :srcdoc="document" :style="{height:height+'px'}" title="HTML 美化内容" referrerpolicy="no-referrer" @load="refreshLayout" /><details v-if="errors.length" class="rail-note"><summary>美化脚本提示（{{errors.length}}）</summary><p v-for="error in errors" :key="error">{{error}}</p></details><button class="html-source-toggle" type="button" @click="raw=!raw">{{raw?'收起原文':'查看原文'}}</button><pre v-if="raw" class="html-source-text">{{content}}</pre></div></template>
