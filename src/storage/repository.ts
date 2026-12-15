import {restoreTerminalPosts} from '../domain/terminalForum';
import {prepareSnapshot} from './prepareSnapshot';
import {forumFields,encodeForum,decodeForum,neededPayloads,forumValidationPayloads,checkPayload,type Payload} from './forumPayloads';
const forumFormat='workspace-records-forum-v2';
import type { Repository, Snapshot } from '../domain/contracts';
import {cleanTheaters} from '../domain/theaters';
import {sessionConfigurationPatch,type SessionConfigurationChange} from '../domain/sessionSettings';
import { backup, parseBackup } from '../domain/story';
import {cleanLocalApiCredentials,type LocalApiCredentials} from './apiCredentials';
import {accountDatabase} from './accountScope';
import {snapshotRows,rowsSnapshot,validateRowKeys,rowKey,rowValue,terminalRows,type SnapshotRows,recordFormat} from './recordSnapshot';
import {validateTerminal} from '../domain/personalTerminal';
import {isTerminalMemoryNote} from '../domain/terminalLedger';
import {cleanEditorDrafts} from '../domain/backupArchive';
export class IndexedDbRepository implements Repository {
  private payloads=new Map<string,Payload>();
  private pendingPayloads=new Map<string,Payload>();
  private forumReadQueue:Promise<void>=Promise.resolve();
  private legacyForum=false;
  private connection?: Promise<IDBDatabase>;
  private loaded=false;
  private readFailed=false;
  private restoreOwner?:string;
  private revision?:number;
  private rows:SnapshotRows=new Map();
  constructor(private name = accountDatabase('stellar-resonance-v1')) {}
  private open(): Promise<IDBDatabase> {
    if(this.connection)return this.connection;
    let failed=false;
    const opening=new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.name, 3);
      request.onupgradeneeded = event => {
        const tx=request.transaction!;if(failed){tx.abort();return;}
        const db=request.result;if(!db.objectStoreNames.contains('workspace'))db.createObjectStore('workspace');
        if(!db.objectStoreNames.contains('records'))db.createObjectStore('records');
        if(!db.objectStoreNames.contains('forum-payloads'))db.createObjectStore('forum-payloads');
        if(!db.objectStoreNames.contains('forum-original'))db.createObjectStore('forum-original');
        if((event as IDBVersionChangeEvent).oldVersion>=2)return;
        const workspace=tx.objectStore('workspace'),records=tx.objectStore('records'),old=workspace.get('snapshot');
        old.onsuccess=()=>{try{
          const value=old.result?parseBackup(old.result):undefined;
          if(value){const rows=snapshotRows(value);validateRowKeys(rows);for(const [key,text]of rows)records.put(text,key);workspace.put(old.result,'legacy-snapshot-before-records');const editors={...(value.archive?.editorDrafts||{}),...(value.archive?.newGameDraft?{'new-game':JSON.stringify(value.archive.newGameDraft)}:{})};if(Object.keys(editors).length)workspace.put(cleanEditorDrafts(editors),'editor-drafts');}
          workspace.put({format:recordFormat,revision:0,initialized:!!value},'record-state');
        }catch{tx.abort();}};
      };
      request.onerror = () => {failed=true;reject(new Error('无法打开本地存档，请检查浏览器存储权限'));};
      request.onblocked = () => {failed=true;reject(new Error('请关闭旧版本网页后重试'));};
      request.onsuccess = () => { const db = request.result;if(failed){db.close();return;} db.onversionchange = () => { db.close(); this.connection=undefined; }; resolve(db); };
    });
    this.connection=opening;
    void opening.catch(()=>{if(this.connection===opening)this.connection=undefined;});
    return opening;
  }
  private encodeRow(row:any,rows:SnapshotRows){
    if(this.legacyForum)return JSON.stringify(row);
    for(const field of forumFields)if(row.value[field]!==undefined){
      const key=rowKey('forum-index',row.value.id,field);
      if(row.value[field]?.$forumIndex!==key)rows.set(key,JSON.stringify(encodeForum(row.value[field],this.pendingPayloads)));
      row.value[field]={$forumIndex:key};
    }
    return JSON.stringify(row);
  }
  private expandRows(rows:SnapshotRows){
    const result=new Map(rows),used=new Set<string>();
    for(const [key,text]of rows)if(JSON.parse(key)[0]==='session'){
      const row=JSON.parse(text);for(const field of forumFields)if(row.value[field]?.$forumIndex){
        const id=rowKey('forum-index',row.value.id,field);if(row.value[field].$forumIndex!==id||Object.keys(row.value[field]).length!==1||!rows.has(id)||used.has(id))throw Error('论坛索引关联损坏，已停止读取和覆盖');
        used.add(id);row.value[field]=JSON.parse(rows.get(id)!);result.delete(id);
      }
      result.set(key,JSON.stringify(row));
    }
    if([...rows.keys()].some(k=>JSON.parse(k)[0]==='forum-index'&&!used.has(k)))throw Error('论坛索引存在未关联记录，已停止读取和覆盖');
    return result;
  }
  private decodeRows(rows:SnapshotRows,skeleton=false){
    const result=this.expandRows(rows);
    for(const [key,text]of result)if(JSON.parse(key)[0]==='session'){
      const row=JSON.parse(text);for(const field of forumFields)if(row.value[field]!==undefined)row.value[field]=decodeForum(row.value[field],this.payloads,skeleton);
      result.set(key,JSON.stringify(row));
    }
    return result;
  }
  loadForum(value:unknown,deep=true,stored=false):Promise<void>{
    const task=this.forumReadQueue.then(()=>this.loadForumNow(value,deep,stored));this.forumReadQueue=task.catch(()=>{});return task;
  }
  private async loadForumNow(value:unknown,deep=true,stored=false):Promise<void>{
    const refs=neededPayloads(value,deep,new Map(),stored),wanted=[...refs.values()].filter(r=>!this.payloads.has(r.$forumPayload));if(!wanted.length)return;
    const db=await this.open();
    try{await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(['workspace','forum-payloads'],'readonly'),state=tx.objectStore('workspace').get('record-state');let reason='';const loaded=new Map<string,Payload>();
      state.onsuccess=()=>{if(this.loaded&&state.result?.revision!==this.revision){reason='存档已被其他页面修改，请刷新后重试';tx.abort();}};
      for(const ref of wanted){const q=tx.objectStore('forum-payloads').get(ref.$forumPayload);q.onsuccess=()=>{try{checkPayload(ref,q.result);loaded.set(ref.$forumPayload,q.result);}catch(e){reason=(e as Error).message;tx.abort();}};}
      tx.oncomplete=()=>{for(const [key,payload]of loaded)this.payloads.set(key,payload);resolve();};tx.onabort=tx.onerror=()=>reject(Error(reason||'论坛读取失败，未覆盖存档'));
    });}catch(e){this.readFailed=true;throw e;}
  }
  async loadForumBatch(values:{value:unknown;deep?:boolean}[]){
    const refs=new Map();for(const item of values)neededPayloads(item.value,item.deep!==false,refs);
    await this.loadForum([...refs.values()],true,true);
  }
  /** Migration is staged; the old records remain authoritative until final commit. */
  private async migrateForum(db:IDBDatabase,rows:SnapshotRows,meta:any){
    const raw=rowsSnapshot(rows);if(raw)parseBackup(backup(raw));
    const packed=new Map(rows);for(const [key,text]of rows)if(JSON.parse(key)[0]==='session')packed.set(key,this.encodeRow(JSON.parse(text),packed));
    const generation='legacy-'+meta.revision,entries=[...rows];
    const staged=[...this.pendingPayloads];
    for(let i=0;i<Math.max(entries.length,staged.length);i+=100){
      await new Promise<void>((resolve,reject)=>{const tx=db.transaction(['forum-original','forum-payloads'],'readwrite');
        for(const [key,text]of entries.slice(i,i+100))tx.objectStore('forum-original').put(text,JSON.stringify([generation,key]));
        for(const [key,payload]of staged.slice(i,i+100))tx.objectStore('forum-payloads').put(payload,key);
        tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(Error('迁移暂存失败，原存档未切换'));});
    }
    for(let i=0;i<entries.length;i+=100){await new Promise<void>((resolve,reject)=>{const tx=db.transaction('forum-original'),store=tx.objectStore('forum-original');let reason='';for(const [key,text]of entries.slice(i,i+100)){const q=store.get(JSON.stringify([generation,key]));q.onsuccess=()=>{if(q.result!==text){reason='原始存档副本核对失败';tx.abort();}};}tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(Error(reason||'原始副本读取失败'));});}
    for(const [key,text]of packed)if(JSON.parse(key)[0]==='forum-index')await this.loadForum(JSON.parse(text),true,true);
    const decoded=this.decodeRows(packed);
    if(decoded.size!==rows.size||[...rows].some(([key,text])=>JSON.stringify(JSON.parse(text))!==JSON.stringify(JSON.parse(decoded.get(key)!))))throw Error('论坛迁移核对失败，原存档未切换');
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction(['workspace','records','forum-original'],'readwrite'),w=tx.objectStore('workspace'),q=w.get('record-state'),lock=w.get('restore-lock'),pending=w.get('restore-pending');let n=0,reason='';
      const commit=()=>{if(++n!==3)return;if(q.result?.revision!==meta.revision||q.result?.format!==recordFormat||lock.result?.expires>Date.now()||pending.result){reason='存档已改变或正在恢复，迁移已停止';tx.abort();return;}
        for(const [key,text]of packed)if(rows.get(key)!==text)tx.objectStore('records').put(text,key);
        tx.objectStore('forum-original').put(JSON.stringify(meta),JSON.stringify([generation,'record-state']));
        w.put({...meta,format:forumFormat,revision:meta.revision+1,forumOriginal:generation},'record-state');};q.onsuccess=lock.onsuccess=pending.onsuccess=commit;
      tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(Error(reason||'迁移切换失败，原存档未覆盖'));});
    this.pendingPayloads.clear();return {rows:packed,meta:{...meta,format:forumFormat,revision:meta.revision+1,forumOriginal:generation}};
  }
  async read(lazyForum=false): Promise<Snapshot | undefined> {
    this.readFailed=true;const db=await this.open();
    let {rows,meta}=await new Promise<{rows:SnapshotRows;meta:any}>((resolve,reject)=>{const tx=db.transaction(['workspace','records'],'readonly'),q=tx.objectStore('workspace').get('record-state'),k=tx.objectStore('records').getAllKeys(),v=tx.objectStore('records').getAll();tx.oncomplete=()=>resolve({rows:new Map(k.result.map((key,i)=>[String(key),v.result[i]])),meta:q.result});tx.onabort=tx.onerror=()=>reject(Error('本地存档读取失败'));});
    if(![recordFormat,forumFormat].includes(meta?.format)||!Number.isSafeInteger(meta.revision))throw Error('存档记录版本不兼容');
    validateRowKeys(this.expandRows(rows));if(meta.initialized&&!rows.size)throw Error('存档记录缺失，已停止读取和覆盖');
    this.loaded=false;this.payloads.clear();
    this.legacyForum=meta.format===recordFormat&&meta.forumMigrationDisabled===true;
    if(meta.format===recordFormat&&!this.legacyForum){const migrated=await this.migrateForum(db,rows,meta);rows=migrated.rows;meta=migrated.meta;}
    this.rows=rows;this.revision=meta.revision;if(lazyForum)this.payloads.clear();
    const required=new Map(),validation=new Map();for(const [key,text]of rows)if(JSON.parse(key)[0]==='forum-index'){const index=JSON.parse(text);neededPayloads(index,true,required,true);if(lazyForum)forumValidationPayloads(index,validation);}
    const present=await new Promise<Set<string>>((resolve,reject)=>{const q=db.transaction('forum-payloads').objectStore('forum-payloads').getAllKeys();q.onsuccess=()=>resolve(new Set(q.result.map(String)));q.onerror=()=>reject(Error('论坛目录读取失败'));});
    if([...required.keys()].some(key=>!present.has(key)))throw Error('论坛内容记录缺失，已停止读取和覆盖');
    if(lazyForum&&validation.size)await this.loadForum([...validation.values()],true,true);
    if(!lazyForum)for(const [key,text]of rows)if(JSON.parse(key)[0]==='forum-index')await this.loadForum(JSON.parse(text),true,true);
    const raw=rowsSnapshot(this.decodeRows(rows,lazyForum)),value=raw?parseBackup(backup(raw)):undefined;
    if(lazyForum&&value){
      const expanded=this.expandRows(rows);
      for(const session of value.sessions){
        const row=JSON.parse(expanded.get(rowKey('session',session.id))!);
        for(const field of forumFields)if(row.value[field]!==undefined)(session as any)[field]=decodeForum(row.value[field],this.payloads);
        restoreTerminalPosts(session);
      }
    }
    this.loaded=true;this.readFailed=false;return value;
  }
  async write(value: Snapshot,recoveryFor?:string,completeRestore=false): Promise<void> {
    await this.loadForum(value);const {safe,rows}=await prepareSnapshot(value);for(const [key,text]of rows)if(JSON.parse(key)[0]==='session')rows.set(key,this.encodeRow(JSON.parse(text),rows));if(recoveryFor)for(const [key,text]of this.rows)if(JSON.parse(key)[0]==='forum-index')await this.loadForum(JSON.parse(text),true,true);await this.commitRows(rows,true,{recoveryFor,completeRestore,editorDrafts:safe.archive?.editorDrafts,...(safe.archive?.newGameDraft?{newGameDraft:JSON.stringify(safe.archive.newGameDraft)}:{})});
  }
  /** Existing session only. Validate it completely; preserve every other session and archive row. */
  async writeSession(session:Snapshot['sessions'][number],preferences:Snapshot['preferences']):Promise<boolean>{
    const key=rowKey('session',session.id);
    if(!this.loaded||this.readFailed||!this.rows.has(key)||!this.rows.has(rowKey('workspace')))return false;
    await this.loadForum(session);
    const {safe,rows}=await prepareSnapshot({version:1,sessions:[session],preferences});
    if(JSON.stringify(safe.preferences)!==this.rows.get(rowKey('preferences')))return false;
    rows.delete(rowKey('preferences'));rows.delete(rowKey('workspace'));
    for(const [k,text]of rows)if(JSON.parse(k)[0]==='session')rows.set(k,this.encodeRow(JSON.parse(text),rows));
    const removed=[...this.rows.keys()].filter(k=>JSON.parse(k)[1]===session.id&&!rows.has(k));
    await this.commitRows(rows,false,{removeKeys:removed});return true;
  }
  /** Compatibility rollback keeps the current data, not just the migration-time copy.
   * Database stays v3; deployment rollback must retain this reader or use a portable export.
   */
  async rollbackForumStorage():Promise<void>{
    if(this.readFailed||!this.loaded)throw Error('请先完整读取存档，未执行回退');
    for(const [key,text]of this.rows)if(JSON.parse(key)[0]==='forum-index')await this.loadForum(JSON.parse(text),true,true);
    const decoded=this.decodeRows(this.rows),raw=rowsSnapshot(decoded);if(raw)parseBackup(backup(raw));
    const db=await this.open();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(['workspace','records'],'readwrite'),w=tx.objectStore('workspace'),q=w.get('record-state'),lock=w.get('restore-lock'),pending=w.get('restore-pending');let n=0,reason='';
      const commit=()=>{if(++n!==3)return;if(q.result?.revision!==this.revision||lock.result?.expires>Date.now()||pending.result){reason='其他页面已修改存档或正在恢复，回退停止';tx.abort();return;}
        for(const [key,text]of decoded)tx.objectStore('records').put(text,key);for(const key of this.rows.keys())if(!decoded.has(key))tx.objectStore('records').delete(key);
        w.put({...q.result,format:recordFormat,forumMigrationDisabled:true,revision:q.result.revision+1},'record-state');};q.onsuccess=lock.onsuccess=pending.onsuccess=commit;
      tx.oncomplete=()=>{this.rows=decoded;this.revision!++;this.legacyForum=true;resolve();};tx.onabort=tx.onerror=()=>reject(Error(reason||'回退失败，现有数据保留'));});
  }
  private async commitRows(next:SnapshotRows,replace=false,options:{removeKeys?:string[];recoveryFor?:string;completeRestore?:boolean;credentials?:LocalApiCredentials;editorChange?:{key:string;text:string|null};editorDrafts?:Record<string,string>;newGameDraft?:string}={}){
    if(this.readFailed)throw Error("旧存档读取失败，已禁止覆盖保存；原始记录保留，请更新页面后重新读取。");
    const db=await this.open(),oldRows=this.rows;
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(['workspace','records','forum-payloads'],'readwrite'),workspace=tx.objectStore('workspace'),records=tx.objectStore('records'),state=workspace.get('record-state'),lock=workspace.get('restore-lock'),pending=workspace.get('restore-pending'),editors=options.editorChange||options.editorDrafts||options.newGameDraft?workspace.get('editor-drafts'):undefined;let done=0,reason='',revision=0;
      const commit=()=>{if(++done!==(editors?4:3))return;try{const meta=state.result,owner=this.restoreOwner;if(this.readFailed){reason="旧存档读取失败，已禁止覆盖保存";tx.abort();return;}
        if(![recordFormat,forumFormat].includes(meta?.format)){reason='存档记录版本不兼容';tx.abort();return;}
        if((this.loaded?meta.revision!==this.revision:meta.initialized)||lock.result?.expires>Date.now()&&lock.result.owner!==owner||pending.result&&!owner){reason='存档已被其他页面修改或正在恢复，已停止覆盖保存；请导出当前草稿并刷新页面。';tx.abort();return;}
        if(options.completeRestore&&(!owner||lock.result?.owner!==owner||lock.result.expires<=Date.now())){reason='恢复锁已失效，原数据未覆盖。';tx.abort();return;}
        if(options.recoveryFor){const prior=rowsSnapshot(this.decodeRows(oldRows));if(prior)workspace.put(backup(prior),'cloud-recovery:'+options.recoveryFor);}
        for(const [key,payload]of this.pendingPayloads)tx.objectStore('forum-payloads').put(payload,key);
        for(const [key,text]of next)if(oldRows.get(key)!==text)records.put(text,key);
        for(const key of options.removeKeys||[])records.delete(key);
        if(replace)for(const key of oldRows.keys())if(!next.has(key))records.delete(key);
        revision=meta.revision+1;workspace.put({...meta,format:this.legacyForum?recordFormat:forumFormat,revision,initialized:next.has(rowKey('workspace'))||oldRows.has(rowKey('workspace'))||!!options.credentials||!!options.editorChange},'record-state');
        if(options.credentials)workspace.put(options.credentials,'api-credentials');
        if(editors){const old=cleanEditorDrafts(editors.result||{}),drafts:Record<string,string>=options.editorDrafts?{...options.editorDrafts,...(old['new-game']?{'new-game':old['new-game']}:{})}:{...old};if(options.newGameDraft!==undefined)drafts['new-game']=options.newGameDraft;if(options.editorChange){if(options.editorChange.text===null)delete drafts[options.editorChange.key];else drafts[options.editorChange.key]=options.editorChange.text;}workspace.put(cleanEditorDrafts(drafts),'editor-drafts');}
        if(options.completeRestore)workspace.delete('restore-pending');
        }catch(e){reason=e instanceof Error?e.message:'本地写入失败';tx.abort();}
      };state.onsuccess=lock.onsuccess=pending.onsuccess=commit;if(editors)editors.onsuccess=commit;
      tx.oncomplete=()=>{this.pendingPayloads.clear();this.rows=replace?new Map(next):next.size?new Map([...oldRows,...next]):oldRows;for(const key of options.removeKeys||[])this.rows.delete(key);this.revision=revision;this.loaded=true;resolve();};tx.onerror=tx.onabort=()=>reject(Error(reason||'本地保存失败，请导出备份并检查存储空间'));
    });
  }
  async writeForumSession(session:import('../domain/contracts').Session,fields:readonly (typeof forumFields[number])[]=forumFields){
    const key=rowKey('session',session.id),row=rowValue(this.rows,key);
    for(const field of [...fields,'updatedAt'] as const){if(session[field]===undefined)delete row.value[field];else row.value[field]=session[field];}
    const next:SnapshotRows=new Map();next.set(key,this.encodeRow(row,next));
    if(session.terminal&&this.rows.has(rowKey('terminal',session.id))){const tk=rowKey('terminal',session.id),terminal=rowValue(this.rows,tk);terminal.value.forumProfiles=session.terminal.forumProfiles;next.set(tk,JSON.stringify(terminal));}
    if(session.terminal&&!row.terminal){for(const [k,v]of terminalRows(session.terminal,session.id))next.set(k,v);row.terminal=true;next.set(key,this.encodeRow(row,next));}
    const removed=fields.filter(field=>session[field]===undefined).map(field=>rowKey('forum-index',session.id,field));
    await this.commitRows(next,false,{removeKeys:removed});
  }
  async writeInputDraft(sessionId:string,text:string){if(typeof text!=='string'||text.length>16000)throw Error('输入草稿不正确');const key=rowKey('session',sessionId),row=rowValue(this.rows,key);row.value.draftInput=text;await this.commitRows(new Map([[key,JSON.stringify(row)]]));}
  async readEditorDrafts():Promise<Record<string,string>>{const db=await this.open();return new Promise((resolve,reject)=>{const q=db.transaction('workspace').objectStore('workspace').get('editor-drafts');q.onsuccess=()=>{try{resolve(cleanEditorDrafts(q.result||{}));}catch(e){reject(e);}};q.onerror=()=>reject(Error('编辑草稿读取失败'));});}
  async writeEditorDraft(key:string,text:string|null){cleanEditorDrafts({[key]:text??''});await this.commitRows(new Map(),false,{editorChange:{key,text}});}
  async writeConfiguration(preferences:Snapshot['preferences'],credentials:LocalApiCredentials,bindings:SessionConfigurationChange[]=[]){
    const safe=parseBackup(backup({version:1,sessions:[],preferences})).preferences;
    const rows=this.rows.has(rowKey('workspace'))?new Map([[rowKey('preferences'),JSON.stringify(safe)]]):snapshotRows({version:1,sessions:[],preferences:safe});
    // Pin legacy saves to their original defaults before any default-setting edit.
    const previousPreferences=this.rows.has(rowKey('preferences'))?rowValue(this.rows,rowKey('preferences')):safe;
    for(const [key,text]of this.rows){
      if(JSON.parse(key)[0]!=='session')continue;
      const row=JSON.parse(text);
      if(row.value.theaterSettings===undefined){row.value.theaterSettings=cleanTheaters(previousPreferences.theaters);rows.set(key,JSON.stringify(row));}
    }
    for(const binding of bindings){
      const key=rowKey('session',binding.id),row=rowValue(rows.has(key)?rows:this.rows,key);
      Object.assign(row.value,sessionConfigurationPatch(row.value,binding,safe));rows.set(key,JSON.stringify(row));
    }
    await this.commitRows(rows,false,{credentials:cleanLocalApiCredentials(credentials)});
  }
  async writeTerminalSession(session:import('../domain/contracts').Session){
    if(!session.terminal)return;validateTerminal(session.terminal);
    const next=new Map(this.rows),key=rowKey('session',session.id),header=rowValue(next,key),fragments=terminalRows(session.terminal,session.id);
    const types=new Set(['terminal','conversation','message','room','round','divination']);for(const record of next.keys()){const [type,sid]=JSON.parse(record);if(sid===session.id&&types.has(type))next.delete(record);}
    for(const [key,value]of fragments)next.set(key,value);header.terminal=true;
    const notes=session.memories.filter(isTerminalMemoryNote),kept=header.memories.filter((id:string)=>{const old=rowValue(next,id);if(isTerminalMemoryNote(old)){next.delete(id);return false;}return true;});
    header.memories=[...kept,...notes.map(m=>{const id=rowKey('memory',session.id,m.id);next.set(id,JSON.stringify(m));return id;})];next.set(key,JSON.stringify(header));await this.commitRows(next,true);
  }
  async prepareCloudRecovery(value:Snapshot):Promise<void>{
    const text=backup(value);parseBackup(text);const db=await this.open();
    await new Promise<void>((resolve,reject)=>{const tx=db.transaction('workspace','readwrite'),store=tx.objectStore('workspace');let stale=false;const current=store.get('record-state');current.onsuccess=()=>{if(current.result?.revision!==this.revision){stale=true;tx.abort();return;}store.put(text,'cloud-recovery:workspace');store.put(true,'restore-pending');};tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(Error(stale?'存档已被其他页面修改，已停止恢复。':'恢复前备份保存失败，原数据未覆盖。'));});
  }
  async lockRestore():Promise<()=>Promise<void>>{
    const db=await this.open(),owner=crypto.randomUUID();
    const lease=(release=false)=>new Promise<void>((resolve,reject)=>{const t=db.transaction('workspace','readwrite'),store=t.objectStore('workspace'),q=store.get('restore-lock');let blocked=false;q.onsuccess=()=>{const old=q.result;if(release){if(old?.owner===owner)store.delete('restore-lock');return;}if(old&&old.owner!==owner&&old.expires>Date.now()){blocked=true;t.abort();return;}store.put({owner,expires:Date.now()+120000},'restore-lock');};t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error(blocked?'另一页面正在恢复备份，请等待完成后再试。':'恢复锁写入失败，请重试。'));});
    await lease();this.restoreOwner=owner;const timer=setInterval(()=>{void lease().catch(()=>{});},15000);
    return async()=>{clearInterval(timer);if(this.restoreOwner===owner)this.restoreOwner=undefined;await lease(true);};
  }
  async hasInterruptedRestore():Promise<boolean>{if(typeof indexedDB==='undefined')return false;const db=await this.open();return new Promise((resolve,reject)=>{const q=db.transaction('workspace').objectStore('workspace').get('restore-pending');q.onsuccess=()=>resolve(q.result===true);q.onerror=()=>reject(Error('恢复状态读取失败'));});}
  async clearInterruptedRestore():Promise<void>{const db=await this.open();await new Promise<void>((resolve,reject)=>{const t=db.transaction('workspace','readwrite');t.objectStore('workspace').delete('restore-pending');t.oncomplete=()=>resolve();t.onerror=t.onabort=()=>reject(Error('恢复状态保存失败'));});}
  async readCloudRecovery(id:string):Promise<Snapshot|undefined>{
    const db=await this.open();return new Promise((resolve,reject)=>{const request=db.transaction('workspace','readonly').objectStore('workspace').get('cloud-recovery:'+id);request.onsuccess=()=>{try{resolve(request.result?parseBackup(request.result):undefined);}catch(e){reject(e);}};request.onerror=()=>reject(Error('无法读取覆盖前备份。'));});
  }
  async readApiCredentials():Promise<LocalApiCredentials|undefined>{
    const db=await this.open();
    return new Promise((resolve,reject)=>{
      const request=db.transaction('workspace','readonly').objectStore('workspace').get('api-credentials');
      request.onsuccess=()=>{try{resolve(request.result?cleanLocalApiCredentials(request.result):undefined);}catch(e){reject(e);}};
      request.onerror=()=>reject(new Error('本机 API 凭据读取失败'));
    });
  }
  async writeApiCredentials(value:LocalApiCredentials):Promise<void>{
    await this.commitRows(new Map(),false,{credentials:cleanLocalApiCredentials(value)});
  }
}

