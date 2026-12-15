<script setup lang="ts">
import {ref,watch} from 'vue';
import {stickerCache} from '../storage/stickerCache';
import type {TerminalSticker} from '../domain/terminalChat';
const props=defineProps<{sticker:TerminalSticker}>();const failed=ref(false),source=ref('');let releaseCurrent:(()=>void)|undefined;
watch(()=>props.sticker.url,async(url,_,onCleanup)=>{failed.value=false;source.value='';let disposed=false,release:(()=>void)|undefined;
 onCleanup(()=>{disposed=true;release?.();});
 const cached=await stickerCache.acquire(url);if(disposed){cached?.release();return;}release=releaseCurrent=cached?.release;source.value=cached?.url||url;
},{immediate:true});
function imageError(){if(!source.value)return;if(source.value.startsWith('blob:')){void stickerCache.invalidate(props.sticker.url);releaseCurrent?.();source.value=props.sticker.url;}else failed.value=true;}
</script>
<template><img v-if="!failed" class="terminal-sticker" :src="source||undefined" :alt="sticker.name" :title="sticker.name" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="imageError"><span v-else class="sticker-fallback">[{{sticker.name}} · 图片暂不可用]</span></template>
<style scoped>.terminal-sticker{display:block;width:144px;max-width:100%;height:144px;object-fit:contain}.sticker-fallback{display:block;max-width:160px;font-size:12px;overflow-wrap:anywhere}</style>
