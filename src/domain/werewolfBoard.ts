import {formatTableBallots} from './werewolfTable.ts';
import type {WolfRole,WerewolfGame,WolfSeat} from './werewolf.ts';
export type BoardStage='wolf'|'god'|'support';
interface LegacyBoard {version:1;ballots:{stage:BoardStage;actor:string;role:WolfRole}[]}
export type WolfBoard = LegacyBoard | {version:2; selections:WolfRole[]; legacy?:LegacyBoard};
export interface BoardView {stage:BoardStage|null;choices:WolfRole[];pending:string[];selected:Partial<Record<BoardStage,WolfRole>>;log:string[]}
export const functionalWolves:WolfRole[]=['whiteWolfKing','blackWolfKing','wolfBeauty','hiddenWolf'];
export const advancedGods:WolfRole[]=['knight','dreamer','gravedigger','magician','cupid'];
export const supportGods:WolfRole[]=['idiot','guard'];
export const extraRoleNames={wolfBeauty:'狼美人',hiddenWolf:'隐狼',knight:'骑士',dreamer:'摄梦人',gravedigger:'守墓人',magician:'魔术师',cupid:'丘比特'};
const names:Record<string,string>={whiteWolfKing:'白狼王',blackWolfKing:'黑狼王',idiot:'白痴',guard:'守卫',...extraRoleNames};
function fail():never{throw Error('开场选板子记录不合法，原存档保留。');}
export function boardStages(n:number):BoardStage[]{return n===16?['wolf','support']:n>=14?['wolf','god','support']:['wolf','god'];}
export function boardChoices(stage:BoardStage){return stage==='wolf'?functionalWolves:stage==='god'?advancedGods:supportGods;}
/** Tie draw is stable across replay/reload, seeded by the random game ID. */
function draw(seed:string,roles:WolfRole[]){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return roles[h%roles.length];}
type BoardGame=Pick<WerewolfGame,'id'|'seats'|'board'>;
function legacyBoardView(g:BoardGame,b:LegacyBoard):BoardView{
 if(!b||b.version!==1||Object.keys(b).some(k=>!['version','ballots'].includes(k))||!Array.isArray(b.ballots)||b.ballots.length>g.seats.length*3)fail();
 const ids=g.seats.map(p=>p.id),selected:BoardView['selected']=g.seats.length===16?{god:'cupid'}:{},log:string[]=[];let cursor=0;
 for(const stage of boardStages(g.seats.length)){
  const choices=boardChoices(stage),votes:typeof b.ballots=[];
  while(cursor<b.ballots.length&&b.ballots[cursor]?.stage===stage){const v=b.ballots[cursor++];if(!v||Object.keys(v).length!==3||Object.keys(v).some(k=>!['stage','actor','role'].includes(k))||!ids.includes(v.actor)||!choices.includes(v.role)||votes.some(p=>p.actor===v.actor))fail();votes.push(v);}
  const pending=ids.filter(id=>!votes.some(v=>v.actor===id));if(pending.length){if(cursor!==b.ballots.length)fail();return {stage,choices:[...choices],pending,selected,log};}
  const scores=choices.map(role=>({role,n:votes.filter(v=>v.role===role).length})),max=Math.max(...scores.map(s=>s.n)),tied=scores.filter(s=>s.n===max).map(s=>s.role);selected[stage]=draw(g.id+':'+stage,tied);
  log.push((stage==='wolf'?'功能狼':stage==='god'?'特别神职':'补充神职')+'投票：\n'+formatTableBallots(g.seats,votes.map(v=>[v.actor,v.role]),{choiceName:role=>names[role]})+'\n'+(tied.length>1?'最高票并列，抽签选出':'选出')+names[selected[stage]!]+'。');
 }
 if(cursor!==b.ballots.length)fail();if(g.seats.length===16)log.push('16人局固定加入丘比特，占用唯一特别神职位。');return {stage:null,choices:[],pending:[],selected,log};
}
export function boardView(g:BoardGame):BoardView{
 const board=g.board;
 if(board?.version===1)return legacyBoardView(g,board);
 if(!board||board.version!==2||Object.keys(board).some(k=>!['version','selections','legacy'].includes(k))||!Array.isArray(board.selections))fail();
 // Keep the original ballots when resuming a game that was saved during setup.
 const previous=legacyBoardView(g,board.legacy===undefined?{version:1,ballots:[]}:board.legacy);
 if(!previous.stage)fail();
 const stages=boardStages(g.seats.length);
 const remaining=stages.slice(stages.indexOf(previous.stage));
 if(board.selections.length>remaining.length)fail();
 const {selected,log}=previous;
 const labels={wolf:'功能狼',god:'特别神职',support:'补充神职'};
 for(const [index,role] of board.selections.entries()){
  const stage=remaining[index];
  if(!boardChoices(stage).includes(role))fail();
  selected[stage]=role;
  log.push(labels[stage]+'选定为'+names[role]+'。');
 }
 const stage=remaining[board.selections.length]??null;
 if(!stage&&g.seats.length===16)log.push('16人局固定加入丘比特，占用唯一特别神职位。');
 return {stage,choices:stage?[...boardChoices(stage)]:[],pending:[],selected,log};
}
export function selectBoardRole(g:WerewolfGame,role:WolfRole):WerewolfGame{
 const view=boardView(g);
 if(!view.stage||!view.choices.includes(role)||g.roles.length||g.actions.length)fail();
 const next:WerewolfGame=JSON.parse(JSON.stringify(g));
 if(next.board?.version===1)next.board={version:2,selections:[],legacy:next.board};
 if(next.board?.version!==2)fail();
 next.board.selections.push(role);
 const result=boardView(next);
 if(!result.stage)next.roles=shuffle(boardDeck(next.seats.length,result.selected));
 return next;
}
export function boardDeck(n:number,selected:BoardView['selected']):WolfRole[]{
 if(!Number.isInteger(n)||n<12||n>16||!functionalWolves.includes(selected.wolf!)||!advancedGods.includes(selected.god!)||n===16&&selected.god!=='cupid'||n>=14&&!supportGods.includes(selected.support!)||n<14&&selected.support!==undefined)fail();
 const wolves=n>=15?5:4,gods:WolfRole[]=['seer','witch','hunter',selected.god!,...(n>=14?[selected.support!]:[])];return [...Array<WolfRole>(wolves-1).fill('wolf'),selected.wolf!,...Array<WolfRole>(n-wolves-gods.length).fill('villager'),...gods];
}
export function shuffle<T>(input:T[]):T[]{const a=[...input];for(let i=a.length-1;i>0;i--){const range=i+1,limit=0x100000000-0x100000000%range;let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0];}while(n>=limit);const j=n%range;[a[i],a[j]]=[a[j],a[i]];}return a;}
export function castBoardVote(g:WerewolfGame,actor:string,role:WolfRole){const next:WerewolfGame=JSON.parse(JSON.stringify(g)),v=boardView(next);if(next.board?.version!==1||!v.stage||!v.pending.includes(actor)||!v.choices.includes(role)||g.roles.length||g.actions.length)fail();next.board!.ballots.push({stage:v.stage,actor,role});const complete=boardView(next);if(!complete.stage)next.roles=shuffle(boardDeck(next.seats.length,complete.selected));return next;}
