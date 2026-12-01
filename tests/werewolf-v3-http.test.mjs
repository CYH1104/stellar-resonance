import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';
import {terminalPlan,parseTerminalResult} from '../server/personal-terminal.mjs';
import {wolfRequest,actWerewolf} from '../src/domain/werewolf.ts';
import {scenario,seat,dawn,speakAll,nominations,ballot,exile} from './helpers/werewolfScenario.ts';
const wire=(g,task,actor)=>{const r=wolfRequest(g,task,actor);return {task,actorIds:r.actorIds,context:{werewolf:r,traits:r.actorIds.map(id=>({id,personality:'学生，说话克制，称老师为老师'}))}};};
function officeScenarios(){
 const nomination=speakAll(dawn(scenario(),'p1')),campaign=nominations(nomination,['p2','p3']),election=speakAll(campaign),direction=ballot(election,{player:'p2'},true),badge=exile(direction,'p2');
 return [[nomination,'p2',{join:true}],[election,'p4',{target:'p2'}],[direction,'p2',{direction:'right'}],[badge,'p2',{target:null}]];
}
test('office planner uses the exact board rules and rejects leaked or malformed fields before a model call',()=>{
 const card={characters:[],world:{entries:[]}};
 for(const [g,actor,result] of officeScenarios()){
  const data=wire(g,'werewolf-office',actor),plan=terminalPlan(card,data);assert.deepEqual(parseTerminalResult(JSON.stringify(result),plan),result);
  assert.match(plan.messages[0].content,/3狼、3神、3民/);assert.match(plan.messages[0].content,/狼人胜利：屠边/);assert.match(plan.messages[0].content,/1\.5票/);assert.doesNotMatch(JSON.stringify(plan.messages),/"(?:actions|roles|nominations|votes)":/);
  assert.throws(()=>parseTerminalResult(JSON.stringify({...result,role:'wolf'}),plan));data.context.werewolf.view.office.ballots={p4:'p2'};assert.throws(()=>terminalPlan(card,data));
 }
 const initial=speakAll(dawn(scenario(11),'p1')),white=seat(initial,'whiteWolfKing'),hunter=seat(initial,'hunter'),campaign=nominations(initial,[white,'p4']),p=terminalPlan(card,wire(campaign,'werewolf-speak',white));
 assert.deepEqual(parseTerminalResult(JSON.stringify({explode:hunter}),p),{explode:hunter});assert.throws(()=>parseTerminalResult(JSON.stringify({explode:hunter,text:'一起走'}),p));
});
test('real HTTP route accepts every sheriff action and white wolf explosion with a single model call per response',async()=>{
 const root=resolve(import.meta.dirname,'..'),card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));let calls=0,answer;
 const fetchImpl=async(_url,options)=>{calls++;const body=JSON.parse(options.body),data=JSON.parse(body.messages[1].content);assert.equal(data.view.gameVersion,3);assert.ok(data.view.office);assert.equal(data.view.roles,undefined);return Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});};
 const app=await createLocalServer({projectRoot:root,port:0,fetchImpl,card,channel:'test'}),port=await app.start(),base=`http://127.0.0.1:${port}`;
 try{
  const boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0],profile={id:'sheriff',apiBaseUrl:'https://synthetic.example/v1',model:'synthetic-model',temperature:0.7,maxTokens:2000};
  assert.equal((await fetch(base+'/api/connection',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({profileId:profile.id,apiBaseUrl:profile.apiBaseUrl})})).status,200);
  const post=data=>fetch(base+'/api/personal-terminal',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({...data,profile,key:'synthetic-key'})});
  for(const [g,actor,result] of officeScenarios()) {answer=result;const res=await post(wire(g,'werewolf-office',actor));assert.equal(res.status,200);assert.deepEqual(await res.json(),result);}
  const initial=speakAll(dawn(scenario(11),'p1')),white=seat(initial,'whiteWolfKing'),hunter=seat(initial,'hunter'),g=nominations(initial,[white,'p4']);answer={explode:hunter};const res=await post(wire(g,'werewolf-speak',white));assert.equal(res.status,200);assert.deepEqual(await res.json(),answer);assert.equal(calls,5);
  const [nom,actor]=officeScenarios()[0];answer={join:'yes'};assert.equal((await post(wire(nom,'werewolf-office',actor))).status,502);assert.equal(calls,6);
  const invalid=wire(nom,'werewolf-office',actor);invalid.context.werewolf.view.office.roles={p2:'wolf'};assert.equal((await post(invalid)).status,400);assert.equal(calls,6);
 }finally{app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));}
});
