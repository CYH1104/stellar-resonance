/** Build the same bounded roster for the nickname targets and backend validation. */
import type {Session,WorldState,ActorState} from '../domain/contracts';
import {forumActors,needsForumIdentity} from '../domain/forumProfiles.ts';
export function forumIdentityBatches(owner:Session,state:WorldState,ids?:string[]){
 const actors=forumActors(owner,state).filter(a=>a.id!=='player'&&(!ids||ids.includes(a.id))&&needsForumIdentity(owner,a.id));
 const details=new Map<string,Partial<ActorState>>();
 for(const a of [...owner.initial.characters,...owner.turns.flatMap(t=>t.variants[t.selected]?.outcome?.characters||[]),...state.characters,...owner.terminal?.contacts||[],...owner.terminal?.gameNpcs||[]])details.set(a.id,a);
 const batches=[];for(let i=0;i<actors.length;i+=20){const chosen=actors.slice(i,i+20),characters=chosen.map(a=>{const source=details.get(a.id),out:ActorState={id:a.id,name:a.name,present:false};for(const [key,max]of [['identity',200],['relationship',200],['primaryGender',100],['secondaryGender',100],['ability',500],['spiritAnimal',300]] as const){const value=source?.[key];if(typeof value==='string')out[key]=value.slice(0,max);}return out;});batches.push({actorIds:chosen.map(a=>a.id),context:{state:{characters}}});}return batches;
}
