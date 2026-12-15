<script setup lang="ts">
import {onMounted,ref} from 'vue';
import DialogShell from './DialogShell.vue';
import {canCopyShareImage,closeImageShare,copyShareImage,type ImageShareRequest} from '../app/imageShare';
import type {ShareImage} from '../app/renderShareImage';
const props=defineProps<{request:ImageShareRequest}>(),images=ref<ShareImage[]>([]),error=ref(''),message=ref('正在生成完整长图…'),copying=ref(false),previewFailed=ref(false);
const supported=canCopyShareImage();
onMounted(async()=>{try{
 const result=await props.request.images;if(props.request.controller.signal.aborted)return;
 images.value=result;
 message.value='长图已生成，正在尝试复制，也可以直接保存。';
 const copied=await props.request.copy;if(props.request.controller.signal.aborted)return;
 message.value=copied==='copied'?'图片已复制，可以直接粘贴发送。':supported?'完整长图已生成，请点击“复制图片”，也可以保存。':'完整长图已生成。当前浏览器不支持直接复制，请右键图片选择“复制图片”，或长按／保存图片。';
}catch(e){if(!props.request.controller.signal.aborted){message.value='';error.value=e instanceof Error?e.message:'图片生成失败，请关闭后重试。';}}});
async function copy(){if(copying.value||!images.value[0])return;copying.value=true;try{await copyShareImage(images.value[0].blob);message.value='图片已复制，可以直接粘贴发送。';}catch{message.value='浏览器未允许复制这张长图。请保存图片后发送，或右键图片选择“复制图片”。';}finally{copying.value=false;}}
function download(){const image=images.value[0];if(!image)return;const a=document.createElement('a');a.href=image.url;a.download='星穹学院-'+props.request.title.replace(/[\/:*?"<>|]/g,'_')+'.png';a.click();}
</script>
<template><Teleport to="body"><DialogShell class="share-image-dialog" title="分享为图片" close-text="×" @close="closeImageShare">
 <p class="share-image-note">统一使用手机宽度，全部文字合成一张长图。装饰图片和交互控件不包含在内。</p>
 <p v-if="message" class="share-image-status" role="status">{{message}}</p><p v-if="error" role="alert">{{error}}</p>
 <div v-if="images.length" class="share-image-actions"><button v-if="supported" data-preview-nav type="button" :disabled="copying" @click="copy">{{copying?'正在复制…':'复制图片'}}</button><button data-preview-nav type="button" @click="download">保存图片</button></div>
 <p v-if="previewFailed" class="share-image-note">图片已完整生成；当前设备无法预览这么长的图片，可以直接保存原图。</p>
 <p v-if="images[0]?.preview" class="share-image-note">超长图仅预览开头；保存和复制使用完整单张图片（{{images[0].width}} × {{images[0].height}} 像素）。</p>
 <div class="share-image-previews"><figure v-for="image in images" :key="image.url"><img :src="image.preview?.url||image.url" :width="image.width" :height="image.preview?.height||image.height" :alt="request.title+'，完整分享长图'" @error="previewFailed=true" /></figure></div>
 </DialogShell></Teleport></template>
<style scoped>
.share-image-dialog{display:flex;flex-direction:column;width:min(420px,calc(100vw - 24px));max-width:calc(100vw - 24px);max-height:calc(100dvh - 24px);box-sizing:border-box;overflow:hidden;border:1px solid #cbd8dc;border-radius:16px;padding:18px;background:#f6f7f5;color:#243c49;font:14px/1.7 system-ui,sans-serif}.share-image-dialog::backdrop{background:#0b1b2c99}.share-image-dialog>:not(.share-image-previews){flex-shrink:0}.share-image-dialog :deep(.dialog-heading){display:flex;align-items:center;justify-content:space-between;gap:12px}.share-image-dialog :deep(.dialog-heading h2){font-size:19px;margin:0}.share-image-dialog :deep(button){font:inherit;padding:6px 12px;cursor:pointer;border:1px solid #98b1bb;border-radius:6px;background:#fff;color:#284e60}.share-image-dialog :deep(.dialog-heading button){width:40px;height:40px;font-size:28px;line-height:1;padding:0}.share-image-note{font-size:12px;color:#657c86;margin:6px 0}.share-image-status{padding:8px 10px;background:#e7efed;border-radius:8px;margin:6px 0}.share-image-previews{min-height:0;overflow:auto;overscroll-behavior:contain}.share-image-previews figure{margin:0}.share-image-previews img{display:block;width:100%;height:auto;user-select:auto;-webkit-touch-callout:default}.share-image-actions{display:flex;justify-content:flex-end;gap:8px;margin:6px 0 10px}.share-image-dialog [role=alert]{color:#a2413e}
</style>
