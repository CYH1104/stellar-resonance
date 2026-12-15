import type {Session} from './contracts';
import {statesAt} from './story';
import {memoryReady,memorySignature} from './memories';
/** One synchronous replay; no new persisted cache or cache invalidation protocol. */
export function roundMemoryStatuses(session:Session){
 const records=new Map<string,Session['memories'][number]>();
 for(const m of session.memories)if(m.kind==='event'){const key=JSON.stringify([m.sourceTurn,m.sourceVariant]);if(!records.has(key))records.set(key,m);}
 const states=statesAt(session,Array.from({length:session.turns.length+1},(_,i)=>i));
 return session.turns.map((turn,index)=>{
  const v=turn.variants[turn.selected];if(v?.status!=='complete'||!v.outcome)return {complete:false,pending:false};
  const m=records.get(JSON.stringify([turn.id,v.id]));
  const pending=!m||!memoryReady(m)||session.memoryEngine==='candidate'&&!m.source||m.sourceFingerprint!==memorySignature({input:turn.input,story:v.text,before:states.get(index)!,after:states.get(index+1)!,event:v.outcome.event,diceEvent:v.outcome.diceEvent});
  return {complete:true,pending};
 });
}
