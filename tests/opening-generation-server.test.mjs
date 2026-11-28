import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {resolve} from 'node:path';
import {buildOpeningMessages,parseOpeningResult} from '../server/opening-generation.mjs';
import {createLocalServer} from '../server/app.mjs';
test('opening prompt includes persona and enabled world references with identity and player-agency rules',()=>{
 const messages=buildOpeningMessages({world:'BUILTIN'}, {name:'许医生',identity:'校医院医师'},[{book:'医院',title:'值班室',content:'LOCAL_BOUND'}],[{name:'后台规则',entries:[{enabled:true,title:'气候',content:'PRIVATE_ENABLED'},{enabled:false,title:'废弃',content:'PRIVATE_DISABLED'}]}]);
 const text=JSON.stringify(messages);for(const expected of ['许医生','校医院医师','BUILTIN','LOCAL_BOUND','PRIVATE_ENABLED','不能强行写成新生','不要替玩家说话'])assert.ok(text.includes(expected));assert.ok(!text.includes('PRIVATE_DISABLED'));
 assert.throws(()=>buildOpeningMessages({}, {},[]),{code:'INVALID_PERSONA'});assert.throws(()=>buildOpeningMessages({}, {name:'玩家'},[{content:'x'}]),{code:'INVALID_OPENING_REFERENCES'});
 assert.equal(parseOpeningResult('<think>internal</think>你进入值班室。'),'你进入值班室。');for(const text of ['','<think>internal</think>','x'.repeat(6001),'{}'])assert.throws(()=>parseOpeningResult(text),{code:'INVALID_OPENING_RESULT'});
});
test('opening endpoint uses one completion, validates references before charging, and preserves model failure',async()=>{
 const root=resolve(import.meta.dirname,'..'),privateDir=await mkdtemp(resolve(tmpdir(),'opening-generation-'));let app;const calls=[];let output='你推开值班室的门，护士递来一份会诊单。';
 try{
 const card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));
 app=await createLocalServer({projectRoot:root,privateDir,port:0,channel:'test',card,fetchImpl:async(_url,options)=>{calls.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:output}}]});}});
 const base='http://127.0.0.1:'+await app.start(),boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0];
 const post=(path,body,auth=true)=>fetch(base+'/api/'+path,{method:'POST',headers:{...(auth?{Cookie:cookie}:{}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 const profile={id:'main',model:'synthetic',apiBaseUrl:'https://synthetic.example/v1',temperature:.7,maxTokens:4000};
 assert.equal((await post('connection',{profileId:'main',apiBaseUrl:profile.apiBaseUrl})).status,200);
 const input={persona:{name:'许医生',identity:'医师'},worldbookEntries:[{book:'医院',title:'轮班',content:'BOUND_LORE'}],profile,key:'synthetic'};
 const response=await post('opening',input);assert.equal(response.status,200);assert.equal((await response.json()).opening,output);assert.equal(calls.length,1);assert.ok(JSON.stringify(calls[0].messages).includes('BOUND_LORE'));
 assert.equal((await post('opening',{...input,worldbookEntries:[{content:45}]})).status,400);assert.equal(calls.length,1);
 assert.equal((await post('opening',input,false)).status,401);assert.equal(calls.length,1);
 output='';const failure=await post('opening',input);assert.equal(failure.status,502);assert.equal((await failure.json()).code,'MODEL_EMPTY_RESPONSE');assert.equal(calls.length,2);
 }finally{if(app){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}await rm(privateDir,{recursive:true,force:true});}
});
