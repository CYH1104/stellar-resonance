<script setup lang="ts">
import {computed,nextTick,ref,watch} from 'vue';
import {X} from '@lucide/vue';
import {forumLayout,stickerLabel} from '../domain/inlineStickers';
import type {TerminalSticker} from '../domain/terminalChat';
import type {ForumDraft} from '../domain/forumData';
import type {ForumPhoto} from '../domain/forumPhotos';
import TerminalStickerImage from './TerminalStickerImage.vue';

const props=defineProps<{modelValue:ForumDraft;library:TerminalSticker[];label:string;max:number;disabled?:boolean}>();
const emit=defineEmits<{'update:modelValue':[draft:ForumDraft];preview:[item:TerminalSticker|ForumPhoto]}>();
const field=ref<HTMLTextAreaElement>(),strip=ref<HTMLDivElement>();
const layout=computed(()=>forumLayout(props.modelValue.text,props.modelValue.sticker,props.library));
const photos=computed(()=>props.modelValue.photos||[]);
const remaining=computed(()=>Math.max(0,props.max-layout.value.stickers.map(stickerLabel).join('').length));
const warning=ref('');
let last:'sticker'|'photo'|undefined;
function clearLast(){last=undefined;warning.value='';}
function write(caption:string,stickers:TerminalSticker[],pictures:ForumPhoto[]){
 const text=caption+stickers.map(stickerLabel).join('');
 if(text.length>props.max){
  warning.value='已达到字数上限，请先删减文字或表情。';
  return false;
 }
 warning.value='';
 emit('update:modelValue',{text,...(stickers.length?{sticker:stickers[0]}:{}),...(pictures.length?{photos:pictures}:{})});
 return true;
}
function afterInsert(kind:'sticker'|'photo'){
 last=kind;
 void nextTick(()=>{
  if(kind==='sticker')field.value?.focus({preventScroll:true});
  if(strip.value)strip.value.scrollLeft=kind==='photo'?strip.value.scrollWidth:strip.value.querySelector<HTMLElement>('.draft-thumb.sticker:last-of-type')?.offsetLeft??strip.value.scrollWidth;
 });
}
function insert(item:TerminalSticker){
 if(!props.disabled&&write(layout.value.caption,[...layout.value.stickers,item],photos.value))afterInsert('sticker');
}
function remove(kind:'sticker'|'photo',i:number){
 if(props.disabled)return;
 const {caption,stickers}=layout.value;
 if(write(caption,kind==='sticker'?stickers.filter((_,n)=>n!==i):stickers,
    kind==='photo'?photos.value.filter((_,n)=>n!==i):photos.value)){
  if(last===kind&&i===0)last=undefined;
 }
}
function backspace(e:KeyboardEvent|InputEvent){
 const el=field.value;
 if(!el||props.disabled||!e.cancelable||e.isComposing||el.selectionStart!==el.selectionEnd)return;
 if(el.value&&!last)return;
 const kind=last||(photos.value.length?'photo':'sticker');
 const length=kind==='photo'?photos.value.length:layout.value.stickers.length;
 if(!length)return;
 e.preventDefault();remove(kind,length-1);
}
function key(e:KeyboardEvent){
 if(e.key==='Backspace'&&e.keyCode!==229)backspace(e);
 else if(e.key!=='Shift')clearLast();
}
function edit(e:Event){
 const el=e.target as HTMLTextAreaElement;
 clearLast();
 if(!write(el.value,layout.value.stickers,photos.value))el.value=layout.value.caption;
}
watch(()=>photos.value.length,(n,old)=>{if(n>old)afterInsert('photo');});
watch(()=>props.modelValue,()=>{if(!photos.value.length&&!layout.value.stickers.length)clearLast();});
defineExpose({insert});
</script>
<template>
 <div class="forum-draft-input">
  <div v-if="layout.stickers.length||photos.length" ref="strip" class="draft-strip">
   <div v-for="(sticker,i) in layout.stickers" :key="'s'+i" class="draft-thumb sticker">
    <button type="button" class="thumb-view" :aria-label="'预览表情 '+sticker.name" @click="emit('preview',sticker)"><TerminalStickerImage :sticker="sticker"/></button>
    <button type="button" class="thumb-remove" :disabled="disabled" :aria-label="'删除第'+(i+1)+'张表情'" @pointerdown.prevent @click="remove('sticker',i)"><X :size="14" :stroke-width="3"/></button>
   </div>
   <div v-for="(photo,i) in photos" :key="photo.id" class="draft-thumb">
    <button type="button" class="thumb-view" :aria-label="'预览配图 '+photo.description" @click="emit('preview',photo)"><img :src="photo.url||undefined" :alt="photo.description" referrerpolicy="no-referrer"></button>
    <button type="button" class="thumb-remove" :disabled="disabled" :aria-label="'删除第'+(i+1)+'张配图'" @pointerdown.prevent @click="remove('photo',i)"><X :size="14" :stroke-width="3"/></button>
   </div>
  </div>
  <textarea ref="field" rows="2" :aria-label="label" placeholder="写点什么…" :value="layout.caption" :maxlength="remaining" :disabled="disabled"
   @pointerdown="clearLast" @keydown="key" @input="edit" @beforeinput="e=>{if(e.inputType==='deleteContentBackward')backspace(e)}"/>
  <small v-if="warning" role="status">{{warning}}</small>
 </div>
</template>
<style scoped>
.forum-draft-input{min-width:0;max-width:100%}
textarea{box-sizing:border-box;display:block;width:100%;min-height:60px;padding:9px 11px;border:1px solid #8095a766;border-radius:8px;font:inherit;color:inherit;line-height:1.65;background:#8492a010;resize:vertical}
.draft-strip{display:flex;position:relative;gap:12px;overflow-x:auto;overscroll-behavior-x:contain;min-width:0;max-width:100%;padding:10px 10px 6px 2px;scrollbar-width:thin}
.draft-thumb{position:relative;flex:0 0 58px;height:58px}
.draft-thumb button{display:grid!important;place-items:center;padding:0!important;border:0!important;min-height:0!important;min-width:0!important;cursor:pointer}
.draft-thumb .thumb-view{height:100%!important;width:100%!important;background:#8598a520!important;border-radius:6px!important;overflow:hidden}
.draft-thumb :deep(img){display:block;width:58px!important;height:58px!important;object-fit:cover;margin:0!important;border-radius:6px}
.draft-thumb.sticker :deep(img){object-fit:contain}
.draft-thumb :deep(.sticker-fallback){font-size:10px;line-height:1.3}
.draft-thumb .thumb-remove{position:absolute;top:-8px;right:-8px;height:23px!important;width:23px!important;border-radius:50%!important;background:#111820ed!important;color:white!important;box-shadow:0 1px 3px #0003}
.thumb-remove svg{width:14px!important;height:14px!important}
.thumb-remove::after{content:'';position:absolute;inset:-4px}
</style>
