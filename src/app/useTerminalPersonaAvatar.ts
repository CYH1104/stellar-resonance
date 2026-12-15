import {computed,onScopeDispose,ref,watch} from 'vue';
import type {ViewModel} from './useWorkspace';
import {PersonaLibrary,personaMediaFile} from '../storage/personaLibrary';
import {useImagePreview,previewBlob} from './imagePreview';
import {avatarFrameStyle} from './avatarFraming';
import {avatarFrame} from '../domain/avatarAppearance';

/** Derived display only: persona media stays in its existing library and backup. */
export function useTerminalPersonaAvatar(workspace:()=>ViewModel,enabled:()=>boolean=()=>true){
 const own=useImagePreview(()=>enabled()?workspace().active?.terminal?.avatar:undefined),inherited=ref(''),frame=ref<Record<string,string>>({}),library=new PersonaLibrary();let sequence=0;
 async function refresh(){
  const request=++sequence,session=workspace().active;
  if(inherited.value)URL.revokeObjectURL(inherited.value);inherited.value='';frame.value={};
  if(!enabled()||!session||session.terminal?.avatar)return;
  try{
   const files=await library.list();if(request!==sequence||workspace().active?.id!==session.id)return;
   const file=personaMediaFile(files,session),blob=file?.avatar||file?.portrait;if(!blob)return;
   const preview=await previewBlob(blob);if(request!==sequence||workspace().active?.id!==session.id||session.terminal?.avatar)return;
   inherited.value=URL.createObjectURL(preview);
   if(!file?.avatar){const f=avatarFrame(file?.avatarAppearance);frame.value={objectFit:'contain',transform:`translate(${f.x*100}%, ${f.y*100}%) scale(${f.zoom})`};}
  }catch{/* Existing terminal image or placeholder remains available. */}
 }
 watch(()=>[enabled(),workspace().active?.id,workspace().active?.persona,workspace().active?.terminal?.avatar],()=>void refresh(),{immediate:true,deep:true});
 if(typeof window!=='undefined')window.addEventListener('academy:persona-avatar-updated',refresh);
 onScopeDispose(()=>{sequence++;if(inherited.value)URL.revokeObjectURL(inherited.value);if(typeof window!=='undefined')window.removeEventListener('academy:persona-avatar-updated',refresh);});
 return {src:computed(()=>workspace().active?.terminal?.avatar?own.value:inherited.value),style:computed(()=>workspace().active?.terminal?.avatar?avatarFrameStyle(workspace().active?.terminal?.avatarView):frame.value)};
}
