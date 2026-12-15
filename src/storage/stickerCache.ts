import {localBuiltinStickerUrl} from '../data/builtinStickers';
import {accountDatabase} from './accountScope';
import {isPreview} from '../app/previewMode';
const MAX_IMAGE_BYTES=10*1024*1024;
type CachedImage={blob:Blob;persisted:boolean};
type ImageHandle={url:string;release:()=>void};
/** Disposable downloads only. Backups keep the original sticker URL and name. */
export class StickerCache {
  private databases=new Map<string,Promise<IDBDatabase>>();
  private pending=new Map<string,Promise<CachedImage|undefined>>();
  private failed=new Map<string,number>();
  private handles=new Map<string,{url:string;refs:number}>();
  private queue:Array<()=>void>=[];
  private active=0;
  constructor(private options:{fetch?:typeof fetch;scope?:()=>string;disabled?:()=>boolean;maxBytes?:number;concurrency?:number}={}){}
  private db(name:string){
    let pending=this.databases.get(name);
    if(!pending){pending=new Promise<IDBDatabase>((resolve,reject)=>{
      const q=indexedDB.open(name,1);
      q.onupgradeneeded=()=>{q.result.createObjectStore('images');q.result.createObjectStore('entries',{keyPath:'url'});};
      q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('Cache unavailable'));
      q.onsuccess=()=>{const db=q.result;db.onversionchange=()=>{db.close();this.databases.delete(name);};resolve(db);};
    });this.databases.set(name,pending);pending.catch(()=>this.databases.delete(name));}
    return pending;
  }
  private async read(scope:string,url:string){
    try{const db=await this.db(scope);return await new Promise<Blob|undefined>((resolve,reject)=>{
      const tx=db.transaction(['images','entries'],'readwrite'),q=tx.objectStore('images').get(url);
      q.onsuccess=()=>{const blob=q.result as Blob|undefined;if(blob)tx.objectStore('entries').put({url,size:blob.size,usedAt:Date.now()});};
      tx.oncomplete=()=>resolve(q.result);tx.onerror=tx.onabort=()=>reject(tx.error);
    });}catch{return undefined;}
  }
  private async save(scope:string,url:string,blob:Blob){
    try{const db=await this.db(scope);return await new Promise<boolean>(resolve=>{
      const tx=db.transaction(['images','entries'],'readwrite'),images=tx.objectStore('images'),entries=tx.objectStore('entries');
      images.put(blob,url);entries.put({url,size:blob.size,usedAt:Date.now()});
      const q=entries.getAll();q.onsuccess=()=>{
        const rows=q.result as Array<{url:string;size:number;usedAt:number}>;let bytes=rows.reduce((sum,r)=>sum+r.size,0),count=rows.length;
        for(const row of rows.filter(r=>r.url!==url).sort((a,b)=>a.usedAt-b.usedAt)){
          if(bytes<=(this.options.maxBytes??128*1024*1024)&&count<=512)break;
          images.delete(row.url);entries.delete(row.url);bytes-=row.size;count--;
        }
      };
      tx.oncomplete=()=>resolve(true);tx.onerror=tx.onabort=()=>resolve(false);
    });}catch{return false;}
  }
  private async limited<T>(work:()=>Promise<T>):Promise<T>{
    await new Promise<void>(resolve=>{this.queue.push(resolve);this.pump();});
    try{return await work();}finally{this.active--;this.pump();}
  }
  private pump(){while(this.active<(this.options.concurrency??3)&&this.queue.length){this.active++;this.queue.shift()!();}}
  private identity(source:string){
    if((this.options.disabled??isPreview)())return;
    try{const url=new URL(source,globalThis.location?.href||'http://localhost/');if(!['http:','https:'].includes(url.protocol)||url.username||url.password)return;url.hash='';
      const scope=(this.options.scope??(()=>accountDatabase('academy-sticker-cache')))();return {scope,url:url.href,key:scope+'\n'+url.href};
    }catch{return;}
  }
  private load(id:{scope:string;url:string;key:string}){
    const existing=this.pending.get(id.key);if(existing)return existing;
    const work=(async():Promise<CachedImage|undefined>=>{
      const saved=await this.read(id.scope,id.url);if(saved)return {blob:saved,persisted:true};
      if((this.failed.get(id.key)??0)>Date.now())return;
      return this.limited(async()=>{
        try{
          const response=await (this.options.fetch??fetch)(localBuiltinStickerUrl(id.url)||'/api/sticker-image?url='+encodeURIComponent(id.url),{credentials:'same-origin',signal:AbortSignal.timeout(20000)});
          if(!response.ok||!/^image\/(png|jpeg|gif|webp)$/i.test(response.headers.get('content-type')?.split(';')[0]||''))throw Error('Image unavailable');
          if(Number(response.headers.get('content-length'))>MAX_IMAGE_BYTES)throw Error('Image too large');
          const reader=response.body?.getReader();if(!reader)throw Error('Empty image');
          const chunks:Uint8Array<ArrayBuffer>[]=[];let size=0;
          try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_IMAGE_BYTES)throw Error('Image too large');chunks.push(value as Uint8Array<ArrayBuffer>);}}finally{await reader.cancel().catch(()=>{});}
          if(!size)throw Error('Empty image');
          const blob=new Blob(chunks,{type:response.headers.get('content-type')!.split(';')[0]});
          return {blob,persisted:await this.save(id.scope,id.url,blob)};
        }catch{this.failed.set(id.key,Date.now()+30000);if(this.failed.size>512)this.failed.delete(this.failed.keys().next().value!);return undefined;}
      });
    })();this.pending.set(id.key,work);void work.finally(()=>this.pending.delete(id.key));return work;
  }
  async warm(source:string){const id=this.identity(source);return id?!!(await this.load(id))?.persisted:false;}
  async contains(source:string){
    const id=this.identity(source);if(!id)return false;
    try{const db=await this.db(id.scope);return await new Promise<boolean>((resolve,reject)=>{const tx=db.transaction('entries'),q=tx.objectStore('entries').getKey(id.url);tx.oncomplete=()=>resolve(q.result!==undefined);tx.onabort=tx.onerror=()=>reject(tx.error);});}catch{return false;}
  }
  async invalidate(source:string){
    const id=this.identity(source);if(!id)return;
    this.failed.set(id.key,Date.now()+30000);
    try{const db=await this.db(id.scope);await new Promise<void>((resolve,reject)=>{const tx=db.transaction(['images','entries'],'readwrite');tx.objectStore('images').delete(id.url);tx.objectStore('entries').delete(id.url);tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(tx.error);});}catch{/* Downloaded cache may be discarded independently of saves. */}
  }
  async acquire(source:string):Promise<ImageHandle|undefined>{
    const id=this.identity(source);if(!id)return;
    let handle=this.handles.get(id.key);
    if(!handle){const result=await this.load(id);if(!result)return;handle=this.handles.get(id.key);if(!handle){handle={url:URL.createObjectURL(result.blob),refs:0};this.handles.set(id.key,handle);}}
    handle.refs++;let released=false;const current=handle;
    return {url:handle.url,release:()=>{if(released)return;released=true;if(--current.refs===0){URL.revokeObjectURL(current.url);this.handles.delete(id.key);}}};
  }
}
export const stickerCache=new StickerCache();
