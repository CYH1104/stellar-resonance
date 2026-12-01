import {actWerewolf,replayWerewolf,werewolfRoles,wolfRole,isWolf,type WerewolfGame,type WolfRole,type WolfAction,type WolfVersion} from '../../src/domain/werewolf.ts';
import {newSession} from '../../src/domain/story.ts';
import {terminalAnchor} from '../../src/domain/terminalLedger.ts';

/** Deterministic seats and legal action histories for rules, wire, and browser checks. */
export function scenario(n=9,playerRole:WolfRole='villager',version:WolfVersion=3):WerewolfGame {
 const session=newSession('狼人杀规则测试',{name:'老师',appearance:'',personality:'',background:''},'开场');
 const roles=werewolfRoles(n,version);roles.splice(roles.indexOf(playerRole),1);roles.unshift(playerRole);
 return {version,id:'rules-'+n,at:'2026-12-01T01:00:00Z',storyDate:'星历578',anchor:terminalAnchor(session),seats:roles.map((_,i)=>({id:i?'p'+i:'player',name:i?'同学'+i:'老师'})),roles,actions:[]};
}
export const seat=(g:WerewolfGame,role:WolfRole)=>g.seats[g.roles.indexOf(role)].id;
export function nightActions(g:WerewolfGame,target:string,{save=false,poison=null,guard=null}:{save?:boolean;poison?:string|null;guard?:string|null}={}):WolfAction[]{
 const s=replayWerewolf(g),wolves=s.alive.filter(id=>isWolf(wolfRole(g,id))),npc=wolves.filter(id=>id!=='player'),actions:WolfAction[]=[];
 if(npc.length)actions.push({type:'council',opinions:npc.map(id=>({id,target,reason:'依据本局发言判断'})),...(!wolves.includes('player')?{target}:{})});
 if(wolves.includes('player'))actions.push({type:'knife',target});
 for(const role of ['seer','guard','witch'] as const){
  const actor=s.alive.find(id=>wolfRole(g,id)===role);if(!actor)continue;
  if(role==='seer')actions.push({type:'inspect',actor,target:s.alive.find(id=>id!==actor)!});
  if(role==='guard')actions.push({type:'guard',actor,target:guard});
  if(role==='witch')actions.push({type:'medicine',actor,save,poison});
 }
 return actions;
}
export function dawn(g:WerewolfGame,target:string,options:Parameters<typeof nightActions>[2]={}){return actWerewolf(g,[...nightActions(g,target,options),{type:'dawn'}]);}
export function speakAll(g:WerewolfGame){
 for(let i=0;i<50;i++){const s=replayWerewolf(g);if(!['speech','lastwords','campaign'].includes(s.phase))return g;g=actWerewolf(g,[{type:'speak',actor:s.order[s.index],text:'我会结合前面的发言判断。'}]);}
 throw Error('speech loop did not terminate');
}
export function nominations(g:WerewolfGame,candidates:string[]=[]){const s=replayWerewolf(g);return actWerewolf(g,[...s.order.map(actor=>({type:'nominate' as const,actor,join:candidates.includes(actor)})),{type:'election-tally'}]);}
export function ballot(g:WerewolfGame,targets:Record<string,string|null>={},election=false){
 const s=replayWerewolf(g);return actWerewolf(g,[...s.order.map(actor=>({type:election?'elect' as const:'vote' as const,actor,target:targets[actor]??null})),{type:election?'election-tally':'tally'}]);
}
export function exile(g:WerewolfGame,target:string|null){g=toVote(g);const s=replayWerewolf(g);return ballot(g,Object.fromEntries(s.order.map(id=>[id,id===target?null:target])));}
export function toVote(g:WerewolfGame){
 for(let i=0;i<50;i++){const s=replayWerewolf(g);if(s.phase==='vote'||s.phase==='complete'||s.phase==='night')return g;
  if(s.phase==='shot')g=actWerewolf(g,[{type:'shoot',actor:s.shots[0],target:null}]);
  else if(s.phase==='badge')g=actWerewolf(g,[{type:'badge',actor:s.sheriff!,target:null}]);
  else if(s.phase==='nominate')g=nominations(g);
  else if(s.phase==='direction')g=actWerewolf(g,[{type:'direction',actor:s.sheriff!,direction:'left'}]);
  else g=speakAll(g);
 }
 throw Error('day did not terminate');
}
export function elected(n=9,role:WolfRole='villager',sheriff='player'){
 let g=scenario(n,role);g=speakAll(dawn(g,seat(g,'wolf')));return nominations(g,[sheriff]);
}
