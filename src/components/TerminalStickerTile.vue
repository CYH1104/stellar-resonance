<script setup lang="ts">
import {onBeforeUnmount,watch} from 'vue';
import {suggestionGesture} from '../app/suggestionGesture';
import type {TerminalSticker} from '../domain/terminalChat';
import TerminalStickerImage from './TerminalStickerImage.vue';
const props=defineProps<{sticker:TerminalSticker;managing?:boolean;disabled?:boolean;caption?:boolean}>();
const emit=defineEmits<{select:[sticker:TerminalSticker];preview:[sticker:TerminalSticker]}>();
const press=suggestionGesture({enabled:()=>!props.disabled,send:()=>props.managing?emit('preview',props.sticker):emit('select',props.sticker),edit:()=>emit('preview',props.sticker)});
watch(()=>props.sticker.url,press.cancel);onBeforeUnmount(press.dispose);
</script>
<template><button type="button" class="pt-sticker-tile" :disabled="disabled" :aria-label="(managing?'预览表情包：':'选择表情包：')+sticker.name" :title="sticker.name+' · 长按预览'" @pointerdown="e=>press.down({pointerId:e.pointerId,clientX:e.clientX,clientY:e.clientY,button:e.button,isPrimary:e.isPrimary})" @pointermove="press.move" @pointerup="press.up" @pointercancel="press.cancel" @pointerleave="press.cancel" @click="press.click" @contextmenu.prevent.stop="press.edit" @keydown.shift.enter.prevent="press.edit" @dragstart.prevent><TerminalStickerImage :sticker="sticker"/><small v-if="caption">{{sticker.name}}</small></button></template>
