<script setup lang="ts">
import {ref,onMounted,onBeforeUnmount} from 'vue';
const props=defineProps<{label:string;point?:{x:number;y:number}}>();
const emit=defineEmits<{close:[]}>();
const dialog=ref<HTMLDialogElement>();
const position=ref<Record<string,string>>({});
function place(){
 const el=dialog.value;if(!el||!props.point)return;
 const box=el.getBoundingClientRect(),viewport=window.visualViewport;
 const left=viewport?.offsetLeft||0,top=viewport?.offsetTop||0,width=viewport?.width||innerWidth,height=viewport?.height||innerHeight;
 position.value={left:Math.max(left+8,Math.min(props.point.x,left+width-box.width-8))+'px',top:Math.max(top+8,Math.min(props.point.y,top+height-box.height-8))+'px',margin:'0'};
}
function backdrop(event:PointerEvent){const el=dialog.value;if(event.target!==el||!el)return;const r=el.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)emit('close');}
onMounted(()=>{dialog.value?.showModal();place();window.addEventListener('resize',place);window.visualViewport?.addEventListener('resize',place);});
onBeforeUnmount(()=>{window.removeEventListener('resize',place);window.visualViewport?.removeEventListener('resize',place);dialog.value?.close();});
</script>
<template><Teleport to="body"><dialog ref="dialog" class="pt-chat-dialog" :class="{'pt-chat-context':!!point}" :aria-label="label" :style="position" @cancel.prevent.stop="emit('close')" @close="emit('close')" @keydown.stop @pointerdown="backdrop" @contextmenu.prevent><slot/></dialog></Teleport></template>
<style>
/* The academy shell uses z-index 2147483600. Native modal top-layer placement also
   works inside that shell, after dragging the terminal, and with the mobile keyboard. */
.pt-chat-dialog{box-sizing:border-box;position:fixed;margin:auto;padding:14px;width:min(420px,calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);overflow:auto;border:1px solid #658597;border-radius:15px;background:#173142;color:#e3edf3;box-shadow:0 16px 60px #0008;font:14px/1.5 system-ui,sans-serif}
.pt-chat-dialog::backdrop{background:#020b16aa}
.pt-chat-dialog.pt-chat-context{width:174px;padding:6px;border-radius:10px}
.pt-chat-context::backdrop{background:transparent}
.pt-chat-dialog .pt-popup-action{display:block;width:100%;box-sizing:border-box;text-align:left;font:inherit;color:inherit;border:0;border-radius:7px;padding:10px 12px;min-height:42px;background:transparent;cursor:pointer}
.pt-chat-dialog .pt-popup-action:hover,.pt-chat-dialog .pt-popup-action:focus-visible{background:#365160;outline:1px solid #8eb8c5}
.pt-sticker-preview-header{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.pt-sticker-preview-header strong{flex:1;min-width:0;overflow-wrap:anywhere}
.pt-chat-dialog .pt-sticker-preview-close{width:40px;text-align:center;padding:6px;font-size:24px;flex:none}
.pt-chat-dialog .pt-sticker-preview-image .terminal-sticker{width:100%;height:min(390px,65dvh);max-height:65dvh;object-fit:contain}
.pt-sticker-preview-image{display:grid;place-items:center;min-height:100px;border-radius:10px;background:#ffffff08;padding:8px}
</style>
