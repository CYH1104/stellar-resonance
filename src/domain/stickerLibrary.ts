import type {Preferences,Session,Snapshot} from './contracts';
import {importStickers,cleanSticker,type TerminalSticker} from './terminalChat.ts';
// Runtime lookup is scoped to the owning workspace. Never copy a catalogue into every save.
const owners=new WeakMap<Session,Preferences>();
export function bindStickerLibrary(s:Session,p:Preferences){owners.set(s,p);}
export function sessionStickers(s:Session){return owners.get(s)?.savedStickers??s.terminal?.stickers??[];}
export function cleanLibrary(input:unknown):TerminalSticker[]{
 // Up to 100 legacy saves of 200 entries. New imports still use the original 200 limit.
 if(!Array.isArray(input)||input.length>20000)throw Error('全局表情包数量不正确');
 const rows=input.map(cleanSticker);
 if(new Set(rows.map(s=>s.name)).size!==rows.length)throw Error('全局表情包名称重复');
 return rows;
}
export function mergeLibraries(lists:TerminalSticker[][]){
 const byName=new Map<string,TerminalSticker>(),seen=new Set<string>();
 for(const list of lists)for(const row of list){
  const key=JSON.stringify([row.name,row.url]);if(seen.has(key))continue;seen.add(key);
  let name=row.name,n=1;
  while(byName.has(name)){const suffix=`（${++n}）`;name=row.name.slice(0,60-suffix.length).replace(/[\uD800-\uDBFF]$/,'')+suffix;}
  byName.set(name,{...row,name});
 }
 return cleanLibrary([...byName.values()]);
}
export function collectStickers(snapshot:Pick<Snapshot,'preferences'|'sessions'>){
 return snapshot.preferences.savedStickers??mergeLibraries(snapshot.sessions.map(s=>s.terminal?.stickers??[]));
}

export function importLibrary(current:TerminalSticker[],input:string){
 const incoming=importStickers([],input);
 const rows=new Map(current.map(row=>[row.name,row]));
 for(const row of incoming)rows.set(row.name,row);
 return cleanLibrary([...rows.values()]);
}
