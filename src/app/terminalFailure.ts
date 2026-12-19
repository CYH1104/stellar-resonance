import type {Session} from '../domain/contracts';
import {terminalAnchor} from '../domain/terminalLedger';
import {logId,type useFormatErrors} from './useFormatErrors';
import {safeLogText} from '../domain/logText';
import type {RunLogSection} from '../domain/runLogSections';

export type TerminalLogs=Pick<ReturnType<typeof useFormatErrors>,'record'>;
const reported=new WeakSet<object>();
function terminalFailureRecorded(error:unknown){return !!error&&typeof error==='object'&&reported.has(error);}
export function terminalTaskLabel(input:unknown){
 const data=input as {task?:unknown;context?:{conversation?:{group?:boolean}}};
 const task=typeof data?.task==='string'&&/^[a-z0-9-]{1,60}$/.test(data.task)?data.task:'';
 const labels:Record<string,string>={chat:data?.context?.conversation?.group?'终端群聊':'终端私聊','main-auto':'终端自动通讯','forum-identities':'论坛昵称',tolerance:'酒量耐受度',divination:'终端占卜',afterparty:'醉后小剧场',command:'国王游戏',friend:'好友申请'};
 return labels[task]||(task?'终端请求 · '+task:'手机终端');
}
// Capture the owner before awaiting anything. Toast keys may be shared by separate attempts.
export function terminalFailure(logs:TerminalLogs|undefined,session:Session,title:string,anchor:Pick<ReturnType<typeof terminalAnchor>,'turnId'|'variantId'>=terminalAnchor(session),callId?:string){
 const sessionId=session.id,{turnId,variantId}=anchor,round=session.turns.findIndex(t=>t.id===turnId)+1,started=Date.now();
 return (error:unknown,signal?:AbortSignal)=>{
  if(!logs||terminalFailureRecorded(error))return;
  const timeout=signal?.reason?.name==='TimeoutError'||error instanceof Error&&error.name==='TimeoutError';
  if(!timeout&&(signal?.aborted||error instanceof Error&&error.name==='AbortError'))return;
  if(error&&typeof error==='object')reported.add(error);
  const detail=error instanceof Error?error.message:typeof error==='string'?error:'操作失败';
  const meta=error as {httpStatus?:number;backendCode?:string;failureReason?:string;forumRejectedOutput?:unknown}|undefined;
  const code=meta?.backendCode||(timeout?'TERMINAL_TIMEOUT':'TERMINAL_OPERATION_FAILED');
  const status=meta?.httpStatus?'HTTP '+meta.httpStatus:'';
  const text=safeLogText([[title,status,code].filter(Boolean).join(' · '),timeout?'请求超时':undefined,detail,
   meta?.failureReason&&!detail.includes(meta.failureReason)?'错误类型：'+meta.failureReason:undefined,
   !detail.includes('已等待：')?'耗时：'+((Date.now()-started)/1000).toFixed(1)+' 秒':undefined].filter(Boolean).join('\n'),[],12000);
  const id=callId||logId();
  const sections:RunLogSection[]=[{id:'error-'+id,kind:'errors',title,text}];
  if(typeof meta?.forumRejectedOutput==='string'&&meta.forumRejectedOutput.trim())sections.push({id:'model-output-'+id,kind:'modelOutput',title:'模型原始输出（未通过校验）',text:meta.forumRejectedOutput});
  void logs.record(text,code,sessionId,turnId,'terminal',{variantId,round:round||undefined,callId:id,sections}).catch(()=>{});
 };
}
