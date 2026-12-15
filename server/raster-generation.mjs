import {modelError} from './ai.mjs';
import {rasterType} from './sticker-image.mjs';
import {upstreamErrorDetail} from './upstream-error-detail.mjs';
const maxBytes=10*1024*1024;
export function rasterImageEndpoint(connection){const url=new URL(connection.url);url.pathname=url.pathname.replace(/\/chat\/completions\/?$/,'').replace(/\/images\/(?:generations|edits)\/?$/,'')+'/images/generations';return url.href;}
export async function generateRasterImage({connection,profile,key,prompt,signal,fetchImpl=fetch,imageSource,requestTexts=[],errorPrefix="TERMINAL_IMAGE",styleReference}){
 if(typeof profile?.model!=='string'||!profile.model.trim()||profile.model.length>150||typeof key!=='string'||!key.trim()||key.length>8192)throw modelError(400,'INVALID_MODEL_CONFIG');
 let response;
 let endpoint=rasterImageEndpoint(connection),body,headers={Authorization:`Bearer ${key}`};
 if(styleReference){
  const form=new FormData();form.set('model',profile.model);form.set('prompt',prompt);form.set('n','1');form.set('size','1024x1024');form.set('image',new Blob([styleReference.bytes],{type:styleReference.type}),'style-reference.'+(styleReference.type==='image/jpeg'?'jpg':styleReference.type.split('/')[1]));body=form;endpoint=endpoint.replace(/\/generations$/,'/edits');
 }else{headers['Content-Type']='application/json';body=JSON.stringify({model:profile.model,prompt,n:1,size:'1024x1024'});}
 try{response=await fetchImpl(endpoint,{method:'POST',redirect:'error',signal,headers,body});}catch(e){signal.throwIfAborted();throw modelError(502,errorPrefix+'_UNREACHABLE');}
 if(response.redirected||response.status>=300&&response.status<400){void response.body?.cancel();throw modelError(502,errorPrefix+'_INVALID_RESULT');}
 const reader=response.body?.getReader();if(!reader)throw modelError(502,errorPrefix+'_INVALID_RESULT');let length=0,chunks=[];
 try{while(true){signal.throwIfAborted();const part=await reader.read();if(part.done)break;length+=part.value.byteLength;if(length>14*1024*1024)throw modelError(502,errorPrefix+'_TOO_LARGE');chunks.push(Buffer.from(part.value));}}finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
 let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw modelError(502,errorPrefix+'_INVALID_RESULT');}
 if(!response.ok)throw Object.assign(modelError(502,errorPrefix+'_FAILED'),{upstreamStatus:response.status},upstreamErrorDetail(data,{secrets:[key],requestTexts:[prompt,...requestTexts]}));
 const item=data.data?.[0];let bytes,type;
 if(typeof item?.b64_json==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(item.b64_json)){bytes=Buffer.from(item.b64_json,'base64');if(bytes.length>maxBytes)throw modelError(502,errorPrefix+'_TOO_LARGE');try{type=rasterType(bytes);}catch{throw modelError(502,errorPrefix+'_INVALID_RESULT');}}
 else if(typeof item?.url==='string'&&imageSource){({bytes,type}=await imageSource.read(item.url,{signal}));}
 else throw modelError(502,errorPrefix+'_INVALID_RESULT');
 signal.throwIfAborted();if(!['image/png','image/jpeg','image/webp'].includes(type))throw modelError(502,errorPrefix+'_INVALID_RESULT');
 return {url:`data:${type};base64,${bytes.toString('base64')}`};
}
