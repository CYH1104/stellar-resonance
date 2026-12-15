import type {Session} from './contracts';
import {lobbyMembers,visibleGameLobbies} from './gameLobby';
import {replayUndercover} from './undercover';
import {drawingComplete} from './drawingGame';
import {replayWerewolf} from './werewolf';
import {storyGameNames,visibleStoryGameInvites,type StoryGameKind} from './storyGameInvites';
import {terminalAnchorActive} from './terminalLedger';

export interface ActiveGameRoom {
 key:string; id:string; source:'king'|'party'|'werewolf'|'drawing'|'undercover'|'lobby';
 kind:'king'|StoryGameKind; name:string; detail:string;
}
/** Read-only projection of existing rooms. Visibility matches each game's own entry page. */
export function activeGameRooms(s:Session|undefined):ActiveGameRoom[]{
 if(!s?.terminal)return [];
 const t=s.terminal,rows:ActiveGameRoom[]=[],invites=new Set(visibleStoryGameInvites(s).map(i=>i.id));
 const visible=(r:{invitationId?:string})=>!r.invitationId||invites.has(r.invitationId);
 const parties=(t.partyRooms||[]).filter(r=>!r.endedAt&&visible(r));
 const lobbies=visibleGameLobbies(s);
 const waiting=lobbies.filter(l=>!l.targetId&&(!l.partyRoomId||parties.some(r=>r.id===l.partyRoomId&&r.kind===l.kind&&!r.rounds.length)));
 const waitingParties=new Set(waiting.map(l=>l.partyRoomId).filter(Boolean));
 const add=(source:ActiveGameRoom['source'],kind:ActiveGameRoom['kind'],id:string,name:string,detail:string)=>rows.push({key:source+':'+id,source,kind,id,name,detail});
 for(const r of t.rooms.filter(r=>!r.endedAt)){
  const count=r.rounds.filter(round=>!round.archived&&(!round.anchor||terminalAnchorActive(s,round.anchor))).length;
  add('king','king',r.id,r.name,'国王游戏 · '+count+'轮记录 · '+r.members.length+'位成员');
 }
 for(const r of parties)if(!waitingParties.has(r.id)){
  const count=r.rounds.filter(round=>!round.archived&&(!round.anchor||terminalAnchorActive(s,round.anchor))).length;
  add('party',r.kind,r.id,r.name,storyGameNames[r.kind]+' · '+count+'轮记录 · '+r.members.length+'位成员');
 }
 for(const g of t.werewolfGames||[])if(terminalAnchorActive(s,g.anchor)&&visible(g)){
  const state=replayWerewolf(g);if(state.phase==='complete')continue;
  const name=lobbies.find(l=>l.kind==='werewolf'&&l.targetId===g.id)?.name||'狼人杀 · '+new Date(g.at).toLocaleString('zh-CN');
  add('werewolf','werewolf',g.id,name,'狼人杀 · '+g.seats.length+'人局 · '+(state.phase==='setup'?'开场选板子':'第'+state.day+'天'));
 }
 for(const g of t.drawingGames||[])if(terminalAnchorActive(s,g.anchor)&&visible(g)&&!drawingComplete(g)){
  add('drawing','drawing',g.id,g.name,'你画我猜 · 第'+g.rounds.length+'轮 · '+g.seats.length+'位成员');
 }
 for(const g of t.undercoverGames||[])if(terminalAnchorActive(s,g.anchor)&&visible(g)){const state=replayUndercover(g);if(state.phase!=='complete')add('undercover','undercover',g.id,g.name,'谁是卧底 · 第'+state.rounds.length+'轮 · '+state.alive.length+'人在场');}
 for(const l of waiting)add('lobby',l.kind,l.id,l.name,storyGameNames[l.kind]+' · 等候入座 · '+lobbyMembers(l).length+'位已入座');
 return rows;
}
