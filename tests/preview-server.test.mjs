import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';
import {webcrypto} from 'node:crypto';
import {runInNewContext} from 'node:vm';
const root=resolve(import.meta.dirname,'..');
test('visitor shell can create demo IDs on HTTP where crypto.randomUUID is unavailable',async()=>{
 const source=await readFile(resolve(root,'server/auth-ui/preview.js'),'utf8');
 const crypto={getRandomValues:bytes=>webcrypto.getRandomValues(bytes)};
 const window={addEventListener(){},fetch(){}};
 runInNewContext(source,{window,crypto});
 const first=crypto.randomUUID();
 assert.match(first,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.notEqual(first,crypto.randomUUID());
});
test('registration preview serves full shell without authentication or user data and keeps APIs protected',async()=>{
 const dir=await mkdtemp(resolve(tmpdir(),'academy-preview-test-'));const card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));let calls=0;const app=await createLocalServer({projectRoot:root,privateDir:dir,accountDirectory:resolve(dir,'accounts'),port:0,card,channel:'stable',publicOrigin:'http://stable.example:8807',authRequired:true,invitesRequired:false,fetchImpl:async()=>{calls++;throw Error('should not call model');}});const base='http://127.0.0.1:'+await app.start();
 try{const login=await fetch(base+'/login');assert.match(await login.text(),/href="\/preview"/);const response=await fetch(base+'/preview');assert.equal(response.status,200);assert.equal(response.headers.get('set-cookie'),null);const html=await response.text();assert.match(html,/\/auth\/preview.js/);assert.doesNotMatch(html,/window.__ACADEMY_ACCOUNT__=|src="\/auth\/account.js"|\blocalStorage\b/);assert.match(html,/academyPreviewIndexedDB/);assert.equal((await fetch(base+'/auth/preview.js')).status,200);
 for(const path of ['/api/bootstrap','/api/character-cards','/api/map-assets'])assert.equal((await fetch(base+path)).status,401);for(const path of ['/api/connection','/api/models','/api/personal-terminal','/api/generate','/api/cloud-backup'])assert.equal((await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
 const registered=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'preview-session@qq.com',password:'Preview-Session-Fixture-1'})});
 assert.equal(registered.status,200);
 const cookie=registered.headers.get('set-cookie').split(';')[0],{user}=await registered.json();
 const previewWithCookie=await fetch(base+'/preview',{headers:{Cookie:cookie}});
 assert.equal(previewWithCookie.status,200);
 const signedInPreview=await previewWithCookie.text();
 assert.equal(signedInPreview.includes(user.id),false);
 assert.doesNotMatch(signedInPreview,/window.__ACADEMY_ACCOUNT__=|src="\/auth\/account.js"/);
 assert.equal(calls,0);
 }finally{app.server.closeAllConnections();await new Promise(r=>app.server.close(r));await rm(dir,{recursive:true,force:true});}
});
