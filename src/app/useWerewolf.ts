import {effectiveWorldbooks} from '../domain/sessionSettings';
import {terminalRequest} from './terminalRequest';
import {gameNpcActors} from '../domain/gameNpcs';
import {wolfAddressing} from '../domain/werewolfPresentation';
import {visibleStoryGameInvites} from '../domain/storyGameInvites';
import {computed,ref,watch,onScopeDispose,toRaw} from 'vue';
import type {ViewModel} from './useWorkspace';
import {HttpGateway} from '../gateway/http';
import {terminalStoryClock} from '../domain/storyScene';
import {taskApi} from '../domain/apis';
import {MODEL_REQUEST_TIMEOUT_MS} from '../domain/requestTimeout';
import {emptyTerminal} from '../domain/personalTerminal';
import {terminalAnchor,terminalAnchorActive,recordTerminalChat,syncTerminalMemoryNotes,isTerminalMemoryNote} from '../domain/terminalLedger';
import {canKnife,nightPrelude,specialNightPending,wolfWinnerName,type WolfRole,createWerewolf,replayWerewolf,wolfView,wolfSpectatorView,wolfRequest,wolfActionFromResult,actWerewolf,wolfRole,wolfNightReady,isWolf,wolfIdentitySummary,addWolfRecap,wolfRecapFromResult,type WerewolfGame,type WolfAction,type WolfTask} from '../domain/werewolf';

const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
// Personal annotations do not invalidate an in-flight game decision.
function gameplaySnapshot(game:WerewolfGame|undefined){
 if(!game)return undefined;
 const {privateMarks,...play}=game;return JSON.stringify(play);
}
export function useWerewolf(w:ViewModel){
 const recapSpeaker=ref(''),recapDraft=ref('');
 const gameId=ref(''),picked=ref<string[]>([]),draft=ref(''),target=ref(''),secondTarget=ref(''),error=ref(''),working=ref(false),active=ref(true);
 const terminal=computed(()=>w.active?.terminal||emptyTerminal());
 const actors=computed(()=>[...(w.state?.characters||w.active?.initial.characters||[]),...gameNpcActors(terminal.value.gameNpcs),...(terminal.value.contacts||[]).filter(c=>!w.state?.characters.some(a=>a.id===c.id))]);
 const name=(id:string)=>id==='player'?w.active?.persona.name||'我':actors.value.find(a=>a.id===id)?.name||id;
 const friends=computed(()=>terminal.value.friends.filter(f=>f.status==='accepted'&&(!f.anchor||!!w.active&&terminalAnchorActive(w.active,f.anchor))).map(f=>({id:f.id,name:name(f.id)})));
 const games=computed(()=>(terminal.value.werewolfGames||[]).filter(g=>!!w.active&&terminalAnchorActive(w.active,g.anchor)&&(!g.invitationId||visibleStoryGameInvites(w.active).some(i=>i.id===g.invitationId))));
 const game=computed(()=>games.value.find(g=>g.id===gameId.value));
 const state=computed(()=>game.value?replayWerewolf(game.value):undefined);
 const spectating=computed(()=>!!game.value&&!game.value.seats.some(p=>p.id==='player'));
 const view=computed(()=>game.value?(spectating.value?wolfSpectatorView(game.value):wolfView(game.value,'player')):undefined);
 const runningForSheriff=computed(()=>{
  const s=state.value;
  return s&&!s.electionDone?Object.keys(s.nominations).filter(id=>s.nominations[id]):[];
 });
 let draftRevision=0;
 watch(draft,()=>{draftRevision++;},{flush:'sync'});
 // Keep disk writes ordered while the NPC request itself can still run in parallel.
 let writes=Promise.resolve();
 function serializeWrite(job:()=>Promise<void>){
  const result=writes.then(job);writes=result.catch(()=>{});return result;
 }
 const markWrites=ref(0);
 const canMark=computed(()=>active.value&&!w.backupWorking&&!w.restoreInterrupted&&!w.busy&&(!w.terminalBusy||working.value||markWrites.value>0));
 const marks=computed(()=>game.value?.privateMarks);
 async function setMark(playerId:string,role:WolfRole|null){
  const session=w.active,room=game.value,epoch=w.terminalEpoch;
  if(!canMark.value||!session||!room||!room.seats.some(p=>p.id===playerId))return;
  markWrites.value++;w.terminalBusy=true;
  if(error.value.startsWith('标记未保存'))error.value='';
  try{await serializeWrite(async()=>{
   if(w.active!==session||w.terminalEpoch!==epoch||w.restoreInterrupted||!terminalAnchorActive(session,room.anchor))throw Error('存档已切换。');
   const games=session.terminal?.werewolfGames;
   const current=games?.find(g=>g.id===room.id);
   if(!current)return;
   const previous=current.privateMarks,updated={...previous};
   if(role)updated[playerId]=role;else delete updated[playerId];
   if(Object.keys(updated).length)current.privateMarks=updated;else delete current.privateMarks;
   try{
    await (w.saveTerminal?w.saveTerminal(session):w.save());
    if(String(w.storageStatus)==='failed')throw Error('存档写入失败');
   }catch(e){
    if(previous)current.privateMarks=previous;else delete current.privateMarks;
    throw e;
   }
  });}catch(e){if(w.active===session&&gameId.value===room.id)error.value='标记未保存，可重新选择。'+(e instanceof Error?e.message:'');}
  finally{markWrites.value--;if(!markWrites.value&&!working.value)w.terminalBusy=false;}
 }
 const recapLines=computed(()=>game.value?.recap?.lines||[]);
 const recapPending=computed(()=>state.value?.phase==='complete'?game.value!.seats.filter(p=>p.id!=='player'&&!recapLines.value.some(l=>l.speaker===p.id)):[]);
 const canRecapPlayer=computed(()=>state.value?.phase==='complete'&&!spectating.value&&!recapLines.value.some(l=>l.speaker==='player'));
 const profile=computed(()=>taskApi(w.preferences,'terminal'));
 const signature=()=>JSON.stringify([profile.value,w.credentials[profile.value?.id||'']]);
 let abort:AbortController|undefined;
 function cancel(){abort?.abort();}
 watch(()=>[w.active?.id,w.terminalEpoch,signature(),active.value],cancel);
 watch(()=>w.active?.id,()=>{gameId.value='';picked.value=[];draft.value='';recapDraft.value='';error.value='';});
 onScopeDispose(cancel);
 const humanAction=computed(()=>{
  const s=state.value,g=game.value;if(!s||!g)return '';
  if(s.phase==='setup')return 'board';
  if(spectating.value)return '';
  if(['speech','lastwords','campaign'].includes(s.phase)&&s.order[s.index]==='player')return 'speak';
  if(s.phase==='shot'&&s.shots[0]==='player')return 'shoot';
  if(view.value?.office?.pending&&['nominate','election','badge','direction'].includes(s.phase))return s.phase as 'nominate'|'election'|'badge'|'direction';
  if(!s.alive.includes('player'))return '';
  if(s.phase==='vote'&&s.order.includes('player')&&!Object.hasOwn(s.votes,'player'))return 'vote';
  if(s.phase!=='night')return '';
  const prelude=nightPrelude(g,s);if(prelude)return prelude==='player'?specialNightPending(g,s,'player')||'':'';
  const special=specialNightPending(g,s,'player');if(special)return special;
  if(canKnife(g,'player')&&!s.night.target&&!s.alive.some(id=>id!=='player'&&canKnife(g,id)&&!s.night.opinions?.some(o=>o.id===id)))return 'knife';
  if(wolfRole(g,'player')==='guard'&&s.night.guarded===undefined)return 'guard';
  if(wolfRole(g,'player')==='seer'&&!s.night.inspected)return 'inspect';
  if(wolfRole(g,'player')==='witch'&&(s.antidote||s.poison)&&(s.night.target||g.version===4&&!s.alive.some(id=>canKnife(g,id)))&&!s.night.medicine)return 'medicine';
  return '';
 });
 const canExplode=computed(()=>!spectating.value&&(view.value?.gameVersion||0)>=3&&view.value?.selfRole==='whiteWolfKing'&&view.value.players.some(p=>p.id==='player'&&p.alive)&&['speech','campaign'].includes(view.value.phase));
 const canDuel=computed(()=>!spectating.value&&!!view.value?.special?.duelAvailable);
 const boardChoices=computed(()=>view.value?.board?.choices||[]);
 const targets=computed(()=>{
  const v=view.value;if(!v)return [];
  return v.players.filter(p=>p.alive&&(humanAction.value==='election'?v.office?.candidates.includes(p.id):humanAction.value==='badge'?p.id!==v.office?.revealedIdiot:true)&&(humanAction.value==='vote'?v.voteTargets.includes(p.id):humanAction.value==='inspect'?p.id!=='player':humanAction.value==='guard'?p.id!==v.guardLastTarget:humanAction.value==='charm'?p.id!=='player'&&p.id!==v.special?.charmLast:true));
 });
 const blocked=computed(()=>working.value||w.busy||w.terminalBusy||w.backupWorking||w.restoreInterrupted||!active.value);
 function toggle(id:string){if(blocked.value)return;picked.value=picked.value.includes(id)?picked.value.filter(w=>w!==id):[...picked.value,id];}
 async function run(fn:(check:()=>void,signal:AbortSignal)=>Promise<void>){
  if(blocked.value||!w.active)return;
  const session=w.active,epoch=w.terminalEpoch,sig=signature(),anchor=terminalAnchor(session);abort=new AbortController();const signal=abort.signal;
  const check=()=>{signal.throwIfAborted();if(!active.value||w.active!==session||w.active.id!==session.id||w.terminalEpoch!==epoch||signature()!==sig||!terminalAnchorActive(session,anchor)||w.restoreInterrupted)throw Error('存档、剧情分支或终端API已改变，本次操作停止。');};
  working.value=true;w.terminalBusy=true;error.value='';
  try{await fn(check,signal);}catch(e){error.value=signal.aborted?'已暂停。已保存的行动和复盘会保留，回来后可继续。':e instanceof Error?e.message:'操作失败，原记录保留。';}finally{working.value=false;if(!markWrites.value)w.terminalBusy=false;abort=undefined;}
 }
 function save(nextGame:WerewolfGame,beforeGame:string|undefined,check:()=>void){return serializeWrite(async()=>{
  check();const session=w.active!,before=session.terminal,priorNotes=copy(session.memories.filter(isTerminalMemoryNote));
  const existing=before?.werewolfGames?.find(g=>g.id===nextGame.id);
  if(gameplaySnapshot(existing)!==beforeGame)throw Error('这一局已发生变化，请重新打开后继续。');
  if(existing?.privateMarks)nextGame.privateMarks={...existing.privateMarks};else delete nextGame.privateMarks;
  const next=copy(before||emptyTerminal()),list=next.werewolfGames||=[];const at=list.findIndex(g=>g.id===nextGame.id);
  if(at<0){if(list.length>=1000)throw Error('狼人杀记录已达1000局，请先备份整理。');list.push(nextGame);}else list[at]=nextGame;
  // Only public participation/result goes to shared recall. Secret roles remain in the game and per-request projections.
  const s=replayWerewolf(nextGame),summary=`${nextGame.storyDate}（现实时间${nextGame.at}），${nextGame.seats.map(p=>p.name).join('、')}一起玩${nextGame.seats.length}人狼人杀。${s.phase==='complete'?wolfWinnerName(s.winner)+'阵营获胜；本局已结束。'+wolfIdentitySummary(nextGame,s)+(nextGame.recap?.lines.length?'已进行本局复盘。':''):s.phase==='setup'?'开场选择身份板，尚未发身份。':'对局进行中，身份保密。'}`;
  recordTerminalChat(next,nextGame.anchor,{id:'werewolf:'+nextGame.id,title:'狼人杀',group:true},nextGame.seats.map(p=>p.id),summary+(nextGame.seats.some(p=>p.id==='player')?'':'玩家仅观战。'),[],[...new Set([...nextGame.seats.map(p=>p.id),'player'])]);
  session.terminal=next;syncTerminalMemoryNotes(session);
  try{await (w.saveTerminal?w.saveTerminal(session):w.save());if(String(w.storageStatus)==='failed')throw Error('存档写入失败，行动未提交，请检查存储后重试。');}
  catch(e){if(toRaw(session.terminal)===next){session.terminal=before;session.memories=[...session.memories.filter(m=>!isTerminalMemoryNote(m)),...priorNotes];}throw e;}
  check();void w.indexTerminalNotes?.();
 });}
 async function commit(actions:WolfAction[],check:()=>void){const g=game.value;if(!g)throw Error('当前对局已改变。');await save(actWerewolf(g,actions),gameplaySnapshot(g),check);target.value='';secondTarget.value='';}
 async function modelReply(g:WerewolfGame,task:WolfTask,actor:string,check:()=>void,signal:AbortSignal){
  check();const p=profile.value;if(!p)throw Error('请先设置终端API。');
  const r=wolfRequest(g,task,actor);
  const traits=r.actorIds.map(id=>{const a=actors.value.find(a=>a.id===id);return {id,personality:a?[a.identity,a.relationship,terminal.value.gameNpcs?.find(n=>n.id===id)?.personality].filter(v=>typeof v==='string').join('\n').slice(0,6000):''};});
  const answer=await terminalRequest(new HttpGateway(),{task,sessionId:w.active!.id,actorIds:r.actorIds,context:{werewolf:r,traits,addressing:wolfAddressing(g.seats,w.active!.persona,actors.value,w.state?.player)}},p,w.credentials[p.id]||'',AbortSignal.any([signal,AbortSignal.timeout(MODEL_REQUEST_TIMEOUT_MS)]),{books:effectiveWorldbooks(w.preferences.worldbooks||[],w.active||{worldbookIds:w.preferences.defaultWorldbookIds}),narratorName:w.localService?.narratorName,session:w.active!},w.formatErrors);check();return {r,answer};
 }
 async function request(g:WerewolfGame,task:WolfTask,actor:string,check:()=>void,signal:AbortSignal){const {r,answer}=await modelReply(g,task,actor,check,signal);return wolfActionFromResult(r,answer);}
 function recap(){return run(async(check,signal)=>{
  if(state.value?.phase!=='complete')throw Error('本局结束后才可以复盘。');
  if(!recapPending.value.length)return;
  const p=profile.value;if(!p)throw Error('请先设置终端API。');
  if(!w.connectionReady(p)&&!await w.connectProfile(p))throw Error('终端API连接失败。');check();
  try{while(recapPending.value.length){
   check();const g=copy(game.value!),before=gameplaySnapshot(game.value),actor=recapPending.value[0];recapSpeaker.value=actor.id;
   const {r,answer}=await modelReply(g,'werewolf-recap',actor.id,check,signal),line=wolfRecapFromResult(r,answer);check();
   if(game.value?.id!==g.id||gameplaySnapshot(game.value)!==before)throw Error('等待期间对局已改变，复盘没有写入。');
   await save(addWolfRecap(g,line.speaker,line.text),before,check);
  }}finally{recapSpeaker.value='';}
 });}
 function submitRecap(){return run(async check=>{
  if(!canRecapPlayer.value)throw Error('当前不能填写本人复盘。');
  if(!recapDraft.value.trim())throw Error('先写下你的想法或感受吧。');
  const g=game.value!;await save(addWolfRecap(g,'player',recapDraft.value),gameplaySnapshot(g),check);recapDraft.value='';
 });}
 async function batch(tasks:{task:WolfTask;actor:string}[],check:()=>void,signal:AbortSignal){
  if(!tasks.length)return;check();const p=profile.value;if(!p)throw Error('请先设置终端API。');
  if(!w.connectionReady(p)&&!await w.connectProfile(p))throw Error('终端API连接失败。');check();
  const snapshot=copy(game.value!),before=gameplaySnapshot(game.value);
  if(snapshot.version===4){
   // Keep one voting/night perspective, but serialize each successful durable write.
   let expected=before,queue=Promise.resolve();const results:PromiseSettledResult<void>[]=[];
   const respond=async(t:{task:WolfTask;actor:string})=>{
    const action=await request(snapshot,t.task,t.actor,check,signal);
    const saved=queue.then(async()=>{check();if(gameplaySnapshot(game.value)!==expected)throw Error('等待期间对局已改变，回复没有写入。');await commit([action],check);expected=gameplaySnapshot(game.value);});
    queue=saved.catch(()=>{});await saved;
   };
   for(let i=0;i<tasks.length;i+=4){check();results.push(...await Promise.allSettled(tasks.slice(i,i+4).map(respond)));}check();
   if(results.some(r=>r.status==='rejected'))throw Error('部分角色未能完成本次回应。成功的行动已保存，点击继续只重试未完成部分。请检查终端API连接或模型返回格式。');
   return;
  }
  // Bound model concurrency as the room grows; all actors still see the same pre-vote snapshot.
  const results:PromiseSettledResult<WolfAction>[]=[];
  for(let i=0;i<tasks.length;i+=4){check();results.push(...await Promise.allSettled(tasks.slice(i,i+4).map(t=>request(snapshot,t.task,t.actor,check,signal))));}check();
  if(gameplaySnapshot(game.value)!==before)throw Error('等待期间对局已改变，回复没有写入。');
  const actions=results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
  if(actions.length)await commit(actions,check);
  if(results.some(r=>r.status==='rejected'))throw Error('部分角色未能完成本次回应。成功的行动已保存，点击继续只重试未完成部分。请检查终端API连接或模型返回格式。');
 }
 async function advance(check:()=>void,signal:AbortSignal){
  const phase=state.value?.phase;if(!game.value||phase==='setup'||phase==='complete')return;
  if(phase==='night')while(nightPrelude(game.value!,state.value!)){
   const actor=nightPrelude(game.value!,state.value!)!;if(actor==='player')return;
   await batch([{task:'werewolf-special',actor}],check,signal);
  }
  if(phase==='night'){
   const g=game.value,s=state.value!,tasks:{task:WolfTask;actor:string}[]=[];
   const wolf=s.alive.find(w=>w!=='player'&&canKnife(g,w)),seer=s.alive.find(w=>w!=='player'&&wolfRole(g,w)==='seer');
   if(g.version===4){for(const actor of s.alive.filter(id=>id!=='player')){
    if(canKnife(g,actor)&&!s.night.opinions?.some(o=>o.id===actor))tasks.push({task:'werewolf-hunt',actor});
    if(specialNightPending(g,s,actor))tasks.push({task:'werewolf-special',actor});
   }}else if(wolf&&!s.night.opinions)tasks.push({task:'werewolf-council',actor:wolf});
   const guard=s.alive.find(w=>w!=='player'&&wolfRole(g,w)==='guard');
   if(guard&&s.night.guarded===undefined)tasks.push({task:'werewolf-guard',actor:guard});
   if(seer&&!s.night.inspected)tasks.push({task:'werewolf-inspect',actor:seer});
   await batch(tasks,check,signal);
   if(humanAction.value||!state.value?.night.target&&(g.version!==4||state.value!.alive.some(id=>canKnife(g,id))))return;
   const witch=state.value!.alive.find(w=>wolfRole(game.value!,w)==='witch');
   if(witch&&!state.value!.night.medicine){
    if(!state.value!.antidote&&!state.value!.poison)await commit([{type:'medicine',actor:witch,save:false,poison:null}],check);
    else if(witch!=='player')await batch([{task:'werewolf-medicine',actor:witch}],check,signal);
   }
   if(wolfNightReady(game.value!,state.value!))await commit([{type:'dawn'}],check);
   return;
  }
  if(['nominate','election'].includes(phase!)){
   const g=game.value,s=state.value!;
   await batch(s.order.filter(id=>id!=='player'&&(phase==='nominate'?!Object.hasOwn(s.nominations,id):!Object.hasOwn(s.votes,id))).map(actor=>({task:'werewolf-office' as const,actor})),check,signal);
   const now=state.value!;if(now.order.every(id=>phase==='nominate'?Object.hasOwn(now.nominations,id):Object.hasOwn(now.votes,id)))await commit([{type:'election-tally'}],check);
   return;
  }
  if(phase==='badge'||phase==='direction'){const actor=state.value!.sheriff;if(actor&&actor!=='player')await batch([{task:'werewolf-office',actor}],check,signal);return;}
  if(phase==='shot'){const actor=state.value!.shots[0];if(actor&&actor!=='player')await batch([{task:'werewolf-shoot',actor}],check,signal);return;}
  if(phase==='speech'||phase==='lastwords'||phase==='campaign'){
   if(phase==='speech'&&game.value.version===4){const knight=state.value!.alive.find(id=>id!=='player'&&wolfRole(game.value!,id)==='knight'&&!state.value!.special!.duelPassed.includes(id)&&!state.value!.special!.duelUsed.includes(id));if(knight){await batch([{task:'werewolf-duel',actor:knight}],check,signal);if(state.value?.phase!==phase)return;}}
   // Sequential requests: each speaker sees only already published messages.
   while(state.value?.phase===phase&&!humanAction.value){const actor=state.value.order[state.value.index];if(!actor)break;await batch([{task:'werewolf-speak',actor}],check,signal);}
   return;
  }
  if(phase==='vote'){
   const s=state.value!;
   await batch(s.order.filter(id=>id!=='player'&&!Object.hasOwn(s.votes,id)).map(actor=>({task:'werewolf-vote',actor})),check,signal);
   if(state.value?.order.every(id=>Object.hasOwn(state.value!.votes,id)))await commit([{type:'tally'}],check);
  }
 }
 const resume=()=>run(advance);
 function start(){return run(async(check,signal)=>{
  if(picked.value.length<5||picked.value.length>15||picked.value.some(id=>!friends.value.some(f=>f.id===id)))throw Error('请选择5～15位已添加的好友，加上你共6～16人。');
  const g=createWerewolf(['player',...picked.value].map(id=>({id,name:name(id)})),terminalAnchor(w.active!),[terminalStoryClock(w.state,w.active!.opening).label,terminalStoryClock(w.state,w.active!.opening).time].join(' '));
  await save(g,undefined,check);gameId.value=g.id;draft.value='';await advance(check,signal);
 });}
 function submit(kind:string){return run(async(check,signal)=>{if(spectating.value&&(humanAction.value!=='board'||kind!=='choose'))throw Error('观战位不能代替角色行动。');
  const submittedRevision=draftRevision;
  const mode=humanAction.value;if(!mode&&!['explode','duel'].includes(kind))throw Error('尚未轮到你行动。');let action:WolfAction;
  if(kind==='duel'){if(!canDuel.value)throw Error('当前不能决斗。');action={type:'duel',actor:'player',target:target.value};}
  else if(mode==='board')action={type:'board-select',role:target.value as WolfRole};
  else if(mode==='link'||mode==='magic')action={type:mode,actor:'player',targets:kind==='skip'?[]:[target.value,secondTarget.value]};
  else if(mode==='dream'||mode==='charm')action={type:mode,actor:'player',target:target.value};
  else if(kind==='explode'){
   const g=game.value!,s=state.value!;if(g.version<3||wolfRole(g,'player')!=='whiteWolfKing'||!['speech','campaign'].includes(s.phase)||!s.alive.includes('player'))throw Error('当前不能自爆。');action={type:'explode',actor:'player',target:target.value};
  }
  else if(mode==='nominate')action={type:'nominate',actor:'player',join:kind==='join'};
  else if(mode==='election'||mode==='badge')action={type:mode==='election'?'elect':'badge',actor:'player',target:kind==='abstain'||kind==='skip'?null:target.value};
  else if(mode==='direction')action={type:'direction',actor:'player',direction:kind==='left'?'left':'right'};
  else if(mode==='speak'){if(!draft.value.trim())throw Error('请先输入发言。');action={type:'speak',actor:'player',text:draft.value.trim()};}
  else if(mode==='knife')action={type:'knife',target:target.value};
  else if(mode==='inspect')action={type:'inspect',actor:'player',target:target.value};
  else if(mode==='guard'||mode==='shoot')action={type:mode,actor:'player',target:kind==='skip'?null:target.value};
  else if(mode==='vote')action={type:'vote',actor:'player',target:kind==='abstain'?null:target.value};
  else action={type:'medicine',actor:'player',save:kind==='save',poison:kind==='poison'?target.value:null};
  await commit([action],check);if(mode==='speak'&&draftRevision===submittedRevision)draft.value='';await advance(check,signal);
 });}
 function open(id:string){if(working.value)return;gameId.value=id;target.value='';secondTarget.value='';draft.value='';recapDraft.value='';error.value='';}
 function back(){cancel();if(gameId.value){gameId.value='';return true;}return false;}
 return {marks,canMark,setMark,runningForSheriff,canDuel,boardChoices,secondTarget,recap,submitRecap,recapSpeaker,recapDraft,recapLines,recapPending,canRecapPlayer,spectating,gameId,picked,draft,target,error,working,view,friends,games,humanAction,canExplode,targets,blocked,toggle,start,resume,submit,open,back,setActive:(v:boolean)=>{active.value=v;},cancel};
}
