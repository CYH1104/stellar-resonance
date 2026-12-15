import {undercoverContainsWord,type UndercoverView} from './undercover.ts';
export interface UndercoverRequest {version:1;task:'undercover-speak'|'undercover-vote';actor:string;word:string;view:UndercoverView}
const fail=():never=>{throw Error('谁是卧底请求格式不正确。');};
function keys(v:any,names:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!names.includes(k)))fail();}
const text=(v:any,n:number)=>typeof v==='string'&&!!v.trim()&&v.length<=n;
const ids=(v:any,known:string[],min=0)=>Array.isArray(v)&&v.length>=min&&v.length<=8&&new Set(v).size===v.length&&v.every(x=>known.includes(x));
export function validateUndercoverRequest(raw:unknown):asserts raw is UndercoverRequest{
 keys(raw,['version','task','actor','word','view']);const r=raw as UndercoverRequest;
 if(r.version!==1||!['undercover-speak','undercover-vote'].includes(r.task)||r.actor==='player'||!text(r.word,30))fail();
 keys(r.view,['players','alive','phase','round','rounds']);const v=r.view;
 if(!Array.isArray(v.players)||v.players.length!==8)fail();
 for(const p of v.players){keys(p,['id','name']);if(!text(p.id,128)||/[\s\u0000-\u001f]/u.test(p.id)||['__proto__','constructor','prototype'].includes(p.id)||!text(p.name,80))fail();}
 const known=v.players.map(p=>p.id);if(new Set(known).size!==8||!ids(v.alive,known,4)||!v.alive.includes(r.actor)||!['describe','defend','vote','revote'].includes(v.phase)||!Array.isArray(v.rounds)||!v.rounds.length||v.rounds.length>1250||v.round!==v.rounds.length)fail();
 for(const [index,q] of v.rounds.entries()){
  keys(q,['number','order','speeches','ballots','defenses','revotes','tied','eliminated','role']);
  if(q.number!==index+1||!ids(q.order,known,4)||!ids(q.tied,q.order)||q.tied.length===1)fail();
  for(const field of ['speeches','defenses','ballots','revotes'] as const){const list=q[field];if(!Array.isArray(list)||list.length>q.order.length||new Set(list.map(x=>x?.actor)).size!==list.length)fail();const voting=field==='ballots'||field==='revotes';if(voting&&list.length!==0&&list.length!==q.order.length)fail();
   for(const line of list){keys(line,voting?['actor','target','text']:['actor','text']);if(!q.order.includes(line.actor)||typeof line.text!=='string'||line.text.length>180||!voting&&!line.text.trim())fail();if(voting){const target=(line as {target:string}).target;if(!(field==='revotes'?q.tied:q.order).includes(target)||line.actor===target)fail();}else if(field==='defenses'&&!q.tied.includes(line.actor))fail();}
  }
  if(q.eliminated!==undefined){if(!q.order.includes(q.eliminated)||!['civilian','undercover'].includes(q.role!))fail();}else if(q.role!==undefined)fail();
 }
 const q=v.rounds[v.rounds.length-1];if(JSON.stringify([...q.order].sort())!==JSON.stringify([...v.alive].sort())||q.eliminated!==undefined)fail();
 if(r.task==='undercover-speak'){
  const order=v.phase==='defend'?q.order.filter(id=>q.tied.includes(id)):q.order,spoken=v.phase==='defend'?q.defenses:q.speeches;
  if(!['describe','defend'].includes(v.phase)||order[spoken.length]!==r.actor)fail();
 }else if(!['vote','revote'].includes(v.phase)||(v.phase==='vote'?q.ballots:q.revotes).length)fail();
}
export function cleanUndercoverResult(request:UndercoverRequest,raw:unknown):{text:string;target?:string}{
 const vote=request.task==='undercover-vote';keys(raw,vote?['target','text']:['text']);const r=raw as {target?:string;text:string};
 if(!text(r.text,180)||undercoverContainsWord(r.text,request.word))fail();
 if(vote){const q=request.view.rounds[request.view.rounds.length-1],targets=request.view.phase==='revote'?q.tied:request.view.alive;if(r.target===request.actor||!targets.includes(r.target!))fail();return {target:r.target,text:r.text.trim()};}
 if(request.view.rounds.some(q=>[...q.speeches,...q.defenses].some(p=>p.text.trim()===r.text.trim())))fail();
 return {text:r.text.trim()};
}
