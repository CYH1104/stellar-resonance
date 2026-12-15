import {shallowRef} from 'vue';
import {captureShareText} from './shareText';
import type {ShareImage} from './renderShareImage';
export type ShareCopyResult='copied'|'unsupported'|'failed';
export interface ImageShareRequest {id:number;title:string;controller:AbortController;images:Promise<ShareImage[]>;copy:Promise<ShareCopyResult>}
export const imageShare=shallowRef<ImageShareRequest>();let serial=0;
export function canCopyShareImage(){return !!(globalThis.isSecureContext&&typeof navigator.clipboard?.write==='function'&&typeof globalThis.ClipboardItem==='function');}
export function copyShareImage(blob:Blob|Promise<Blob>){return navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);}
export function closeImageShare(){
 const request=imageShare.value;imageShare.value=undefined;if(!request)return;
 request.controller.abort();
 void request.images.then(images=>{for(const image of images){URL.revokeObjectURL(image.url);if(image.preview)URL.revokeObjectURL(image.preview.url);}},()=>{});
}
export function startImageShare(element:HTMLElement,title:string){
 closeImageShare();const controller=new AbortController();
 const images=Promise.all([captureShareText(element),import('./renderShareImage')]).then(([text,renderer])=>renderer.renderShareImages(text,title,controller.signal));
 let copy:Promise<ShareCopyResult>=Promise.resolve('unsupported');
 if(canCopyShareImage())try{
  const png=images.then(images=>{controller.signal.throwIfAborted();if(images[0]!.height>32767)throw Error('超长图请主动复制或保存');return images[0]!.blob;});void png.catch(()=>{});
  copy=copyShareImage(png).then(()=>'copied' as const,()=>'failed' as const);
 }catch{copy=Promise.resolve('failed');}
 void images.catch(()=>{});
 imageShare.value={id:++serial,title,controller,images,copy};
}
