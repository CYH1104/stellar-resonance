import '../terminal-chat/fixture';
import {nextTick} from 'vue';
import {HttpGateway} from '../../../src/gateway/http';
import {terminalAnchor} from '../../../src/domain/terminalLedger';
import {werewolfRoles,actWerewolf,replayWerewolf,isWolf,type WerewolfGame} from '../../../src/domain/werewolf';
const f=(window as any).fixture;
HttpGateway.prototype.terminal=async (input:any)=>{
 f.calls.push(input);const r=(input.context as any).werewolf;
 if(input.task==='werewolf-council')return {opinions:r.actorIds.map((id:string)=>({id,target:r.choices[0],reason:'我想先听听他的说法。'})),...(!r.humanWolf?{target:r.choices[0]}:{})} as any;
 if(input.task==='werewolf-medicine')return {save:false,poison:null} as any;
 if(input.task==='werewolf-guard'||input.task==='werewolf-shoot'||input.task==='werewolf-vote')return {target:null} as any;
 if(input.task==='werewolf-speak')return {text:'先听听大家怎么说。'} as any;
 return {target:r.choices[0]} as any;
};
f.wolf=async(count=8,long=false,role='villager',mode='speech',version:1|2=2)=>{
 const seats=Array.from({length:count},(_,i)=>({id:i?'npc-'+i:'player',name:i?'同伴'+i:'裴砚'}));
 const roles:WerewolfGame['roles']=version===1?['wolf','wolf','villager','villager','seer','witch']:werewolfRoles(count);roles.splice(roles.indexOf(role as any),1);roles.unshift(role as any);
 let g:WerewolfGame={version,id:'wolf-ui',at:'2026-12-01T10:00:00Z',storyDate:'星历578',anchor:terminalAnchor(f.w.active),seats,roles,actions:[]};
 if(mode==='night'&&['witch','wolf'].includes(role)){
  const target=seats.find((p,i)=>p.id!=='player'&&roles[i]==='villager')!.id,wolves=seats.filter((_,i)=>isWolf(roles[i]));
  g=actWerewolf(g,[{type:'council',opinions:wolves.filter(p=>p.id!=='player').map(p=>({id:p.id,target,reason:'依照公开发言判断。'.repeat(20)})),...(role!=='wolf'?{target}:{})}]);
 }
 if(mode!=='night'){
  const target=seats.find((p,i)=>p.id!=='player'&&roles[i]==='villager')!.id;
  const wolves=seats.filter((_,i)=>isWolf(roles[i]));
  g=actWerewolf(g,[{type:'council',opinions:wolves.filter(p=>p.id!=='player').map(p=>({id:p.id,target,reason:'保留判断'})),...(!wolves.some(p=>p.id==='player')?{target}:{})},...(wolves.some(p=>p.id==='player')?[{type:'knife' as const,target}]:[])]);
  for(const r of ['seer','guard','witch']){const actor=seats.find((_,i)=>roles[i]===r)?.id;if(!actor)continue;g=actWerewolf(g,[r==='seer'?{type:'inspect',actor,target}:r==='guard'?{type:'guard',actor,target:null}:{type:'medicine',actor,save:false,poison:null}]);}
  g=actWerewolf(g,[{type:'dawn'},{type:'speak',actor:target,text:long?'昨夜查验 player 裴砚，我还想听听大家的判断。\n'.repeat(45):'请留意票型。'}]);
  if(mode==='vote'){while(replayWerewolf(g).phase==='speech'){const s=replayWerewolf(g);g=actWerewolf(g,[{type:'speak',actor:s.order[s.index],text:'先听听大家的判断。'}]);}}
 }
 f.w.active.terminal.werewolfGames=[g];f.w.state.characters=seats.filter(p=>p.id!=='player').map(p=>({...p,present:true}));
 f.find('PersonalTerminal').setupState.openWerewolf();await nextTick();f.find('WerewolfRoom').exposed.open(g.id);await nextTick();
};
