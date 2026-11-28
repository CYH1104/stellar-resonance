import type {Persona} from './contracts';
import {cleanNpcReferences,type NpcReferences} from './npcGeneration.ts';
import {normalizePersona} from './persona.ts';
export interface NpcProfile {version:1;id:string;persona:Persona}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function cleanNpcProfile(value:unknown):NpcProfile {
  if(!object(value)||value.version!==1||Object.keys(value).some(k=>!['version','id','persona'].includes(k))||typeof value.id!=='string'||!/^npc-[a-f0-9-]{36}$/.test(value.id))throw Error('NPC 资料版本或标识无法识别，请更新后再导入');
  const persona=normalizePersona(value.persona);
  if(persona.name.length>80)throw Error('NPC 姓名不能超过 80 字');
  if(JSON.stringify(persona).length>16000)throw Error('NPC 资料不能超过 16000 字，请精简后保存');
  return {version:1,id:value.id,persona};
}
/** Kept in the worldbook's existing opaque extensions, including Tavern JSON export. */
export function npcProfileFromExtra(extra:string):NpcProfile|undefined {
  const raw=JSON.parse(extra||'{}'),value=raw.extensions?.academy_npc;
  return value===undefined?undefined:cleanNpcProfile(value);
}
export interface NpcDraft {version:1;id:string;wish:string;persona:Persona;references?:NpcReferences}
export function cleanNpcDraft(value:unknown):NpcDraft {
  if(!object(value)||value.version!==1||Object.keys(value).some(k=>!['version','id','wish','persona','references'].includes(k))||typeof value.id!=='string'||value.id!==''&&!/^npc-[a-f0-9-]{36}$/.test(value.id)||typeof value.wish!=='string'||value.wish.length>12000)throw Error('NPC 草稿格式无法识别，原草稿已保留');
  return {version:1,id:value.id,wish:value.wish,persona:normalizePersona(value.persona,false),...(value.references===undefined?{}:{references:cleanNpcReferences(value.references)})};
}
