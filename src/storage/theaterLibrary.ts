import {cleanTheaterLibrary,cleanTheaterLibraryEntry,MAX_THEATER_LIBRARY,type TheaterLibraryEntry} from '../domain/theaterLibrary';

export const theaterLibraryDatabase='stellar-resonance-theater-library-v1';
export const theaterLibraryUpdated='stellar:theater-library-updated';
export const maxTheaterLibraryBytes=5000000;

function serialize(entries:TheaterLibraryEntry[]){
  const text=JSON.stringify({version:1,entries},null,2);
  if(new TextEncoder().encode(text).length>maxTheaterLibraryBytes)throw Error('本地小剧场库最多5MB，请先导出并整理部分库项。');
  return text;
}
function notify(){if(typeof window!=='undefined')window.dispatchEvent(new Event(theaterLibraryUpdated));}

/** Browser-wide templates, intentionally excluded from account and cloud archives. */
export class TheaterLibrary {
  private open():Promise<IDBDatabase>{
    return new Promise((resolve,reject)=>{
      let failed=false;
      const request=indexedDB.open(theaterLibraryDatabase,1);
      request.onupgradeneeded=()=>{request.result.createObjectStore('entries',{keyPath:'id'});};
      request.onblocked=()=>{failed=true;reject(Error('本地小剧场库正被其他页面占用，请关闭旧页面后重试。'));};
      request.onerror=()=>reject(Error('无法打开本地小剧场库，请检查浏览器存储权限。'));
      request.onsuccess=()=>{if(failed){request.result.close();return;}request.result.onversionchange=()=>request.result.close();resolve(request.result);};
    });
  }
  async list():Promise<TheaterLibraryEntry[]>{
    const db=await this.open();
    try{return await new Promise((resolve,reject)=>{
      const transaction=db.transaction('entries'),request=transaction.objectStore('entries').getAll();
      transaction.oncomplete=()=>{try{resolve(cleanTheaterLibrary(request.result).sort((a,b)=>a.theater.title.localeCompare(b.theater.title)));}catch(e){reject(e);}};
      transaction.onerror=transaction.onabort=()=>reject(Error('本地小剧场库读取失败，请重试。'));
    });}finally{db.close();}
  }
  private async append(entries:TheaterLibraryEntry[],skipExisting:boolean){
    const db=await this.open();
    try{return await new Promise<{added:number;skipped:number}>((resolve,reject)=>{
      const transaction=db.transaction('entries','readwrite'),store=transaction.objectStore('entries'),request=store.getAll();
      let failure:unknown,added=0,skipped=0;
      transaction.oncomplete=()=>resolve({added,skipped});
      transaction.onabort=()=>reject(failure||Error('本地小剧场库保存失败，原有库项已保留。'));
      transaction.onerror=()=>{failure||=Error('本地小剧场库保存失败，原有库项已保留。');};
      request.onsuccess=()=>{try{
        const current=cleanTheaterLibrary(request.result),ids=new Set(current.map(entry=>entry.id)),next=[...current];
        for(const entry of entries){
          if(ids.has(entry.id)){if(!skipExisting)throw Error('本地小剧场库中已存在此 ID，请重新加入。');skipped++;continue;}
          ids.add(entry.id);next.push(entry);added++;
        }
        if(next.length>MAX_THEATER_LIBRARY)throw Error('本地小剧场库最多保存 '+MAX_THEATER_LIBRARY+' 个小剧场。');
        serialize(next);
        for(const entry of next.slice(current.length))store.add(entry);
      }catch(e){failure=e;transaction.abort();}};
    });}finally{db.close();}
  }
  async add(value:TheaterLibraryEntry){const entry=cleanTheaterLibraryEntry(value);await this.append([entry],false);notify();}
  async remove(id:string){
    const db=await this.open();
    try{await new Promise<void>((resolve,reject)=>{
      const transaction=db.transaction('entries','readwrite');transaction.objectStore('entries').delete(id);
      transaction.oncomplete=()=>resolve();transaction.onerror=transaction.onabort=()=>reject(Error('删除失败，原有库项已保留，请重试。'));
    });}finally{db.close();}
    notify();
  }
  async exportJson(){return serialize(await this.list());}
  async importJson(text:string){
    if(new TextEncoder().encode(text).length>maxTheaterLibraryBytes)throw Error('文件最多5MB');
    let value:unknown;try{value=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error('本地小剧场库 JSON 格式不正确');}
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('本地小剧场库格式不正确');
    const archive=value as Record<string,unknown>;
    if(archive.version!==1||Object.keys(archive).some(key=>!['version','entries'].includes(key)))throw Error('无法识别的本地小剧场库版本或字段，未导入。');
    const entries=cleanTheaterLibrary(archive.entries),result=await this.append(entries,true);
    if(result.added)notify();return result;
  }
}

