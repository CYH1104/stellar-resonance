import type {TerminalAnchor} from './terminalLedger';

export type WolfVersion=1|2|3;
export type WolfRole='wolf'|'wolfKing'|'whiteWolfKing'|'blackWolfKing'|'idiot'|'villager'|'seer'|'witch'|'guard'|'hunter';
export const isWolf=(role:WolfRole)=>['wolf','wolfKing','whiteWolfKing','blackWolfKing'].includes(role);
export const WEREWOLF_MIN_PLAYERS=6,WEREWOLF_MAX_PLAYERS=16;
/** Role composition follows the number of participants. */
export function werewolfRoles(count:number,version:WolfVersion=3):WolfRole[]{
 if(version===1)return ['wolf','wolf','villager','villager','seer','witch'];
 if(version===3){
  if(!Number.isSafeInteger(count)||count<6||count>16)throw Error('狼人杀需要6～16人');
  const wolves=count<8?2:count<12?3:count<15?4:5;
  const gods:WolfRole[]=count===6?['seer','hunter']:count<9?['seer','witch']:count<11?['seer','witch','hunter']:count===11?['seer','witch','hunter','guard']:count<14?['seer','witch','hunter','idiot']:['seer','witch','hunter','idiot','guard'];
  const special:WolfRole[]=count===11||count===13?['whiteWolfKing']:count===14?['blackWolfKing']:count>=15?['wolfKing']:[];
  return [...Array<WolfRole>(wolves-special.length).fill('wolf'),...special,...Array<WolfRole>(count-wolves-gods.length).fill('villager'),...gods];
 }
 // Version 2 is frozen: changing its deck would invalidate existing saves.
 if(!Number.isSafeInteger(count)||count<WEREWOLF_MIN_PLAYERS)throw Error('狼人杀至少需要6人');
 const wolves=Math.floor(count/3),gods:WolfRole[]=count<8?['seer','hunter']:count<12?['seer','witch','hunter']:['seer','witch','hunter','guard'];
 return [...Array<WolfRole>(wolves-(count>=12?1:0)).fill('wolf'),...(count>=12?['wolfKing' as const]:[]),...Array<WolfRole>(count-wolves-gods.length).fill('villager'),...gods];
}
export function werewolfLineup(count:number,version:WolfVersion=3){
 const cards=werewolfRoles(count,version);
 return [...new Set(cards)].map(role=>`${cards.filter(r=>r===role).length}${wolfRoleNames[role]}`).join(' · ');
}
export function wolfSetup(count:number,version:WolfVersion=3){
 const cards=werewolfRoles(count,version),wolves=cards.filter(isWolf).length,gods=cards.filter(r=>!isWolf(r)&&r!=='villager');
 return {cards,wolves,gods,villagers:cards.filter(r=>r==='villager').length,sheriff:version===3&&count>=9,
  victory:version===3?(count===8?'city':'side'):version===2&&count>=8?'side':'city',
  firstNightSelfSave:version===1||version===3&&![7,10,14].includes(count)} as const;
}
export function wolfCanSelfSave(version:WolfVersion,count:number,day:number){return day===1&&wolfSetup(count,version).firstNightSelfSave;}
export function werewolfOpening(count:number,version:WolfVersion=3){
 const c=wolfSetup(count,version),special=c.cards.filter(r=>isWolf(r)&&r!=='wolf');
 return '本局共'+count+'人：'+c.wolves+'狼、'+c.gods.length+'神、'+c.villagers+'民。神职为'+c.gods.map(r=>wolfRoleNames[r]).join('、')+'，各1名。'+(special.length?'狼人阵营包含'+special.map(r=>wolfRoleNames[r]).join('、')+'（计入狼人总数）。':'狼人均为普通狼人。')+
  '好人胜利：淘汰全部狼人。狼人胜利：'+(c.victory==='side'?'屠边，淘汰全部村民或全部神职任意一边即获胜。':'屠城，淘汰全部好人；残局提前结束：技能结算后仅剩1名好人且至少2狼，直接判狼人胜。')+
  (c.cards.includes('witch')?(c.firstNightSelfSave?'女巫仅首夜可以自救。':'女巫不可自救。'):'')+
  (c.sheriff?'本局有警长：首夜结算及遗言后上警竞选，候选人发言，警下玩家投票；平票补充发言后复投一次，再平票或无人得票则无警长。警长放逐票计1.5票，并选择从警左或警右开始发言，最后归票。警长出局可移交或撕毁警徽。':'本局无警长。')+
  '死亡技能先结算，再判胜负；同轮双方全灭时好人胜，分出胜负后公开全部身份，不再遗言。身份已私下发放，天黑请闭眼。';
}
export function werewolfRulesFor(version:WolfVersion,count:number){
 if(version===3)return werewolfOpening(count,version)+'普通出局不翻身份。预言家查验阵营；女巫一救一毒，每夜最多一瓶，解药用完不知刀口。守卫可自守、空守，不可连续守同一人，防刀不防毒，同守同救仍出局。猎人、狼王和黑狼王非中毒出局可开枪；白狼王仅可在白天普通发言或竞选发言阶段自爆带走一人，随即结束白天；不能在投票或遗言阶段自爆，带走者不发动技能。白痴首次被放逐翻牌免死，之后仍能发言但不能投票或被放逐，并失去警徽。首夜死者和白天普通出局者有遗言，白狼王自爆及带走者无遗言。放逐不可自投、可弃票；平票复投一次，再平票无人出局。公开发言允许诈身份。';
 if(version===1)return wolfRules;
 return `${count}人局：${werewolfLineup(count,2)}。无警长、无自爆。${count<8?'明牌屠城：出局公布身份，好人全部出局狼人胜。':'暗牌屠边：村民全部出局或神职全部出局狼人胜，普通出局不翻身份。'}狼人（含狼王）全灭好人胜，人数持平不判胜。同轮双方全灭好人胜。狼人每夜共同一刀，可自刀或刀队友。预言家只查好人/狼人。女巫一救一毒，每夜最多一瓶，不可自救；解药用完不再知道刀口。守卫可自守或空守，不能连续两晚守同一人；防狼刀不防毒，同守同救者死亡。猎人、狼王非中毒出局可以开枪带走一人，也可放弃；开枪链结算后判胜。首夜死者和白天出局者有遗言。投票不可自投、可弃票；平票者补充发言，其他存活者复投，再平票或全弃票无人出局。公开发言允许诈身份，终局公开所有人的身份。`;
}
export const wolfRoleNames:Record<WolfRole,string>={wolf:'狼人',villager:'村民',seer:'预言家',witch:'女巫',guard:'守卫',hunter:'猎人',wolfKing:'狼王',whiteWolfKing:'白狼王',blackWolfKing:'黑狼王',idiot:'白痴'};
export interface WolfSeat {id:string;name:string}
export interface WolfOpinion {id:string;target:string;reason:string}
export type WolfAction=
 |{type:'council';opinions:WolfOpinion[];target?:string}
 |{type:'knife';target:string}
 |{type:'inspect';actor:string;target:string}
 |{type:'medicine';actor:string;save:boolean;poison:string|null}
 |{type:'guard';actor:string;target:string|null}
 |{type:'shoot';actor:string;target:string|null}
 |{type:'nominate';actor:string;join:boolean}
 |{type:'elect';actor:string;target:string|null}
 |{type:'election-tally'}
 |{type:'badge';actor:string;target:string|null}
 |{type:'direction';actor:string;direction:'left'|'right'}
 |{type:'explode';actor:string;target:string}
 |{type:'dawn'}
 |{type:'speak';actor:string;text:string}
 |{type:'vote';actor:string;target:string|null}
 |{type:'tally'};
export interface WolfRecap {version:1;lines:WolfLine[]}
export interface WerewolfGame {recap?:WolfRecap;hostId?:string;invitationId?:string;version:WolfVersion;id:string;at:string;storyDate:string;anchor:TerminalAnchor;seats:WolfSeat[];roles:WolfRole[];actions:WolfAction[]}
export interface WolfLine {speaker:string;text:string}
export interface WolfState {
 day:number;phase:'night'|'speech'|'lastwords'|'vote'|'shot'|'complete'|'nominate'|'campaign'|'election'|'badge'|'direction';alive:string[];
 log:WolfLine[];night:{opinions?:WolfOpinion[];target?:string;inspected?:boolean;guarded?:string|null;medicine?:{save:boolean;poison:string|null}};
 inspections:Record<string,{day:number;target:string;result:'wolf'|'good'}[]>;
 sheriff:string|null;electionDone:boolean;nominations:Record<string,boolean>;candidates:string[];electionRound:number;revealedIdiot:string|null;seatOrder:string[];
 guardLastTarget:string|null;shots:string[];deathWords:string[];
 antidote:boolean;poison:boolean;order:string[];index:number;votes:Record<string,string|null>;
 pk:string[];winner?:'good'|'wolf';afterWords:'speech'|'night'|'complete';
}
export const wolfRules='六人暗牌局：2狼2村民1预言家1女巫，无警长。屠城：狼全灭好人胜，好人全灭狼人胜；同夜双方全灭好人胜。狼人可刀自己或队友。女巫整局一救一毒，同夜最多一瓶，只有首夜可自救，解药用完不再得知刀口。验人只得知好人/狼人。首夜死者和白天出局者有遗言，后续夜死无遗言。平票者发言后其他存活者投平票候选人，再平票或全弃票无人出局。不得自投，可弃票。对局中不自动公开身份，发言允许诈身份；结束后公开全部身份。';
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
const fail=():never=>{throw Error('狼人杀记录或行动不符合规则，原记录保留。');};
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function keys(v:unknown,required:string[],optional:string[]=[]){if(!obj(v)||required.some(k=>!(k in v))||Object.keys(v).some(k=>![...required,...optional].includes(k)))fail();}
const str=(v:unknown,max=2000):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=max;
const id=(v:unknown):v is string=>str(v,128)&&!['host','__proto__','constructor','prototype'].includes(v);
export const wolfRole=(g:WerewolfGame,who:string):WolfRole=>g.roles[g.seats.findIndex(s=>s.id===who)];
const roles:WolfRole[]=['wolf','wolf','villager','villager','seer','witch'];
export function createWerewolf(seats:WolfSeat[],anchor:TerminalAnchor,storyDate:string,hosted?:{hostId:string;invitationId:string}):WerewolfGame {
 if(seats.length<WEREWOLF_MIN_PLAYERS||seats.length>WEREWOLF_MAX_PLAYERS||(!seats.some(p=>p.id==='player')&&!hosted?.hostId)||new Set(seats.map(s=>s.id)).size!==seats.length)fail();
 const shuffled=werewolfRoles(seats.length),ordered=clone(seats);
 for(const deck of [shuffled,ordered]){
 for(let i=deck.length-1;i>0;i--){const range=i+1,limit=0x100000000-0x100000000%range;let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0];}while(n>=limit);const j=n%range;[deck[i],deck[j]]=[deck[j],deck[i]];}
 }
 const g:WerewolfGame={...hosted,version:3,id:crypto.randomUUID(),at:new Date().toISOString(),storyDate:storyDate||'剧情当前时间',anchor:clone(anchor),seats:ordered,roles:shuffled,actions:[]};validateWerewolf(g);return g;
}
function initial(g:WerewolfGame):WolfState{return {day:1,phase:'night',alive:g.seats.map(s=>s.id),sheriff:null,electionDone:!wolfSetup(g.seats.length,g.version).sheriff,nominations:{},candidates:[],electionRound:0,revealedIdiot:null,seatOrder:g.seats.map(p=>p.id),log:[{speaker:'host',text:g.version===3?werewolfOpening(g.seats.length,3):g.version===1?'六人局开始。身份已私下发放，天黑请闭眼。':`${g.seats.length}人局开始。${werewolfLineup(g.seats.length,g.version)}。身份已私下发放，天黑请闭眼。`}],night:{},inspections:{},guardLastTarget:null,shots:[],deathWords:[],antidote:true,poison:true,order:[],index:0,votes:{},pk:[],afterWords:'speech'};}
function name(g:WerewolfGame,who:string){return g.seats.find(s=>s.id===who)?.name||who;}
const say=(s:WolfState,text:string)=>{for(let i=0;i<text.length;i+=1800)s.log.push({speaker:'host',text:text.slice(i,i+1800)});};
function night(s:WolfState){s.phase='night';s.day++;s.night={};s.pk=[];s.votes={};s.order=[];s.index=0;say(s,`第${s.day}夜，天黑请闭眼。`);}
function speech(s:WolfState){
 s.pk=[];s.votes={};s.index=0;
 if(!s.electionDone){s.phase='nominate';s.order=s.alive.filter(w=>w!==s.revealedIdiot);s.nominations={};say(s,'警长竞选开始，请选择是否上警。');return;}
 if(s.sheriff&&s.alive.includes(s.sheriff)){s.phase='direction';s.order=[s.sheriff];say(s,'请警长选择从警左或警右开始发言，警长最后归票。');return;}
 s.phase='speech';s.order=[...s.alive];
}
function winner(g:WerewolfGame,s:WolfState){
 const wolves=s.alive.filter(w=>isWolf(wolfRole(g,w))).length,good=s.alive.length-wolves;
 if(!wolves)return 'good';
 // New games explicitly announce this terminal position; never alter legacy replays.
 if(g.version===3&&good===1&&wolves>=2)return 'wolf';
 if(wolfSetup(g.seats.length,g.version).victory==='side'){
  if(!s.alive.some(w=>wolfRole(g,w)==='villager')||!s.alive.some(w=>!isWolf(wolfRole(g,w))&&wolfRole(g,w)!=='villager'))return 'wolf';
 }else if(!s.alive.some(w=>!isWolf(wolfRole(g,w))))return 'wolf';
}
function death(g:WerewolfGame,s:WolfState,who:string,poisoned:boolean,words:boolean){
 if(!s.alive.includes(who))return;
 s.alive=s.alive.filter(w=>w!==who);
 if(g.version===2&&g.seats.length<8)say(s,`${name(g,who)}的身份是${wolfRoleNames[wolfRole(g,who)]}。`);
 if(!poisoned&&['hunter','wolfKing','blackWolfKing'].includes(wolfRole(g,who)))s.shots.push(who);
 if(words)s.deathWords.push(who);
}
function resolveDeaths(g:WerewolfGame,s:WolfState){
 if(s.shots.length){s.phase='shot';s.order=[];s.index=0;say(s,`${name(g,s.shots[0])}进入开枪环节。`);return;}
 s.winner=winner(g,s);if(s.winner){s.afterWords='complete';if(g.version===3)s.deathWords=[];if(s.sheriff&&!s.alive.includes(s.sheriff))s.sheriff=null;}
 if(!s.winner&&s.sheriff&&!s.alive.includes(s.sheriff)){s.phase='badge';s.order=[s.sheriff];s.index=0;say(s,'请出局警长移交警徽，或选择撕毁。');return;}
 if(s.deathWords.length){s.phase='lastwords';s.order=[...s.deathWords];s.deathWords=[];s.index=0;}else afterWords(s);
}
function finish(s:WolfState){s.phase='complete';s.order=[];say(s,`${s.winner==='good'?'好人':'狼人'}阵营获胜。本局结束，公布全部身份。`);}
function afterWords(s:WolfState){if(s.afterWords==='complete')finish(s);else if(s.afterWords==='night')night(s);else speech(s);}
export function wolfNightReady(g:WerewolfGame,s:WolfState){return !!s.night.target&&(!s.alive.some(w=>wolfRole(g,w)==='seer')||s.night.inspected)&&(!s.alive.some(w=>wolfRole(g,w)==='witch')||!!s.night.medicine)&&(!s.alive.some(w=>wolfRole(g,w)==='guard')||s.night.guarded!==undefined);}
export function wolfVoteTargets(s:WolfState,actor:string){return (s.pk.length?s.pk:s.alive).filter(w=>w!==actor&&w!==s.revealedIdiot);}
function apply(g:WerewolfGame,s:WolfState,a:WolfAction){
 if(s.phase==='complete')fail();
 const alive=(w:string)=>id(w)&&s.alive.includes(w),has=(role:WolfRole,w:string)=>alive(w)&&(role==='wolf'?isWolf(wolfRole(g,w)):wolfRole(g,w)===role);
 if(a.type==='nominate'){
  keys(a,['type','actor','join']);if(g.version!==3||s.phase!=='nominate'||!s.order.includes(a.actor)||Object.hasOwn(s.nominations,a.actor)||typeof a.join!=='boolean')fail();s.nominations[a.actor]=a.join;
 }else if(a.type==='elect'){
  keys(a,['type','actor','target']);if(g.version!==3||s.phase!=='election'||!s.order.includes(a.actor)||Object.hasOwn(s.votes,a.actor)||a.target!==null&&!s.candidates.includes(a.target))fail();s.votes[a.actor]=a.target;
 }else if(a.type==='election-tally'){
  keys(a,['type']);if(g.version!==3||!['nominate','election'].includes(s.phase))fail();
  if(s.phase==='nominate'){
   if(s.order.some(w=>!Object.hasOwn(s.nominations,w)))fail();s.candidates=s.order.filter(w=>s.nominations[w]);
   say(s,'上警名单：'+(s.candidates.map(w=>name(g,w)).join('、')||'无人上警'));
   if(s.candidates.length<=1){s.sheriff=s.candidates[0]||null;s.electionDone=true;say(s,s.sheriff?name(g,s.sheriff)+'当选警长。':'本局无警长。');speech(s);return;}
  }else{
   if(s.order.some(w=>!Object.hasOwn(s.votes,w)))fail();
   say(s,'警长票型：'+(s.order.map(w=>name(g,w)+' → '+(s.votes[w]?name(g,s.votes[w]!):'弃票')).join('；')||'无警下选民'));
   const counts=new Map<string,number>();for(const t of Object.values(s.votes))if(t)counts.set(t,(counts.get(t)||0)+1);
   const high=Math.max(0,...counts.values()),tied=[...counts].filter(([,n])=>n===high).map(([w])=>w);
   if(tied.length===1||!tied.length||s.electionRound){s.sheriff=tied.length===1?tied[0]:null;s.electionDone=true;say(s,s.sheriff?name(g,s.sheriff)+'当选警长。':'本局无警长。');speech(s);return;}
   s.candidates=tied;s.electionRound=1;say(s,'警长票数相同，平票候选人补充发言。');
  }
  s.phase='campaign';s.order=[...s.candidates];s.index=0;s.votes={};
 }else if(a.type==='badge'){
  keys(a,['type','actor','target']);if(g.version!==3||s.phase!=='badge'||a.actor!==s.sheriff||alive(a.actor)||a.target!==null&&(!alive(a.target)||a.target===s.revealedIdiot))fail();
  s.sheriff=a.target;say(s,a.target?name(g,a.actor)+'将警徽交给'+name(g,a.target)+'。':name(g,a.actor)+'撕毁警徽。');resolveDeaths(g,s);
 }else if(a.type==='direction'){
  keys(a,['type','actor','direction']);if(g.version!==3||s.phase!=='direction'||a.actor!==s.sheriff||!alive(a.actor)||!['left','right'].includes(a.direction))fail();
  const at=s.seatOrder.indexOf(a.actor),step=a.direction==='left'?1:-1;
  s.order=Array.from({length:s.seatOrder.length},(_,i)=>s.seatOrder[(at+step*(i+1)+s.seatOrder.length*2)%s.seatOrder.length]).filter(alive);
  s.phase='speech';s.index=0;say(s,name(g,a.actor)+'选择从警'+(a.direction==='left'?'左':'右')+'开始发言，警长最后归票。');
 }else if(a.type==='explode'){
  keys(a,['type','actor','target']);if(g.version!==3||!['speech','campaign'].includes(s.phase)||!has('whiteWolfKing',a.actor)||!alive(a.target)||a.target===a.actor)fail();
  say(s,name(g,a.actor)+'以白狼王身份自爆，带走'+name(g,a.target)+'，结束本轮白天。');
  if(!s.electionDone){s.electionDone=true;s.sheriff=null;say(s,'竞选中断，本局无警长。');}
  death(g,s,a.actor,true,false);death(g,s,a.target,true,false);s.shots=[];s.deathWords=[];s.pk=[];s.votes={};s.afterWords='night';resolveDeaths(g,s);
 }else if(a.type==='council'){
  keys(a,['type','opinions'],['target']);const wolves=s.alive.filter(w=>isWolf(wolfRole(g,w))&&w!=='player');
  if(s.phase!=='night'||s.night.opinions||!wolves.length||!Array.isArray(a.opinions)||a.opinions.length!==wolves.length)fail();
  if(new Set(a.opinions.map(o=>o.id)).size!==wolves.length)fail();
  for(const o of a.opinions){keys(o,['id','target','reason']);if(!wolves.includes(o.id)||!alive(o.target)||!str(o.reason,240))fail();}
  if(has('wolf','player')){if(a.target!==undefined)fail();}else if(!a.target||!alive(a.target))fail();
  s.night.opinions=clone(a.opinions);if(a.target)s.night.target=a.target;
 }else if(a.type==='knife'){
  keys(a,['type','target']);if(s.phase!=='night'||s.night.target||!has('wolf','player')||!alive(a.target)||s.alive.some(w=>w!=='player'&&isWolf(wolfRole(g,w)))&&!s.night.opinions)fail();s.night.target=a.target;
 }else if(a.type==='inspect'){
  keys(a,['type','actor','target']);if(s.phase!=='night'||s.night.inspected||!has('seer',a.actor)||!alive(a.target)||a.target===a.actor)fail();
  (s.inspections[a.actor]??=[]).push({day:s.day,target:a.target,result:isWolf(wolfRole(g,a.target))?'wolf':'good'});s.night.inspected=true;
 }else if(a.type==='medicine'){
  keys(a,['type','actor','save','poison']);if(s.phase!=='night'||!s.night.target||s.night.medicine||!has('witch',a.actor)||typeof a.save!=='boolean'||a.poison!==null&&!alive(a.poison)||a.save&&!!a.poison)fail();
  if(a.save&&(!s.antidote||!wolfCanSelfSave(g.version,g.seats.length,s.day)&&s.night.target===a.actor)||a.poison&&!s.poison)fail();
  s.night.medicine={save:a.save,poison:a.poison};if(a.save)s.antidote=false;if(a.poison)s.poison=false;
 }else if(a.type==='guard'){
  keys(a,['type','actor','target']);if(g.version===1||s.phase!=='night'||s.night.guarded!==undefined||!has('guard',a.actor)||a.target!==null&&(!alive(a.target)||a.target===s.guardLastTarget))fail();
  s.night.guarded=a.target;s.guardLastTarget=a.target;
 }else if(a.type==='shoot'){
  keys(a,['type','actor','target']);if(g.version===1||s.phase!=='shot'||s.shots[0]!==a.actor||a.target!==null&&!alive(a.target))fail();
  s.shots.shift();say(s,a.target?`${name(g,a.actor)}开枪带走${name(g,a.target)}。`:`${name(g,a.actor)}放弃开枪。`);
  if(a.target)death(g,s,a.target,false,true);
  resolveDeaths(g,s);
 }else if(a.type==='dawn'){
  keys(a,['type']);if(s.phase!=='night'||!wolfNightReady(g,s))fail();
  if(g.version!==1){
   const protectedByGuard=s.night.guarded===s.night.target,saved=!!s.night.medicine?.save;
   const deaths=s.alive.filter(w=>w===s.night.target&&protectedByGuard===saved||w===s.night.medicine?.poison);
   say(s,`第${s.day}天天亮。${deaths.length?deaths.map(w=>name(g,w)).join('、')+'死亡。':'昨夜平安夜。'}`);
   s.afterWords='speech';for(const who of deaths)death(g,s,who,who===s.night.medicine?.poison,s.day===1);resolveDeaths(g,s);return;
  }
  const deaths=s.alive.filter(w=>w===s.night.target&&!s.night.medicine?.save||w===s.night.medicine?.poison);
  s.alive=s.alive.filter(w=>!deaths.includes(w));say(s,`第${s.day}天天亮。${deaths.length?deaths.map(w=>name(g,w)).join('、')+'死亡。':'昨夜平安夜。'}`);
  s.winner=winner(g,s);s.afterWords=s.winner?'complete':'speech';
  if(s.day===1&&deaths.length){s.phase='lastwords';s.order=deaths;s.index=0;}else afterWords(s);
 }else if(a.type==='speak'){
  keys(a,['type','actor','text']);if(!['speech','lastwords','campaign'].includes(s.phase)||a.actor!==s.order[s.index]||!str(a.text,1600))fail();
  s.log.push({speaker:a.actor,text:a.text.trim()});s.index++;
  if(s.index===s.order.length){if(s.phase==='campaign'){s.phase='election';s.order=s.alive.filter(w=>!s.candidates.includes(w)&&w!==s.revealedIdiot);s.votes={};s.index=0;say(s,'竞选发言结束，警下玩家请投票。');}else if(s.phase==='lastwords')afterWords(s);else{s.phase='vote';s.order=s.alive.filter(w=>!s.pk.includes(w)&&w!==s.revealedIdiot);s.votes={};s.index=0;say(s,s.pk.length?'平票发言结束，其他存活玩家请投票。':'发言结束，请独立投票。');}}
 }else if(a.type==='vote'){
  keys(a,['type','actor','target']);if(s.phase!=='vote'||!s.order.includes(a.actor)||Object.hasOwn(s.votes,a.actor)||a.target!==null&&!wolfVoteTargets(s,a.actor).includes(a.target))fail();s.votes[a.actor]=a.target;
 }else if(a.type==='tally'){
  keys(a,['type']);if(s.phase!=='vote'||s.order.some(w=>!Object.hasOwn(s.votes,w)))fail();
  say(s,'投票结果：'+(s.order.map(w=>name(g,w)+' → '+(s.votes[w]?name(g,s.votes[w]!):'弃票')).join('；')||'无可投票玩家'));
  const counts=new Map<string,number>();for(const [actor,t] of Object.entries(s.votes))if(t)counts.set(t,(counts.get(t)||0)+(s.sheriff===actor?1.5:1));
  const top=Math.max(0,...counts.values()),tied=[...counts].filter(([,v])=>v===top).map(([k])=>k);
  if(tied.length===1){const out=tied[0];if(g.version===3&&wolfRole(g,out)==='idiot'&&s.revealedIdiot!==out){s.revealedIdiot=out;if(s.sheriff===out){s.sheriff=null;say(s,'白痴翻牌，警徽失效。');}say(s,name(g,out)+'翻开白痴身份，免于本次放逐；之后不能投票或被放逐。');night(s);return;}if(g.version!==1){say(s,name(g,out)+'被投票出局。');s.afterWords='night';death(g,s,out,false,true);resolveDeaths(g,s);return;}s.alive=s.alive.filter(w=>w!==out);say(s,name(g,out)+'被投票出局。');s.winner=winner(g,s);s.afterWords=s.winner?'complete':'night';s.phase='lastwords';s.order=[out];s.index=0;}
  else if(tied.length>1&&!s.pk.length){s.pk=s.alive.filter(w=>tied.includes(w));s.phase='speech';s.order=[...s.pk];s.index=0;s.votes={};say(s,'平票：'+s.pk.map(w=>name(g,w)).join('、')+'依次补充发言。');}
  else{say(s,'本轮无人出局。');night(s);}
 }else fail();
}
export function replayWerewolf(g:WerewolfGame):WolfState {const s=initial(g);for(const a of g.actions)apply(g,s,a);return s;}
export function actWerewolf(g:WerewolfGame,actions:WolfAction[]):WerewolfGame {const next=clone(g),s=replayWerewolf(next);for(const a of actions){apply(next,s,a);next.actions.push(clone(a));}return next;}
export function validateWerewolf(g:WerewolfGame){
 keys(g,['version','id','at','storyDate','anchor','seats','roles','actions'],['hostId','invitationId','recap']);
 if(![1,2,3].includes(g.version)||!id(g.id)||!str(g.at,60)||!Number.isFinite(Date.parse(g.at))||!str(g.storyDate,200)||!Array.isArray(g.seats)||(g.version===1?g.seats.length!==6:g.seats.length<WEREWOLF_MIN_PLAYERS)||!Array.isArray(g.roles)||[...g.roles].sort().join()!==[...(werewolfRoles(g.seats.length,g.version))].sort().join()||!Array.isArray(g.actions)||g.actions.length>20000)fail();
 keys(g.anchor,['key','turnId','variantId','path']);if(!str(g.anchor.key,200)||typeof g.anchor.turnId!=='string'||typeof g.anchor.variantId!=='string'||!Array.isArray(g.anchor.path)||g.anchor.path.some(p=>!str(p,200)))fail();
 for(const p of g.seats){keys(p,['id','name']);if(!id(p.id)||!str(p.name,100))fail();}
 if(g.hostId!==undefined&&(!id(g.hostId)||g.hostId==='player'||!g.seats.some(p=>p.id===g.hostId)||!id(g.invitationId))||g.invitationId!==undefined&&g.hostId===undefined)fail();
 if((!g.seats.some(p=>p.id==='player')&&!g.hostId)||new Set(g.seats.map(p=>p.id)).size!==g.seats.length)fail();for(const a of g.actions)if(!obj(a))fail();const s=replayWerewolf(g);if(g.recap!==undefined){keys(g.recap,['version','lines']);if(g.recap.version!==1||s.phase!=='complete')fail();validateRecapLines(g.recap.lines,g.seats.map(p=>p.id));}
}
export function validateWerewolfGames(v:WerewolfGame[]){if(!Array.isArray(v)||v.length>1000||new Set(v.map(g=>g?.id)).size!==v.length)fail();v.forEach(validateWerewolf);}
export interface WolfOffice {sheriff:string|null;candidates:string[];round:number;revealedIdiot:string|null;pending:boolean}
function officeView(g:WerewolfGame,s:WolfState,who:string){return g.version===3?{office:{sheriff:s.sheriff,candidates:[...s.candidates],round:s.electionRound,revealedIdiot:s.revealedIdiot,pending:s.phase==='nominate'?s.order.includes(who)&&!Object.hasOwn(s.nominations,who):s.phase==='election'?s.order.includes(who)&&!Object.hasOwn(s.votes,who):['badge','direction'].includes(s.phase)&&s.sheriff===who}}:{};}
export interface WolfReveal {id:string;role:WolfRole}
/** Derived at read time: existing completed saves need no migration or rewritten actions. */
export function wolfIdentitySummary(g:WerewolfGame,s:WolfState=replayWerewolf(g)){return s.phase==='complete'?'本局身份公布：'+g.seats.map((p,i)=>`${i+1}号 ${p.name}是${wolfRoleNames[g.roles[i]]}`).join('；')+'。':'';}
function validateRecapLines(lines:WolfLine[],ids:string[]){
 if(!Array.isArray(lines)||lines.length>ids.length||new Set(lines.map(l=>l?.speaker)).size!==lines.length)fail();
 for(const line of lines){keys(line,['speaker','text']);if(!ids.includes(line.speaker)||!str(line.text,1600))fail();}
}
export function addWolfRecap(g:WerewolfGame,speaker:string,text:string):WerewolfGame {
 validateWerewolf(g);if(replayWerewolf(g).phase!=='complete'||!g.seats.some(p=>p.id===speaker)||g.recap?.lines.some(l=>l.speaker===speaker)||!str(text,1600))fail();
 const next=clone(g);next.recap={version:1,lines:[...(next.recap?.lines||[]),{speaker,text:text.trim()}]};validateWerewolf(next);return next;
}
export function wolfRecapSummary(g:WerewolfGame){return g.recap?.lines.length&&replayWerewolf(g).phase==='complete'?'本局复盘：'+g.recap.lines.map(l=>name(g,l.speaker)+'：'+l.text).join('；'):'';}
export interface WolfRecapContext {personalLog:string[];elimination:{day:number;cause:'vote'|'night'|'shot'|'explosion'}|null}
/** Only the speaker's actual choices and their own wolf discussion are retained. */
export function wolfRecapContext(g:WerewolfGame,who:string):WolfRecapContext {
 const s=initial(g),personalLog:string[]=[];let elimination:WolfRecapContext['elimination']=null;
 const target=(id:string|null)=>id?name(g,id):'放弃';
 for(const a of g.actions){
  const day=s.day,wasAlive=s.alive.includes(who);let text='';
  if(a.type==='council'&&wasAlive){const opinion=a.opinions.find(o=>o.id===who);if(opinion)text='狼队讨论时我建议刀'+target(opinion.target)+'，当时的理由：'+opinion.reason+(a.target?'；狼队最终选择刀'+target(a.target):'；最终刀口由玩家决定');}
  else if(a.type==='knife'&&wasAlive&&isWolf(wolfRole(g,who)))text='狼队最终刀口：'+target(a.target);
  else if('actor' in a&&a.actor===who){
   if(a.type==='vote')text=a.target?'我投票放逐'+target(a.target):'我弃票';
   else if(a.type==='inspect')text='我查验'+target(a.target)+'，结果是'+(isWolf(wolfRole(g,a.target))?'狼人':'好人');
   else if(a.type==='guard')text=a.target?'我守护'+target(a.target):'我空守';
   else if(a.type==='medicine')text=a.save?'我用解药救了'+target(s.night.target||null):a.poison?'我用毒药带走'+target(a.poison):'我没有用药';
   else if(a.type==='shoot')text=a.target?'我开枪带走'+target(a.target):'我放弃开枪';
   else if(a.type==='nominate')text=a.join?'我选择上警':'我没有上警';
   else if(a.type==='elect')text=a.target?'我投'+target(a.target)+'当警长':'警长选举我弃票';
   else if(a.type==='badge')text=a.target?'我把警徽交给'+target(a.target):'我撕毁警徽';
   else if(a.type==='direction')text='我选择从警'+(a.direction==='left'?'左':'右')+'开始发言';
   else if(a.type==='explode')text='我自爆带走'+target(a.target);
  }
  if(text)personalLog.push('第'+day+'天：'+text+'。');apply(g,s,a);
  if(wasAlive&&!s.alive.includes(who))elimination={day,cause:a.type==='tally'?'vote':a.type==='shoot'?'shot':a.type==='explode'?'explosion':'night'};
 }
 if(s.phase!=='complete'||!g.seats.some(p=>p.id===who))fail();return {personalLog,elimination};
}
function publicResult(g:WerewolfGame,s:WolfState){return s.phase==='complete'?{revealedRoles:g.seats.map((p,i)=>({id:p.id,role:g.roles[i]})),publicLog:[...clone(s.log),{speaker:'host',text:wolfIdentitySummary(g,s)},...(g.recap?.lines.length?[{speaker:'host',text:'本局复盘 · 大家聊聊当时的想法和感受。'},...clone(g.recap.lines)]:[])]}:{publicLog:clone(s.log)};}
export interface WolfView {revealedRoles?:WolfReveal[];gameVersion?:2|3;office?:WolfOffice;guardLastTarget?:string|null;shooting?:string|null;gameId:string;day:number;phase:WolfState['phase'];selfId:string;selfRole:WolfRole;players:(WolfSeat&{alive:boolean})[];publicLog:WolfLine[];wolfIds?:string[];inspections?:{day:number;target:string;result:'wolf'|'good'}[];medicine?:{antidote:boolean;poison:boolean};victim?:string;opinions?:WolfOpinion[];speaking:string|null;voteTargets:string[];winner?:'wolf'|'good'}
/** Private view while playing; completed games add the public identity roster, never raw actions. */
export function wolfView(g:WerewolfGame,who:string):WolfView {
 const s=replayWerewolf(g),role=wolfRole(g,who);if(!role)fail();
 return {...officeView(g,s,who),...(g.version!==1?{gameVersion:g.version,shooting:s.phase==='shot'?s.shots[0]:null}:{}),gameId:g.id,day:s.day,phase:s.phase,selfId:who,selfRole:role,players:g.seats.map(p=>({...p,alive:s.alive.includes(p.id)})),...publicResult(g,s),speaking:['speech','lastwords','campaign'].includes(s.phase)?s.order[s.index]||null:null,voteTargets:s.phase==='vote'&&s.order.includes(who)&&!Object.hasOwn(s.votes,who)?wolfVoteTargets(s,who):[],...(s.winner&&s.phase==='complete'?{winner:s.winner}:{}),
 ...(isWolf(role)?{wolfIds:g.seats.filter(p=>isWolf(wolfRole(g,p.id))).map(p=>p.id),...(s.phase==='night'&&s.alive.includes(who)&&s.night.opinions?{opinions:clone(s.night.opinions)}:{})}:{}),
 ...(role==='seer'?{inspections:clone(s.inspections[who]||[])}:{}),
 ...(role==='guard'?{guardLastTarget:s.night.guarded===undefined?s.guardLastTarget:s.night.guarded}:{}),
 ...(role==='witch'?{medicine:{antidote:s.antidote,poison:s.poison},...(s.phase==='night'&&s.alive.includes(who)&&s.antidote&&s.night.target?{victim:s.night.target}:{})}:{})};
}
/** Spectators receive the identity roster only at completion; night actions and pending votes remain private. */
export function wolfSpectatorView(g:WerewolfGame):Omit<WolfView,'selfRole'>&{selfRole?:WolfRole}{
 const s=replayWerewolf(g);return {...officeView(g,s,'spectator'),...(g.version!==1?{gameVersion:g.version,shooting:s.phase==='shot'?s.shots[0]:null}:{}),gameId:g.id,day:s.day,phase:s.phase,selfId:'spectator',players:g.seats.map(p=>({...p,alive:s.alive.includes(p.id)})),...publicResult(g,s),speaking:['speech','lastwords','campaign'].includes(s.phase)?s.order[s.index]||null:null,voteTargets:[],...(s.phase==='complete'?{winner:s.winner}:{})};
}
export type WolfTask='werewolf-recap'|'werewolf-council'|'werewolf-inspect'|'werewolf-medicine'|'werewolf-speak'|'werewolf-vote'|'werewolf-guard'|'werewolf-shoot'|'werewolf-office';
export interface WolfRequest {recap?:WolfRecapContext;task:WolfTask;actorIds:string[];view:WolfView;choices:string[];humanWolf:boolean}
export function wolfRequest(g:WerewolfGame,task:WolfTask,actor:string):WolfRequest {
 const s=replayWerewolf(g),v=wolfView(g,actor);let actorIds=[actor],choices:string[]=[];
 if(task==='werewolf-council'){actorIds=s.alive.filter(w=>isWolf(wolfRole(g,w))&&w!=='player');if(s.phase!=='night'||s.night.opinions||!actorIds.includes(actor))fail();choices=[...s.alive];}
 else if(task==='werewolf-inspect'){if(s.phase!=='night'||s.night.inspected||wolfRole(g,actor)!=='seer'||!s.alive.includes(actor))fail();choices=s.alive.filter(w=>w!==actor);}
 else if(task==='werewolf-medicine'){if(s.phase!=='night'||!s.night.target||s.night.medicine||wolfRole(g,actor)!=='witch'||!s.alive.includes(actor))fail();choices=s.alive;}
 else if(task==='werewolf-guard'){if(g.version===1||s.phase!=='night'||s.night.guarded!==undefined||wolfRole(g,actor)!=='guard'||!s.alive.includes(actor))fail();choices=s.alive.filter(w=>w!==s.guardLastTarget);}
 else if(task==='werewolf-shoot'){if(g.version===1||s.phase!=='shot'||s.shots[0]!==actor)fail();choices=[...s.alive];}
 else if(task==='werewolf-office'){
  if(g.version!==3||!v.office?.pending)fail();
  choices=s.phase==='election'?[...s.candidates]:s.phase==='badge'?s.alive.filter(w=>w!==s.revealedIdiot):[];
 }
 else if(task==='werewolf-speak'){if(!['speech','lastwords','campaign'].includes(s.phase)||s.order[s.index]!==actor)fail();if(v.selfRole==='whiteWolfKing'&&s.phase!=='lastwords')choices=s.alive.filter(w=>w!==actor);}
 else if(task==='werewolf-recap'){if(s.phase!=='complete'||g.recap?.lines.some(l=>l.speaker===actor))fail();}
 else if(task==='werewolf-vote'){if(s.phase!=='vote'||!s.order.includes(actor)||Object.hasOwn(s.votes,actor))fail();choices=wolfVoteTargets(s,actor);}
 else fail();
 // Finished-night wolf discussion stays private, but is not repeated in public speech requests.
 delete v.opinions;
 return {...(task==='werewolf-recap'?{recap:wolfRecapContext(g,actor)}:{}),task,actorIds,view:v,choices,humanWolf:task==='werewolf-council'&&s.alive.includes('player')&&isWolf(wolfRole(g,'player'))};
}
export function wolfMemory(g:WerewolfGame,who:string){const v=wolfView(g,who);return `${g.storyDate}（现实时间${g.at}）与${g.seats.map(p=>p.name).join('、')}玩${g.seats.length}人狼人杀；我的本局身份是${wolfRoleNames[v.selfRole]}。${v.wolfIds?'狼队友：'+v.players.filter(p=>v.wolfIds!.includes(p.id)&&p.id!==who).map(p=>p.name).join('、')+'。':''}${v.inspections?.length?'我的查验：'+v.inspections.map(i=>`第${i.day}夜${name(g,i.target)}为${i.result==='wolf'?'狼人':'好人'}`).join('；')+'。':''}${v.winner?(v.winner==='wolf'?'狼人':'好人')+'阵营获胜；'+((isWolf(v.selfRole))===(v.winner==='wolf')?'我获胜。':'我落败。'):'游戏进行中。'}${v.winner?wolfIdentitySummary(g)+'身份已公开，可以与本局参与者复盘；夜间私密讨论和行动细节不自动公开。':'身份和私密行动只能由本人记住，不向其他角色透露；公开发言只是说法，可能是诈身份。'}${v.winner?wolfRecapSummary(g):''}`;}

/** Validate the closed, per-actor wire format again at the server boundary. */
export function validateWolfRequest(r:WolfRequest){
 keys(r,['task','actorIds','view','choices','humanWolf'],r.task==='werewolf-recap'?['recap']:[]);
 const v=r.view;keys(v,['gameId','day','phase','selfId','selfRole','players','publicLog','speaking','voteTargets'],['wolfIds','inspections','medicine','victim','winner','gameVersion','guardLastTarget','shooting','office',...(r.task==='werewolf-recap'?['revealedRoles']:[])]);
 if(!['werewolf-recap','werewolf-council','werewolf-inspect','werewolf-medicine','werewolf-speak','werewolf-vote','werewolf-guard','werewolf-shoot','werewolf-office'].includes(r.task)||!Array.isArray(r.actorIds)||!r.actorIds.length||r.actorIds.length>(Array.isArray(v.players)?v.players.length:0)||r.actorIds.includes('player')||new Set(r.actorIds).size!==r.actorIds.length||typeof r.humanWolf!=='boolean')fail();
 if(!id(v.gameId)||!Number.isInteger(v.day)||v.day<1||!werewolfRoles(v.players?.length,v.gameVersion||1).includes(v.selfRole)||!['night','speech','lastwords','vote','complete',...(v.gameVersion?['shot']:[]),...(v.gameVersion===3?['nominate','campaign','election','badge','direction']:[])].includes(v.phase)||!id(v.selfId)||!Array.isArray(v.players)||(v.gameVersion?v.players.length<WEREWOLF_MIN_PLAYERS:v.players.length!==6))fail();
 if(v.gameVersion!==undefined&&v.gameVersion!==2&&v.gameVersion!==3)fail();
 for(const p of v.players){keys(p,['id','name','alive']);if(!id(p.id)||!str(p.name,100)||typeof p.alive!=='boolean')fail();}
 const all=v.players.map(p=>p.id),alive=v.players.filter(p=>p.alive).map(p=>p.id);
 if(new Set(all).size!==all.length||!r.actorIds.includes(v.selfId)||r.actorIds.some(w=>!all.includes(w)))fail();
 if(!Array.isArray(v.publicLog)||v.publicLog.length>20000)fail();for(const l of v.publicLog){keys(l,['speaker','text']);if(l.speaker!=='host'&&!all.includes(l.speaker)||!str(l.text,2000))fail();}
 for(const xs of [r.choices,v.voteTargets])if(!Array.isArray(xs)||new Set(xs).size!==xs.length||xs.some(w=>!alive.includes(w)))fail();
 if(v.speaking!==null&&!all.includes(v.speaking)||v.winner!==undefined&&!['good','wolf'].includes(v.winner))fail();
 if(v.gameVersion===3){
  keys(v.office,['sheriff','candidates','round','revealedIdiot','pending']);const o=v.office!;
  if(typeof o.pending!=='boolean'||![0,1].includes(o.round)||o.sheriff!==null&&!all.includes(o.sheriff)||o.revealedIdiot!==null&&!all.includes(o.revealedIdiot)||o.sheriff!==null&&o.sheriff===o.revealedIdiot||!Array.isArray(o.candidates)||new Set(o.candidates).size!==o.candidates.length||o.candidates.some(w=>!all.includes(w)))fail();
  if(v.players.length<9&&(o.sheriff!==null||o.candidates.length||o.pending||['nominate','campaign','election','badge','direction'].includes(v.phase)))fail();
  if(v.phase==='campaign'&&(!o.candidates.includes(v.selfId)||v.speaking!==v.selfId)||['election','campaign'].includes(v.phase)&&o.candidates.some(w=>!alive.includes(w)))fail();
  if(o.pending&&(!['nominate','election','badge','direction'].includes(v.phase)||v.phase==='election'&&o.candidates.includes(v.selfId)||['badge','direction'].includes(v.phase)&&o.sheriff!==v.selfId))fail();
 }else if(v.office!==undefined)fail();
 if(isWolf(v.selfRole)){
  if(!Array.isArray(v.wolfIds)||v.wolfIds.length!==wolfSetup(all.length,v.gameVersion||1).wolves||new Set(v.wolfIds).size!==v.wolfIds.length||!v.wolfIds.includes(v.selfId)||v.wolfIds.some(w=>!all.includes(w))||v.inspections!==undefined||v.medicine!==undefined||v.victim!==undefined)fail();
 }else if(v.wolfIds!==undefined)fail();
 if(v.selfRole==='seer'){
  if(!Array.isArray(v.inspections)||v.inspections.length>v.day||v.medicine!==undefined||v.victim!==undefined)fail();
  for(const i of v.inspections!){keys(i,['day','target','result']);if(!Number.isInteger(i.day)||i.day<1||i.day>v.day||!all.includes(i.target)||i.target===v.selfId||!['wolf','good'].includes(i.result))fail();}
 }else if(v.inspections!==undefined)fail();
 if(v.selfRole==='witch'){
  keys(v.medicine,['antidote','poison']);if(typeof v.medicine?.antidote!=='boolean'||typeof v.medicine?.poison!=='boolean'||v.victim!==undefined&&(!alive.includes(v.victim)||!v.medicine.antidote||v.phase!=='night'))fail();
 }else if(v.medicine!==undefined||v.victim!==undefined)fail();
 if(v.selfRole==='guard'){
  if(!v.gameVersion||!('guardLastTarget' in v)||v.guardLastTarget!==null&&!all.includes(v.guardLastTarget!))fail();
 }else if(v.guardLastTarget!==undefined)fail();
 if(v.gameVersion){if(v.phase==='shot'?typeof v.shooting!=='string'||!all.includes(v.shooting)||alive.includes(v.shooting):v.shooting!==null)fail();}
 else if(v.shooting!==undefined)fail();
 if(r.task==='werewolf-recap'){
  if(v.phase!=='complete'||!v.winner||v.speaking!==null||v.voteTargets.length||r.choices.length||r.humanWolf)fail();
  if(!Array.isArray(v.revealedRoles)||v.revealedRoles.length!==all.length||new Set(v.revealedRoles!.map(p=>p?.id)).size!==all.length)fail();
  for(const p of v.revealedRoles!){keys(p,['id','role']);if(!all.includes(p.id)||!Object.hasOwn(wolfRoleNames,p.role))fail();}
  if([...v.revealedRoles!.map(p=>p.role)].sort().join()!==werewolfRoles(all.length,v.gameVersion||1).sort().join()||v.revealedRoles!.find(p=>p.id===v.selfId)?.role!==v.selfRole)fail();
  if(v.wolfIds&&v.revealedRoles!.some(p=>isWolf(p.role)!==v.wolfIds!.includes(p.id)))fail();
  keys(r.recap,['personalLog','elimination']);const recap=r.recap!;
  if(!Array.isArray(recap.personalLog)||recap.personalLog.length>20000||recap.personalLog.some(l=>!str(l,2000)))fail();
  if(recap.elimination!==null){keys(recap.elimination,['day','cause']);if(!Number.isInteger(recap.elimination.day)||recap.elimination.day<1||recap.elimination.day>v.day||!['vote','night','shot','explosion'].includes(recap.elimination.cause)||alive.includes(v.selfId))fail();}
  else if(!alive.includes(v.selfId))fail();
 }
 if(r.task==='werewolf-guard'&&(!v.gameVersion||v.selfRole!=='guard'||v.phase!=='night'||!alive.includes(v.selfId)||r.choices.includes(v.guardLastTarget!)))fail();
 if(r.task==='werewolf-shoot'&&(!v.gameVersion||!['hunter','wolfKing','blackWolfKing'].includes(v.selfRole)||v.phase!=='shot'||v.shooting!==v.selfId||alive.includes(v.selfId)))fail();
 if(r.task==='werewolf-office'){
  if(v.gameVersion!==3||!v.office?.pending)fail();
  const expected=v.phase==='election'?v.office!.candidates:v.phase==='badge'?alive.filter(w=>w!==v.office!.revealedIdiot):[];
  if(JSON.stringify(r.choices)!==JSON.stringify(expected)||(v.phase==='badge'?alive.includes(v.selfId):!alive.includes(v.selfId)))fail();
 }
 if(r.task==='werewolf-council'){
  const expected=v.wolfIds?.filter(w=>alive.includes(w)&&w!=='player')||[];
  if(!isWolf(v.selfRole)||v.phase!=='night'||r.actorIds.length!==expected.length||expected.some(w=>!r.actorIds.includes(w))||r.humanWolf!==(alive.includes('player')&&!!v.wolfIds?.includes('player')))fail();
 }else if(r.actorIds.length!==1||r.humanWolf)fail();
 if(r.task==='werewolf-inspect'&&(v.selfRole!=='seer'||v.phase!=='night'||!alive.includes(v.selfId)||r.choices.includes(v.selfId)))fail();
 if(r.task==='werewolf-medicine'&&(v.selfRole!=='witch'||v.phase!=='night'||!alive.includes(v.selfId)))fail();
 if(r.task==='werewolf-speak'&&(!['speech','lastwords','campaign'].includes(v.phase)||v.speaking!==v.selfId||JSON.stringify(r.choices)!==JSON.stringify(v.selfRole==='whiteWolfKing'&&v.phase!=='lastwords'?alive.filter(w=>w!==v.selfId):[])))fail();
 if(r.task==='werewolf-vote'&&(v.office?.revealedIdiot===v.selfId||r.choices.includes(v.office?.revealedIdiot||'')||v.phase!=='vote'||!alive.includes(v.selfId)||r.choices.includes(v.selfId)||JSON.stringify(r.choices)!==JSON.stringify(v.voteTargets)))fail();
}
export function wolfRecapFromResult(r:WolfRequest,value:unknown):WolfLine {
 validateWolfRequest(r);if(r.task!=='werewolf-recap')fail();keys(value,['text']);const v=value as {text:string};if(!str(v.text,1600))fail();return {speaker:r.actorIds[0],text:v.text.trim()};
}
export function wolfActionFromResult(r:WolfRequest,value:unknown):WolfAction {
 validateWolfRequest(r);if(r.task==='werewolf-recap')fail();const a=r.actorIds[0];
 if(r.task==='werewolf-office'){
  if(r.view.phase==='nominate'){keys(value,['join']);const v=value as {join:boolean};if(typeof v.join!=='boolean')fail();return {type:'nominate',actor:a,join:v.join};}
  if(r.view.phase==='direction'){keys(value,['direction']);const v=value as {direction:'left'|'right'};if(!['left','right'].includes(v.direction))fail();return {type:'direction',actor:a,direction:v.direction};}
  keys(value,['target']);const v=value as {target:string|null};if(v.target!==null&&!r.choices.includes(v.target))fail();return {type:r.view.phase==='election'?'elect':'badge',actor:a,target:v.target};
 }
 if(r.task==='werewolf-council'){
  keys(value,['opinions'],r.humanWolf?[]:['target']);const v=value as {opinions:WolfOpinion[];target?:string};
  if(!Array.isArray(v.opinions)||v.opinions.length!==r.actorIds.length||new Set(v.opinions.map(o=>o.id)).size!==r.actorIds.length)fail();
  for(const o of v.opinions){keys(o,['id','target','reason']);if(!r.actorIds.includes(o.id)||!r.choices.includes(o.target)||!str(o.reason,240))fail();}
  if(!r.humanWolf&&(!v.target||!r.choices.includes(v.target)))fail();return {type:'council',opinions:clone(v.opinions),...(!r.humanWolf?{target:v.target}:{})};
 }
 if(r.task==='werewolf-inspect'){keys(value,['target']);const v=value as {target:string};if(!r.choices.includes(v.target))fail();return {type:'inspect',actor:a,target:v.target};}
 if(r.task==='werewolf-medicine'){
  keys(value,['save','poison']);const v=value as {save:boolean;poison:string|null};if(typeof v.save!=='boolean'||v.poison!==null&&!r.choices.includes(v.poison)||v.save&&!!v.poison||v.save&&(!r.view.medicine?.antidote||!r.view.victim||!wolfCanSelfSave(r.view.gameVersion||1,r.view.players.length,r.view.day)&&r.view.victim===a)||v.poison&&!r.view.medicine?.poison)fail();return {type:'medicine',actor:a,...v};
 }
 if(r.task==='werewolf-guard'||r.task==='werewolf-shoot'){keys(value,['target']);const v=value as {target:string|null};if(v.target!==null&&!r.choices.includes(v.target))fail();return {type:r.task==='werewolf-guard'?'guard':'shoot',actor:a,target:v.target};}
 if(r.task==='werewolf-speak'){
 if(obj(value)&&Object.hasOwn(value,'explode')){keys(value,['explode']);if(r.view.selfRole!=='whiteWolfKing'||r.view.gameVersion!==3||!['speech','campaign'].includes(r.view.phase)||typeof value.explode!=='string'||!r.choices.includes(value.explode))fail();return {type:'explode',actor:a,target:value.explode as string};}
 keys(value,['text']);const v=value as {text:string};if(!str(v.text,1600))fail();return {type:'speak',actor:a,text:v.text};}
 keys(value,['target']);const v=value as {target:string|null};if(v.target!==null&&!r.choices.includes(v.target))fail();return {type:'vote',actor:a,target:v.target};
}
