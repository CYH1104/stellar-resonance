import {createPublicRelay} from './public-relay.mjs';

export const stickerImageLimits=Object.freeze({maxBytes:10*1024*1024,timeoutMs:15000,maxRedirects:3});
const failure=(status,code)=>Object.assign(Error(code),{status,code});
const redirectStatuses=new Set([301,302,303,307,308]);
function imageUrl(value){
 if(typeof value!=='string'||!value||value.length>4000||/[\u0000-\u0020\u007f]/u.test(value))throw failure(400,'INVALID_STICKER_IMAGE_URL');
 let url;try{url=new URL(value);}catch{throw failure(400,'INVALID_STICKER_IMAGE_URL');}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw failure(400,'INVALID_STICKER_IMAGE_URL');
 url.hash='';return url;
}
export function rasterType(bytes){
 if(bytes.length>=24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&bytes.toString('ascii',12,16)==='IHDR')return 'image/png';
 if(bytes.length>=13&&/^GIF8[79]a$/.test(bytes.toString('ascii',0,6)))return 'image/gif';
 if(bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.length>=16&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP'&&['VP8 ','VP8L','VP8X'].includes(bytes.toString('ascii',12,16)))return 'image/webp';
 throw failure(415,'STICKER_IMAGE_FORMAT_UNSUPPORTED');
}
function abortable(promise,signal){
 if(signal.aborted)return Promise.reject(signal.reason);
 return new Promise((resolve,reject)=>{
  const abort=()=>reject(signal.reason);signal.addEventListener('abort',abort,{once:true});
  Promise.resolve(promise).then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));
 });
}
function cancel(body){try{void body?.cancel().catch(()=>{});}catch{}}
/** Public raster bytes only. Requests never inherit model API policy, credentials or cookies. */
export function createStickerImageSource({fetchImpl=fetch,lookup,timeoutMs=stickerImageLimits.timeoutMs,maxBytes=stickerImageLimits.maxBytes}={}){
 const relay=createPublicRelay(lookup);
 async function read(value,{signal:callerSignal}={}){
  let url=imageUrl(value),response,reader;
  const timeout=new AbortController(),timer=setTimeout(()=>timeout.abort(new DOMException('Image timeout','TimeoutError')),timeoutMs);
  const signal=callerSignal?AbortSignal.any([callerSignal,timeout.signal]):timeout.signal;
  try{
   for(let redirects=0;;redirects++){
    signal.throwIfAborted();await abortable(relay.assert(url.hostname),signal);
    response=await abortable(fetchImpl(url.href,{method:'GET',redirect:'manual',dispatcher:relay.dispatcher,signal,headers:{Accept:'image/png,image/jpeg,image/gif,image/webp','Accept-Encoding':'identity'}}),signal);
    if(!redirectStatuses.has(response.status))break;
    cancel(response.body);const location=response.headers.get('location');
    if(!location||redirects>=stickerImageLimits.maxRedirects)throw failure(502,'STICKER_IMAGE_REDIRECT_FAILED');
    let next;try{next=new URL(location,url).href;}catch{throw failure(502,'STICKER_IMAGE_REDIRECT_FAILED');}url=imageUrl(next);
   }
   if(response.status!==200||response.redirected)throw failure(502,'STICKER_IMAGE_FETCH_FAILED');
   const declared=(response.headers.get('content-type')||'').split(';',1)[0].trim().toLowerCase();
   if(declared&&!['image/png','image/jpeg','image/gif','image/webp','application/octet-stream'].includes(declared))throw failure(415,'STICKER_IMAGE_FORMAT_UNSUPPORTED');
   const length=response.headers.get('content-length');
   if(length&&Number(length)>maxBytes)throw failure(413,'STICKER_IMAGE_TOO_LARGE');
   if(!response.body)throw failure(415,'STICKER_IMAGE_FORMAT_UNSUPPORTED');
   reader=response.body.getReader();const chunks=[];let size=0;
   while(true){const part=await abortable(reader.read(),signal);if(part.done)break;size+=part.value.byteLength;if(size>maxBytes)throw failure(413,'STICKER_IMAGE_TOO_LARGE');chunks.push(Buffer.from(part.value));}
   signal.throwIfAborted();const bytes=Buffer.concat(chunks,size),type=rasterType(bytes);
   if(declared&&declared!=='application/octet-stream'&&declared!==type)throw failure(415,'STICKER_IMAGE_FORMAT_UNSUPPORTED');
   return {bytes,type};
  }catch(error){
   if(signal.aborted)throw failure(timeout.signal.aborted?504:499,timeout.signal.aborted?'STICKER_IMAGE_TIMEOUT':'STICKER_IMAGE_CANCELLED');
   if(error?.code==='API_PUBLIC_ORIGIN_REQUIRED'||error?.cause?.code==='API_PUBLIC_ORIGIN_REQUIRED')throw failure(403,'STICKER_IMAGE_PUBLIC_URL_REQUIRED');
   if(error?.code?.startsWith('STICKER_IMAGE_')||error?.code==='INVALID_STICKER_IMAGE_URL')throw error;
   throw failure(502,'STICKER_IMAGE_FETCH_FAILED');
  }finally{
   clearTimeout(timer);
   if(reader){void reader.cancel().catch(()=>{});try{reader.releaseLock();}catch{}}
   else cancel(response?.body);
   timeout.abort();
  }
 }
 return {read,close:()=>relay.close()};
}
