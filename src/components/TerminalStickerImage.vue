<script setup lang="ts">
import {ref,watch} from 'vue';
import type {TerminalSticker} from '../domain/terminalChat';
const props=defineProps<{sticker:TerminalSticker}>();const failed=ref(false);watch(()=>props.sticker.url,()=>failed.value=false);
</script>
<template><img v-if="!failed" class="terminal-sticker" :src="sticker.url" :alt="sticker.name" :title="sticker.name" loading="lazy" decoding="async" referrerpolicy="no-referrer" @error="failed=true"><span v-else class="sticker-fallback">[{{sticker.name}} · 图片暂不可用]</span></template>
<style scoped>.terminal-sticker{display:block;width:144px;max-width:100%;height:144px;object-fit:contain}.sticker-fallback{display:block;max-width:160px;font-size:12px;overflow-wrap:anywhere}</style>
