import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';
import {terminalPlan,parseTerminalResult} from '../server/personal-terminal.mjs';
import {wolfRequest,actWerewolf,wolfView} from '../src/domain/werewolf.ts';
import {setupV4,gameV4,whoV4} from './helpers/werewolfV4Scenario.ts';
const wire=(g,task,actor)=>{const r=wolfRequest(g,task,actor);return {task,actorIds:r.actorIds,context:{werewolf:r,traits:r.actorIds.map(id=>({id,personality:'学生，说话克制，会称老师为老师。'}))}};};
test('board has no assigned identity, each wolf keeps own third-party perspective, outputs are closed',()=>{
 const g=setupV4(16),data=wire(g,'werewolf-board','p1'),plan=terminalPlan({characters:[],world:{entries:[]}},data);assert.equal(plan.request.view.selfRole,undefined);assert.match(plan.messages[0].content,/还没有狼人杀身份/);assert.deepEqual(parseTerminalResult('{"role":"hiddenWolf"}',plan),{role:'hiddenWolf'});assert.throws(()=>parseTerminalResult('{"role":"seer"}',plan));
 let lovers=gameV4(16);const wolf=whoV4(lovers,'wolf');lovers=actWerewolf(lovers,[{type:'link',actor:whoV4(lovers,'cupid'),targets:[wolf,'player']}]);const r=wire(lovers,'werewolf-hunt',wolf),p=terminalPlan({characters:[]},r);assert.equal(p.ids.length,1);assert.equal(p.request.view.special.third,true);assert.deepEqual(parseTerminalResult('{"target":"player","reason":"player，我有个想法。"}',p),{target:'player',reason:'老师，我有个想法。'});assert.equal(wolfView(lovers,'p2').special.lovers,undefined);
 for(const mutate of [d=>d.context.werewolf.view.roles=[],d=>d.context.werewolf.view.board.extra=true,d=>d.context.werewolf.view.special.graves=[]]){const bad=structuredClone(r);mutate(bad);assert.throws(()=>terminalPlan({characters:[]},bad));}
});
test('real HTTP supports board, individual wolf, magician and Cupid requests and rejects bad input before upstream',async()=>{
 const root=resolve(import.meta.dirname,'..'),card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));let calls=0;
 const fetchImpl=async(_url,options)=>{calls++;const r=JSON.parse(JSON.parse(options.body).messages[1].content);assert.equal(r.actorIds.length,1);let answer;
  if(r.task==='werewolf-board')answer={role:r.choices[0]};else if(r.task==='werewolf-hunt')answer={target:r.choices[0],reason:'先听听大家的说法。'};else answer={targets:r.choices.slice(0,2)};
  return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});};
 const app=await createLocalServer({projectRoot:root,port:0,fetchImpl,card,channel:'test'}),port=await app.start(),base=`http://127.0.0.1:${port}`;
 try{const boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0],profile={id:'v4',apiBaseUrl:'https://synthetic.example/v1',model:'synthetic',temperature:.7,maxTokens:2000};
  assert.equal((await fetch(base+'/api/connection',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({profileId:profile.id,apiBaseUrl:profile.apiBaseUrl})})).status,200);
  const post=data=>fetch(base+'/api/personal-terminal',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({...data,profile,key:'synthetic-key'})});
  const magic=gameV4(14,'magician'),cupid=gameV4(16),normal=gameV4(),inputs=[wire(setupV4(),'werewolf-board','p1'),wire(normal,'werewolf-hunt',whoV4(normal,'wolf')),wire(magic,'werewolf-special',whoV4(magic,'magician')),wire(cupid,'werewolf-special',whoV4(cupid,'cupid'))];
  for(const input of inputs){const res=await post(input);assert.equal(res.status,200,await res.text());}assert.equal(calls,4);
  const bad=structuredClone(inputs[0]);bad.context.werewolf.view.selfRole='wolf';assert.equal((await post(bad)).status,400);assert.equal(calls,4);
 }finally{app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}
});
