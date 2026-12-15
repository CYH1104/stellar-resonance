import {effectiveWorldbooks, type WorldbookEntryStates} from '../domain/sessionSettings';
import {npcStoryWorldbooks} from '../domain/npcWorldbooks';
import {computed,ref,type ComputedRef} from 'vue';
import type {Preferences,Session} from '../domain/contracts';
import {stateAt} from '../domain/story';
import {runWorldbooks} from '../domain/worldbookRunner';
import {cleanWorldbooks,cleanWorldbookIds,importWorldbook,exportWorldbook,newWorldbook,resolveWorldbooks,worldbookImportReview,type Worldbook,type WorldEntry} from '../domain/worldbooks';
export function useWorldbooks(p:Preferences,active:ComputedRef<Session|undefined>,sessions:()=>Session[],locked:()=>boolean,save:()=>Promise<void>,problem:(s:string)=>void,notice:(s:string)=>void,download:(name:string,text:string)=>void){
  const selectedWorldbookId=ref('');
  const worldbookImportQueue=ref<{book:Worldbook;rows:ReturnType<typeof worldbookImportReview>;disabled:string[]}[]>([]);
  const worldbookImportPending=computed(()=>worldbookImportQueue.value[0]);
  function cancelWorldbookImport(){if(!locked())worldbookImportQueue.value.shift();}
  function confirmWorldbookImport(){attempt(()=>{const pending=worldbookImportPending.value;if(!pending)return;const disabled=new Set(pending.disabled);const book={...pending.book,entries:pending.book.entries.map(e=>({...e,enabled:disabled.has(e.id)?false:e.enabled}))};attach(book);worldbookImportQueue.value.shift();notice(`已导入世界书「${book.name}」，共 ${book.entries.length} 条`);});}
  const worldbooks=computed(()=>(p.worldbooks||[]).map(book=>{
    const states=book.allSessions?undefined:active.value?.worldbookEntryStates?.[book.id];
    return states?{...book,entries:book.entries.map(e=>Object.hasOwn(states,e.id)?{...e,enabled:states[e.id]}:e)}:book;
  }));
  const currentWorldbook=computed(()=>worldbooks.value.find(b=>b.id===selectedWorldbookId.value)||worldbooks.value[0]);
  const localWorldbookIds=computed(()=>active.value?.worldbookIds||(!active.value?p.defaultWorldbookIds||[]:[]));
  const boundWorldbookIds=computed(()=>[...new Set([...localWorldbookIds.value,...worldbooks.value.filter(b=>b.allSessions).map(b=>b.id)])]);
  function preserveEntrySwitches(book:Worldbook,entryIds=book.entries.map(e=>e.id)){
    const selected=new Set(entryIds),baseline=Object.fromEntries(book.entries.filter(e=>selected.has(e.id)).map(e=>[e.id,e.enabled]));
    for(const session of sessions()){
      const states=session.worldbookEntryStates||{},own=states[book.id]||{};
      session.worldbookEntryStates={...states,[book.id]:{...baseline,...own}};
    }
  }
  function setWorldbookGlobal(id:string,enabled:boolean){attempt(()=>{const visible=worldbooks.value.find(b=>b.id===id),original=(p.worldbooks||[]).find(b=>b.id===id);if(enabled&&original&&!original.allSessions)preserveEntrySwitches(original);p.worldbooks=cleanWorldbooks((p.worldbooks||[]).map(b=>b.id===id?{...b,allSessions:enabled,...(enabled&&visible?{entries:visible.entries}:{})}:b));});}
  function setWorldEntryEnabled(bookId:string,id:string,enabled:boolean){attempt(()=>{
    const book=(p.worldbooks||[]).find(b=>b.id===bookId);if(!book)return;
    if(active.value&&!book.allSessions){const states:WorldbookEntryStates=active.value.worldbookEntryStates||{};active.value.worldbookEntryStates={...states,[bookId]:{...states[bookId],[id]:enabled}};}
    else {if(!book.allSessions)preserveEntrySwitches(book,[id]);p.worldbooks=cleanWorldbooks((p.worldbooks||[]).map(b=>b.id===bookId?{...b,entries:b.entries.map(e=>e.id===id?{...e,enabled}:e)}:b));}
  });}
  function attempt(fn:()=>void){if(locked())return;try{fn();problem('');void save();}catch(e){problem(e instanceof Error?e.message:'世界书操作失败');}}
  function bindWorldbook(id:string,enabled:boolean){attempt(()=>{if(worldbooks.value.find(b=>b.id===id)?.allSessions)return;const ids=localWorldbookIds.value.filter(x=>x!==id);if(enabled)ids.push(id);if(active.value){active.value.worldbookIds=cleanWorldbookIds(ids);active.value.updatedAt=new Date().toISOString();}else p.defaultWorldbookIds=cleanWorldbookIds(ids);});}
  function attach(book:Worldbook){p.worldbooks=cleanWorldbooks([...(p.worldbooks||[]),book]);selectedWorldbookId.value=book.id;const ids=[...localWorldbookIds.value,book.id];if(active.value)active.value.worldbookIds=ids;else p.defaultWorldbookIds=ids;}
  function importUserWorldbook(text:string,name:string){attempt(()=>{const book=importWorldbook(text,name),rows=worldbookImportReview(book);if(rows.length){worldbookImportQueue.value.push({book,rows,disabled:rows.filter(r=>r.recommended).map(r=>r.entry.id)});notice('请确认世界书条目开关后再导入');return;}attach(book);notice(`已导入世界书「${book.name}」，共 ${book.entries.length} 条`);});}
  function addWorldbook(){attempt(()=>attach(newWorldbook()));}
  function duplicateWorldbook(){attempt(()=>{const book=currentWorldbook.value;if(!book)return;attach({...JSON.parse(JSON.stringify(book)),allSessions:false,id:crypto.randomUUID(),name:book.name+'（副本）'});});}
  function removeWorldbook(id:string){attempt(()=>{p.worldbooks=(p.worldbooks||[]).filter(b=>b.id!==id);p.defaultWorldbookIds=(p.defaultWorldbookIds||[]).filter(x=>x!==id);for(const s of sessions()){s.worldbookIds=(s.worldbookIds||[]).filter(x=>x!==id);if(s.worldbookEntryStates){const states={...s.worldbookEntryStates};delete states[id];s.worldbookEntryStates=states;}}notice('世界书已删除');});}
  function updateWorldbook(value:Worldbook){attempt(()=>{p.worldbooks=cleanWorldbooks((p.worldbooks||[]).map(b=>b.id===value.id?{...value,entries:value.entries.map(e=>({...e,enabled:b.entries.find(old=>old.id===e.id)?.enabled??e.enabled}))}:b));});}
  function saveWorldEntry(bookId:string,entry:WorldEntry){attempt(()=>{const book=(p.worldbooks||[]).find(b=>b.id===bookId);if(!book)return;const original=book.entries.find(e=>e.id===entry.id);if(active.value&&!book.allSessions){const states=active.value.worldbookEntryStates||{};active.value.worldbookEntryStates={...states,[bookId]:{...states[bookId],[entry.id]:entry.enabled}};entry={...entry,enabled:original?.enabled??entry.enabled};}const exists=book.entries.some(e=>e.id===entry.id);const updated={...book,entries:exists?book.entries.map(e=>e.id===entry.id?entry:e):[...book.entries,entry]};p.worldbooks=cleanWorldbooks((p.worldbooks||[]).map(b=>b.id===bookId?updated:b));});}
  function removeWorldEntry(bookId:string,id:string){attempt(()=>{for(const session of sessions())if(session.worldbookEntryStates?.[bookId]){const own={...session.worldbookEntryStates[bookId]};delete own[id];session.worldbookEntryStates={...session.worldbookEntryStates,[bookId]:own};}p.worldbooks=cleanWorldbooks((p.worldbooks||[]).map(b=>b.id===bookId?{...b,entries:b.entries.filter(e=>e.id!==id)}:b));});}
  function exportUserWorldbook(){attempt(()=>{const b=currentWorldbook.value;if(b)download(b.name+'.json',exportWorldbook(b));});}
  return {setWorldbookGlobal,setWorldEntryEnabled,worldbookImportPending,confirmWorldbookImport,cancelWorldbookImport,worldbooks,currentWorldbook,selectedWorldbookId,boundWorldbookIds,bindWorldbook,importUserWorldbook,addWorldbook,duplicateWorldbook,removeWorldbook,updateWorldbook,saveWorldEntry,removeWorldEntry,exportUserWorldbook};
}
export function mergeWorldbookBackup(p:Preferences,incoming:Preferences,sessions:Session[]){
  const mapping=new Map<string,string>(),books=cleanWorldbooks(incoming.worldbooks).map(book=>{const id=crypto.randomUUID();mapping.set(book.id,id);return {...book,id,...(book.allSessions?{allSessions:false}:{})};});
  const merged=cleanWorldbooks([...(p.worldbooks||[]),...books]);
  for(const s of sessions){s.worldbookIds=[...new Set([...(s.worldbookIds||[]),...(incoming.worldbooks||[]).filter(b=>b.allSessions).map(b=>b.id)])].flatMap(id=>mapping.has(id)?[mapping.get(id)!]:[]);if(s.worldbookEntryStates)s.worldbookEntryStates=Object.fromEntries(Object.entries(s.worldbookEntryStates).flatMap(([id,states])=>mapping.has(id)&&!incoming.worldbooks?.some(b=>b.id===id&&b.allSessions)?[[mapping.get(id)!,states]]:[]));}
  p.worldbooks=merged;
}
export function sessionLoreContext(s:Session,index:number,input:string,seed:string,charName:string,generationType='normal'){
  const messages=[s.opening,...s.turns.slice(Math.max(0,index-500),index).flatMap(t=>{const v=t.variants[t.selected];return v?.status==='complete'?[t.input,v.text]:[];}),input];
  const actors=stateAt(s,index).characters;
  // Only data already present in this save; do not fabricate unavailable card fields or
  // expose server-private descriptions, creator notes, or hidden character thoughts.
  const characterDescription=actors.filter(a=>a.present||a.name===charName).map(a=>[a.name,a.identity,a.ability,a.spiritAnimal].filter(Boolean).join('\n')).join('\n');
  return {messages,userName:s.persona.name,charName,persona:Object.values(s.persona).filter(v=>typeof v==='string').join('\n'),seed,actors,characterDescription,scenario:s.opening,generationType};
}
export function sessionLore(p:Preferences,s:Session,index:number,input:string,seed:string,charName:string,generationType='normal'){
  return resolveWorldbooks(npcStoryWorldbooks(effectiveWorldbooks(p.worldbooks||[],s)),sessionLoreContext(s,index,input,seed,charName,generationType));
}
export function sessionLoreAsync(p:Preferences,s:Session,index:number,input:string,seed:string,charName:string,generationType='normal',signal?:AbortSignal){
  return runWorldbooks(npcStoryWorldbooks(effectiveWorldbooks(p.worldbooks||[],s)),sessionLoreContext(s,index,input,seed,charName,generationType),signal);
}
