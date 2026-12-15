/** Latest state is read at execution time; failed owners remain pending for retry. */
export function forumDraftQueue(write:(id:string)=>Promise<void>,failed:(error:unknown)=>void){
 const pending=new Set<string>();let pause:ReturnType<typeof setTimeout>|undefined,max:ReturnType<typeof setTimeout>|undefined,running:Promise<void>|undefined;
 async function flush():Promise<void>{clearTimeout(pause);clearTimeout(max);pause=max=undefined;if(running){await running;return pending.size?flush():undefined;}
  running=(async()=>{while(pending.size){const id=pending.values().next().value!;pending.delete(id);try{await write(id);}catch(e){pending.add(id);throw e;}}})();
  try{await running;}finally{running=undefined;}
 }
 const automatic=()=>{void flush().catch(failed);};
 return {flush,schedule(id:string){pending.add(id);clearTimeout(pause);pause=setTimeout(automatic,800);max??=setTimeout(automatic,5000);}};
}
