import type {ActorState} from './contracts';
import {normalizeActorName,validActorId} from './dynamicActors.ts';
export interface GameNpc {version:1;id:string;name:string;identity:string;personality:string}
export type GameNpcDraft=Pick<GameNpc,'name'|'identity'|'personality'>;
const fail=():never=>{throw Error('随机NPC资料格式不正确，原房间保留。');};
const keys=(v:any,allowed:string[])=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))fail();};
function draft(v:any):GameNpcDraft {keys(v,['name','identity','personality']);for(const [key,max]of [['name',30],['identity',160],['personality',500]] as const)if(typeof v[key]!=='string'||!v[key].trim()||v[key].length>max||/[\u0000-\u001f]/u.test(v[key]))fail();return {name:v.name.trim(),identity:v.identity.trim(),personality:v.personality.trim()};}
export function cleanGameNpcResult(raw:unknown,count:number,existingNames:string[]=[]):GameNpcDraft[]{keys(raw,['npcs']);const v=raw as {npcs:unknown[]};if(!Number.isInteger(count)||count<1||count>15||!Array.isArray(v.npcs)||v.npcs.length!==count)fail();const names=new Set(existingNames.map(normalizeActorName));return v.npcs.map(x=>{const p=draft(x),name=normalizeActorName(p.name);if(names.has(name))fail();names.add(name);return p;});}
export function validateGameNpcs(value:unknown):asserts value is GameNpc[]{if(!Array.isArray(value)||value.length>600)return fail();const ids=new Set<string>(),names=new Set<string>();for(const v of value){keys(v,['version','id','name','identity','personality']);if(v.version!==1||!validActorId(v.id)||!v.id.startsWith('game-npc:')||ids.has(v.id))fail();const p=draft({name:v.name,identity:v.identity,personality:v.personality}),name=normalizeActorName(p.name);if(names.has(name))fail();ids.add(v.id);names.add(name);}}
/** Game guests are session data, never entries in an NPC worldbook. */
export function gameNpcActors(npcs:GameNpc[]=[]):ActorState[]{return npcs.map(p=>({id:p.id,name:p.name,identity:p.identity,present:false}));}
