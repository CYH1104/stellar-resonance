import type {Snapshot} from '../domain/contracts';
import {toRaw} from 'vue';
import {prepareSnapshotSync,serializeSnapshotSync} from './snapshotValidation';
export {prepareSnapshotSync,serializeSnapshotSync} from './snapshotValidation';
function plain(value:any,seen=new WeakMap<object,any>()):any{if(!value||typeof value!=='object')return value;const raw=toRaw(value);if(seen.has(raw))return seen.get(raw);if(raw instanceof Blob||raw instanceof Date)return raw;const out=Array.isArray(raw)?[]:{};seen.set(raw,out);for(const key of Object.keys(raw))Object.defineProperty(out,key,{value:plain(raw[key],seen),enumerable:true,writable:true,configurable:true});return out;}
/** Same complete validator as before; worker failure never opens a write transaction. */
async function inWorker<T>(value:Snapshot,serialize:boolean,cloud:boolean,fallback:()=>T,read:(data:any)=>T):Promise<T>{
 if(typeof Worker==='undefined')return fallback();
 let worker:Worker;
 try{worker=new Worker(new URL('./snapshot.worker.ts',import.meta.url),{type:'module'});}catch{return fallback();}
 return new Promise<T>((resolve,reject)=>{
  const finish=()=>{clearTimeout(timer);worker.terminate();};
  const timer=setTimeout(()=>{finish();reject(Error('存档后台校验超时，原数据未覆盖，请保留页面重试。'));},120000);
  worker.onmessage=event=>{finish();if(event.data?.ok){try{resolve(read(event.data));}catch(error){reject(error);}}else{const error=Object.assign(Error(event.data?.message||'存档校验失败，原数据未覆盖'),event.data?.location);reject(error);}};
  worker.onerror=()=>{finish();reject(Error('存档后台校验未完成，原数据未覆盖，请刷新后重试。'));};
  try{const raw=plain(value);worker.postMessage(serialize?{operation:'serialize',value:raw,cloud}:raw);}catch{finish();try{resolve(fallback());}catch(error){reject(error);}}
 });
}
export const prepareSnapshot=(value:Snapshot)=>inWorker(value,false,false,()=>prepareSnapshotSync(value),data=>({safe:data.safe as Snapshot,rows:new Map<string,string>(data.rows)}));
export const serializeSnapshot=(value:Snapshot,cloud=false)=>inWorker(value,true,cloud,()=>serializeSnapshotSync(value,cloud),data=>{if(typeof data.text!=='string')throw Error('备份序列化未完成');return data.text as string;});
