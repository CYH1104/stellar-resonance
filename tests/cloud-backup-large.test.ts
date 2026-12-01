import {it,expect} from 'vitest';
// @ts-expect-error Node fixture generation; the application deliberately has no Node global types.
import {randomBytes} from 'node:crypto';
// @ts-expect-error Node fixture encoding only.
import {Buffer} from 'node:buffer';
import {createCloudBackup} from '../src/domain/cloudTransport.mjs';
import {bundleChunkBytes,gitBlobSha} from '../src/domain/cloudBundle.mjs';
import {requestCloudBackup} from '../src/gateway/cloudBackup';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {defaults,newSession} from '../src/domain/story';
const config={provider:'github',token:'synthetic-only',repository:'backup-test',file:'stellar-workspace-backup.json'};
const text=(opening='旧的有效备份')=>createCloudSave(newSession('大档',{name:'玩家',appearance:'',personality:'',background:''},opening),defaults());
let large:string;
function largeText(){return large??=text(randomBytes(18*1024*1024).toString('base64'));}
function github(){
 let head='a'.repeat(40),content=text(),pendingContent='',commits=0,failedAt='',corrupt=false,blockFinal=false,branchUpdates=0,maxBlobBytes=0;
 const blobs=new Map<string,Uint8Array>(),calls:string[]=[];
 const fetcher:typeof fetch=async(input,init)=>{
  const path=new URL(String(input)).pathname,method=init?.method||'GET';calls.push(method+' '+path);expect(String(input)).not.toContain(config.token);
  if(path.endsWith('/user'))return Response.json({login:'tester'});
  if(path.includes('/contents/')){
   if(method==='GET')return Response.json({type:'file',name:config.file,sha:gitBlobSha(Buffer.from(content)),size:Buffer.byteLength(content),content:Buffer.from(content).toString('base64')});
   const b=JSON.parse(String(init?.body));if(Buffer.from(b.content,'base64').length>1024*1024)return Response.json({message:'Sorry, the file is too large to be processed.'},{status:422});content=Buffer.from(b.content,'base64').toString();return Response.json({});
  }
  if(failedAt&&path.includes(failedAt)&&method!=='GET')return Response.json({message:'synthetic failure'},{status:503});
  if(path.includes('/git/ref/'))return Response.json({object:{sha:head}});
  if(path.includes('/git/refs/')){branchUpdates++;const body=JSON.parse(String(init?.body));expect(body.force).toBe(false);if(head!=='a'.repeat(40))return Response.json({message:'Not fast forward'},{status:422});head=body.sha;content=pendingContent;if(blockFinal)throw TypeError('response lost');return Response.json({object:{sha:head}});}
  if(path.endsWith('/git/blobs')){const body=JSON.parse(String(init?.body)),bytes=Buffer.from(body.content,'base64'),id=gitBlobSha(bytes);maxBlobBytes=Math.max(maxBlobBytes,bytes.length);blobs.set(id,bytes);return Response.json({sha:id});}
  if(path.includes('/git/blobs/')){const bytes=blobs.get(path.split('/').at(-1)!);if(!bytes)return Response.json({},{status:404});const copy=Buffer.from(bytes);if(corrupt)copy[0]^=1;return Response.json({encoding:'base64',content:copy.toString('base64')});}
  if(path.endsWith('/git/trees')){const body=JSON.parse(String(init?.body));if(body.base_tree){expect(body.base_tree).toBe('b'.repeat(40));pendingContent=body.tree.find((e:any)=>e.path===config.file).content;expect(body.tree).toHaveLength(2);}return Response.json({sha:'c'.repeat(40)});}
  if(path.endsWith('/git/commits')){const body=JSON.parse(String(init?.body));expect(body.parents).toEqual(['a'.repeat(40)]);commits++;return Response.json({sha:'d'.repeat(40)});}
  if(path.includes('/git/commits/'))return Response.json({tree:{sha:'b'.repeat(40)}});
  return Response.json({private:true,default_branch:'main'});
 };
 return {fetcher,calls,blobs,get content(){return content;},get maxBlobBytes(){return maxBlobBytes;},get branchUpdates(){return branchUpdates;},fail:(s:string)=>failedAt=s,corrupt:()=>corrupt=true,blockFinal:()=>blockFinal=true,moveHead:()=>head='e'.repeat(40),replaceManifest:(value:any)=>content=JSON.stringify(value)};
}
it('roundtrips a 24 MB archive through multiple bounded blobs and one final commit, never the oversized contents request',async()=>{
 const p=github(),transport=createCloudBackup(p.fetcher),source=largeText();expect(Buffer.byteLength(source)).toBeGreaterThan(22490*1024);
 const r=await transport({...config,action:'upload',text:source});expect(r.compressed).toBe(true);expect(r.parts).toBeGreaterThan(1);expect(p.maxBlobBytes).toBeLessThanOrEqual(bundleChunkBytes);expect(p.branchUpdates).toBe(1);
 const restored=await transport({...config,action:'download'});expect(restored.text).toBe(JSON.stringify(parseCloudSave(source)));expect(p.calls.some(c=>c.startsWith('PUT')&&c.includes('/contents/'))).toBe(false);
},30000);
it('a failed upload cannot publish a partial archive over the previous backup',async()=>{
 for(const step of ['/git/blobs','/git/trees','/git/commits']){const p=github(),old=p.content;p.fail(step);await expect(createCloudBackup(p.fetcher)({...config,action:'upload',text:text('中'.repeat(400000))})).rejects.toThrow();expect(p.content).toBe(old);expect(p.branchUpdates).toBe(0);}
});
it('corrupt or missing chunks cannot yield restore data',async()=>{
 const p=github(),transport=createCloudBackup(p.fetcher);await transport({...config,action:'upload',text:text('中'.repeat(400000))});p.corrupt();await expect(transport({...config,action:'download'})).rejects.toMatchObject({code:'CLOUD_BACKUP_INTEGRITY'});p.blobs.clear();await expect(transport({...config,action:'download'})).rejects.toThrow();
});
it('a lost final PATCH response is verified by the full archive readback with no second write',async()=>{
 const p=github();p.blockFinal();const r=await requestCloudBackup({...config,action:'upload',text:text('中'.repeat(400000))},new AbortController().signal,p.fetcher);expect(r.verifiedAfterNetworkError).toBe(true);expect(p.branchUpdates).toBe(1);
});
it('cancellation during staging prevents publication',async()=>{
 const p=github(),controller=new AbortController();const fetcher:typeof fetch=async(input,init)=>{const r=await p.fetcher(input,init);if(String(input).endsWith('/git/blobs'))controller.abort();return r;};const old=p.content;await expect(createCloudBackup(fetcher,controller.signal)({...config,action:'upload',text:text('中'.repeat(400000))})).rejects.toThrow();expect(p.branchUpdates).toBe(0);expect(p.content).toBe(old);
});
it('small and legacy cloud saves remain ordinary readable files',async()=>{const p=github(),transport=createCloudBackup(p.fetcher);const source=text();await transport({...config,action:'upload',text:source});expect((await transport({...config,action:'download'})).text).toBe(JSON.stringify(parseCloudSave(source)));expect(p.blobs.size).toBe(0);});

it('rejects incompatible manifests, forged lengths and hashes before yielding restore content',async()=>{
 const p=github(),transport=createCloudBackup(p.fetcher);await transport({...config,action:'upload',text:text('中'.repeat(400000))});const original=JSON.parse(p.content);
 for(const change of [{schema:'stellar-cloud-bundle-v99'},{bytes:1},{sha256:'0'.repeat(64)},{packedBytes:original.packedBytes+1},{codec:'future'}]){p.replaceManifest({...original,...change});await expect(transport({...config,action:'download'})).rejects.toThrow();}
});
it('a simultaneous branch update fails without replacing the visible backup',async()=>{
 const p=github(),old=p.content;const fetcher:typeof fetch=async(input,init)=>{const r=await p.fetcher(input,init);if(String(input).endsWith('/git/blobs'))p.moveHead();return r;};await expect(createCloudBackup(fetcher)({...config,action:'upload',text:text('中'.repeat(400000))})).rejects.toMatchObject({code:'CLOUD_CONFLICT'});expect(p.content).toBe(old);
});
