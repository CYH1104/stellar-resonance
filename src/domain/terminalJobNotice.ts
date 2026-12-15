import type {Session} from './contracts';
import {terminalAnchorActive,terminalJobTurnIndex,terminalVisibility,type TerminalJob} from './terminalLedger.ts';

/** The phone shows one current status, rather than a backlog of failed rounds.
 * A later successful stage supersedes older notices without changing their jobs or messages.
 * Order by the producing turn, because terminal-first anchors the preceding turn and an
 * explicit retry of an old round must not displace the current round's status.
 */
export function terminalJobNotice(session:Session):TerminalJob|undefined{
 let latest:TerminalJob|undefined,latestTurn=-1;
 for(const job of session.terminal?.jobs||[]){
  if(job.target!=='auto'||!terminalAnchorActive(session,job.anchor))continue;
  const index=terminalJobTurnIndex(session,job),turn=session.turns[index];
  if(!turn||job.variantId&&turn.variants[turn.selected]?.id!==job.variantId)continue;
  if(index>=latestTurn){latest=job;latestTurn=index;}
 }
 return latest?.status==='ready'?undefined:latest;
}


/** Count only persisted, currently visible messages belonging to this stage. No new save fields. */
export function terminalJobProgress(session:Session,job:TerminalJob){
 const visible=terminalVisibility(session),auto='auto:'+job.id+':',legacy='main:'+job.anchor.key+':';
 let total=0;const groups:{id:string;title:string;count:number}[]=[];
 for(const c of session.terminal?.conversations||[]){
  if(c.anchor&&!visible.anchor(c.anchor)||c.producedBy&&!visible.origin(c.producedBy))continue;
  const count=c.messages.filter(m=>visible.message(m)&&typeof m.source==='string'&&(m.source.startsWith(auto)||m.source.startsWith(legacy))).length;
  total+=count;if(c.group&&count)groups.push({id:c.id,title:c.title,count});
 }
 return {total,groups};
}
