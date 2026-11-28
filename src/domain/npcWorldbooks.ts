import type {ActorState,Persona} from './contracts';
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
  return {id:profile.id,name:p.name,present:false,affinity:0,identity:(p.identity||'').slice(0,200),primaryGender:(p.primaryGender||'').slice(0,100),secondaryGender:(p.secondaryGender||'').slice(0,100),mentalPowerLevel:(p.mentalPowerLevel||'').slice(0,100),ability:(p.ability||'').slice(0,2000),spiritAnimal:(p.spiritAnimal||'').slice(0,1500)};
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
  const updated={...entry,title:profile.persona.name,keys:[profile.persona.name],content:npcDescription(profile.persona),extra:JSON.stringify(extra)};
  if(existing)book.entries=book.entries.map(e=>e.id===entry.id?updated:e);else book.entries.push(updated);
  if(existing)for(const other of books)other.entries=other.entries.map(e=>{if(npcProfileFromExtra(e.extra)?.id!==id)return e;const raw=JSON.parse(e.extra);raw.extensions={...raw.extensions,academy_npc:profile};return {...e,title:profile.persona.name,keys:[profile.persona.name],content:npcDescription(profile.persona),extra:JSON.stringify(raw)};});
  const cleaned=cleanWorldbooks(books);
  return {books:cleaned,npc:localNpcs(cleaned).find(p=>p.id===id)!};
}
