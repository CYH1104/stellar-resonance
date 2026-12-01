const {createRequire}=require('node:module'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=process.env.PLAYWRIGHT_MODULE_ROOT?createRequire(path.join(process.env.PLAYWRIGHT_MODULE_ROOT,'package.json'))('playwright'):require('playwright');
const base=process.env.CHAT_TEST_URL||'http://127.0.0.1:5197',out=process.env.CHAT_TEST_OUTPUT||'.integration/cloud-backup-browser';
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 try{
  const page=await browser.newPage();await page.goto(base+'/tests/browser/cloud-backup/index.html');
  const result=await page.evaluate(async()=>{
   // Ordinary HTTP origins do not provide crypto.subtle. Hashing must not depend on it.
   Object.defineProperty(crypto,'subtle',{value:undefined,configurable:true});
   const {uploadGithubBundle,downloadGithubBundle,gitBlobSha}=await import('/src/domain/cloudBundle.mjs');
   const chars='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/',bytes=new Uint8Array(24*1024*1024);let seed=12345;
   for(let i=0;i<bytes.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;bytes[i]=chars.charCodeAt((seed>>>0)%64);}
   const text=new TextDecoder().decode(bytes),blobs=new Map(),head='a'.repeat(40),tree='b'.repeat(40);let manifest,updates=0,maxPart=0;
   const api=async(url,method='GET',body)=>{
    if(url.includes('/git/ref/'))return {object:{sha:head}};
    if(url.includes('/contents/'))return undefined;
    if(url.endsWith('/git/blobs')){const raw=Uint8Array.from(atob(body.content),c=>c.charCodeAt(0)),sha=gitBlobSha(raw);blobs.set(sha,raw);maxPart=Math.max(maxPart,raw.length);return {sha};}
    if(url.includes('/git/blobs/')){const raw=blobs.get(url.split('/').at(-1));let binary='';for(let i=0;i<raw.length;i+=32768)binary+=String.fromCharCode(...raw.subarray(i,i+32768));return {encoding:'base64',content:btoa(binary)};}
    if(url.endsWith('/git/trees')){if(body.base_tree)manifest=JSON.parse(body.tree.find(t=>t.type==='blob').content);return {sha:tree};}
    if(url.endsWith('/git/commits'))return {sha:'c'.repeat(40)};
    if(url.includes('/git/commits/'))return {tree:{sha:tree}};
    if(url.includes('/git/refs/')){if(body.force!==false)throw Error('forced update');updates++;return {};}
    throw Error('Unexpected synthetic API route '+url);
   };
   const uploaded=await uploadGithubBundle({api,root:'/repos/synthetic/backup',branch:'main',filePath:'stellar-workspace-backup.json',text});
   const restored=await downloadGithubBundle({manifest,api,root:'/repos/synthetic/backup'});
   const first=blobs.values().next().value;first[0]^=1;let corruptRejected=false;
   try{await downloadGithubBundle({manifest,api,root:'/repos/synthetic/backup'});}catch(e){corruptRejected=e.code==='CLOUD_BACKUP_INTEGRITY';}
   return {...uploaded,roundtrip:restored===text,subtleUnavailable:crypto.subtle===undefined,updates,maxPart,corruptRejected};
  });
  assert.equal(result.roundtrip,true);assert.equal(result.subtleUnavailable,true);assert.equal(result.corruptRejected,true);assert.equal(result.updates,1);assert.ok(result.parts>1);assert.ok(result.maxPart<=4*1024*1024);
  fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'cloud-backup-receipt.json'),JSON.stringify(result,null,2));console.log('PASS browser large backup',JSON.stringify(result));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
