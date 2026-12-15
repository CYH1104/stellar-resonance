/** Storage-only references never enter portable backups or model requests. */
import {sha256} from '@noble/hashes/sha2.js';
import {bytesToHex} from '@noble/hashes/utils.js';
export const forumFields=['terminalForum','forumPosts','forumActivity','forumDrafts'] as const;
export interface PayloadRef { $forumPayload:string; length:number; hash:string }
export interface Payload { value:string; length:number; hash:string }
const lazy=new WeakMap<Function,{ref:PayloadRef;changed:()=>boolean}>();
const encoded=new WeakMap<object,Map<string,{value:string;ref:PayloadRef}>>();
const heavy=new Set(['content','text','url']);
export function payloadHash(value:string){return bytesToHex(sha256(new TextEncoder().encode(value)));}
function reference(v:any):v is PayloadRef{return !!v&&typeof v==='object'&&!Array.isArray(v)&&Object.hasOwn(v,'$forumPayload');}
export function assertReference(v:PayloadRef){if(Object.keys(v).sort().join(',')!=='$forumPayload,hash,length'||v.$forumPayload!==v.hash||!Number.isSafeInteger(v.length)||v.length<0||typeof v.hash!=='string'||!/^[a-f0-9]{64}$/.test(v.hash))throw Error('论坛记录引用损坏，已停止读取和覆盖');}
export function checkPayload(ref:PayloadRef,value:Payload|undefined){assertReference(ref);if(!value||typeof value.value!=='string'||value.value.length!==ref.length||value.length!==ref.length||value.hash!==ref.hash||payloadHash(value.value)!==ref.hash)throw Error('论坛内容缺失或校验失败，原始记录已保留');return value.value;}
export function encodeForum(value:any,payloads:Map<string,Payload>):any{
 if(Array.isArray(value))return value.map(v=>encodeForum(v,payloads));
 if(!value||typeof value!=='object')return value;
 const result:Record<string,any>={};
 for(const key of Object.keys(value)){
  const descriptor=Object.getOwnPropertyDescriptor(value,key),cached=descriptor?.get&&lazy.get(descriptor.get);
  if(cached&&!cached.changed()){result[key]=cached.ref;continue;}
  const v=value[key];
  if(heavy.has(key)&&typeof v==='string'){
   const prior=encoded.get(value)?.get(key);if(prior?.value===v){result[key]=prior.ref;payloads.set(prior.ref.$forumPayload,{value:v,length:v.length,hash:prior.ref.hash});continue;}
   const hash=payloadHash(v),id=hash;payloads.set(id,{value:v,length:v.length,hash});result[key]={$forumPayload:id,length:v.length,hash};
   let fields=encoded.get(value);if(!fields){fields=new Map();encoded.set(value,fields);}fields.set(key,{value:v,ref:result[key]});
  }else result[key]=encodeForum(v,payloads);
 }
 return result;
}
export function decodeForum(value:any,cache:Map<string,Payload>,skeleton=false):any{
 if(Array.isArray(value))return value.map(v=>decodeForum(v,cache,skeleton));
 if(!value||typeof value!=='object')return value;
 const result:Record<string,any>={};
 for(const key of Object.keys(value)){
  const v=value[key];
  if(reference(v)){
   assertReference(v);if(!heavy.has(key))throw Error('论坛记录引用位置不正确');
   if(skeleton){result[key]=cache.get(v.$forumPayload)?.value??(key==='url'?'':v.length?'待载入':'');continue;}
   let changed=false,local:string|undefined;
   const get=()=>{if(changed)return local;const found=cache.get(v.$forumPayload);if(!found)throw Error('论坛内容尚未载入，请等待后重试');return found.value;};
   lazy.set(get,{ref:v,changed:()=>changed});
   Object.defineProperty(result,key,{enumerable:true,configurable:true,get,set:(x:string)=>{changed=true;local=x;}});
  }else result[key]=decodeForum(v,cache,skeleton);
 }
 return result;
}
/** Collect without invoking unloaded getters. deep=false loads only this object's fields. */
export function neededPayloads(value:any,deep=true,result=new Map<string,PayloadRef>(),stored=false):Map<string,PayloadRef>{
 if(!value||typeof value!=='object')return result;
 for(const key of Object.keys(value)){
  const d=Object.getOwnPropertyDescriptor(value,key),info=d?.get&&lazy.get(d.get);
  if(info){if(!info.changed())result.set(info.ref.$forumPayload,info.ref);}
  else if(stored&&reference(value[key])){assertReference(value[key]);result.set(value[key].$forumPayload,value[key]);}
  else if(deep)neededPayloads(value[key],true,result,stored);
 }
 return result;
}
/** Sticker URLs are required metadata: an empty placeholder is not a valid sticker.
 * Read their existing references before validating the lazy startup skeleton.
 * Post bodies, comments and generated photo data remain paged.
 */
export function forumValidationPayloads(value:any,result=new Map<string,PayloadRef>()):Map<string,PayloadRef>{
 if(!value||typeof value!=='object')return result;
 for(const key of Object.keys(value)){
  if(key==='sticker')neededPayloads(value[key],true,result,true);
  else forumValidationPayloads(value[key],result);
 }
 return result;
}
