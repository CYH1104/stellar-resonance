import {visibleGameLobbies} from './gameLobby.ts';
import {visibleStoryGameInvites} from './storyGameInvites.ts';
import {replayWerewolf,wolfWinnerName,wolfIdentitySummary,wolfRecapSummary} from './werewolf.ts';
import type {Session} from './contracts';
import {stateAt} from './story.ts';
import {memoryReady} from './memories.ts';
import {orderedMemoryRecords,latestCommitmentEntries,commitmentLine} from './memoryCommitments.ts';
import {factAudienceCovers} from './knowledge.ts';
import {isTerminalMemoryNote,terminalVisibility,terminalRecall,formatTerminalSegment} from './terminalLedger.ts';
import {terminalStoryClock} from './storyScene.ts';
import {factLabel} from './knowledge.ts';
import type {PartyRound} from './partyGames';

/** Retain the start and, especially, the latest actions of long confirmed prose. */
export function terminalStoryExcerpt(text:string,limit:number){
 if(text.length<=limit)return text;
 const marker='\n…[中段省略]…\n';
 if(limit<=marker.length)return text.slice(-limit);
 const head=Math.floor((limit-marker.length)/3);
 return text.slice(0,head)+marker+text.slice(-(limit-marker.length-head));
}

/** Recent scoped facts are context, not search hits: short inputs must not erase them.
 * Raw narrator prose and thoughts are never inferred to be public from presence alone. */
export function terminalStoryFacts(s:Session,before=s.turns.length,audience?:string[]){
 const state=stateAt(s,before),names=new Map<string,Set<string>>();
 for(const a of [state.player,...state.characters,...s.terminal?.contacts||[]]){
  if(!a?.name||!a.id)continue;
  const key=a.name.trim(),ids=names.get(key)||new Set<string>();ids.add(a.id);names.set(key,ids);
 }
 const resolve=(name:string)=>{const ids=names.get(name.trim());return ids?.size===1?[...ids][0]:undefined;};
 const out:{text:string;knownBy:string[]}[]=[],seen=new Set<string>();let used=0;
 const add=(text:string,knownBy?:string[])=>{
  if(!knownBy?.length||!text.trim()||audience&&!factAudienceCovers(knownBy,audience))return;
  const bounded=terminalStoryExcerpt(text.trim(),800),key=JSON.stringify([bounded,[...knownBy].sort()]);
  if(seen.has(key)||out.length>=8||used+bounded.length>3000)return;
  seen.add(key);out.push({text:bounded,knownBy:[...knownBy]});used+=bounded.length;
 };
 const ordered=orderedMemoryRecords(s,before),entries=latestCommitmentEntries(ordered).reverse();
 // Current commitments get a reserved budget, independent of keyword matches.
 for(const {commitment:c} of [...entries.filter(e=>e.commitment.status==='open'),...entries.filter(e=>e.commitment.status!=='open')]){
  if(out.length>=4)break;
  const ids=c.participants.map(resolve),line=commitmentLine(c);
  if(ids.length&&ids.every((id):id is string=>!!id)&&used+line.length<=1400)add('当前'+line,ids);
 }
 const memories=ordered.slice().reverse();
 for(const m of memories){
  if(m.kind!=='event'||!memoryReady(m)||isTerminalMemoryNote(m)||!m.record)continue;
  for(const f of m.record.facts||[])add(f.text,f.knownBy);
  // Legacy structured memories still prove a character's own actions and commitments.
  // Unknown/ambiguous names never gain a wider audience.
  for(const c of m.record.charActions||[]){const id=resolve(c.name);if(id)for(const action of c.actions){if(action.length>=8&&m.record.facts?.some(f=>f.text.length>=2&&(f.text.includes(action)||action.includes(f.text))))continue;add(c.name+'的行动：'+action,[id]);}}
  if(out.length>=8||used>=3000)break;
 }
 return out;
}

/** Public result first, without replaying the game or exposing unrevealed hands. */
export function terminalGameResult(round:PartyRound,name:(id:string)=>string):string{
 if(round.kind==='landlord'&&round.result){const r=round.result;return (r.winner==='landlord'?'地主胜':r.winner==='farmers'?'农民胜':'无人叫分，本局不计分')+'；'+round.participants.map(id=>name(id)+' '+(r.deltas[id]>=0?'+':'')+r.deltas[id]+'分，现有'+(round.openingScores[id]+r.deltas[id])+'分').join('；');}
 if(round.kind==='mahjong'&&round.result){const r=round.result;return r.reason+'；'+round.participants.map(id=>name(id)+' '+(r.deltas[id]>=0?'+':'')+r.deltas[id]+'点，现有'+r.scores[id]+'点').join('；')+'；'+r.wins.map(win=>name(win.id)+(win.from?'荣和，'+name(win.from)+'放铳':'自摸')+'，'+win.fu+'符'+win.han+'番，'+win.points+'点').join('；');}
 if(round.phase==='complete'&&round.kind==='eleven')return round.outcome==='all-bust'?'全员爆牌，无胜负，全员各喝一杯':round.winner?'赢家：'+name(round.winner):'本局已完成';
 if(round.phase==='complete'&&round.kind==='liar')return round.challenge?round.challenge.duels.map(d=>name(d.winner)+'胜，'+name(d.loser)+'罚酒'+d.cups+'杯；实际'+d.actual+'个').join('；'):round.winner&&round.loser?name(round.winner)+'胜，'+name(round.loser)+'罚酒':'';
 if(round.phase==='complete'&&round.kind==='truth')return name(round.target)+(round.refused?'拒绝并罚酒一次':'已完成'+(round.choice==='truth'?'真心话':'大冒险'))+'；题目：'+(round.choice==='truth'?round.card.truth:round.card.dare)+'；回应：'+(round.text||'已记录');
 return '';
}
/** Recent games have their own small budget, independent of keyword/vector recall.
 * The anchor supplies the confirmed story clock, never the device's wall clock.
 * Existing archives need no schema migration or newly invented timestamps. */
export function terminalGameFacts(s:Session,before=s.turns.length,audience?:string[]){
 const visible=terminalVisibility(s,before),ranks=new Map(s.turns.map((t,i)=>[t.id,i]));
 const buckets=[...(s.terminal?.memories||[])].filter(b=>visible.anchor(b.anchor)).sort((a,b)=>(ranks.get(b.anchor.turnId)??-1)-(ranks.get(a.anchor.turnId)??-1));
 const inviteIds=new Set(visibleStoryGameInvites(s).map(i=>i.id));
 const hiddenRoomIds=new Set((s.terminal?.partyRooms||[]).filter(r=>r.invitationId&&!inviteIds.has(r.invitationId)).map(r=>r.id));
 const rounds=new Map((s.terminal?.partyRooms||[]).flatMap(room=>room.rounds.map(round=>[room.id+':'+round.number,{round,ended:!!room.endedAt,participants:room.members.filter(id=>id==='player'||room.invitations[id]==='accepted'),observed:!!room.hostId&&!room.members.includes('player')}] as const)));
 const kings=new Map((s.terminal?.rooms||[]).flatMap(room=>room.rounds.map(round=>[room.id+':'+round.number,round] as const)));
 const out:{text:string;knownBy:string[];rank:number;order:number}[]=[],seen=new Set<string>();
 let wolfOrder=0,partyOrder=0;
 // Prefer newer story anchors; interleave game families within one anchor because legacy rounds have no wall-clock timestamps.
 for(const game of [...(s.terminal?.werewolfGames||[])].reverse().sort((a,b)=>(ranks.get(b.anchor.turnId)??-1)-(ranks.get(a.anchor.turnId)??-1))){
  if(game.invitationId&&!inviteIds.has(game.invitationId))continue;
  const knownBy=[...new Set([...game.seats.map(p=>p.id),...(game.hostId?['player']:[])])];if(!visible.anchor(game.anchor)||audience&&!factAudienceCovers(knownBy,audience))continue;
  const state=replayWerewolf(game);
  out.push({rank:ranks.get(game.anchor.turnId)??-1,order:wolfOrder++,knownBy,text:game.storyDate+'（现实时间'+game.at+'）；参与者：'+game.seats.map(p=>p.name).join('、')+(game.hostId&&!game.seats.some(p=>p.id==='player')?'；玩家仅观战':'')+'；'+game.seats.length+'人狼人杀：'+(state.phase==='complete'?wolfWinnerName(state.winner)+'阵营获胜，整场游戏已结束。':state.phase==='setup'?'开场投票中，尚未发身份。':'进行到第'+state.day+'天。')+(state.phase==='complete'?wolfIdentitySummary(game,state)+'身份已经公开，可供参与者复盘；夜间私密行动细节不自动公开。'+wolfRecapSummary(game):'身份和夜间私密行动未公开。')});if(wolfOrder===3)break;
 }
 party:for(const b of buckets){
  const games=[...b.games].reverse().filter(game=>{
   if([...hiddenRoomIds].some(id=>game.id.startsWith(id+':'))||seen.has(game.id)||!visible.origin(game.origin)||!game.knownBy?.length||audience&&!factAudienceCovers(game.knownBy,audience))return false;
   const round=rounds.get(game.id)?.round||kings.get(game.id);return !round||!round.archived&&(!round.anchor||visible.anchor(round.anchor));
  });
  if(!games.length)continue;
  const index=b.anchor.turnId?(ranks.get(b.anchor.turnId)??-1)+1:0,state=stateAt(s,index);
  const names=new Map([state.player,...state.characters,...s.terminal?.contacts||[]].map(a=>[a.id,a.name]));names.set('player',s.persona.name);
  const name=(id:string)=>names.get(id)||id,turn=s.turns[index-1],prose=turn?.variants[turn.selected]?.text||s.opening,clock=terminalStoryClock(state,prose);
  const when='剧情时间（所在回合）：'+clock.label+' '+clock.time+(clock.location?'，'+clock.location:'');
  for(const game of games){
   seen.add(game.id);const saved=rounds.get(game.id);
   const king=kings.get(game.id);
   const result=saved?terminalGameResult(saved.round,name):king?[king.command,...king.replies.map(r=>name(r.id)+'：'+(r.refused?'拒绝，罚酒：'+r.penalty:r.text).slice(0,180))].join('；'):'';
   const entry=result?{...game,command:result,complete:(saved?.round||king)!.phase==='complete'}:game;
   const text=when+'；参与者：'+(saved?.participants||game.knownBy!).map(name).join('、')+(saved?.observed?'；玩家仅观战':'')+'；'+formatTerminalSegment(entry)+(game.endedAt||saved?.ended?'；整场游戏已结束':'');
   out.push({rank:ranks.get(b.anchor.turnId)??-1,order:partyOrder++,text:terminalStoryExcerpt(text,800),knownBy:[...game.knownBy!]});if(partyOrder===3)break party;
  }
 }
 return out.sort((a,b)=>b.rank-a.rank||a.order-b.order).slice(0,3).map(({text,knownBy})=>({text,knownBy}));
}
/** Invitation decisions are not proof of friendship or participation in a completed game. */
export function terminalRecruitmentFacts(s:Session,before=s.turns.length,audience?:string[]){
 if(!s.terminal?.gameInvitations?.length&&!s.terminal?.gameLobbies?.some(l=>l.requests.length))return [];
 const visible=terminalVisibility(s,before),state=stateAt(s,before),names=new Map([...state.characters,...(s.terminal?.contacts||[])].map(a=>[a.id,a.name]));
 const name=(id:string)=>names.get(id)||id,out:{text:string;knownBy:string[]}[]=[];
 const add=(text:string,knownBy:string[])=>{if(!audience||factAudienceCovers(knownBy,audience))out.push({text,knownBy});};
 for(const l of visibleGameLobbies(s).slice().reverse()){
  if(!visible.anchor(l.anchor))continue;
  for(const r of l.requests.slice().reverse()){
   const helper=r.helperId==='player'?'玩家':name(r.helperId);
   if(r.helperId!=='player')add('玩家在已有房间「'+l.name+'」拜托'+helper+'代邀'+(r.wantedId?name(r.wantedId):'他认识的朋友')+'；'+(r.host?(r.host.accepted?'愿意帮忙：':'婉拒：')+r.host.reply:'尚未答复')+'。这只是邀请，不代表已玩过游戏，也不确认推测的好友关系。',['player',r.helperId]);
   for(const g of r.guests)add(name(g.id)+(g.accepted?'接受':'拒绝')+'了'+helper+'加入「'+l.name+'」的邀请：'+g.reply+'。实际参赛与胜负以对局记录为准。',[...new Set(['player',r.helperId,g.id])]);
   if(out.length>=8)break;
  }
  if(out.length>=8)break;
 }
 for(const i of visibleStoryGameInvites(s).slice().reverse()){
  const r=i.recruitment;if(!r||!visible.anchor(i.anchor)||!visible.origin(i.origin))continue;
  const host=name(i.hostId),kind={undercover:'谁是卧底',drawing:'你画我猜',landlord:'斗地主',mahjong:'日麻',werewolf:'狼人杀',eleven:'十点半',liar:'大话骰',truth:'真心话大冒险'}[i.kind];
  add((r.source==='player'?'玩家请求'+host+'邀请他自己的好友玩'+kind+'：'+r.input:host+'提出组局玩'+kind)+'；'+(r.host?(r.host.accepted?'发起者同意协助':'发起者拒绝')+'：'+r.host.reply:'尚未得到发起者答复')+'。这只是邀约协商，不是已玩过游戏的结果，也不确认任何推测的好友关系。',['player',i.hostId]);
  for(const g of r.guests)add(name(g.id)+(g.accepted?'接受':'拒绝')+'了'+host+'的'+kind+'邀请：'+g.reply+'。只确认本次邀约答复，是否实际参赛及胜负以对局记录为准。',['player',i.hostId,g.id]);
  if(out.length>=8)break;
 }
 return out.slice(0,8);
}
/** Narration must retain recent game results even if a later chat creates another bucket. */
export function terminalNarrativeRecall(s:Session,before=s.turns.length){
 const games=terminalGameFacts(s,before),invites=terminalRecruitmentFacts(s,before).slice(0,3);
 return [...(invites.length?['近期组局协商（不是游戏结果）\n'+invites.map(i=>i.text+factLabel(i.knownBy)).join('\n')]:[]),...(games.length?['近期小游戏（已确认的公开经过；仅知情者知道各条内容）\n'+games.map(g=>g.text+factLabel(g.knownBy)).join('\n')]:[]),...terminalRecall(s,before)];
}
