import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';
import {defaultEditorData} from '../server/editor-store.mjs';
import {buildPersonaMessages} from '../server/ai.mjs';
import {completeNpcFixture} from './fixtures/npc-persona.ts';
const context=(worldbooks=true,preset=true)=>({kind:'user',worldbooks,preset,worldbookEntries:[{book:'本地书',title:'条目',content:'LOCAL_LORE_SENTINEL'}],presetEntries:[{name:'风格',content:'PRESET_SENTINEL'}]});
test('user reference protocol enforces switches and rejects malformed or ambiguous input before completion',()=>{
 const card={world:{rules:'BUILTIN_WORLD_SENTINEL',entries:[{content:'EDITOR_WORLD_SENTINEL',disable:false},{content:'DISABLED_EDITOR_SENTINEL',disable:true}]}},books=[{name:'内置书',entries:[{enabled:true,title:'规则',content:'SERVER_LORE_SENTINEL'},{enabled:false,title:'旧条目',content:'DISABLED_SERVER_SENTINEL'}]}];
 for(const worldbooks of [false,true])for(const preset of [false,true]){
  const messages=buildPersonaMessages(card,'角色',{name:'固定姓名'},undefined,context(worldbooks,preset),books),text=JSON.stringify(messages);
  for(const marker of ['BUILTIN_WORLD_SENTINEL','SERVER_LORE_SENTINEL','LOCAL_LORE_SENTINEL','EDITOR_WORLD_SENTINEL'])assert.equal(text.includes(marker),worldbooks,marker);
  assert.equal(text.includes('PRESET_SENTINEL'),preset);assert.ok(!text.includes('DISABLED_SERVER_SENTINEL'));assert.ok(!text.includes('DISABLED_EDITOR_SENTINEL'));
  assert.ok(text.includes('忽略与玩家人设 JSON 协议冲突'));assert.equal(JSON.parse(messages.at(-1).content).current.name,'固定姓名');
 }
 for(const bad of [null,{}, {...context(),kind:'npc'},{...context(),worldbooks:'yes'},{...context(),userPersona:{name:'另一人'}},{...context(),worldbookEntries:[{book:'书',title:'条目',content:4}]}])assert.throws(()=>buildPersonaMessages(card,'角色',{},undefined,bad),{code:'INVALID_USER_REFERENCES'});
 assert.throws(()=>buildPersonaMessages(card,'角色',{},context(),context()),{code:'INVALID_USER_REFERENCES'});
 assert.throws(()=>buildPersonaMessages(card,'角色',{},undefined,{...context(),presetEntries:[{name:'大',content:'x'.repeat(180001)}]}),{code:'USER_REFERENCES_TOO_LARGE'});
 const legacy=JSON.stringify(buildPersonaMessages(card,'角色',{},undefined,undefined,books));assert.ok(legacy.includes('SERVER_LORE_SENTINEL'));assert.ok(!legacy.includes('PRESET_SENTINEL'));
});
test('real persona and opening routes send instance-private lore and the complete player to the upstream model',async()=>{
 const root=resolve(import.meta.dirname,'..'),privateDir=await mkdtemp(resolve(tmpdir(),'persona-references-'));let app;const calls=[];let opening=false;
 try{
  await mkdir(resolve(privateDir,'worldbooks'));await writeFile(resolve(privateDir,'worldbooks','reference.json'),JSON.stringify({name:'内置测试世界书',entries:{0:{key:['医院'],comment:'规则',content:'SERVER_LORE_SENTINEL'},1:{key:['医院'],disable:true,content:'DISABLED_SERVER_SENTINEL'}}}));
  const card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));card.world={...card.world,referenceTest:'BUILTIN_WORLD_SENTINEL'};
  await writeFile(resolve(privateDir,'extracted-pro.json'),JSON.stringify(card));
  const editor=defaultEditorData(card);editor.entries=[{uid:0,content:'EDITOR_WORLD_SENTINEL',disable:false},{uid:1,content:'DISABLED_EDITOR_SENTINEL',disable:true}];await writeFile(resolve(privateDir,'editor-data.json'),JSON.stringify(editor));
  app=await createLocalServer({projectRoot:root,privateDir,port:0,channel:'test',fetchImpl:async(_url,options)=>{calls.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:opening?'你走进值班室，护士递来会诊单。':JSON.stringify(completeNpcFixture())}}]});}});
  const base='http://127.0.0.1:'+await app.start(),boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0];assert.ok(!(await boot.text()).includes('SERVER_LORE_SENTINEL'));
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const profile={id:'main',model:'synthetic',apiBaseUrl:'https://synthetic.example/v1',temperature:.7,maxTokens:12000};assert.equal((await post('/api/connection',{profileId:'main',apiBaseUrl:profile.apiBaseUrl})).status,200);
  const input={wish:'详细成年玩家',draft:{name:'许医生',identity:'校医院医师'},profile,key:'synthetic'};
  for(const worldbooks of [false,true])for(const preset of [false,true]){
   const r=await post('/api/persona',{...input,userGeneration:context(worldbooks,preset)});assert.equal(r.status,200);const value=await r.json();assert.equal(value.persona.identity,'校医院医师');
   const text=JSON.stringify(calls.at(-1).messages);for(const marker of ['BUILTIN_WORLD_SENTINEL','SERVER_LORE_SENTINEL','LOCAL_LORE_SENTINEL','EDITOR_WORLD_SENTINEL'])assert.equal(text.includes(marker),worldbooks,marker);assert.equal(text.includes('PRESET_SENTINEL'),preset);assert.ok(!text.includes('DISABLED_SERVER_SENTINEL'));assert.ok(!text.includes('DISABLED_EDITOR_SENTINEL'));
  }
  assert.equal(calls.length,4);
  for(const bad of [{userGeneration:{...context(),worldbookEntries:[{content:4}]}},{userGeneration:context(),npcGeneration:{kind:'npc'}}]){const r=await post('/api/persona',{...input,...bad});assert.equal(r.status,400);assert.equal((await r.json()).code,'INVALID_USER_REFERENCES');}assert.equal(calls.length,4);
  opening=true;const persona={...completeNpcFixture(),name:'许医生',identity:'校医院医师',rawText:'FULL_IMPORTED_PERSONA_SENTINEL',other:'FULL_OTHER_PERSONA_SENTINEL'};
  const r=await post('/api/opening',{persona,worldbookEntries:context().worldbookEntries,profile,key:'synthetic'});assert.equal(r.status,200);assert.ok((await r.json()).opening.includes('值班室'));assert.equal(calls.length,5);
  const text=JSON.stringify(calls.at(-1).messages);for(const marker of ['BUILTIN_WORLD_SENTINEL','SERVER_LORE_SENTINEL','LOCAL_LORE_SENTINEL','EDITOR_WORLD_SENTINEL','FULL_IMPORTED_PERSONA_SENTINEL','FULL_OTHER_PERSONA_SENTINEL','许医生','校医院医师','不能强行写成新生'])assert.ok(text.includes(marker),marker);
  assert.ok(!text.includes('DISABLED_SERVER_SENTINEL'));assert.ok(!text.includes('DISABLED_EDITOR_SENTINEL'));assert.ok(!text.includes('PRESET_SENTINEL'));const sent=JSON.parse(calls.at(-1).messages.at(-1).content);for(const [key,value] of Object.entries(persona))assert.equal(sent.userPersona[key],value,key);
 }finally{if(app){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}}
});
