import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {resolve} from 'node:path';
import {buildPersonaMessages} from '../server/ai.mjs';
import {completeNpcPersona} from '../server/npc-persona.mjs';
import {createLocalServer} from '../server/app.mjs';
import {completeNpcFixture} from './fixtures/npc-persona.ts';
const disabled={kind:'npc',worldbooks:false,preset:false,worldbookEntries:[],presetEntries:[]};
test('NPC generation has its own complete protocol and respects every reference switch including built-in lore',()=>{
 const context={...disabled,userPersona:{name:'参考玩家',background:'SELECTED_USER'},worldbookEntries:[{book:'测试',title:'规则',content:'DISABLED_WORLD'}],presetEntries:[{name:'测试',content:'DISABLED_PRESET'}]};
 const messages=buildPersonaMessages({world:'BUILTIN_LORE'},'详细设计',{name:'手填'},context),text=JSON.stringify(messages);
 assert.ok(!text.includes('700 characters'));assert.ok(!text.includes('BUILTIN_LORE'));assert.ok(!text.includes('DISABLED_WORLD'));assert.ok(!text.includes('DISABLED_PRESET'));assert.ok(text.includes('SELECTED_USER'));
 for(const word of ['4500','童年_0_12岁','恋爱特质','精神体姓名','信息素','平等与相互尊重','生理反应类','尚未经历'])assert.ok(text.includes(word),word);
 const enabled=JSON.stringify(buildPersonaMessages({world:'BUILTIN_LORE'},'详细设计',{name:'手填'},{...context,worldbooks:true,preset:true}));assert.ok(enabled.includes('BUILTIN_LORE'));assert.ok(enabled.includes('DISABLED_WORLD'));assert.ok(enabled.includes('DISABLED_PRESET'));
 const legacy=JSON.stringify(buildPersonaMessages({world:'BUILTIN_LORE'},'玩家',{name:'玩家'}));assert.ok(!legacy.includes('700 characters'));assert.ok(legacy.includes('4500'));assert.ok(legacy.includes('BUILTIN_LORE'));
 assert.throws(()=>buildPersonaMessages({},'角色',{}, {...disabled,kind:'user'}),{code:'INVALID_NPC_REFERENCES'});
});
test('complete NPC output preserves handwritten values and rejects missing fields and oversized final profiles',()=>{
 const generated=completeNpcFixture(),result=completeNpcPersona({name:'固定姓名',other:'手填备注\n信息素：无'},generated);assert.equal(result.name,'固定姓名');assert.ok(result.other.includes('手填备注'));assert.ok(result.other.includes('信息素：无'));
 assert.throws(()=>completeNpcPersona({}, {...generated,spiritAbility:''}),e=>e.code==='INCOMPLETE_NPC_PERSONA'&&e.missingNpcFields.includes('精神体能力'));
 assert.throws(()=>completeNpcPersona({}, {...generated,background:'a'.repeat(16000)}),{code:'NPC_PERSONA_TOO_LARGE'});
});
test('real persona route sends selected reference context, validates completeness, and never silently makes a second paid call',async()=>{
 const root=resolve(import.meta.dirname,'..'),privateDir=await mkdtemp(resolve(tmpdir(),'npc-generation-'));let app;const calls=[];let incomplete=false;
 try{
 const card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));
 app=await createLocalServer({projectRoot:root,privateDir,port:0,channel:'test',card,fetchImpl:async(_url,options)=>{calls.push(JSON.parse(options.body));return Response.json({choices:[{message:{content:JSON.stringify(incomplete?{name:'仅姓名'}:completeNpcFixture())}}]});}});
 const base='http://127.0.0.1:'+await app.start(),boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0],post=(body)=>fetch(base+'/api/persona',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const profile={id:'main',model:'synthetic',apiBaseUrl:'https://synthetic.example/v1',temperature:.7,maxTokens:12000};
 assert.equal((await fetch(base+'/api/connection',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({profileId:'main',apiBaseUrl:profile.apiBaseUrl})})).status,200);
 const input={wish:'图书管理员，详细人设',draft:{name:'手填姓名',other:'原有文字'},profile,key:'synthetic',npcGeneration:{...disabled,userPersona:{name:'唯一参考玩家'}}};
 const success=await post(input);assert.equal(success.status,200);const result=await success.json();assert.equal(result.persona.name,'手填姓名');assert.ok(result.persona.other.includes('原有文字'));assert.ok(result.persona.other.includes('【背景故事】'));assert.equal(calls.length,1);assert.ok(JSON.stringify(calls[0].messages).includes('唯一参考玩家'));
 incomplete=true;const failed=await post(input);assert.equal(failed.status,502);const error=await failed.json();assert.equal(error.code,'INCOMPLETE_NPC_PERSONA');assert.ok(error.missingNpcFields.includes('异能'));assert.equal(calls.length,2);
 const invalid=await post({...input,npcGeneration:{...disabled,unexpected:true}});assert.equal(invalid.status,400);assert.equal(calls.length,2);
 }finally{if(app){app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}await rm(privateDir,{recursive:true,force:true});}
});
