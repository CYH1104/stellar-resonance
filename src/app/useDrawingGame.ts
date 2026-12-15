import {effectiveWorldbooks} from '../domain/sessionSettings';
import {terminalRequest} from './terminalRequest';
import {computed,ref,watch,onScopeDispose,toRaw} from 'vue';
import type {ViewModel} from './useWorkspace';
import {HttpGateway} from '../gateway/http';
import {npcRequestProfiles,npcDescription} from '../domain/npcWorldbooks';
import {taskApi} from '../domain/apis';
import {MODEL_REQUEST_TIMEOUT_MS} from '../domain/requestTimeout';
import {emptyTerminal} from '../domain/personalTerminal';
import {terminalAnchorActive,recordTerminalChat,syncTerminalMemoryNotes,isTerminalMemoryNote} from '../domain/terminalLedger';
import {visibleStoryGameInvites} from '../domain/storyGameInvites';
import {actDrawing,currentDrawingRound,drawingComplete,drawingScores,drawingPublicView,drawingMemory,pendingDrawingGuessers,type DrawingGame,type DrawingAction,type DrawingStroke} from '../domain/drawingGame';
import {cleanDrawingResult,validateDrawingRequest,type DrawingRequest} from '../domain/drawingProtocol';
import {drawingImage} from '../domain/drawingCanvas';
import {wolfSpokenText} from '../domain/werewolfPresentation';
const copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
export function useDrawingGame(w:ViewModel){
  const gameId=ref(''),active=ref(true),working=ref(false),error=ref(''),progress=ref(''),draft=ref('');
  const games=computed(()=>(w.active?.terminal?.drawingGames||[]).filter(g=>!!w.active&&terminalAnchorActive(w.active,g.anchor)&&(!g.invitationId||visibleStoryGameInvites(w.active).some(i=>i.id===g.invitationId))));
  const game=computed(()=>games.value.find(g=>g.id===gameId.value));
  const round=computed(()=>game.value?currentDrawingRound(game.value):undefined);
  const complete=computed(()=>!!game.value&&drawingComplete(game.value));
  const scores=computed(()=>game.value?drawingScores(game.value):{});
  const pending=computed(()=>game.value?pendingDrawingGuessers(game.value):[]);
  const actors=computed(()=>[...(w.state?.characters||w.active?.initial.characters||[]),...(w.active?.terminal?.contacts||[]).filter(c=>!w.state?.characters.some(a=>a.id===c.id))]);
  const profile=computed(()=>taskApi(w.preferences,'terminal'));
  const signature=()=>JSON.stringify([profile.value,w.credentials[profile.value?.id||'']]);
  const blocked=computed(()=>working.value||w.busy||w.terminalBusy||w.backupWorking||w.restoreInterrupted||!active.value);
  let controller:AbortController|undefined,localRun=false;
  const cancel=()=>controller?.abort();
  watch(()=>[w.active?.id,w.terminalEpoch,signature(),gameId.value],cancel);
  watch(active,()=>{if(!localRun)cancel();});
  watch(()=>w.active?.id,()=>{gameId.value='';draft.value='';error.value='';});onScopeDispose(cancel);
  const name=(id:string)=>game.value?.seats.find(s=>s.id===id)?.name||'同伴';
  type Save=(action:DrawingAction)=>Promise<void>;
  async function run(fn:(save:Save,check:()=>void,signal:AbortSignal)=>Promise<void>,local=false){
    if(working.value||w.busy||w.terminalBusy||w.backupWorking||w.restoreInterrupted||!local&&!active.value||!w.active||!game.value)return false;
    const session=w.active,epoch=w.terminalEpoch,selected=gameId.value,sig=signature(),anchor=copy(game.value.anchor);
    let baseline=JSON.stringify(session.terminal);const c=new AbortController();controller=c;localRun=local;
    const check=()=>{c.signal.throwIfAborted();if(!local&&!active.value||w.active!==session||w.terminalEpoch!==epoch||gameId.value!==selected||signature()!==sig||!terminalAnchorActive(session,anchor)||w.restoreInterrupted||JSON.stringify(session.terminal)!==baseline)throw Error('存档、房间或接口已改变，迟到的回应没有写入。');};
    const save:Save=async action=>{
      check();const old=game.value!,nextGame=actDrawing(old,action),before=session.terminal,priorNotes=copy(session.memories.filter(isTerminalMemoryNote));
      const next=copy(before||emptyTerminal()),index=next.drawingGames!.findIndex(g=>g.id===selected);if(index<0)throw Error('对局已不存在。');next.drawingGames![index]=nextGame;
      const remember=nextGame.rounds.filter(r=>r.complete).length!==old.rounds.filter(r=>r.complete).length;
      if(remember)recordTerminalChat(next,nextGame.anchor,{id:'drawing:'+nextGame.id,title:'你画我猜',group:true},nextGame.seats.map(p=>p.id),drawingMemory(nextGame),[],[...new Set([...nextGame.seats.map(p=>p.id),'player'])]);
      session.terminal=next;if(remember)syncTerminalMemoryNotes(session);
      try{await(w.saveTerminal?w.saveTerminal(session):w.save());if(String(w.storageStatus)==='failed')throw Error('本次操作未保存，原画作保留。');}
      catch(e){if(toRaw(session.terminal)===next){session.terminal=before;if(remember)session.memories=[...session.memories.filter(m=>!isTerminalMemoryNote(m)),...priorNotes];}throw e;}
      baseline=JSON.stringify(next);check();if(remember)void w.indexTerminalNotes?.();
    };
    working.value=true;w.terminalBusy=true;error.value='';
    try{await fn(save,check,c.signal);return true;}
    catch(e){error.value=c.signal.aborted?'已暂停，已保存的画作和猜测会保留。':e instanceof Error?e.message:'操作失败，原记录保留。';return false;}
    finally{working.value=false;w.terminalBusy=false;progress.value='';controller=undefined;localRun=false;}
  }
  async function ask(task:DrawingRequest['task'],actor:string,check:()=>void,signal:AbortSignal){
    check();const p=profile.value,g=game.value!,r=round.value!;if(!p)throw Error('请先设置终端API；猜画需要支持图片输入的模型。');
    const request:DrawingRequest={version:1,task,actor,view:drawingPublicView(g),...(task==='drawing-paint'?{word:r.word.answer}:{image:drawingImage(r.strokes)})};validateDrawingRequest(request);
    const a=actors.value.find(a=>a.id===actor),own=npcRequestProfiles(effectiveWorldbooks(w.preferences.worldbooks||[],w.active||{worldbookIds:w.preferences.defaultWorldbookIds}),[actor])[0];
    const traits=[own?.persona.personality?'性格：'+own.persona.personality:'',own?.persona.identity,a?.identity,a?.relationship,own?npcDescription(own.persona):''].filter(v=>typeof v==='string').join('\n').slice(0,6000);
    const addressing=g.seats.map(s=>({id:s.id,identity:String(s.id==='player'?w.active!.persona.identity||'':actors.value.find(a=>a.id===s.id)?.identity||'').slice(0,1000)}));
    try{const result=await terminalRequest(new HttpGateway(),{task,sessionId:w.active!.id,actorIds:[actor],context:{drawing:request,traits,addressing}},p,w.credentials[p.id]||'',AbortSignal.any([signal,AbortSignal.timeout(MODEL_REQUEST_TIMEOUT_MS)]),{books:effectiveWorldbooks(w.preferences.worldbooks||[],w.active||{worldbookIds:w.preferences.defaultWorldbookIds}),narratorName:w.localService?.narratorName,session:w.active!},w.formatErrors);check();return cleanDrawingResult(task,result);}
    catch(e){if(task==='drawing-guess'&&!signal.aborted)throw Error('识图猜题未完成，请确认终端API支持图片输入。当前画作和已提交猜测已保留。'+(e instanceof Error?e.message:''));throw e;}
  }
  async function npcGuesses(save:Save,check:()=>void,signal:AbortSignal){
    while(pending.value.length){
      const seat=pending.value[0];if(seat.id==='player')break;
      check();if(round.value?.complete)break;progress.value=name(seat.id)+'正在看画猜题…';
      const result=await ask('drawing-guess',seat.id,check,signal);if(!('guess'in result))throw Error('猜题格式不正确。');
      await save({type:'guess',actor:seat.id,guess:result.guess,text:wolfSpokenText(result.text,game.value!.seats)});
    }
  }
  const advance=()=>run(async(save,check,signal)=>{
    const r=round.value!;if(r.complete)throw Error('请进入下一轮。');
    if(pending.value.length){await npcGuesses(save,check,signal);return;}
    if(r.drawer!=='player'&&!r.plan){progress.value=name(r.drawer)+'正在构思画法…';const result=await ask('drawing-paint',r.drawer,check,signal);if(!('strokes'in result))throw Error('画作格式不正确。');await save({type:'plan',strokes:result.strokes});}
    progress.value=round.value!.drawer==='player'?'正在展示你的画…':name(round.value!.drawer)+'正在画画…';await save({type:'wave'});
    if(round.value!.drawer!=='player')await new Promise<void>((resolve,reject)=>{const done=()=>{signal.removeEventListener('abort',stop);resolve();},timer=setTimeout(done,1900),stop=()=>{clearTimeout(timer);reject(signal.reason);};signal.addEventListener('abort',stop,{once:true});if(signal.aborted)stop();});
    check();await npcGuesses(save,check,signal);
  });
  const paint=(strokes:DrawingStroke[])=>run(async save=>{await save({type:'paint',strokes});},true);
  const guess=()=>run(async(save,check,signal)=>{const text=draft.value.trim();if(!text)return;await save({type:'guess',actor:'player',guess:text,text:'我猜是'+text});draft.value='';await npcGuesses(save,check,signal);});
  const finish=()=>run(async save=>{await save({type:'finish'});});
  const next=()=>run(async save=>{await save({type:'next'});draft.value='';});
  return {gameId,active,working,error,progress,draft,games,game,round,complete,scores,pending,blocked,name,cancel,advance,paint,guess,finish,next};
}
