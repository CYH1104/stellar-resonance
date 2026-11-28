import {ref,watch,onScopeDispose,type WatchSource} from 'vue';
import {saveOnLeave} from './saveOnLeave';
export const autoSaveDelay=2000;
export const autoSaveMaxWait=15000;
/** Ordinary edits wait for a pause; explicit flushes drain all pending changes. */
export function useAutoSave(source:WatchSource,save:()=>Promise<unknown>,delay=autoSaveDelay,blocked:()=>boolean=()=>false){
 const status=ref(''),error=ref(''),lastSaved=ref('');
 let timer:ReturnType<typeof setTimeout>|undefined,deadline:ReturnType<typeof setTimeout>|undefined;
 let disposed=false,dirty=false,running:Promise<void>|undefined;
 function clear(){clearTimeout(timer);clearTimeout(deadline);timer=deadline=undefined;}
 function schedule(){
  if(disposed)return;
  clearTimeout(timer);timer=setTimeout(()=>void flush(false),delay);
  deadline??=setTimeout(()=>void flush(false),autoSaveMaxWait);
 }
 function cancel(){clear();dirty=false;status.value='';}
 async function flush(drain=true):Promise<void>{
  clear();
  if(running){await running;if(drain&&dirty)return flush();return;}
  if(!dirty)return;
  if(blocked()){status.value='等待当前操作完成后保存';return;}
  dirty=false;status.value='保存中…';error.value='';
  let failed=false;
  running=Promise.resolve().then(async()=>{
   try{const ok=await save();status.value=ok===false?'等待填写完整':dirty?'待保存':'已自动保存';if(ok!==false)lastSaved.value=new Date().toISOString();}
   catch(e){clear();failed=true;dirty=true;error.value=e instanceof Error?e.message:'保存失败';status.value='保存失败，请重试';}
   finally{running=undefined;}
  });
  await running;
  if(dirty&&!failed){if(drain)await flush();else schedule();}
 }
 watch(source,()=>{dirty=true;status.value='待保存';schedule();},{deep:true,flush:'sync'});
 watch(blocked,value=>{if(!value&&dirty)schedule();},{flush:'sync'});
 saveOnLeave(()=>{void flush();});
 onScopeDispose(()=>{disposed=true;clear();});
 return {status,error,lastSaved,flush,cancel,retry:()=>{dirty=true;return flush();}};
}
