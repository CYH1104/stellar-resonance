<script setup lang="ts">
import {computed} from 'vue';
import TerminalStickerImage from './TerminalStickerImage.vue';
import TheaterContent from './TheaterContent.vue';
import {displayText} from '../domain/storyMarkup';
import {forumLayout} from '../domain/inlineStickers';
import {availableStickers} from '../domain/terminalChat';
import type {TerminalSticker} from '../domain/terminalChat';
const props=defineProps<{text:string;sticker?:TerminalSticker;comment?:boolean;stickers?:TerminalSticker[]}>();
const media=computed(()=>forumLayout(props.text,props.sticker,props.sticker?availableStickers(props.stickers):[]));
</script>
<template>
 <div class="forum-media">
  <template v-if="media.caption.trim()">
   <span v-if="comment">{{displayText(media.caption)}}</span>
   <TheaterContent v-else :slot="1" :text="media.caption"/>
  </template>
  <div v-if="media.stickers.length" class="forum-sent-stickers">
   <TerminalStickerImage v-for="(item,i) in media.stickers" :key="i" :sticker="item"/>
  </div>
 </div>
</template>
<style scoped>
.forum-media{min-width:0;white-space:pre-wrap;overflow-wrap:anywhere}
.forum-sent-stickers{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start;max-width:100%;margin:8px 0}
.forum-sent-stickers:first-child{margin-top:0}
.forum-sent-stickers :deep(img){display:block;width:clamp(72px,28%,112px);height:auto;aspect-ratio:1;max-width:100%;object-fit:contain;border-radius:6px}
.forum-sent-stickers :deep(img:only-child){width:144px}
</style>
