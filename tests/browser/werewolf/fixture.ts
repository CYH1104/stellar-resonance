import '../terminal-chat/fixture';
import {nextTick} from 'vue';
import {HttpGateway} from '../../../src/gateway/http';
import {terminalAnchor} from '../../../src/domain/terminalLedger';
import {werewolfRoles,actWerewolf,replayWerewolf,isWolf,type WerewolfGame} from '../../../src/domain/werewolf';
const f=(window as any).fixture;
HttpGateway.prototype.terminal=async (input:any)=>{
 f.calls.push(input);const r=(input.context as any).werewolf;
 if(input.task==='werewolf-recap')return {text:(r.recap.elimination?.cause==='vote'?'第一轮把我票出去，我还没来得及解释。':'老师，我当时是按那些发言来判断的。')+'现在知道各自身份，再想想确实挺有意思。'.repeat(35)} as any;
 if(input.task==='werewolf-office')return (r.view.phase==='nominate'?{join:['p2','p3'].includes(r.view.selfId)}:r.view.phase==='direction'?{direction:'left'}:{target:r.choices[0]||null}) as any;
 if(input.task==='werewolf-council')return {opinions:r.actorIds.map((id:string)=>({id,target:r.choices[0],reason:'我想先听听他的说法。'})),...(!r.humanWolf?{target:r.choices[0]}:{})} as any;
 if(input.task==='werewolf-medicine')return {save:false,poison:null} as any;
 if(input.task==='werewolf-guard'||input.task==='werewolf-shoot'||input.task==='werewolf-vote')return {target:null} as any;
 if(input.task==='werewolf-speak')return {text:'先听听大家怎么说。'} as any;
 return {target:r.choices[0]} as any;
};
f.wolf=async(count=8,long=false,role='villager',mode='speech',version:1|2=2)=>{
 const seats=Array.from({length:count},(_,i)=>({id:i?'npc-'+i:'player',name:i?'同伴'+i:'裴砚'}));
 const roles:WerewolfGame['roles']=version===1?['wolf','wolf','villager','villager','seer','witch']:werewolfRoles(count,version);roles.splice(roles.indexOf(role as any),1);roles.unshift(role as any);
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

import {scenario,dawn,speakAll,nominations,elected,exile,seat,toVote} from '../../helpers/werewolfScenario';
f.wolfV3=async(count=9,mode='direction',long=false,role:WerewolfGame['roles'][number]='villager')=>{
 let g=scenario(count,role);
 if(mode!=='night'){
  g=speakAll(dawn(g,seat(g,'wolf')));
  if(mode==='campaign')g=nominations(g,['player','p2']);
  else if(mode==='election')g=speakAll(nominations(g,['p2','p3']));
  else if(mode!=='nominate'){
   g=nominations(g,['player']);
   if(mode==='badge')g=exile(g,'player');
   else if(mode==='speech'||mode==='white')g=actWerewolf(g,[{type:'direction',actor:'player',direction:'left'}]);
  }
 }
 if(long)for(const a of g.actions)if(a.type==='speak')a.text='请听听老师的判断，再决定这一票。\n'.repeat(40);
 g.anchor=terminalAnchor(f.w.active);g.id='wolf-v3';g.seats=g.seats.map(p=>({...p,name:p.id==='player'?'裴砚':p.name}));
 f.w.active.terminal.werewolfGames=[g];f.w.state.characters=g.seats.filter(p=>p.id!=='player').map(p=>({...p,present:true}));
 f.find('PersonalTerminal').setupState.openWerewolf();await nextTick();f.find('WerewolfRoom').exposed.open(g.id);await nextTick();
};
f.wolfFinished=async(version:1|2|3=3,count=9)=>{
 let g=scenario(count,'villager',version);
 for(const target of g.seats.filter((_,i)=>isWolf(g.roles[i])).map(p=>p.id)){
  g=toVote(dawn(g,target));if(replayWerewolf(g).phase==='vote')g=speakAll(exile(g,null));
 }
 g=toVote(g);g.anchor=terminalAnchor(f.w.active);g.id='finished';
 f.w.active.terminal.werewolfGames=[g];f.w.state.characters=g.seats.filter(p=>p.id!=='player').map(p=>({...p,present:true}));
 f.find('PersonalTerminal').setupState.openWerewolf();await nextTick();f.find('WerewolfRoom').exposed.open(g.id);await nextTick();
};

import {recapGame} from '../../helpers/werewolfRecapScenario';
f.wolfRecap=async()=>{
 const g={...recapGame(),id:'recap-fixture',anchor:terminalAnchor(f.w.active)};f.calls=[];
 f.w.active.terminal.werewolfGames=[g];f.w.state.characters=g.seats.filter(p=>p.id!=='player').map(p=>({...p,present:true}));
 f.find('PersonalTerminal').setupState.openWerewolf();await nextTick();f.find('WerewolfRoom').exposed.open(g.id);await nextTick();
};

import {setupV4,gameV4,nightV4,daytimeV4,whoV4,finishV4} from '../../helpers/werewolfV4Scenario';
const priorTerminal=HttpGateway.prototype.terminal;
HttpGateway.prototype.terminal=async(...args:Parameters<HttpGateway['terminal']>)=>{
 const input=args[0] as any;
 const r=input.context.werewolf;
 if(input.task==='werewolf-board'){f.calls.push(input);return {role:r.choices[0]} as any;}
 if(input.task==='werewolf-hunt'){f.calls.push(input);return {target:r.choices.find((id:string)=>id!=='player')||r.choices[0],reason:'先听听大家的发言。'} as any;}
 if(input.task==='werewolf-special'){f.calls.push(input);return (['magic','link'].includes(r.view.special.pending)?{targets:r.choices.slice(0,2)}:{target:r.choices[0]}) as any;}
 if(input.task==='werewolf-duel'){f.calls.push(input);return {target:null} as any;}
 return priorTerminal(...args);
};
f.wolfV4=async(mode='setup',n=14)=>{
 let g=mode==='setup'?setupV4(n):gameV4(mode==='cupid'?16:n,mode==='knight'?'knight':mode==='dreamer'?'dreamer':mode==='cupid'?'cupid':'magician','wolfBeauty','guard',mode==='knight'?'knight':mode==='dreamer'?'dreamer':mode==='cupid'?'cupid':'magician');
 if(mode==='knight'){g=nightV4(g,whoV4(g,'wolf'),{charm:whoV4(g,'seer')});while(replayWerewolf(g).phase==='lastwords'){const s=replayWerewolf(g);g=actWerewolf(g,[{type:'speak',actor:s.order[s.index],text:'我还想再听听。'.repeat(150)}]);}}
 if(mode==='complete')g=finishV4(gameV4(16));g.anchor=terminalAnchor(f.w.active);
 f.w.active.terminal.werewolfGames=[g];f.w.state.characters=g.seats.filter(p=>p.id!=='player').map(p=>({...p,present:true}));f.calls=[];
 f.find('PersonalTerminal').setupState.openWerewolf();await nextTick();f.find('WerewolfRoom').exposed.open(g.id);await nextTick();
};
