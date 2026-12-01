import {sha256} from '@noble/hashes/sha2.js';
import {sha1} from '@noble/hashes/legacy.js';
import {bytesToHex,concatBytes} from '@noble/hashes/utils.js';

export const bundleSchema='stellar-cloud-bundle-v1';
export const bundleThreshold=1024*1024;
export const bundleChunkBytes=4*1024*1024;
export const bundleMaxBytes=256*1024*1024;
const packedMax=bundleMaxBytes+1024*1024;
const encoder=new TextEncoder();
const fail=(code)=>Object.assign(new Error(code),{code,status:code==='CLOUD_FILE_TOO_LARGE'?413:422});
export const digest=bytes=>bytesToHex(sha256(bytes));
export const gitBlobSha=bytes=>bytesToHex(sha1(concatBytes(encoder.encode(`blob ${bytes.length}\0`),bytes)));
export function bytesBase64(bytes){let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(binary);}
function base64Bytes(content,max){if(typeof content!=='string'||content.length>Math.ceil(max/3)*4+Math.ceil(max/40)+100)throw fail('CLOUD_BACKUP_INTEGRITY');let binary;try{binary=atob(content.replace(/\s/g,''));}catch{throw fail('CLOUD_BACKUP_INTEGRITY');}if(binary.length>max)throw fail('CLOUD_BACKUP_INTEGRITY');return Uint8Array.from(binary,c=>c.charCodeAt(0));}
async function collect(stream,max,signal){const reader=stream.getReader(),chunks=[];let size=0;try{while(true){signal?.throwIfAborted();const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>max)throw fail('CLOUD_FILE_TOO_LARGE');chunks.push(value);}return concatBytes(...chunks);}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}}
function sha(value){if(typeof value!=='string'||!(/^[a-f0-9]{40}$/).test(value))throw fail('CLOUD_INVALID_RESPONSE');return value;}
const keys=(o,allowed)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
function validateManifest(m){
 if(!keys(m,['schema','codec','bytes','packedBytes','sha256','parts'])||m.schema!==bundleSchema||m.codec!=='gzip'||!Number.isSafeInteger(m.bytes)||m.bytes<=0||m.bytes>bundleMaxBytes||!Number.isSafeInteger(m.packedBytes)||m.packedBytes<=0||m.packedBytes>packedMax||!/^[a-f0-9]{64}$/.test(m.sha256)||!Array.isArray(m.parts)||!m.parts.length||m.parts.length>Math.ceil(packedMax/bundleChunkBytes))throw fail('CLOUD_BACKUP_INTEGRITY');
 let total=0;for(const p of m.parts){if(!keys(p,['sha','bytes','sha256'])||!Number.isSafeInteger(p.bytes)||p.bytes<=0||p.bytes>bundleChunkBytes||!/^[a-f0-9]{40}$/.test(p.sha)||!/^[a-f0-9]{64}$/.test(p.sha256))throw fail('CLOUD_BACKUP_INTEGRITY');total+=p.bytes;}if(total!==m.packedBytes)throw fail('CLOUD_BACKUP_INTEGRITY');
 return m;
}
/** Objects stay unreachable until the final non-forced branch update. Interrupted uploads
 * cannot replace the visible backup. The parts tree is replaced wholesale on each upload. */
export async function uploadGithubBundle({api,root,branch,filePath,expectedFileSha,text,signal,progress=()=>{}}){
 const raw=encoder.encode(text);if(raw.length>bundleMaxBytes)throw fail('CLOUD_FILE_TOO_LARGE');
 if(typeof CompressionStream==='undefined')throw fail('CLOUD_COMPRESSION_UNAVAILABLE');
 if(!branch)throw fail('CLOUD_INVALID_RESPONSE');
 progress({stage:'压缩完整备份',done:0,total:raw.length});
 const refPath='/heads/'+branch.split('/').map(encodeURIComponent).join('/');
 const head=await api(root+'/git/ref'+refPath),parent=sha(head?.object?.sha);
 const baseline=await api(root+'/contents/'+filePath.split('/').map(encodeURIComponent).join('/')+'?ref='+parent,'GET',undefined,true);
 if((baseline?.sha||undefined)!==expectedFileSha)throw fail('CLOUD_CONFLICT');
 const commit=await api(root+'/git/commits/'+parent),baseTree=sha(commit?.tree?.sha);
 const packed=await collect(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip')),packedMax,signal);
 const parts=[],tree=[];const total=Math.ceil(packed.length/bundleChunkBytes);
 for(let i=0;i<total;i++){
  signal?.throwIfAborted();progress({stage:'上传压缩分块',done:i,total});
  const bytes=packed.subarray(i*bundleChunkBytes,(i+1)*bundleChunkBytes),expected=gitBlobSha(bytes);
  const blob=await api(root+'/git/blobs','POST',{encoding:'base64',content:bytesBase64(bytes)});
  if(sha(blob?.sha)!==expected)throw fail('CLOUD_BACKUP_INTEGRITY');
  parts.push({sha:expected,bytes:bytes.length,sha256:digest(bytes)});tree.push({path:String(i).padStart(4,'0')+'.gzpart',mode:'100644',type:'blob',sha:expected});
 }
 const manifest={schema:bundleSchema,codec:'gzip',bytes:raw.length,packedBytes:packed.length,sha256:digest(raw),parts};
 progress({stage:'提交完整备份',done:total,total});
 const partsTree=await api(root+'/git/trees','POST',{tree});
 const targetTree=await api(root+'/git/trees','POST',{base_tree:baseTree,tree:[
  {path:'stellar-backup-parts/'+digest(encoder.encode(filePath)),mode:'040000',type:'tree',sha:sha(partsTree?.sha)},
  {path:filePath,mode:'100644',type:'blob',content:JSON.stringify(manifest)}
 ]});
 const next=await api(root+'/git/commits','POST',{message:'手动备份星穹学院完整存档（压缩分块）',tree:sha(targetTree?.sha),parents:[parent]});
 signal?.throwIfAborted();
 // No retry with a new parent: another page's newer backup must remain untouched.
 await api(root+'/git/refs'+refPath,'PATCH',{sha:sha(next?.sha),force:false});
 progress({stage:'备份已提交',done:total,total});
 return {compressed:true,bytes:raw.length,packedBytes:packed.length,parts:parts.length};
}
export async function downloadGithubBundle({manifest,api,root,signal,progress=()=>{}}){
 const m=validateManifest(manifest);if(typeof DecompressionStream==='undefined')throw fail('CLOUD_COMPRESSION_UNAVAILABLE');
 const chunks=[];
 for(let i=0;i<m.parts.length;i++){
  signal?.throwIfAborted();progress({stage:'下载并校验分块',done:i,total:m.parts.length});const p=m.parts[i];
  const blob=await api(root+'/git/blobs/'+p.sha,'GET',undefined,false,6*1024*1024);
  if(blob?.encoding!=='base64')throw fail('CLOUD_BACKUP_INTEGRITY');const bytes=base64Bytes(blob.content,p.bytes);
  if(bytes.length!==p.bytes||digest(bytes)!==p.sha256||gitBlobSha(bytes)!==p.sha)throw fail('CLOUD_BACKUP_INTEGRITY');chunks.push(bytes);
 }
 progress({stage:'解压并校验完整备份',done:m.parts.length,total:m.parts.length});
 let raw;try{raw=await collect(new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip')),m.bytes,signal);}catch(e){if(signal?.aborted)throw signal.reason;throw fail('CLOUD_BACKUP_INTEGRITY');}
 if(raw.length!==m.bytes||digest(raw)!==m.sha256)throw fail('CLOUD_BACKUP_INTEGRITY');
 try{return new TextDecoder('utf-8',{fatal:true}).decode(raw);}catch{throw fail('CLOUD_BACKUP_INTEGRITY');}
}
