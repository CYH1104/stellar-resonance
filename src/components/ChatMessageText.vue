<script setup lang="ts">
import {computed} from 'vue';
import type {TerminalSticker} from '../domain/terminalChat';
import {stickerParts} from '../domain/inlineStickers';
import {terminalMentionParts} from '../app/terminalChatPresentation';
import TerminalStickerImage from './TerminalStickerImage.vue';

const props=defineProps<{text:string;sticker?:TerminalSticker;library:TerminalSticker[];names:string[];privateChat:boolean}>();
defineEmits<{preview:[sticker:TerminalSticker]}>();
const pieces=computed(()=>stickerParts(props.text,props.sticker,props.library).map((piece,i,parts)=>{
 if(typeof piece!=='string')return piece;
 // A block image supplies its own line break on either side.
 if(props.privateChat){
  if(i>0)piece=piece.replace(/^\r?\n/,'');
  if(i<parts.length-1)piece=piece.replace(/\r?\n$/,'');
 }
 return terminalMentionParts(piece,props.names);
}));
</script>
<template>
 <p :class="{'private-text':privateChat}"><template v-for="(piece,j) in pieces" :key="j"><template v-if="Array.isArray(piece)"><span v-for="(part,i) in piece" :key="i" :class="{'pt-mention':part.mention}">{{part.text}}</span></template><span v-else class="pt-inline-sticker" :data-piece="j" @click="$emit('preview',piece)"><TerminalStickerImage :sticker="piece"/></span></template></p>
</template>
<style scoped>
p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}
.pt-inline-sticker{display:inline-block;vertical-align:middle;line-height:0;max-width:100%;cursor:pointer;margin:2px 3px}
.private-text .pt-inline-sticker{display:block;width:fit-content;margin:5px 0}
.private-text .pt-inline-sticker:first-child{margin-top:0}
.private-text .pt-inline-sticker:last-child{margin-bottom:0}
.pt-inline-sticker :deep(img){display:block;width:68px;height:68px;max-width:100%;object-fit:contain;border-radius:4px}
.pt-inline-sticker :deep(.sticker-fallback){line-height:1.5}
</style>
