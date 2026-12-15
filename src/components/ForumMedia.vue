<script setup lang="ts">
import {computed} from 'vue';
import TerminalStickerImage from './TerminalStickerImage.vue';
import TheaterContent from './TheaterContent.vue';
import {displayText} from '../domain/storyMarkup';
import type {TerminalSticker} from '../domain/terminalChat';
const props=defineProps<{text:string;sticker?:TerminalSticker;comment?:boolean}>();
const caption=computed(()=>props.sticker&&props.text==='[表情包：'+props.sticker.name+']'?'':props.text);
</script>
<template><div class="forum-media"><template v-if="caption"><span v-if="comment">{{displayText(caption)}}</span><TheaterContent v-else :slot="1" :text="caption" /></template><TerminalStickerImage v-if="sticker" :sticker="sticker"/></div></template>
<style scoped>.forum-media{white-space:pre-wrap;overflow-wrap:anywhere}.forum-media img{display:block;max-width:min(160px,100%);max-height:180px;object-fit:contain;margin:8px 0;border-radius:8px}</style>
