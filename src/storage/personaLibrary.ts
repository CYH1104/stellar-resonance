import {cleanAvatarAppearance,type AvatarAppearance} from '../domain/avatarAppearance';
import type {Persona} from '../domain/contracts';
import {normalizePersona,personaLimits} from '../domain/persona';
import {accountDatabase,accountStorage} from './accountScope';
const hiddenSessionsKey='academy:persona-hidden-sessions:v1';
export function hiddenPersonaSessionIds():string[]{try{const value=JSON.parse(accountStorage.getItem(hiddenSessionsKey)||'[]');return Array.isArray(value)?value.filter((id):id is string=>typeof id==='string'):[];}catch{return [];}}
export function hidePersonaSessions(ids:string[]){accountStorage.setItem(hiddenSessionsKey,JSON.stringify([...new Set([...hiddenPersonaSessionIds(),...ids])]));}
export interface PersonaFile {avatarAppearance?:AvatarAppearance;id:string;name:string;persona:Persona;updatedAt:string;portrait?:Blob;avatar?:Blob;useAsHomeImage?:boolean;memo?:string;remark?:string;sourceSessionIds?:string[]}
export function personaLibraryStamp(files:PersonaFile[],draft:PersonaFile|undefined){
 const row=(f:PersonaFile)=>[f.id,f.name,f.persona,f.updatedAt,f.memo,f.remark,f.sourceSessionIds,f.avatarAppearance,f.useAsHomeImage,f.portrait&&[f.portrait.size,f.portrait.type],f.avatar&&[f.avatar.size,f.avatar.type]];
 return JSON.stringify([[...files].sort((a,b)=>a.id.localeCompare(b.id)).map(row),draft&&row(draft)]);
}
type PersonaSession={id:string;persona:Persona;updatedAt:string};
export function personaSourceSessionIds(file:PersonaFile|undefined,sessions:PersonaSession[],known:string[]=[]){
 return [...new Set([...(file?.sourceSessionIds||[]),...known,...(file?sessions.filter(s=>samePersona(s.persona,file.persona)).map(s=>s.id):[])])];
}
export function samePersona(a:Persona,b:Persona){
 const first=normalizePersona(a,false),second=normalizePersona(b,false);
 return (Object.keys(personaLimits) as (keyof typeof personaLimits)[]).every(key=>(first[key]||'')===(second[key]||''));
}
export function personaMediaFile(files:PersonaFile[],session:{id:string;persona:Persona}){
 const linked=files.find(f=>f.sourceSessionIds?.includes(session.id));
 if(linked)return linked;
 return files.find(f=>(f.portrait||f.avatar)&&samePersona(f.persona,session.persona));
}
/** A session is a fallback for an unsaved archive, not a second archive after editing. */
export function personaArchiveEntries(files:PersonaFile[],sessions:PersonaSession[],hidden=hiddenPersonaSessionIds()):PersonaFile[]{
 const linked=new Set(files.flatMap(f=>f.sourceSessionIds||[])),result=[...files];
 for(const session of sessions){
  if(hidden.includes(session.id)||linked.has(session.id)||result.some(f=>samePersona(f.persona,session.persona)))continue;
  result.push({id:'session/'+session.id,name:session.persona.name,persona:session.persona,updatedAt:session.updatedAt});
 }
 return result;
}
export function resolvePersonaArchiveFile(file:PersonaFile,files:PersonaFile[]){
 return files.find(f=>f.id===file.id)||(file.id.startsWith('session/')?files.find(f=>f.sourceSessionIds?.includes(file.id.slice(8))||samePersona(f.persona,file.persona)):undefined)||file;
}
export function validatePersonaTextFile(name:string,size:number){if(!/\.(txt|md)$/i.test(name))throw Error('只能导入 .txt 或 .md 人设文件。');if(size>256*1024)throw Error('文件不能超过 256KB。');}
type Kind='portrait'|'avatar';
type Stored=PersonaFile&{split?:Kind[],mediaFromFile?:boolean};
export function personaId(){return crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')}
function storageReason(e:unknown){
 const name=(e as Error)?.name;
 if(name==='QuotaExceededError')return '浏览器存储空间不足，请先导出文字，再释放设备空间。';
 if(name==='SecurityError'||name==='NotAllowedError')return '浏览器禁止本地存储，请检查权限。';
 return name==='Error'?(e as Error).message:'请先导出文字，再重试保存（'+(name||'未知错误')+'）。';
}
function hydrate(rows:Stored[],editor:Stored|undefined,media:{id:string;kind:Kind;blob:Blob}[]){
 const files=rows.map(({split,...file})=>{
  for(const kind of split||[]){const item=media.find(m=>m.id===file.id&&m.kind===kind);if(!item?.blob)throw Error('人设图片记录缺失，已停止覆盖。');file[kind]=item.blob;}
  return file;
 });
 let draft:PersonaFile|undefined;
 if(editor){const {mediaFromFile,...copy}=editor;draft=copy;if(mediaFromFile){const f=files.find(f=>f.id===copy.id);draft.portrait=f?.portrait;draft.avatar=f?.avatar;if(f)draft.avatarAppearance=f.avatarAppearance;}}
 return {files,draft};
}

export class PersonaLibrary {
  private db?:Promise<IDBDatabase>;
  private open(){
    if(this.db)return this.db;
    let settled=false;
    const opening=new Promise<IDBDatabase>((resolve,reject)=>{
      const r=indexedDB.open(accountDatabase('stellar-persona-library'),2);
      const fail=(text:string)=>{settled=true;reject(Error(text));};
      r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('files'))r.result.createObjectStore('files',{keyPath:'id'});if(!r.result.objectStoreNames.contains('drafts'))r.result.createObjectStore('drafts');};
      r.onblocked=()=>fail('人物档案库更新被其他页面占用，请关闭其他游戏标签页后重试保存。');
      r.onsuccess=()=>{if(settled){r.result.close();return;}r.result.onclose=()=>{if(this.db===opening)this.db=undefined;};r.result.onversionchange=()=>{r.result.close();this.db=undefined;};resolve(r.result);};
      r.onerror=()=>fail('无法打开本机人物档案库，请检查浏览器存储权限后重试。');
    });
    this.db=opening;
    void opening.catch(()=>{if(this.db===opening)this.db=undefined;});
    return opening;
  }
  async readDraft(){return (await this.readBackupState()).draft;}
  async readBackupState():Promise<{files:PersonaFile[];draft:PersonaFile|undefined;revision:string}>{
    const db=await this.open();return new Promise((resolve,reject)=>{
      const t=db.transaction(['files','drafts']),d=t.objectStore('drafts'),files=t.objectStore('files').getAll(),draft=d.get('editor'),revision=d.get('backup-revision'),media=d.getAll();
      t.oncomplete=()=>{try{resolve({...hydrate(files.result,draft.result,media.result),revision:revision.result||''})}catch(e){reject(e)}};t.onerror=t.onabort=()=>reject(Error('人设备份读取失败'));
    });
  }
  async saveDraft(file:PersonaFile){const safe={...file,persona:{...file.persona},sourceSessionIds:[...(file.sourceSessionIds||[])],avatarAppearance:cleanAvatarAppearance(file.avatarAppearance)};const db=await this.open();await new Promise<void>((resolve,reject)=>{const t=db.transaction('drafts','readwrite');t.objectStore('drafts').put(safe,'editor');t.objectStore('drafts').put(personaId(),'backup-revision');t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('人设草稿保存失败'));});}
  async list(){return (await this.readBackupState()).files.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));}
  async save(file:PersonaFile){if(file.memo!==undefined&&typeof file.memo!=='string')throw Error('备忘录格式不正确');const safe={...file,avatarAppearance:cleanAvatarAppearance(file.avatarAppearance),persona:normalizePersona(file.persona)};const db=await this.open();await new Promise<void>((resolve,reject)=>{const t=db.transaction(['files','drafts'],'readwrite');t.objectStore('files').put(safe);for(const k of ['portrait','avatar'])t.objectStore('drafts').delete(['media',safe.id,k]);t.objectStore('drafts').put(personaId(),'backup-revision');t.oncomplete=()=>{if(typeof window!=='undefined')window.dispatchEvent(new Event('academy:persona-avatar-updated'));resolve();};t.onerror=t.onabort=()=>reject(Error('档案保存失败，当前文字仍保留'));});}
  private async editorWrite(action:(f:IDBObjectStore,d:IDBObjectStore,current:Stored|undefined,revision:string)=>void,id:string){
    for(let attempt=0;;attempt++){
      try{
        const db=await this.open();
        return await new Promise<void>((resolve,reject)=>{
          const tx=db.transaction(['files','drafts'],'readwrite'), f=tx.objectStore('files'), d=tx.objectStore('drafts');
          let failure:unknown;
          tx.oncomplete=()=>resolve();
          tx.onabort=()=>reject(failure||tx.error||new DOMException('保存中断','AbortError'));
          const current=f.get(id), revision=d.get('backup-revision');
          revision.onsuccess=()=>{
            try{action(f,d,current.result,revision.result);}
            catch(e){failure=e;tx.abort();}
          };
        });
      }catch(e){
        if(attempt||!['AbortError','InvalidStateError','UnknownError'].includes((e as Error).name))throw e;
        const old=this.db;this.db=undefined;void old?.then(db=>db.close(),()=>{});
      }
    }
  }
  async saveEditor(file:PersonaFile,expected?:PersonaFile){
    const safe={...file,persona:normalizePersona(file.persona),sourceSessionIds:[...(file.sourceSessionIds||[])],avatarAppearance:cleanAvatarAppearance(file.avatarAppearance)};
    const {portrait,avatar,...text}=safe,token=personaId();
    const check=(current?:Stored)=>{
      if(current?.updatedAt!==expected?.updatedAt||expected&&expected.id!==safe.id)throw Error('人设已被其他页面修改或删除，请先导出文字，未覆盖档案。');
    };
    try{await this.editorWrite((_,d,current)=>{
      check(current);d.put({...text,mediaFromFile:true},'editor');d.put(token,'backup-revision');
    },safe.id);}catch(e){throw Error('草稿未保存，'+storageReason(e));}
    let saved:PersonaFile=safe,warning='';
    const commit=(keepOld:boolean)=>this.editorWrite((files,d,current,revision)=>{
      check(current);if(revision!==token)throw Error('保存期间档案库有变动，请重试。');
      const next={...text,sourceSessionIds:[...new Set([...safe.sourceSessionIds,...(current?.sourceSessionIds||[])])]};
      if(keepOld){
        next.avatarAppearance=cleanAvatarAppearance(current?.avatarAppearance);next.useAsHomeImage=current?.useAsHomeImage;
        files.put({...current,...next});saved={...next,portrait:expected?.portrait,avatar:expected?.avatar};
      }else{
        const keys:Kind[]=[];
        for(const kind of ['portrait','avatar'] as const){
          const blob=safe[kind];if(current?.split&&expected?.[kind]===blob){if(blob)keys.push(kind);continue;}
          const key=['media',safe.id,kind];
          if(!blob){if(current?.split?.includes(kind))d.delete(key);continue;}
          keys.push(kind);d.put({id:safe.id,kind,blob},key);
          const read=d.get(key);read.onsuccess=()=>{if(read.result?.blob?.size!==blob.size)d.transaction.abort();};
        }
        files.put({...next,split:keys});saved={...next,portrait,avatar};
      }
      d.put({...next,mediaFromFile:true},'editor');d.put(personaId(),'backup-revision');
    },safe.id);
    try{await commit(false);}catch(e){
      if(!(portrait||avatar||expected?.portrait||expected?.avatar))throw Error('档案未保存，'+storageReason(e));
      try{await commit(true);}catch(second){throw Error('档案未保存，'+storageReason(second));}
      warning='文字已保存，图片更新未完成，原有图片已保留。'+storageReason(e);
    }
    if(typeof window!=='undefined')window.dispatchEvent(new Event('academy:persona-avatar-updated'));
    return {file:saved,warning};
  }


  async clearDraft(){const db=await this.open();await new Promise<void>((resolve,reject)=>{const t=db.transaction('drafts','readwrite');t.objectStore('drafts').delete('editor');t.objectStore('drafts').put(personaId(),'backup-revision');t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('清除人设草稿失败'));});}
  /** Append an association to the current record; never overwrite a newer editor's text/media. */
  async linkSession(fileId:string,session:PersonaSession){
    const db=await this.open();await new Promise<void>((resolve,reject)=>{
      const t=db.transaction(['files','drafts'],'readwrite'),files=t.objectStore('files'),request=files.get(fileId);let stale=false;
      request.onsuccess=()=>{const current=request.result as PersonaFile|undefined;if(!current||!samePersona(current.persona,session.persona)){stale=true;t.abort();return;}files.put({...current,sourceSessionIds:[...new Set([...(current.sourceSessionIds||[]),session.id])]});t.objectStore('drafts').put(personaId(),'backup-revision');};
      t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error(stale?'人设已被修改或删除，未覆盖档案。':'人设关联保存失败，已建立的存档仍保留。'));
    });
    if(typeof window!=='undefined')window.dispatchEvent(new Event('academy:persona-avatar-updated'));
  }
  async replace(files:PersonaFile[],draft:PersonaFile|undefined,expected:string,expectedRevision?:string){
    const db=await this.open(),nextRevision=personaId();await new Promise<void>((resolve,reject)=>{
      const t=db.transaction(['files','drafts'],'readwrite'),f=t.objectStore('files'),d=t.objectStore('drafts');
      const all=f.getAll(),media=d.getAll(),old=d.get('editor'),revision=d.get('backup-revision');let count=0,stale=false;
      const ready=()=>{if(++count!==4)return;try{const state=hydrate(all.result,old.result,media.result);if(personaLibraryStamp(state.files,state.draft)!==expected||expectedRevision!==undefined&&(revision.result||'')!==expectedRevision){stale=true;t.abort();return;}f.clear();for(const file of files)f.put(file);d.clear();if(draft)d.put(draft,'editor');d.put(nextRevision,'backup-revision');}catch{t.abort();}};
      media.onsuccess=all.onsuccess=old.onsuccess=revision.onsuccess=ready;t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error(stale?'人设已被其他页面修改，已停止覆盖，请重新读取备份。':'人设恢复未完成，原资料仍保留。'));
    });
    if(typeof window!=='undefined')window.dispatchEvent(new Event('academy:persona-avatar-updated'));return nextRevision;
  }
  async remove(id:string){const db=await this.open();await new Promise<void>((resolve,reject)=>{const t=db.transaction(['files','drafts'],'readwrite');t.objectStore('files').delete(id);for(const k of ['portrait','avatar'])t.objectStore('drafts').delete(['media',id,k]);t.objectStore('drafts').put(personaId(),'backup-revision');const draft=t.objectStore('drafts').get('editor');draft.onsuccess=()=>{if(draft.result?.id===id)t.objectStore('drafts').delete('editor');};t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('删除失败，请重试'));});}
}

