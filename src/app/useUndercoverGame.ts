import {effectiveWorldbooks} from '../domain/sessionSettings';
import {terminalRequest} from './terminalRequest';
import {computed,ref,watch,onScopeDispose,toRaw} from 'vue';
import type {ViewModel} from './useWorkspace';
import {HttpGateway} from '../gateway/http';
import {npcRequestProfiles,npcDescription} from '../domain/npcWorldbooks';
import {gameNpcActors} from '../domain/gameNpcs';
import {taskApi} from '../domain/apis';
import {MODEL_REQUEST_TIMEOUT_MS} from '../domain/requestTimeout';
import {emptyTerminal} from '../domain/personalTerminal';
import {terminalAnchorActive,recordTerminalChat,syncTerminalMemoryNotes,isTerminalMemoryNote} from '../domain/terminalLedger';
import {visibleStoryGameInvites} from '../domain/storyGameInvites';
import {actUndercover,replayUndercover,currentUndercoverRound,undercoverPending,undercoverTargets,undercoverWord,undercoverPublicView,undercoverMemory,type UndercoverEvent} from '../domain/undercover';
import {cleanUndercoverResult,validateUndercoverRequest,type UndercoverRequest} from '../domain/undercoverProtocol';
import {wolfSpokenText} from '../domain/werewolfPresentation';
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
export function useUndercoverGame(w:ViewModel){
 const gameId=ref(''),active=ref(true),working=ref(false),error=ref(''),progress=ref(''),draft=ref(''),voteTarget=ref('');
 const games=computed(()=>(w.active?.terminal?.undercoverGames||[]).filter(g=>!!w.active&&terminalAnchorActive(w.active,g.anchor)&&(!g.invitationId||visibleStoryGameInvites(w.active).some(i=>i.id===g.invitationId))));
 const game=computed(()=>games.value.find(g=>g.id===gameId.value)),state=computed(()=>game.value?replayUndercover(game.value):undefined);
 const round=computed(()=>state.value?currentUndercoverRound(state.value):undefined),pending=computed(()=>state.value?undercoverPending(state.value):undefined);
 const targets=computed(()=>state.value?undercoverTargets(state.value,'player'):[]),view=computed(()=>game.value?undercoverPublicView(game.value):undefined);
 const word=computed(()=>game.value?undercoverWord(game.value,'player'):''),complete=computed(()=>state.value?.phase==='complete');
 const actors=computed(()=>[...(w.state?.characters||w.active?.initial.characters||[]),...gameNpcActors(w.active?.terminal?.gameNpcs),...(w.active?.terminal?.contacts||[]).filter(c=>!w.state?.characters.some(a=>a.id===c.id))]);
 const profile=computed(()=>taskApi(w.preferences,'terminal')),signature=()=>JSON.stringify([profile.value,w.credentials[profile.value?.id||'']]);
 const blocked=computed(()=>working.value||w.busy||w.terminalBusy||w.backupWorking||w.restoreInterrupted||!active.value);
 let controller:AbortController|undefined;
 const cancel=()=>controller?.abort();
 watch(()=>[w.active?.id,w.terminalEpoch,signature(),gameId.value,active.value],cancel);
 watch(()=>[w.active?.id,gameId.value],()=>{draft.value='';voteTarget.value='';error.value='';});onScopeDispose(cancel);
 const name=(id:string)=>game.value?.seats.find(p=>p.id===id)?.name||'同伴';
 type Save=(action:UndercoverEvent)=>Promise<void>;
 async function run(fn:(save:Save,check:()=>void,signal:AbortSignal)=>Promise<void>){
  if(blocked.value||!w.active||!game.value)return false;
  const session=w.active,epoch=w.terminalEpoch,selected=gameId.value,sig=signature(),anchor=copy(game.value.anchor),c=new AbortController();controller=c;
  let baseline=JSON.stringify(session.terminal);
  const check=()=>{c.signal.throwIfAborted();if(!active.value||w.active!==session||w.terminalEpoch!==epoch||gameId.value!==selected||signature()!==sig||!terminalAnchorActive(session,anchor)||w.restoreInterrupted||JSON.stringify(session.terminal)!==baseline)throw Error('存档、房间或接口已改变，迟到的回应没有写入。');};
  const save:Save=async action=>{
   check();const old=game.value!,nextGame=actUndercover(old,action),before=session.terminal,next=copy(before||emptyTerminal()),priorNotes=copy(session.memories.filter(isTerminalMemoryNote));
   const index=next.undercoverGames!.findIndex(g=>g.id===selected);if(index<0)throw Error('对局已不存在。');next.undercoverGames![index]=nextGame;
   const remember=replayUndercover(nextGame).phase==='complete'&&replayUndercover(old).phase!=='complete';
   if(remember)recordTerminalChat(next,nextGame.anchor,{id:'undercover:'+nextGame.id,title:'谁是卧底',group:true},nextGame.seats.map(p=>p.id),undercoverMemory(nextGame),[],[...new Set([...nextGame.seats.map(p=>p.id),'player'])]);
   session.terminal=next;if(remember)syncTerminalMemoryNotes(session);
   try{await(w.saveTerminal?w.saveTerminal(session):w.save());if(String(w.storageStatus)==='failed')throw Error('本次操作未保存，请重试；原记录已保留。');}
   catch(e){if(toRaw(session.terminal)===next){session.terminal=before;if(remember)session.memories=[...session.memories.filter(m=>!isTerminalMemoryNote(m)),...priorNotes];}throw e;}
   baseline=JSON.stringify(next);check();if(remember)void w.indexTerminalNotes?.();
  };
  working.value=true;w.terminalBusy=true;error.value='';
  try{await fn(save,check,c.signal);return true;}
  catch(e){error.value=c.signal.aborted?'已暂停，已保存的发言和投票会保留，可继续本局。':e instanceof Error?e.message:'操作失败，原记录保留。';return false;}
  finally{working.value=false;w.terminalBusy=false;progress.value='';controller=undefined;}
 }
 async function ask(actor:string,check:()=>void,signal:AbortSignal){
  check();const p=profile.value,g=game.value!;if(!p)throw Error('请先设置终端API。');
  const task=state.value!.phase==='describe'||state.value!.phase==='defend'?'undercover-speak':'undercover-vote';
  const request:UndercoverRequest={version:1,task,actor,word:undercoverWord(g,actor),view:undercoverPublicView(g)};validateUndercoverRequest(request);
  const a=actors.value.find(a=>a.id===actor),own=npcRequestProfiles(effectiveWorldbooks(w.preferences.worldbooks||[],w.active||{worldbookIds:w.preferences.defaultWorldbookIds}),[actor])[0];
  const traits=[own?.persona.personality?'性格：'+own.persona.personality:'',own?.persona.identity,a?.identity,a?.relationship,own?npcDescription(own.persona):''].filter(v=>typeof v==='string').join('\n').slice(0,6000);
  const addressing=g.seats.map(s=>({id:s.id,identity:String(s.id==='player'?w.active!.persona.identity||'':actors.value.find(a=>a.id===s.id)?.identity||'').slice(0,1000)}));
  const result=await terminalRequest(new HttpGateway(),{task,sessionId:w.active!.id,actorIds:[actor],context:{undercover:request,traits,addressing}},p,w.credentials[p.id]||'',AbortSignal.any([signal,AbortSignal.timeout(MODEL_REQUEST_TIMEOUT_MS)]),{books:effectiveWorldbooks(w.preferences.worldbooks||[],w.active||{worldbookIds:w.preferences.defaultWorldbookIds}),narratorName:w.localService?.narratorName,session:w.active!},w.formatErrors);check();
  const clean=cleanUndercoverResult(request,result),spoken=wolfSpokenText(clean.text,g.seats);
  return task==='undercover-speak'?{type:'speak' as const,actor,text:spoken}:{type:'vote' as const,actor,target:clean.target!,text:spoken};
 }
 async function playNpcs(save:Save,check:()=>void,signal:AbortSignal){
  while(pending.value&&pending.value!=='player'){
   check();const actor=pending.value;progress.value=name(actor)+(['vote','revote'].includes(state.value!.phase)?'正在独立投票…':'正在描述…');
   const event=await ask(actor,check,signal);await save(event);
  }
 }
 const advance=()=>run(playNpcs);
 const speak=()=>run(async(save,check,signal)=>{await save({type:'speak',actor:'player',text:draft.value});draft.value='';await playNpcs(save,check,signal);});
 const vote=()=>run(async(save,check,signal)=>{await save({type:'vote',actor:'player',target:voteTarget.value,text:draft.value});voteTarget.value='';draft.value='';await playNpcs(save,check,signal);});
 const next=()=>run(async(save,check,signal)=>{await save({type:'next'});draft.value='';voteTarget.value='';await playNpcs(save,check,signal);});
 return {gameId,active,working,error,progress,draft,voteTarget,games,game,state,round,pending,targets,view,word,complete,blocked,name,cancel,advance,speak,vote,next};
}
