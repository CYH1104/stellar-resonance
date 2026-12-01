import {createWerewolf,actWerewolf,replayWerewolf,wolfRole,wolfRequest,validateWolfRequest,canKnife,nightPrelude,specialNightPending,validateWerewolf,type WerewolfGame,type WolfRole,type WolfAction,type WolfTask} from '../../src/domain/werewolf.ts';
import {boardView,boardDeck,type BoardView} from '../../src/domain/werewolfBoard.ts';
import {scenario} from './werewolfScenario.ts';
export function setupV4(n=12){const base=scenario(n);return createWerewolf(base.seats,base.anchor,base.storyDate);}
export function gameV4(n=12,god:WolfRole='knight',wolf:WolfRole='blackWolfKing',support:WolfRole='guard',playerRole:WolfRole='villager'){
 let g=setupV4(n);const selected:BoardView['selected']={wolf,god:n===16?'cupid':god,...(n>=14?{support}:{})};
 while(boardView(g).stage){const b=boardView(g);g=actWerewolf(g,b.pending.map(actor=>({type:'board-vote',actor,role:selected[b.stage!]!})));}
 g.seats.sort((a,b)=>a.id==='player'?-1:b.id==='player'?1:Number(a.id.slice(1))-Number(b.id.slice(1)));
 const roles=boardDeck(n,selected);roles.splice(roles.indexOf(playerRole),1);g.roles=[playerRole,...roles];validateWerewolf(g);return g;
}
export const whoV4=(g:WerewolfGame,role:WolfRole)=>g.seats[g.roles.indexOf(role)]?.id;
export const rolesV4=(g:WerewolfGame,role:WolfRole)=>g.seats.filter(p=>wolfRole(g,p.id)===role).map(p=>p.id);
export function checkedAct(g:WerewolfGame,a:WolfAction){
 const mapping:Record<string,WolfTask>={link:'werewolf-special',magic:'werewolf-special',dream:'werewolf-special',charm:'werewolf-special','wolf-opinion':'werewolf-hunt',inspect:'werewolf-inspect',guard:'werewolf-guard',medicine:'werewolf-medicine',shoot:'werewolf-shoot',speak:'werewolf-speak',vote:'werewolf-vote',nominate:'werewolf-office',elect:'werewolf-office',badge:'werewolf-office',direction:'werewolf-office',duel:'werewolf-duel','duel-pass':'werewolf-duel'};
 if('actor' in a&&a.actor!=='player'&&mapping[a.type])validateWolfRequest(wolfRequest(g,mapping[a.type],a.actor));return actWerewolf(g,[a]);
}
export function nightV4(g:WerewolfGame,target:string,opts:{save?:boolean;poison?:string|null;guard?:string|null;dream?:string;charm?:string;magic?:string[];link?:string[];inspect?:string;noDawn?:boolean}={}){
 let s=replayWerewolf(g),pre=nightPrelude(g,s);
 while(pre){const mode=specialNightPending(g,s,pre)!;g=checkedAct(g,{type:mode as 'link'|'magic',actor:pre,targets:mode==='magic'?opts.magic||[]:opts.link||[whoV4(g,'seer'),'player']});s=replayWerewolf(g);pre=nightPrelude(g,s);}
 for(const actor of s.alive.filter(id=>canKnife(g,id)&&id!=='player'))g=checkedAct(g,{type:'wolf-opinion',actor,target,reason:'参考已经发生的发言。'});
 if(s.alive.includes('player')&&canKnife(g,'player'))g=actWerewolf(g,[{type:'knife',target}]);
 for(const actor of s.alive){const role=wolfRole(g,actor);if(role==='seer')g=checkedAct(g,{type:'inspect',actor,target:opts.inspect||s.alive.find(id=>id!==actor)!});
  if(role==='guard')g=checkedAct(g,{type:'guard',actor,target:opts.guard||null});
  if(role==='witch')g=checkedAct(g,{type:'medicine',actor,save:!!opts.save,poison:opts.poison||null});
  if(role==='dreamer')g=checkedAct(g,{type:'dream',actor,target:opts.dream||actor});
  if(role==='wolfBeauty')g=checkedAct(g,{type:'charm',actor,target:opts.charm||s.alive.find(id=>id!==actor&&id!==s.special?.charmLast)!});
 }
 return opts.noDawn?g:actWerewolf(g,[{type:'dawn'}]);
}
export function daytimeV4(g:WerewolfGame){for(let i=0;i<150;i++){const s=replayWerewolf(g);if(['night','vote','complete'].includes(s.phase))return g;
 if(['speech','lastwords','campaign'].includes(s.phase))g=checkedAct(g,{type:'speak',actor:s.order[s.index],text:'先听听大家具体怎么说。'});
 else if(s.phase==='shot')g=checkedAct(g,{type:'shoot',actor:s.shots[0],target:null});
 else if(s.phase==='badge')g=checkedAct(g,{type:'badge',actor:s.sheriff!,target:null});
 else if(s.phase==='direction')g=checkedAct(g,{type:'direction',actor:s.sheriff!,direction:'left'});
 else if(s.phase==='nominate'||s.phase==='election'){for(const actor of s.order)if(s.phase==='nominate'?!Object.hasOwn(s.nominations,actor):!Object.hasOwn(s.votes,actor))g=checkedAct(g,s.phase==='nominate'?{type:'nominate',actor,join:false}:{type:'elect',actor,target:null});g=actWerewolf(g,[{type:'election-tally'}]);}
 else throw Error('unexpected '+s.phase);
 }throw Error('day did not progress');}
export function exileV4(g:WerewolfGame,target:string|null){g=daytimeV4(g);const s=replayWerewolf(g);if(s.phase!=='vote')return g;for(const actor of s.order)g=checkedAct(g,{type:'vote',actor,target:actor===target?null:target});return daytimeV4(actWerewolf(g,[{type:'tally'}]));}
export function finishV4(g:WerewolfGame){for(let i=0;i<50;i++){let s=replayWerewolf(g);if(s.phase==='complete'){validateWerewolf(g);return g;}if(s.phase==='night')g=nightV4(g,s.alive[0]);g=daytimeV4(g);s=replayWerewolf(g);if(s.phase==='vote')g=exileV4(g,s.alive.find(id=>id!==s.revealedIdiot)||null);}throw Error('game did not finish');}
