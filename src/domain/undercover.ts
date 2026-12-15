import type {TerminalAnchor} from './terminalLedger';

export interface UndercoverSeat {id:string;name:string}
export type UndercoverEvent={type:'speak';actor:string;text:string}|{type:'vote';actor:string;target:string;text:string}|{type:'next'};
export interface UndercoverGame {version:1;id:string;name:string;at:string;anchor:TerminalAnchor;invitationId?:string;seats:UndercoverSeat[];spyId:string;words:{civilian:string;undercover:string};first:number;events:UndercoverEvent[]}
export interface UndercoverSpeech {actor:string;text:string}
export interface UndercoverBallot extends UndercoverSpeech {target:string}
export interface UndercoverRound {number:number;order:string[];speeches:UndercoverSpeech[];ballots:UndercoverBallot[];defenses:UndercoverSpeech[];revotes:UndercoverBallot[];tied:string[];eliminated?:string}
export interface UndercoverState {phase:'describe'|'vote'|'defend'|'revote'|'result'|'complete';alive:string[];rounds:UndercoverRound[];winner?:'civilian'|'undercover'}
const pairs=[['豆浆','牛奶'],['饺子','馄饨'],['包子','馒头'],['咖啡','奶茶'],['西瓜','哈密瓜'],['葡萄','提子'],['桃子','杏子'],['白菜','生菜'],['橘子','橙子'],['蛋糕','面包'],['火锅','麻辣烫'],['米饭','面条'],['饼干','曲奇'],['巧克力','糖果'],['冰淇淋','冰棍'],['酸奶','奶昔'],['可乐','雪碧'],['烧烤','铁板烧'],['薯条','薯片'],['春卷','煎饼'],['牙刷','梳子'],['毛巾','浴巾'],['雨伞','遮阳伞'],['手套','袜子'],['围巾','披肩'],['帽子','头巾'],['衬衫','T恤'],['裙子','旗袍'],['沙发','躺椅'],['台灯','手电筒'],['冰箱','空调'],['风扇','扇子'],['电脑','平板'],['书包','行李箱'],['铅笔','钢笔'],['日记','信件'],['字典','百科全书'],['报纸','杂志'],['相机','摄像机'],['镜子','玻璃'],['公交车','地铁'],['火车','高铁'],['自行车','电动车'],['飞机','直升机'],['轮船','帆船'],['电梯','扶梯'],['酒店','民宿'],['图书馆','书店'],['电影院','剧院'],['公园','花园'],['学校','补习班'],['医院','诊所'],['游泳池','海滩'],['足球','篮球'],['羽毛球','网球'],['滑雪','滑冰'],['围棋','象棋'],['钢琴','电子琴'],['吉他','尤克里里'],['小提琴','大提琴'],['月亮','星星'],['太阳','灯泡'],['雪花','冰雹'],['云','雾'],['河流','小溪'],['湖泊','池塘'],['猫','老虎'],['狗','狼'],['企鹅','鸭子'],['蝴蝶','飞蛾'],['蜜蜂','黄蜂'],['兔子','松鼠'],['玫瑰','月季'],['荷花','睡莲'],['竹子','芦苇'],['樱花','桃花']];
export const undercoverContainsWord=(value:string,word:string)=>value.normalize('NFKC').replace(/[\s\p{P}\p{S}\p{Cf}]/gu,'').includes(word.normalize('NFKC').replace(/[\s\p{P}\p{S}\p{Cf}]/gu,''));
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function fail(message='谁是卧底存档格式不正确。'):never{throw Error(message);}
const text=(v:unknown,max:number):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=max;
const id=(v:unknown):v is string=>text(v,128)&&!/[\s\u0000-\u001f]/u.test(v)&&!['__proto__','prototype','constructor'].includes(v);
function keys(v:any,allowed:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))fail();}
function newRound(g:UndercoverGame,alive:string[],number:number):UndercoverRound{
 const start=(g.first+number-1)%8,order=[...g.seats.slice(start),...g.seats.slice(0,start)].map(s=>s.id).filter(id=>alive.includes(id));
 return {number,order,speeches:[],ballots:[],defenses:[],revotes:[],tied:[]};
}
export function createUndercoverGame(seats:UndercoverSeat[],anchor:TerminalAnchor,name='谁是卧底',random=Math.random):UndercoverGame{
 if(seats.length!==8)fail('谁是卧底必须凑齐8人才可开局。');
 const draw=(n:number)=>Math.min(n-1,Math.max(0,Math.floor(random()*n))),pair=[...pairs[draw(pairs.length)]];
 if(draw(2))pair.reverse();
 const game:UndercoverGame={version:1,id:crypto.randomUUID(),name:name.trim()||'谁是卧底',at:new Date().toISOString(),anchor:copy(anchor),seats:copy(seats),spyId:seats[draw(8)].id,words:{civilian:pair[0],undercover:pair[1]},first:draw(8),events:[]};
 validateUndercoverGame(game);return game;
}
export const undercoverWord=(g:UndercoverGame,actor:string)=>g.seats.some(s=>s.id===actor)?actor===g.spyId?g.words.undercover:g.words.civilian:'';
export const currentUndercoverRound=(s:UndercoverState)=>s.rounds[s.rounds.length-1];
export function undercoverPending(s:UndercoverState):string|undefined{
 const r=currentUndercoverRound(s);
 return s.phase==='describe'?r.order[r.speeches.length]:s.phase==='defend'?r.order.filter(id=>r.tied.includes(id))[r.defenses.length]:s.phase==='vote'?r.order[r.ballots.length]:s.phase==='revote'?r.order[r.revotes.length]:undefined;
}
export const undercoverTargets=(s:UndercoverState,actor:string)=>(s.phase==='revote'?currentUndercoverRound(s).tied:s.alive).filter(id=>id!==actor);
function finishVote(g:UndercoverGame,s:UndercoverState,ballots:UndercoverBallot[],runoff:boolean){
 const r=currentUndercoverRound(s),counts=new Map<string,number>();for(const v of ballots)counts.set(v.target,(counts.get(v.target)||0)+1);
 const max=Math.max(...counts.values()),top=[...counts.keys()].filter(id=>counts.get(id)===max);
 if(top.length>1){if(runoff)s.phase='result';else{r.tied=top;s.phase='defend';}return;}
 r.eliminated=top[0];s.alive=s.alive.filter(id=>id!==top[0]);
 if(top[0]===g.spyId){s.winner='civilian';s.phase='complete';}
 else if(s.alive.length===3){s.winner='undercover';s.phase='complete';}
 else s.phase='result';
}
function apply(g:UndercoverGame,s:UndercoverState,e:UndercoverEvent){
 if(s.phase==='complete')fail('本局已经结束。');
 const r=currentUndercoverRound(s);
 if(e.type==='next'){keys(e,['type']);if(s.phase!=='result')fail('请先完成本轮发言和投票。');s.rounds.push(newRound(g,s.alive,r.number+1));s.phase='describe';return;}
 if(e.actor!==undercoverPending(s))fail('还没轮到这位玩家，或该玩家已经出局。');
 if(e.type==='speak'){
  keys(e,['type','actor','text']);if(!['describe','defend'].includes(s.phase)||!text(e.text,180))fail('请用180字以内的一句话描述。');
  // Check only the speaker's own word: checking the other word would create an oracle.
  if(undercoverContainsWord(e.text,undercoverWord(g,e.actor)))fail('描述中不能直接说出自己的词，请换个说法。');
  if(s.rounds.some(q=>[...q.speeches,...q.defenses].some(p=>p.text.trim()===e.text.trim())))fail('这句话已经说过，请换一个描述。');
  if(s.phase==='describe'){r.speeches.push({actor:e.actor,text:e.text});if(r.speeches.length===r.order.length)s.phase='vote';}
  else{r.defenses.push({actor:e.actor,text:e.text});if(r.defenses.length===r.tied.length)s.phase='revote';}
 }else if(e.type==='vote'){
  keys(e,['type','actor','target','text']);if(!['vote','revote'].includes(s.phase)||!undercoverTargets(s,e.actor).includes(e.target)||typeof e.text!=='string'||e.text.length>180)fail('只能投给场上有效候选人，不能投自己。');
  if(undercoverContainsWord(e.text,undercoverWord(g,e.actor)))fail('投票理由不能泄露自己的词。');
  const runoff=s.phase==='revote',ballots=runoff?r.revotes:r.ballots;ballots.push({actor:e.actor,target:e.target,text:e.text});if(ballots.length===r.order.length)finishVote(g,s,ballots,runoff);
 }else fail();
}
export function replayUndercover(g:UndercoverGame):UndercoverState{
 const alive=g.seats.map(p=>p.id),s:UndercoverState={phase:'describe',alive,rounds:[newRound(g,alive,1)]};for(const e of g.events)apply(g,s,e);return s;
}
export function validateUndercoverGame(v:unknown):asserts v is UndercoverGame{
 keys(v,['version','id','name','at','anchor','invitationId','seats','spyId','words','first','events']);const g=v as UndercoverGame;
 if(g.version!==1||!id(g.id)||!text(g.name,60)||!text(g.at,60)||!Number.isFinite(Date.parse(g.at))||g.invitationId!==undefined&&!id(g.invitationId)||!Array.isArray(g.seats)||g.seats.length!==8||new Set(g.seats.map(s=>s?.id)).size!==8||!Number.isInteger(g.first)||g.first<0||g.first>7||!Array.isArray(g.events)||g.events.length>20000)fail();
 for(const p of g.seats){keys(p,['id','name']);if(!id(p.id)||!text(p.name,80))fail();}if(!g.seats.some(p=>p.id===g.spyId))fail();
 keys(g.words,['civilian','undercover']);if(!text(g.words.civilian,30)||!text(g.words.undercover,30)||g.words.civilian===g.words.undercover)fail();
 keys(g.anchor,['key','turnId','variantId','path']);if(!text(g.anchor.key,500)||typeof g.anchor.turnId!=='string'||g.anchor.turnId.length>128||typeof g.anchor.variantId!=='string'||g.anchor.variantId.length>128||!Array.isArray(g.anchor.path)||g.anchor.path.length>10000||g.anchor.path.some(p=>!text(p,500)))fail();
 for(const e of g.events)if(!e||typeof e!=='object'||!['speak','vote','next'].includes(e.type))fail();
 replayUndercover(g);
}
export function validateUndercoverGames(v:unknown):asserts v is UndercoverGame[]{if(!Array.isArray(v)||v.length>100||new Set(v.map(g=>g?.id)).size!==v.length)fail();v.forEach(validateUndercoverGame);}
export function actUndercover(g:UndercoverGame,event:UndercoverEvent):UndercoverGame{
 validateUndercoverGame(g);const next=copy(g),clean=copy(event);if('text'in clean)clean.text=clean.text.trim();apply(next,replayUndercover(next),clean);next.events.push(clean);validateUndercoverGame(next);return next;
}
/** Only completed ballots are public. No game ID, word-pair ID, hidden identity or pending votes. */
export function undercoverPublicView(g:UndercoverGame){
 const s=replayUndercover(g);
 return {players:copy(g.seats),alive:[...s.alive],phase:s.phase,round:s.rounds.length,rounds:s.rounds.map(r=>({number:r.number,order:[...r.order],speeches:copy(r.speeches),ballots:r.ballots.length===r.order.length?copy(r.ballots):[],defenses:copy(r.defenses),revotes:r.revotes.length===r.order.length?copy(r.revotes):[],tied:[...r.tied],...(r.eliminated?{eliminated:r.eliminated,role:r.eliminated===g.spyId?'undercover' as const:'civilian' as const}:{})}))};
}
export type UndercoverView=ReturnType<typeof undercoverPublicView>;
export function undercoverMemory(g:UndercoverGame){
 const s=replayUndercover(g);if(!s.winner)return '';
 return `${g.seats.map(p=>p.name).join('、')}一起玩谁是卧底，${s.winner==='civilian'?'平民':'卧底'}获胜。卧底是${g.seats.find(p=>p.id===g.spyId)!.name}；平民词“${g.words.civilian}”，卧底词“${g.words.undercover}”。`;
}
