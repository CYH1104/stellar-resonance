<script setup lang="ts">
import {computed,onBeforeUnmount,onMounted,ref,watch} from 'vue';
import type {ForumDraft} from '../domain/forumData';
import type {ForumPhoto} from '../domain/forumPhotos';
import {availableStickers,type TerminalSticker} from '../domain/terminalChat';
import {stickerLabel,stickerParts} from '../domain/inlineStickers';
import {stickerCache} from '../storage/stickerCache';

const props=defineProps<{modelValue:ForumDraft;stickers:TerminalSticker[];label:string;placeholder:string;maxlength:number;disabled?:boolean}>();
const emit=defineEmits<{'update:modelValue':[value:ForumDraft];keydown:[event:KeyboardEvent];preview:[photo:ForumPhoto]}>();
const root=ref<HTMLDivElement>(), empty=ref(true), limit=ref(false);
const catalogue=computed(()=>availableStickers(props.stickers));
type Media=TerminalSticker|ForumPhoto;
type Part=string|Media;
const isPhoto=(item:Media):item is ForumPhoto=>'id' in item;
const images=new Map<HTMLImageElement,{item:Media;release?:()=>void}>();
let remembered:Range|undefined,composing=false;
function selection(){
 const s=window.getSelection();
 if(s?.rangeCount&&root.value?.contains(s.getRangeAt(0).commonAncestorContainer))return s.getRangeAt(0);
}
function remember(){const r=selection();if(r)remembered=r.cloneRange();}
function end(){
 const r=document.createRange();
 r.selectNodeContents(root.value!);
 r.collapse(false);
 return r;
}
function place(range:Range){
 remembered=range.cloneRange();
 const s=window.getSelection();
 s?.removeAllRanges();s?.addRange(range);
 const box=root.value!,rect=range.getBoundingClientRect(),bounds=box.getBoundingClientRect();
 if(rect.height){
  if(rect.bottom>bounds.bottom)box.scrollTop+=rect.bottom-bounds.bottom+5;
  if(rect.top<bounds.top)box.scrollTop-=bounds.top-rect.top+5;
 }else if(range.endContainer===box&&range.endOffset===box.childNodes.length)box.scrollTop=box.scrollHeight;
}
function focus(){
 const r=remembered?.cloneRange()||end();
 root.value!.focus({preventScroll:true});place(r);
}
function releaseRemoved(all=false){
 for(const [img,entry] of images)if(all||!root.value?.contains(img)){
  entry.release?.();img.onerror=null;images.delete(img);
 }
}
function picture(item:Media){
 const img=document.createElement('img');
 img.draggable=false;
 img.referrerPolicy='no-referrer';
 img.alt=img.title=isPhoto(item)?item.description:item.name;
 img.className=isPhoto(item)?'inline-photo':'inline-sticker';
 const entry:{item:Media;release?:()=>void}={item};
 images.set(img,entry);
 if(isPhoto(item)){
  if(item.url)img.src=item.url;
 }else{
  img.onerror=()=>{
   if(img.src.startsWith('blob:')){
    void stickerCache.invalidate(item.url);
    entry.release?.();entry.release=undefined;img.src=item.url;
   }
  };
  void stickerCache.acquire(item.url).then(handle=>{
   if(!images.has(img)){handle?.release();return;}
   entry.release=handle?.release;img.src=handle?.url||item.url;
  }).catch(()=>{if(images.has(img))img.src=item.url;});
 }
 return img;
}
function content(){
 const parts:Part[]=[];
 function visit(node:Node){
  if(node.nodeType===Node.TEXT_NODE){if(node.textContent)parts.push(node.textContent);return;}
  if(node instanceof HTMLImageElement){
   const item=images.get(node)?.item;
   if(item)parts.push(item);
   return;
  }
  if(node instanceof HTMLBRElement){
   if(node.nextSibling)parts.push('\n');
   return;
  }
  if(node!==root.value&&node.previousSibling&&node instanceof HTMLElement&&/^(DIV|P)$/.test(node.tagName))parts.push('\n');
  node.childNodes.forEach(visit);
 }
 visit(root.value!);return parts;
}
function draft(parts:Part[]){
 const value:ForumDraft={text:''};
 for(const part of parts){
  if(typeof part==='string')value.text+=part;
  else if(isPhoto(part))(value.photos??=[]).push(part);
  else{value.sticker??=part;value.text+=stickerLabel(part);}
 }
 return value;
}
function same(a:ForumDraft,b:ForumDraft){
 return a.text===b.text&&a.sticker?.url===b.sticker?.url&&a.sticker?.name===b.sticker?.name
  &&(a.photos?.length||0)===(b.photos?.length||0)&&!a.photos?.some((p,i)=>p.id!==b.photos?.[i].id||p.url!==b.photos[i].url);
}
function paint(parts:Part[]){
 const box=root.value!;
 remembered=undefined;releaseRemoved(true);
 box.replaceChildren(...parts.map(p=>typeof p==='string'?document.createTextNode(p):picture(p)));
 empty.value=!parts.length;
 if(document.activeElement===box)place(end());
}
let accepted:Part[]=[];
function sync(){
 if(!root.value||composing)return;
 const value=props.modelValue;
 if(same(draft(accepted),value))return;
 const before=draft(accepted);
 const added=value.photos?.filter(p=>!before.photos?.some(old=>old.id===p.id))||[];
 if(added.length&&same({...before,photos:[...before.photos||[],...added]},value)){
  const r=remembered?.cloneRange()||end();
  r.collapse(false);
  for(const p of added){const img=picture(p);r.insertNode(img);r.setStartAfter(img);r.collapse(true);}
  remembered=r;
  if(document.activeElement===root.value)place(r);
  accepted=content();empty.value=false;
 }else{
  accepted=[...stickerParts(value.text,value.sticker,catalogue.value),...value.photos||[]];
  paint(accepted);
 }
 limit.value=false;
}
function changed(){
 if(composing)return;
 const parts=content(),value=draft(parts);
 if(value.text.length>props.maxlength&&value.text.length>draft(accepted).text.length){
  paint(accepted);limit.value=true;return;
 }
 limit.value=false;
 accepted=parts;
 releaseRemoved();remember();
 empty.value=!parts.length;
 if(empty.value&&root.value!.firstChild)paint([]);
 if(!same(value,props.modelValue))emit('update:modelValue',value);
}
function insert(item:Part){
 if(props.disabled||composing||!item)return;
 focus();
 const r=selection()||end();
 r.deleteContents();
 // A final newline in a text node has no caret position after it in Chromium.
 // Use an explicit line break and keep an empty trailing line editable.
 const node=item==='\n'?document.createElement('br'):typeof item==='string'?document.createTextNode(item):picture(item);
 if(node instanceof HTMLBRElement){
  r.insertNode(node);
  root.value!.normalize();
  if(!node.nextSibling)node.after(document.createElement('br'));
  r.setStartAfter(node);r.collapse(true);place(r);changed();return;
 }
 r.insertNode(node);r.setStartAfter(node);r.collapse(true);place(r);changed();
}
// At an image boundary Chromium sometimes reports the neighbouring text node
// and mobile keyboards can skip keydown entirely. Handle both event paths.
function adjacent(r:Range,back:boolean){
 let n=r.startContainer,offset=r.startOffset;
 if(n.nodeType===Node.TEXT_NODE){
  if(back?offset>0:offset<(n.textContent?.length||0))return;
 }else{
  const child=n.childNodes[back?offset-1:offset];
  if(child){
   if(child.textContent||child instanceof HTMLElement)return child;
   n=child;
  }
 }
 while(n!==root.value){
  const sibling=back?n.previousSibling:n.nextSibling;
  if(sibling){
   if(sibling.textContent||sibling instanceof HTMLElement)return sibling;
   n=sibling;
  }else n=n.parentNode!;
 }
}
function remove(event:Event,back:boolean){
 const r=selection();if(!r)return;
 if(r.collapsed){
  const other=adjacent(r,back);
  if(!(other instanceof HTMLImageElement))return;
  r.selectNode(other);
 }
 event.preventDefault();
 r.deleteContents();r.collapse(true);place(r);changed();
}
function startComposition(){composing=true;}
function finishComposition(){composing=false;changed();}
function key(event:KeyboardEvent){
 if(props.disabled||composing||event.isComposing||event.keyCode===229)return;
 emit('keydown',event);
 if(event.defaultPrevented)return;
 if(event.key==='Backspace'||event.key==='Delete')remove(event,event.key==='Backspace');
}
function before(event:InputEvent){
 if(composing||event.isComposing||!event.cancelable)return;
 if(event.inputType==='deleteContentBackward'||event.inputType==='deleteContentForward')remove(event,event.inputType==='deleteContentBackward');
 if(event.inputType==='insertParagraph'||event.inputType==='insertLineBreak'){event.preventDefault();insert('\n');}
 if(event.inputType.startsWith('format'))event.preventDefault();
}
function click(event:MouseEvent){
 const target=event.target;if(!(target instanceof HTMLImageElement))return;
 const item=images.get(target)?.item;
 if(item&&isPhoto(item)&&event.detail===2){emit('preview',item);return;}
 const r=document.createRange();
 r.setStartAfter(target);r.collapse(true);place(r);
}
function paste(event:ClipboardEvent){insert(event.clipboardData?.getData('text/plain').replace(/\r\n?/g,'\n')||'');}
onMounted(()=>{sync();document.addEventListener('selectionchange',remember);});
onBeforeUnmount(()=>{document.removeEventListener('selectionchange',remember);releaseRemoved(true);});
watch(()=>[props.modelValue.text,props.modelValue.sticker,props.modelValue.photos?.map(p=>[p.id,p.url])],sync);
defineExpose({focus,insert});
</script>
<template>
 <div ref="root" class="inline-composer" role="textbox" aria-multiline="true" :aria-label="label"
  :contenteditable="disabled?'false':'true'" :aria-disabled="!!disabled" :data-empty="empty"
  :data-placeholder="limit?'已达到字数上限':placeholder" :aria-placeholder="placeholder" :title="limit?'已达到字数上限':undefined"
  @input="changed" @beforeinput="before" @keydown="key" @blur="remember" @click="click"
  @paste.prevent="paste" @drop.prevent @compositionstart="startComposition" @compositionend="finishComposition"></div>
</template>
<style scoped>
.inline-composer{position:relative;display:block;box-sizing:border-box;min-width:0;width:100%;min-height:64px;max-height:min(28dvh,210px);padding:9px 11px;overflow-y:auto;overflow-wrap:anywhere;white-space:pre-wrap;white-space:break-spaces;cursor:text;font:inherit;line-height:1.65;text-align:left;border:1px solid #8095a766;border-radius:8px;color:inherit;background:#8492a010;caret-color:currentColor;user-select:text;-webkit-user-select:text}
.inline-composer:focus{outline:1px solid #649ec5;outline-offset:1px}
.inline-composer[data-empty=true]::before{content:attr(data-placeholder);opacity:.6;pointer-events:none;position:absolute}
.inline-composer[aria-disabled=true]{opacity:.65;cursor:default}
.inline-composer :deep(img){display:inline-block!important;width:48px!important;height:48px!important;margin:2px 3px;vertical-align:middle;object-fit:contain;overflow:hidden;border-radius:5px;font-size:11px;line-height:15px;cursor:pointer}
.inline-composer :deep(.inline-photo){width:66px!important;height:54px!important;object-fit:cover}
@media(max-height:600px){.inline-composer :deep(img){width:36px!important;height:36px!important}}
</style>
