import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';
const projectRoot=resolve(import.meta.dirname,'..');
const card=JSON.parse(await readFile(resolve(projectRoot,'server/example/feature-demo.json'),'utf8'));
const cookie=r=>r.headers.get('set-cookie').split(';')[0];
const profile={id:'first',apiBaseUrl:'https://fixture.example/unique-path/v1',model:'test',maxTokens:512,temperature:0.7};
const configure={profileId:profile.id,apiBaseUrl:profile.apiBaseUrl};
async function fixture(t,authRequired=true){
 const dir=await mkdtemp(resolve(tmpdir(),'academy-lifetime-'));
 let app,base,calls=0;
 async function close(){if(app){app.server.closeAllConnections();await new Promise(done=>app.server.close(done));app=null;}}
 t.after(async()=>{await close();await rm(dir,{force:true,recursive:true});});
 async function restart(){await close();app=await createLocalServer({projectRoot,port:0,channel:'test',stateDir:dir,privateDir:dir,card,authRequired,invitesRequired:false,fetchImpl:async()=>{calls++;return Response.json({choices:[{message:{content:'ok'}}]});}});base='http://127.0.0.1:'+await app.start();}
 await restart();
 const post=(path,data={},Cookie='')=>fetch(base+'/api/'+path,{method:'POST',headers:{Cookie,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const login=async(name)=>cookie(await post('auth/register',{email:name+'@qq.com',password:'example-only-123',remember:true}));
 const generate=(cookies,p=profile)=>post('utility',{profile:p,key:'synthetic-key',task:'summary',texts:['test']},cookies);
 return {post,login,restart,generate,dir,calls:()=>calls};
}
test('API session remains usable after a day and a service restart, but not after logout or login change',async t=>{
 const f=await fixture(t),a=await f.login('first'),b=await f.login('second');
 const access=await f.post('access',{},a),api=cookie(access),both=a+'; '+api;
 assert.equal((await f.post('connection',configure,both)).status,200);
 const now=Date.now();t.mock.method(Date,'now',()=>now+2*86400000);
 assert.equal((await f.generate(both)).status,200,'past 24h');
 assert.doesNotMatch(access.headers.get('set-cookie'),/Max-Age=86400\b/);
 await f.restart();assert.equal((await f.generate(both)).status,200,'restart');
 assert.equal((await f.generate(b+'; '+api)).status,401);
 assert.equal((await f.generate(both,{...profile,apiBaseUrl:'https://different.example'})).status,412);
 assert.equal((await f.generate(both,{...profile,id:'other'})).status,412);
 assert.equal((await f.post('auth/logout',{},both)).status,200);
 assert.equal((await f.generate(both)).status,401);assert.equal(f.calls(),2);
});
test('opening the 513th API session does not disconnect the first one',async t=>{
 const f=await fixture(t,false),first=cookie(await f.post('access'));
 assert.equal((await f.post('connection',configure,first)).status,200);
 for(let i=0;i<512;i++){const next=await f.post('access');assert.equal(next.status,200);await next.text();}
 assert.equal((await f.generate(first)).status,200);assert.equal(f.calls(),1);
});
test('a login reuses its confirmation across tabs; no cleartext credentials, addresses or profile IDs are persisted',async t=>{
 const f=await fixture(t),login=await f.login('shared'),api=cookie(await f.post('access',{},login)),both=login+'; '+api;
 const profileId='private-profile-label';
 assert.equal((await f.post('connection',{...configure,profileId},both)).status,200);
 const tabs=await Promise.all(Array.from({length:8},()=>f.post('access',{},login)));
 for(const response of tabs)assert.equal(cookie(response),api);
 assert.equal((await f.generate(both,{...profile,id:profileId})).status,200);
 const saved=await readFile(resolve(f.dir,'api-connections.sqlite'));
 for(const item of ['unique-path','fixture.example','synthetic-key',profileId,api.split('=')[1],login.split('=')[1]])assert.ok(!saved.includes(item));
 const now=Date.now();t.mock.method(Date,'now',()=>now+31*86400000);await f.restart();
 assert.equal((await f.generate(both)).status,401);assert.equal(f.calls(),1);
});
test('replacing an address invalidates its previous confirmation even after restart',async t=>{
 const f=await fixture(t),login=await f.login('replace'),both=login+'; '+cookie(await f.post('access',{},login));
 const apiBaseUrl='https://alternative.example/v1';
 assert.equal((await f.post('connection',configure,both)).status,200);
 assert.equal((await f.post('connection',{...configure,apiBaseUrl},both)).status,200);
 await f.restart();assert.equal((await f.generate(both)).status,412);
 assert.equal((await f.generate(both,{...profile,apiBaseUrl})).status,200);assert.equal(f.calls(),1);
});
