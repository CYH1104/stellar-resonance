import {terminalFailure,terminalTaskLabel,type TerminalLogs} from './terminalFailure';
import type {Session} from '../domain/contracts';
import {terminalWorldInfo,type TerminalLoreSource} from '../domain/terminalWorldbookRunner';
import type {Profile} from '../domain/contracts';
import type {HttpGateway} from '../gateway/http';

/** Resolve locally before crossing the HTTP boundary; the library and save never become request fields. */
export async function terminalRequest(gateway:HttpGateway,input:unknown,profile:Profile,key:string,signal:AbortSignal,source:TerminalLoreSource,logs?:TerminalLogs):Promise<any>{
 const failed=logs?terminalFailure(logs,source.session as Session,terminalTaskLabel(input)):undefined;
 try{
 const worldInfo=await terminalWorldInfo(input,source,signal);
 signal.throwIfAborted();
 return await gateway.terminal({...input as object,worldInfo},profile,key,signal);
 }catch(error){failed?.(error,signal);throw error;}
}
