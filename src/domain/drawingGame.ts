import type {TerminalAnchor} from './terminalLedger';

export type DrawingPoint = [number, number];
export interface DrawingStroke {color:string; width:number; points:DrawingPoint[]}
export interface DrawingSeat {id:string; name:string}
export interface DrawingWord {answer:string; aliases:string[]; category:string}
export interface DrawingGuess {actor:string; guess:string; text:string; wave:number}
export interface DrawingRound {
  drawer:string; word:DrawingWord; strokes:DrawingStroke[]; plan?:DrawingStroke[];
  wave:number; guesses:DrawingGuess[]; complete:boolean;
}
export interface DrawingGame {
  version:1; id:string; name:string; at:string; anchor:TerminalAnchor;
  seats:DrawingSeat[]; rounds:DrawingRound[]; invitationId?:string;
}
export const DRAWING_WIDTH=1000, DRAWING_HEIGHT=750, DRAWING_STROKES=120;
export const drawingWords:DrawingWord[] = [
  ['猫','小猫,猫咪','动物'],['兔子','兔,小兔子','动物'],['大象','象','动物'],['长颈鹿','','动物'],['螃蟹','','动物'],['企鹅','','动物'],['蝴蝶','','动物'],['乌龟','海龟','动物'],['章鱼','','动物'],['刺猬','','动物'],
  ['西瓜','','食物'],['冰淇淋','冰激凌,雪糕','食物'],['汉堡','汉堡包','食物'],['香蕉','','食物'],['草莓','','食物'],['披萨','比萨','食物'],['棒棒糖','','食物'],['蛋糕','生日蛋糕','食物'],['饺子','','食物'],['甜甜圈','','食物'],
  ['雨伞','伞','物品'],['自行车','单车,脚踏车','物品'],['闹钟','钟','物品'],['眼镜','','物品'],['吉他','','物品'],['剪刀','','物品'],['牙刷','','物品'],['气球','','物品'],['台灯','','物品'],['钥匙','','物品'],
  ['火箭','','交通'],['帆船','船,小船','交通'],['飞机','','交通'],['热气球','','交通'],['火车','','交通'],['雪人','','事物'],['彩虹','','事物'],['太阳','','事物'],['蘑菇','','事物'],['仙人掌','','事物'],
].map(([answer,aliases,category])=>({answer,aliases:aliases?aliases.split(','):[],category}));
const clone=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function fail(message='你画我猜存档格式不兼容，已停止写入。'):never {throw Error(message);}
function object(v:unknown):v is Record<string,any>{return !!v&&typeof v==='object'&&!Array.isArray(v);}
function keys(v:unknown,allowed:string[]):asserts v is Record<string,any>{if(!object(v)||Object.keys(v).some(k=>!allowed.includes(k)))fail();}
function text(v:unknown,n:number):v is string{return typeof v==='string'&&!!v.trim()&&v.length<=n;}
function id(v:unknown):v is string{return text(v,128)&&!/[\s\u0000-\u001f]/u.test(v)&&!['__proto__','constructor','prototype'].includes(v);}
export function validateDrawingStrokes(v:unknown):asserts v is DrawingStroke[]{
  if(!Array.isArray(v)||v.length>DRAWING_STROKES)fail('笔画过多或格式不正确，请撤销部分笔画。');
  let points=0;
  for(const s of v){keys(s,['color','width','points']);
    if(typeof s.color!=='string'||!/^#[0-9a-f]{6}$/i.test(s.color)||!Number.isFinite(s.width)||s.width<1||s.width>24||!Array.isArray(s.points)||s.points.length<1||s.points.length>160)fail();
    points+=s.points.length;
    for(const p of s.points)if(!Array.isArray(p)||p.length!==2||!Number.isInteger(p[0])||!Number.isInteger(p[1])||p[0]<0||p[0]>DRAWING_WIDTH||p[1]<0||p[1]>DRAWING_HEIGHT)fail();
  }
  if(points>8000)fail('这幅画的笔画已满，请撤销部分笔画。');
}
export const normalizedGuess=(s:string)=>s.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase();
export const correctDrawingGuess=(r:DrawingRound,guess:string)=>[r.word.answer,...r.word.aliases].some(a=>normalizedGuess(a)===normalizedGuess(guess));
export const currentDrawingRound=(g:DrawingGame)=>g.rounds.at(-1)!;
export const drawingComplete=(g:DrawingGame)=>g.rounds.length===g.seats.length&&currentDrawingRound(g).complete;
export const drawingSolved=(r:DrawingRound,id:string)=>r.guesses.some(g=>g.actor===id&&correctDrawingGuess(r,g.guess));
export function drawingScores(g:DrawingGame){
  const scores=Object.fromEntries(g.seats.map(s=>[s.id,0]));
  for(const r of g.rounds)for(const guess of r.guesses)if(correctDrawingGuess(r,guess.guess)){scores[guess.actor]+=4-guess.wave;scores[r.drawer]++;}
  return scores;
}
function shuffle<T>(values:T[],random:()=>number){const out=[...values];for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.max(0,Math.min(.999999,random()))*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;}
function nextRound(g:DrawingGame,random:()=>number):DrawingRound{
  const words=drawingWords.filter(w=>!g.rounds.some(r=>r.word.answer===w.answer));
  const word=words[Math.floor(Math.max(0,Math.min(.999999,random()))*words.length)];
  return {drawer:g.seats[g.rounds.length].id,word:clone(word),strokes:[],wave:0,guesses:[],complete:false};
}
export function createDrawingGame(seats:DrawingSeat[],anchor:TerminalAnchor,name='你画我猜',random=Math.random):DrawingGame{
  const game:DrawingGame={version:1,id:crypto.randomUUID(),name,at:new Date().toISOString(),anchor:clone(anchor),seats:shuffle(clone(seats),random),rounds:[]};
  game.rounds.push(nextRound(game,random));validateDrawingGame(game);return game;
}
export function validateDrawingGame(value:unknown):asserts value is DrawingGame{
  keys(value,['version','id','name','at','anchor','seats','rounds','invitationId']);
  if(value.version!==1||!id(value.id)||!text(value.name,60)||!text(value.at,60)||!Number.isFinite(Date.parse(value.at))||value.invitationId!==undefined&&!id(value.invitationId)||!Array.isArray(value.seats)||value.seats.length<2||value.seats.length>4||!Array.isArray(value.rounds)||value.rounds.length<1||value.rounds.length>value.seats.length)fail();
  keys(value.anchor,['key','turnId','variantId','path']);if(!text(value.anchor.key,500)||typeof value.anchor.turnId!=='string'||typeof value.anchor.variantId!=='string'||!Array.isArray(value.anchor.path))fail();
  for(const s of value.seats){keys(s,['id','name']);if(!id(s.id)||!text(s.name,80))fail();}
  if(new Set(value.seats.map((s:DrawingSeat)=>s.id)).size!==value.seats.length)fail();
  for(const [index,r]of value.rounds.entries()){
    keys(r,['drawer','word','strokes','plan','wave','guesses','complete']);keys(r.word,['answer','aliases','category']);
    if(r.drawer!==value.seats[index].id||!text(r.word.answer,30)||!text(r.word.category,20)||!Array.isArray(r.word.aliases)||r.word.aliases.length>10||r.word.aliases.some((a:unknown)=>!text(a,30))||!Number.isInteger(r.wave)||r.wave<0||r.wave>3||typeof r.complete!=='boolean'||index<value.rounds.length-1&&!r.complete||!Array.isArray(r.guesses)||r.guesses.length>(value.seats.length-1)*3)fail();
    validateDrawingStrokes(r.strokes);
    if(r.plan!==undefined){validateDrawingStrokes(r.plan);if(r.drawer==='player'||!r.plan.length||r.plan.length>60||JSON.stringify(r.strokes)!==JSON.stringify(r.plan.slice(0,r.strokes.length)))fail();}
    if(r.drawer!=='player'&&(r.plan===undefined?(r.strokes.length||r.wave):r.strokes.length!==Math.ceil(r.plan.length*r.wave/3)))fail();
    const tried=new Set<string>(),solved=new Set<string>();let last=0;
    for(const guess of r.guesses){keys(guess,['actor','guess','text','wave']);if(!value.seats.some((s:DrawingSeat)=>s.id===guess.actor)||guess.actor===r.drawer||!text(guess.guess,80)||!text(guess.text,240)||!Number.isInteger(guess.wave)||guess.wave<1||guess.wave>r.wave||guess.wave<last||tried.has(guess.actor+':'+guess.wave)||solved.has(guess.actor))fail();last=guess.wave;tried.add(guess.actor+':'+guess.wave);if(correctDrawingGuess(r as DrawingRound,guess.guess))solved.add(guess.actor);}
    for(let wave=1;wave<r.wave;wave++)for(const s of value.seats)if(s.id!==r.drawer&&!r.guesses.some((q:DrawingGuess)=>q.actor===s.id&&(q.wave===wave||q.wave<wave&&correctDrawingGuess(r as DrawingRound,q.guess))))fail();
    if(!r.complete&&(solved.size===value.seats.length-1||r.wave===3&&value.seats.filter((s:DrawingSeat)=>s.id!==r.drawer).every((s:DrawingSeat)=>solved.has(s.id)||tried.has(s.id+':3'))))fail();
  }
}
export function validateDrawingGames(v:unknown):asserts v is DrawingGame[]{if(!Array.isArray(v)||v.length>100||new Set(v.map(g=>g?.id)).size!==v.length)fail();v.forEach(validateDrawingGame);}
export const pendingDrawingGuessers=(g:DrawingGame)=>{const r=currentDrawingRound(g);return r.wave&&!r.complete?g.seats.filter(s=>s.id!==r.drawer&&!drawingSolved(r,s.id)&&!r.guesses.some(q=>q.actor===s.id&&q.wave===r.wave)):[];};
export type DrawingAction={type:'paint';strokes:DrawingStroke[]}|{type:'plan';strokes:DrawingStroke[]}|{type:'wave'}|{type:'guess';actor:string;guess:string;text:string}|{type:'finish'}|{type:'next'};
export function actDrawing(g:DrawingGame,action:DrawingAction,random=Math.random):DrawingGame{
  validateDrawingGame(g);const next=clone(g),r=currentDrawingRound(next);
  if(action.type==='next'){if(!r.complete||drawingComplete(g))fail('请先结束本轮。');next.rounds.push(nextRound(next,random));}
  else{
    if(r.complete)fail('本轮已经结束。');
    if(action.type==='paint'){if(r.drawer!=='player'||pendingDrawingGuessers(next).length)fail('请等这一轮猜题结束后再继续画。');r.strokes=clone(action.strokes);}
    if(action.type==='plan'){if(r.drawer==='player'||r.plan||r.wave||!action.strokes.length||action.strokes.length>60)fail();r.plan=clone(action.strokes);}
    if(action.type==='wave'){
      if(r.wave===3||pendingDrawingGuessers(next).length||r.drawer==='player'&&!r.strokes.length||r.drawer!=='player'&&!r.plan)fail('请画好这一段，并等待大家猜完。');
      r.wave++;if(r.plan)r.strokes=clone(r.plan.slice(0,Math.ceil(r.plan.length*r.wave/3)));
    }
    if(action.type==='guess'){
      if(!pendingDrawingGuessers(next).some(s=>s.id===action.actor))fail('这一轮你已猜过，或当前不是猜题时间。');
      r.guesses.push({actor:action.actor,guess:action.guess.trim(),text:action.text.trim(),wave:r.wave});
      if(next.seats.filter(s=>s.id!==r.drawer).every(s=>drawingSolved(r,s.id))||r.wave===3&&!pendingDrawingGuessers(next).length)r.complete=true;
    }
    if(action.type==='finish')r.complete=true;
  }
  validateDrawingGame(next);return next;
}
/** The guess projection deliberately has no answer, plan, word ID, stroke metadata, or correct guesses. */
export function drawingPublicView(g:DrawingGame){
  const r=currentDrawingRound(g);
  return {players:clone(g.seats),drawer:r.drawer,round:g.rounds.length,wave:r.wave,category:r.word.category,letters:[...r.word.answer].length,
    guesses:r.guesses.map(q=>({actor:q.actor,...(correctDrawingGuess(r,q.guess)?{text:'已经猜中了，暂不公开答案。'}:{text:q.text,guess:q.guess})}))};
}
export function drawingMemory(g:DrawingGame){
  const rounds=g.rounds.filter(r=>r.complete).map((r,i)=>`${i+1}轮${g.seats.find(s=>s.id===r.drawer)!.name}画了“${r.word.answer}”，猜中：${g.seats.filter(s=>drawingSolved(r,s.id)).map(s=>s.name).join('、')||'无人'}。`);
  const scores=drawingScores(g);return `${g.seats.map(s=>s.name).join('、')}一起玩你画我猜。${rounds.join('')}${drawingComplete(g)?'本局结束，得分：'+g.seats.map(s=>`${s.name}${scores[s.id]}分`).join('、'):'当前题目尚未公布。'}`;
}
