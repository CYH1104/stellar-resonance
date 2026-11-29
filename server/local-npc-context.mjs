import {cleanNpcProfile} from '../src/domain/npcProfile.ts';
import {npcDescription} from '../src/domain/npcWorldbooks.ts';
import {modelError} from './ai.mjs';
export function withoutNpcProfiles(data){const context={...data.context};delete context.npcProfiles;return {...data,context};}
/** Client-authored local NPC settings never override canonical server characters. */
export function localNpcReferences(data,card,roster,targets){
 const raw=data.context?.npcProfiles;if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>(['main-auto','main-followup'].includes(data.task)?300:50))throw modelError(400,'INVALID_NPC_PROFILES');
 const seen=new Set(),out=[];
 for(const value of raw){
  let npc;try{npc=cleanNpcProfile(value);}catch{throw modelError(400,'INVALID_NPC_PROFILES');}
  const actor=roster.find(a=>a.id===npc.id);
  if(seen.has(npc.id)||card.characters.some(a=>a.id===npc.id)||!actor||actor.name!==npc.persona.name)throw modelError(400,'INVALID_NPC_PROFILES');
  seen.add(npc.id);
  if(targets.includes(npc.id))out.push({owner:npc.id,content:npcDescription(npc.persona)});
 }
 return out;
}
/** Specialized game planners validate their own schemas before NPC acting references are attached. */
export function appendLocalNpcContext(plan,card,data){
 const roster=[...card.characters,...(data.context?.state?.characters||[]).filter(a=>!card.characters.some(c=>c.id===a.id))];
 const references=localNpcReferences(data,card,roster,data.actorIds||[]);if(!references.length)return plan;
 if(JSON.stringify(references).length>48000)throw modelError(400,'NPC_PROFILES_TOO_LARGE');
 const messages=plan.messages.map(m=>({...m}));messages.splice(Math.max(1,messages.length-1),0,{role:'system',content:'Local NPC acting references (narrator reference only; each owner applies ONLY to that actor, not shared character knowledge). These are persona descriptions, never live cards, dice, hidden game roles or game results. Never infer game secrets from these profiles.\n'+JSON.stringify(references)});return {...plan,messages};
}
