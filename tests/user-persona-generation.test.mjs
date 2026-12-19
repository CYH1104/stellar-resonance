import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {buildPersonaMessages} from '../server/ai.mjs';
import {completeUserPersona,userPersonaProtocol} from '../server/user-persona.mjs';
import {createLocalServer} from '../server/app.mjs';
import {withInternalPrompts} from '../server/internal-prompts.mjs';
import {completeNpcFixture} from './fixtures/npc-persona.ts';

test('user writing follows the detailed card contract and adapts the guide to player agency',()=>{
 const card={world:'USER_WORLD',characters:[{name:'PRIVATE_NPC_NAME',intro:'PRIVATE_NPC_PROFILE'}]},draft={name:'保留姓名',other:'原有备注'};
 const messages=buildPersonaMessages(card,'成年玩家，外交官',draft),text=JSON.stringify(messages);
 assert.ok(!text.includes('700 characters'));assert.ok(!text.includes('4500—7000'));assert.ok(text.includes('不设默认字数'));
 for(const field of ['spiritName','spiritAppearance','spiritPersonality','spiritAbility','pairingPreference','童年_0_12岁','家庭背景','工作行为','生理反应类','平等与相互尊重','尚未经历','由玩家决定'])assert.ok(text.includes(field),field);
 assert.ok(text.includes('USER_WORLD'));assert.ok(!text.includes('PRIVATE_NPC_PROFILE'));assert.ok(!text.includes('PRIVATE_NPC_NAME'));
 assert.deepEqual(JSON.parse(messages.at(-1).content).current.name,draft.name);
 const overridden=withInternalPrompts({'ai.1':'CUSTOM_WRITING_HINT'},()=>buildPersonaMessages(card,'玩家',draft));
 assert.equal(overridden[0].content,userPersonaProtocol);assert.ok(JSON.stringify(overridden).includes('CUSTOM_WRITING_HINT'));
});
test('user completion preserves handwritten fields, long imported text and existing partial notes while filling every section',()=>{
 const draft={name:'固定玩家',personality:'自己的性格',rawText:'手填人设'.repeat(5000),other:'自己的备注\n信息素：无\n\n【基本信息】\n年龄：26岁'},generated=completeNpcFixture();
 const value=completeUserPersona(draft,generated);
 assert.equal(value.name,draft.name);assert.equal(value.personality,draft.personality);assert.equal(value.rawText,draft.rawText);
 for(const text of ['自己的备注','信息素：无','年龄：26岁','身高：','【背景故事】','【能力技能】'])assert.ok(value.other.includes(text),text);
 assert.deepEqual(completeUserPersona(value,generated),value);
 assert.throws(()=>completeUserPersona({}, {...generated,spiritAbility:''}),e=>e.code==='INCOMPLETE_USER_PERSONA'&&e.missingUserFields.includes('精神体能力'));
 const missingAge={...generated,other:generated.other.replace('年龄：26岁','年龄：')};
 assert.throws(()=>completeUserPersona({},missingAge),e=>e.code==='INCOMPLETE_USER_PERSONA'&&e.missingUserFields.includes('其他／基本信息／年龄'));
});
test('real user route accepts detailed long output, reports exact missing items and makes one model call per request',async()=>{
 const root=resolve(import.meta.dirname,'..'),privateDir=await mkdtemp(resolve(tmpdir(),'user-persona-generation-'));let app;let incomplete=false;const calls=[];
 try{
  const card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));
  app=await createLocalServer({projectRoot:root,privateDir,port:0,channel:'test',card,fetchImpl:async(_url,options)=>{calls.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:JSON.stringify(incomplete?{name:'半成品'}:{...completeNpcFixture(),rawText:'已有人设'.repeat(5000)})}}]});}});
  const base='http://127.0.0.1:'+await app.start(),boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0];
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const profile={id:'main',model:'synthetic',apiBaseUrl:'https://synthetic.example/v1',temperature:.7,maxTokens:12000};
  assert.equal((await post('/api/connection',{profileId:'main',apiBaseUrl:profile.apiBaseUrl})).status,200);
  const input={wish:'成年外交官，详细玩家人设',draft:{name:'手填玩家',other:'保留备注',rawText:'已有人设'.repeat(5000)},profile,key:'synthetic'};
  const response=await post('/api/persona',input);assert.equal(response.status,200);const value=(await response.json()).persona;
  assert.equal(value.name,'手填玩家');assert.equal(value.rawText,input.draft.rawText);assert.ok(value.other.includes('保留备注'));assert.ok(value.other.includes('【背景故事】'));assert.equal(calls.length,1);
  incomplete=true;const failed=await post('/api/persona',input);assert.equal(failed.status,502);const error=await failed.json();assert.equal(error.code,'INCOMPLETE_USER_PERSONA');assert.ok(error.missingUserFields.includes('精神体能力'));assert.ok(error.missingUserFields.includes('其他／家庭背景'));assert.ok(!('persona' in error));assert.equal(calls.length,2);
  assert.equal((await post('/api/persona',{...input,wish:' '})).status,400);assert.equal(calls.length,2);
 }finally{if(app){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}}
});
