import type {Preferences,Session,TheaterSetting} from './contracts';
import type {Worldbook} from './worldbooks';
import {cleanWorldbookIds} from './worldbooks.ts';
import {cleanTheaters,defaultTheaters} from './theaters.ts';
import {cleanCustomStatusConfig,customStatusFields,initializeCustomStatusVariables,type CustomStatusConfig} from './customStatus.ts';

export type WorldbookEntryStates=NonNullable<Session['worldbookEntryStates']>;
export type LoreSession=Pick<Session,'worldbookIds'|'worldbookEntryStates'>;
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
export function sessionTheaters(session:Pick<Session,'theaterSettings'>|undefined,preferences:Pick<Preferences,'theaters'>):TheaterSetting[]{
 return session?.theaterSettings??preferences.theaters??cleanTheaters(undefined);
}
// An explicit four-slot layout must not trigger the historical four-to-seven migration.
export function markTheaterLayout(rows:TheaterSetting[]){
 if(rows.length===4&&rows.every((s,i)=>s.slot===i+1))rows[0].layoutVersion=2;
 return rows;
}
export function updateTheaterDefaults(defaults:TheaterSetting[]|undefined,before:TheaterSetting[],after:TheaterSetting[]){
 const rows=new Map(clone(defaults??defaultTheaters()).map(s=>[s.slot,s]));
 for(const old of before)if(old.slot>2&&!after.some(s=>s.slot===old.slot))rows.delete(old.slot);
 for(const s of after){
  const old=before.find(o=>o.slot===s.slot),current=rows.get(s.slot);
  if(old&&old.title===s.title&&old.instruction===s.instruction&&old.kind===s.kind&&old.templateId===s.templateId)continue;
  // Keep player-specific partner, toggles and regex choices out of other games.
  const row:TheaterSetting={...(current||{enabled:false}),slot:s.slot,kind:s.kind,title:s.title,instruction:s.instruction,templateId:s.templateId};
  delete row.charId;rows.set(s.slot,row);
 }
 return cleanTheaters(markTheaterLayout([...rows.values()].sort((a,b)=>a.slot-b.slot)));
}
/** Keep the library shared; only selection and entry switches belong to a save. */
export function effectiveWorldbooks(books:Worldbook[],session:LoreSession):Worldbook[]{
 return books.filter(b=>b.allSessions||session.worldbookIds?.includes(b.id)).map(book=>{
  const states=book.allSessions?undefined:session.worldbookEntryStates?.[book.id];
  return states?{...book,entries:book.entries.map(e=>Object.hasOwn(states,e.id)?{...e,enabled:states[e.id]}:e)}:book;
 });
}
export function cleanWorldbookEntryStates(value:unknown):WorldbookEntryStates{
 if(value===undefined)return {};
 const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
 const id=(v:string)=>!!v&&v.length<=128&&!['__proto__','constructor','prototype'].includes(v);
 if(!object(value)||Object.keys(value).length>40)throw Error('存档世界书开关格式不正确');
 return Object.fromEntries(Object.entries(value).map(([book,entries])=>{
  if(!id(book)||!object(entries)||Object.keys(entries).length>10000||Object.entries(entries).some(([key,v])=>!id(key)||typeof v!=='boolean'))throw Error('存档世界书开关格式不正确');
  return [book,{...entries}];
 })) as WorldbookEntryStates;
}
export interface SessionConfigurationChange {
 id:string;ids:string[];before?:string[];
 theaterSettings?:TheaterSetting[];beforeTheaterSettings?:TheaterSetting[];
 worldbookEntryStates?:WorldbookEntryStates;beforeWorldbookEntryStates?:WorldbookEntryStates;
 customStatusConfig?:CustomStatusConfig;beforeCustomStatusConfig?:CustomStatusConfig;
}
/** Validate everything before writing; callers apply the returned patch only after the transaction succeeds. */
export function sessionConfigurationPatch(session:Session,change:SessionConfigurationChange,preferences:Preferences):Partial<Session>{
 const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
 if(!equal(session.worldbookIds||[],change.before||[]))throw Error('世界书绑定已改变，请重新编辑');
 const ids=cleanWorldbookIds(change.ids);
 if(!ids.every(id=>preferences.worldbooks?.some(b=>b.id===id)))throw Error('世界书绑定无效');
 const patch:Partial<Session>={worldbookIds:ids};
 if(change.theaterSettings!==undefined){
  if(!equal(session.theaterSettings,change.beforeTheaterSettings))throw Error('本存档小剧场设置已改变，请重新编辑');
  patch.theaterSettings=cleanTheaters(change.theaterSettings);
 }
 if(change.worldbookEntryStates!==undefined){
  if(!equal(session.worldbookEntryStates||{},change.beforeWorldbookEntryStates||{}))throw Error('本存档世界书条目开关已改变，请重新编辑');
  patch.worldbookEntryStates=cleanWorldbookEntryStates(change.worldbookEntryStates);
 }
 if(change.customStatusConfig!==undefined){
  if(!equal(session.customStatusConfig,change.beforeCustomStatusConfig))throw Error('本存档自定义状态设置已改变，请重新编辑');
  patch.customStatusConfig=cleanCustomStatusConfig(change.customStatusConfig);
  patch.initial={...session.initial,variables:initializeCustomStatusVariables(session.initial.variables,customStatusFields(patch.customStatusConfig)) as Session['initial']['variables']};
 }
 return clone(patch);
}
