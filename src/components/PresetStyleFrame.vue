<script setup lang="ts">
import {computed,onBeforeUnmount,ref} from 'vue';
const props=defineProps<{html:string}>();
const frame=ref<HTMLIFrameElement>();
const height=ref(200);
const page=computed(()=>`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'"><style>body{display:flow-root;margin:0;overflow-wrap:anywhere}</style>`+props.html);
let observer:ResizeObserver|undefined;
function measure(){
 observer?.disconnect();
 const body=frame.value?.contentDocument?.body;
 if(!body||!frame.value)return;
 const update=()=>{height.value=Math.min(4096,Math.max(1,Math.ceil(body.getBoundingClientRect().height)));};
 body.style.color=getComputedStyle(frame.value).color;
 observer=new ResizeObserver(update);observer.observe(body);update();
}
onBeforeUnmount(()=>observer?.disconnect());
</script>
<template><iframe ref="frame" class="preset-style-frame" title="预设样式" sandbox="allow-same-origin" referrerpolicy="no-referrer" :srcdoc="page" :style="{height:height+'px'}" @load="measure" /></template>
<style scoped>.preset-style-frame{display:block;border:0;width:100%;color:inherit}</style>
