import {ref,watch,onScopeDispose} from 'vue';
import type {ViewModel} from './useWorkspace';
import type {Persona} from '../domain/contracts';
import {portraitPersona,portraitStyle} from '../domain/personaPortrait';
import {HttpGateway} from '../gateway/http';
import {compactForumPhoto} from './forumPhotoImage';
import {isPreview} from './previewMode';

/** A cancellable two-stage portrait job. Results are returned only to the requesting editor. */
export function usePersonaPortrait(workspace:()=>ViewModel){
  const working=ref(false),stage=ref(''),problem=ref(''),appearance=ref(''),prompt=ref('');
  let controller:AbortController|undefined,cache='';
  const http=new HttpGateway();
  const route=()=>{const w=workspace();return JSON.stringify([w.personaProfile,w.terminalImageProfile,w.personaProfile?w.credentials[w.personaProfile.id]:'',w.terminalImageProfile?w.credentials[w.terminalImageProfile.id]:'',w.terminalImageProfile?w.connectionReady(w.terminalImageProfile):false,w.personaProfile?w.connectionReady(w.personaProfile):false,w.preferences.terminalImageTimeoutSeconds]);};
  function stop(){controller?.abort();}
  function clear(){stop();cache='';appearance.value='';prompt.value='';problem.value='';}
  watch(route,stop,{flush:'sync'});onScopeDispose(stop);
  async function generate(persona:Persona,style:string,styleReference?:string):Promise<Blob|undefined>{
    const w=workspace();if(working.value||w.workingPersona||w.backupWorking||isPreview())return;
    problem.value='';let draft:Persona,selected:string;
    try{draft=portraitPersona(persona);selected=portraitStyle(style);}catch(e){problem.value=(e as Error).message;return;}
    const text=w.personaProfile,image=w.terminalImageProfile;
    if(!w.localService||!text||!image||!w.connectionReady(text)||!w.connectionReady(image)||!w.credentials[text.id]?.trim()||!w.credentials[image.id]?.trim()){
      problem.value='请先在模型设置中保存人设文字接口和图片 API。';return;
    }
    const signature=route(),fingerprint=JSON.stringify([draft,selected,signature]),current=new AbortController();
    controller=current;working.value=true;
    try{
      if(cache!==fingerprint||!prompt.value){
        stage.value='正在总结外貌…';
        const result=await http.personaPortraitPrompt(draft,selected,{...text},w.credentials[text.id],current.signal);
        current.signal.throwIfAborted();appearance.value=result.appearance;prompt.value=result.prompt;cache=fingerprint;
      }
      stage.value='正在生成人设图…';
      const result=await http.personaPortraitImage(prompt.value,selected,{...image},w.credentials[image.id],current.signal,w.preferences.terminalImageTimeoutSeconds,styleReference);
      current.signal.throwIfAborted();const url=await compactForumPhoto(result.url);current.signal.throwIfAborted();
      if(route()!==signature)throw Error('接口已改变，本次图片未覆盖原图。');
      const blob=await(await fetch(url)).blob();current.signal.throwIfAborted();return blob;
    }catch(e){problem.value=current.signal.aborted?'已停止生成人设图，原人设和图片已保留。':(e as Error).message;}
    finally{working.value=false;stage.value='';if(controller===current)controller=undefined;}
  }
  return {working,stage,problem,appearance,prompt,generate,stop,clear};
}
