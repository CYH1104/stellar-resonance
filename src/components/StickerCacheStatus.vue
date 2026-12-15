<script setup lang="ts">
import {onBeforeUnmount,ref,watch} from 'vue';
import {isPreview} from '../app/previewMode';
import {stickerCache} from '../storage/stickerCache';
import type {TerminalSticker} from '../domain/terminalChat';
const props=defineProps<{stickers:TerminalSticker[]}>();
const done=ref(0),saved=ref(0),total=ref(0),checking=ref(false);let generation=0;
watch(()=>props.stickers.map(s=>s.url),async urls=>{const current=++generation;done.value=saved.value=0;checking.value=true;const unique=[...new Set(urls)];total.value=isPreview()?0:unique.length;
 if(!total.value)return;
 await Promise.all(unique.map(async url=>{await stickerCache.warm(url);if(generation===current)done.value++;}));
 const present=await Promise.all(unique.map(url=>stickerCache.contains(url)));
 if(generation===current){saved.value=present.filter(Boolean).length;checking.value=false;}
},{immediate:true});
onBeforeUnmount(()=>generation++);
</script>
<template><small v-if="total" class="sticker-cache-status" role="status">{{checking?`正在缓存表情 ${done} / ${total}`:saved===total?'表情已缓存，后续从本地读取':`已缓存 ${saved} / ${total}，其余按需加载`}}</small></template>
<style scoped>.sticker-cache-status{display:block;padding:4px 10px;font-size:10px;line-height:1.5;opacity:.7;flex-shrink:0}</style>
