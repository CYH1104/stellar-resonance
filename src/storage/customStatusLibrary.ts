import {cleanCustomStatusTemplates,type CustomStatusTemplate} from '../domain/customStatus';
export const customStatusLibraryDatabase='stellar-resonance-status-library-v1';
export const customStatusLibraryUpdated='stellar:status-library-updated';
export const maxCustomStatusLibraryEntries=100;
export const maxCustomStatusLibraryBytes=2_000_000;
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
export {cleanCustomStatusTemplate,cleanCustomStatusTemplates} from '../domain/customStatus';
function serialized(entries:CustomStatusTemplate[]){const text=JSON.stringify({version:1,entries},null,2);if(new TextEncoder().encode(text).length>maxCustomStatusLibraryBytes)throw Error('状态栏模板库最多2MB');return text;}
function notify(){if(typeof window!=='undefined')window.dispatchEvent(new Event(customStatusLibraryUpdated));}
export class CustomStatusLibrary{
 private open():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const req=indexedDB.open(customStatusLibraryDatabase,1);req.onupgradeneeded=()=>req.result.createObjectStore('entries',{keyPath:'id'});req.onblocked=()=>reject(Error('状态栏模板库正被其他页面占用'));req.onerror=()=>reject(Error('无法打开状态栏模板库'));req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};});}
 async list():Promise<CustomStatusTemplate[]>{const db=await this.open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('entries'),req=tx.objectStore('entries').getAll();tx.oncomplete=()=>{try{resolve(cleanCustomStatusTemplates(req.result).sort((a,b)=>a.name.localeCompare(b.name)));}catch(error){reject(error);}};tx.onerror=tx.onabort=()=>reject(Error('状态栏模板库读取失败'));});}finally{db.close();}}
 async merge(incoming:unknown,replaceExisting=false):Promise<{added:number;updated:number;skipped:number}>{
  const rows=cleanCustomStatusTemplates(incoming);serialized(rows);const db=await this.open();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('entries','readwrite'),store=tx.objectStore('entries'),req=store.getAll();let result={added:0,updated:0,skipped:0},failure:unknown;tx.oncomplete=()=>{notify();resolve(result);};tx.onabort=()=>reject(failure||Error('状态栏模板合并失败，原模板库已保留'));tx.onerror=()=>{failure||=Error('状态栏模板合并失败');};req.onsuccess=()=>{try{const current=cleanCustomStatusTemplates(req.result),map=new Map(current.map(row=>[row.id,row]));for(const row of rows){if(map.has(row.id)){if(replaceExisting){store.put(row);result.updated++;}else result.skipped++;}else{store.add(row);result.added++;}}if(map.size+result.added>maxCustomStatusLibraryEntries)throw Error('状态栏模板库最多100项');serialized([...Array.from(map.values()).filter(row=>!rows.some(incomingRow=>incomingRow.id===row.id)),...rows]);}catch(error){failure=error;tx.abort();}};});}finally{db.close();}
 }
 async replaceAll(incoming:unknown):Promise<void>{const rows=cleanCustomStatusTemplates(incoming);serialized(rows);const db=await this.open();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('entries','readwrite'),store=tx.objectStore('entries');store.clear();for(const row of rows)store.put(row);tx.oncomplete=()=>{notify();resolve();};tx.onabort=tx.onerror=()=>reject(Error('状态栏模板库恢复失败'));});}finally{db.close();}}
 async export():Promise<string>{const entries=await this.list();return serialized(entries);}
 async import(text:string,replaceExisting=false){if(new TextEncoder().encode(text).length>maxCustomStatusLibraryBytes)throw Error('导入文件超过2MB');const value=JSON.parse(text);if(!object(value)||value.version!==1||Object.keys(value).some(key=>!['version','entries'].includes(key)))throw Error('状态栏模板文件版本不支持');return this.merge(value.entries,replaceExisting);}
}
