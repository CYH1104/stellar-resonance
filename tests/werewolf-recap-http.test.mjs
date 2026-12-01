import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';
import {terminalPlan,parseTerminalResult} from '../server/personal-terminal.mjs';
import {wolfRequest} from '../src/domain/werewolf.ts';
import {recapGame} from './helpers/werewolfRecapScenario.ts';
const wire=(actor)=>{const r=wolfRequest(recapGame(),'werewolf-recap',actor);return {task:r.task,actorIds:r.actorIds,context:{werewolf:r,traits:[{id:actor,personality:'学生，说话克制，会称老师为老师。'}]}};};
test('postgame planner includes the dead speaker and own decisions, distinguishes hindsight, and sanitizes visible IDs',()=>{
 const data=wire('p3'),plan=terminalPlan({characters:[],world:{entries:[]}},data);
 assert.match(plan.messages[0].content,/第一天被投票出局/);assert.match(plan.messages[0].content,/狼人也坦诚/);assert.match(plan.messages[0].content,/当时知道的和事后/);
 const payload=JSON.parse(plan.messages[1].content);assert.deepEqual(payload.recap.elimination,{day:1,cause:'vote'});assert.equal(payload.view.revealedRoles.length,6);assert.doesNotMatch(JSON.stringify(payload),/"(?:actions|roles|votes)":/);
 assert.deepEqual(parseTerminalResult('{"text":"player，我当时想错了。"}',plan),{text:'老师，我当时想错了。'});assert.throws(()=>parseTerminalResult('{"text":"结果","secret":"x"}',plan));
 data.context.werewolf.view.phase='speech';assert.throws(()=>terminalPlan({characters:[]},data));
});
test('real recap HTTP calls once per dead actor, rejects incomplete/leaked input before upstream, and never retries malformed output',async()=>{
 const root=resolve(import.meta.dirname,'..'),card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));let calls=0,answer={text:'老师，当时我真觉得自己能解释清楚。'};
 const fetchImpl=async(_url,options)=>{calls++;const data=JSON.parse(JSON.parse(options.body).messages[1].content);assert.equal(data.view.phase,'complete');assert.equal(data.view.revealedRoles.length,6);return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});};
 const app=await createLocalServer({projectRoot:root,port:0,fetchImpl,card,channel:'test'}),port=await app.start(),base=`http://127.0.0.1:${port}`;
 try{
  const boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0],profile={id:'recap',apiBaseUrl:'https://synthetic.example/v1',model:'synthetic',temperature:.7,maxTokens:2000};
  assert.equal((await fetch(base+'/api/connection',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({profileId:profile.id,apiBaseUrl:profile.apiBaseUrl})})).status,200);
  const post=data=>fetch(base+'/api/personal-terminal',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({...data,profile,key:'synthetic-key'})});
  for(const actor of ['p1','p3']){const res=await post(wire(actor));assert.equal(res.status,200);assert.deepEqual(await res.json(),answer);}assert.equal(calls,2);
  for(const mutate of [d=>d.context.werewolf.view.phase='speech',d=>d.context.werewolf.recap.actions=[],d=>d.context.werewolf.view.revealedRoles[0].role='wolf']){const d=wire('p3');mutate(d);assert.equal((await post(d)).status,400);}assert.equal(calls,2);
  answer={text:'错误回复',target:'p1'};assert.equal((await post(wire('p3'))).status,502);assert.equal(calls,3);
 }finally{app.server.closeAllConnections();await new Promise(r=>app.server.close(r));}
});
