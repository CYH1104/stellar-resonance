import type {ActorState,Persona,Session} from './contracts';
import {newWorldbook,newWorldEntry,cleanWorldbooks,type Worldbook} from './worldbooks.ts';
import {cleanNpcProfile,npcProfileFromExtra,type NpcProfile} from './npcProfile.ts';
export interface NpcRecord extends NpcProfile {bookId:string;entryId:string;enabled:boolean}
export function localNpcs(books:Worldbook[]=[]):NpcRecord[] {
  const rows=new Map<string,NpcRecord>();
  for(const book of books)for(const entry of book.entries){const profile=npcProfileFromExtra(entry.extra);if(profile&&(!rows.has(profile.id)||!rows.get(profile.id)!.enabled&&entry.enabled))rows.set(profile.id,{...profile,bookId:book.id,entryId:entry.id,enabled:entry.enabled});}
  return [...rows.values()];
}
export function npcDescription(persona:Persona):string {
  const labels:Record<keyof Persona,string>={name:'姓名',identity:'身份',appearance:'外貌',primaryGender:'第一性别',secondaryGender:'第二性别',mentalPowerLevel:'精神力等级',ability:'异能',spiritAnimal:'精神体',spiritName:'精神体姓名',spiritAppearance:'精神体外貌',spiritPersonality:'精神体性格',spiritAbility:'精神体能力',personality:'性格',background:'背景',other:'其他设定',pairingPreference:'配对偏好',rawText:'自定义人设'};
  return Object.entries(labels).flatMap(([key,label])=>persona[key as keyof Persona]?[label+'：'+persona[key as keyof Persona]]:[]).join('\n');
}
export function npcActor(profile:NpcProfile):ActorState {
  const p=profile.persona;
  return {id:profile.id,name:p.name,present:false,identity:(p.identity||'').slice(0,200),primaryGender:(p.primaryGender||'').slice(0,100),secondaryGender:(p.secondaryGender||'').slice(0,100),...(p.mentalPowerLevel?.trim()?{mentalPowerLevel:p.mentalPowerLevel.trim().slice(0,100)}:{}),ability:(p.ability||'').slice(0,2000),spiritAnimal:(p.spiritAnimal||'').slice(0,1500)};
}
export function npcTerminalActors(books:Worldbook[],known:ActorState[],contacts:ActorState[]=[]):ActorState[] {
  const rows=new Map([...known,...contacts.filter(c=>!known.some(a=>a.id===c.id))].map(a=>[a.id,a]));
  for(const p of localNpcs(books).filter(p=>p.enabled)){
    const previous=rows.get(p.id),fresh=npcActor(p);
    rows.set(p.id,previous?{...previous,...fresh,present:previous.present,affinity:previous.affinity,relationship:previous.relationship}:fresh);
  }
  return [...rows.values()];
}
/** Only participating NPCs leave the browser, never the entire local library. */
export function npcRequestProfiles(books:Worldbook[],ids:string[]):NpcProfile[] {
  return localNpcs(books).filter(p=>p.enabled&&ids.includes(p.id)).map(({id,persona})=>({version:1,id,persona}));
}
export function saveNpcWorldbook(source:Worldbook[],id:string,persona:Persona):{books:Worldbook[];npc:NpcRecord} {
  const profile=cleanNpcProfile({version:1,id,persona}),books=cleanWorldbooks(source);
  const existing=localNpcs(books).find(p=>p.id===id);
  let book=existing?books.find(b=>b.id===existing.bookId):books.find(b=>b.name.replace(/\s/g,'')==='NPC世界书');
  if(!book){book={...newWorldbook(),name:'NPC世界书'};books.push(book);}
  const entry=existing?book.entries.find(e=>e.id===existing.entryId)!:newWorldEntry();
  const extra=JSON.parse(entry.extra||'{}');extra.extensions={...extra.extensions,academy_npc:profile};
  const updated={...entry,title:profile.persona.name,keys:[profile.persona.name],constant:true,content:'角色 ID：'+profile.id+'\n'+npcDescription(profile.persona),extra:JSON.stringify(extra)};
  if(existing)book.entries=book.entries.map(e=>e.id===entry.id?updated:e);else book.entries.push(updated);
  if(existing)for(const other of books)other.entries=other.entries.map(e=>{if(npcProfileFromExtra(e.extra)?.id!==id)return e;const raw=JSON.parse(e.extra);raw.extensions={...raw.extensions,academy_npc:profile};return {...e,title:profile.persona.name,keys:[profile.persona.name],constant:true,content:'角色 ID：'+profile.id+'\n'+npcDescription(profile.persona),extra:JSON.stringify(raw)};});
  const cleaned=cleanWorldbooks(books);
  return {books:cleaned,npc:localNpcs(cleaned).find(p=>p.id===id)!};
}

/** Register local authored NPCs once in the same persisted roster as built-in characters.
 * Runtime attitude/presence remain owned by accepted story outcomes. */
export function registerNpcActors(session:Session,books:Worldbook[]):boolean {
 let changed=false;
 for(const profile of localNpcs(books).filter(p=>p.enabled)){
  const fresh=npcActor(profile),old=session.initial.characters.find(a=>a.id===profile.id);
  if(!old){
   // A historical branch may already own this registration. Moving it into initial
   // state would change that branch's replay and potentially apply its affinity twice.
   const declared=session.turns.some(t=>t.variants.some(v=>v.outcome?.characters?.some(a=>a.id===profile.id&&!!a.name)||v.outcome?.mvu?.some(op=>op.path==='/characters/'+profile.id&&['add','insert'].includes(op.op))));
   if(!declared){session.initial.characters.push(fresh);changed=true;}continue;
  }
  for(const key of ['name','identity','primaryGender','secondaryGender','mentalPowerLevel','ability','spiritAnimal'] as const){
   if(old[key]!==fresh[key]){Object.assign(old,{[key]:fresh[key]});changed=true;}
  }
 }
 return changed;
}

/** Old NPC entries also participate in bound story/theater lore, within the usual budget and scopes. */
export function npcStoryWorldbooks(books:Worldbook[]):Worldbook[] {
 return books.map(book=>({...book,entries:book.entries.map(entry=>{
  const profile=npcProfileFromExtra(entry.extra);if(!profile)return entry;
  const prefix='角色 ID：'+profile.id;
  return {...entry,constant:true,content:entry.content.includes(prefix)?entry.content:prefix+'\n'+entry.content};
 })}));
}
