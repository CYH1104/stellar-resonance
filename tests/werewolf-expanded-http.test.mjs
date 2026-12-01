import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';
import {createWerewolf,werewolfRoles,wolfRequest,actWerewolf,isWolf} from '../src/domain/werewolf.ts';
import {terminalPlan,parseTerminalResult} from '../server/personal-terminal.mjs';
const anchor={key:'opening:test',turnId:'',variantId:'',path:['test']};
function game(n=12){const g=createWerewolf(Array.from({length:n},(_,i)=>({id:i?'p'+i:'player',name:'座位'+i})),anchor,'今天');// Keep fixed seats in rule scenarios; random seating is tested separately.
 const fixed=g;fixed.seats.sort((a,b)=>(a.id==='player'?-1:b.id==='player'?1:Number(a.id.slice(1))-Number(b.id.slice(1))));
 g.version=2;delete g.board;const roles=werewolfRoles(n,2);roles.splice(roles.indexOf('villager'),1);g.roles=['villager',...roles];return g;}
const who=(g,role)=>g.seats[g.roles.indexOf(role)].id;
const wire=(g,task,actor)=>{const r=wolfRequest(g,task,actor);return {task,actorIds:r.actorIds,context:{werewolf:r,traits:r.actorIds.map(id=>({id,personality:'合成性格'}))}};};
test('HTTP accepts guard, hunter, wolf king and more than six seats using one private model call per action',async()=>{
 const root=resolve(import.meta.dirname,'..'),card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));let calls=0,invalid=false;
 const fetchImpl=async(_url,options)=>{calls++;const body=JSON.parse(options.body),r=JSON.parse(body.messages[1].content);assert.equal(r.view.roles,undefined);assert.equal(r.view.victim,undefined);assert.ok(body.messages[0].content.includes('无警长、无自爆'));assert.ok(!body.messages[0].content.includes('网易'));
 const result=r.task==='werewolf-council'?{opinions:r.actorIds.map(id=>({id,target:r.choices[0],reason:'判断'})),target:r.choices[0]}:{target:invalid?'missing':r.choices[0]};return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});};
 const app=await createLocalServer({projectRoot:root,port:0,fetchImpl,card,channel:'test'}),port=await app.start(),base=`http://127.0.0.1:${port}`;
 try{const boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0],profile={id:'expanded',apiBaseUrl:'https://synthetic.example/v1',model:'synthetic-model',temperature:0.7,maxTokens:2000};
 assert.equal((await fetch(base+'/api/connection',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({profileId:profile.id,apiBaseUrl:profile.apiBaseUrl})})).status,200);
 const post=async data=>fetch(base+'/api/personal-terminal',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({...data,profile,key:'synthetic-key'})});
 let g=game(),hunter=who(g,'hunter'),king=who(g,'wolfKing'),wolves=g.seats.filter((p,i)=>isWolf(g.roles[i])).map(p=>p.id);
 let r=await post(wire(g,'werewolf-guard',who(g,'guard')));assert.equal(r.status,200);assert.equal((await r.json()).target,'player');
 g=actWerewolf(g,[{type:'council',opinions:wolves.map(id=>({id,target:hunter,reason:'判断'})),target:hunter},{type:'inspect',actor:who(g,'seer'),target:'player'},{type:'guard',actor:who(g,'guard'),target:null},{type:'medicine',actor:who(g,'witch'),save:false,poison:null},{type:'dawn'}]);
 r=await post(wire(g,'werewolf-shoot',hunter));assert.equal(r.status,200);
 g=actWerewolf(g,[{type:'shoot',actor:hunter,target:king}]);r=await post(wire(g,'werewolf-shoot',king));assert.equal(r.status,200);
 const large=game(16);r=await post(wire(large,'werewolf-council',who(large,'wolf')));assert.equal(r.status,200);assert.equal((await r.json()).opinions.length,5);assert.equal(calls,4);
 invalid=true;r=await post(wire(g,'werewolf-shoot',king));assert.equal(r.status,502);assert.equal(calls,5);assert.ok(!(await r.text()).includes('synthetic-key'));
 }finally{app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));}
});
test('direct invitation planner accepts the sixteenth seat and refuses a seventeenth',()=>{
 const g=game(16),characters=g.seats.slice(1).map(p=>({...p,identity:'学生'})),card={characters,world:{entries:[]}};
 const data={task:'game-friends-guest',actorIds:['p15'],persona:{name:'玩家'},input:'一起玩',context:{state:{characters},recruitment:{kind:'werewolf',mode:'joined',hostId:'player',room:{memberIds:g.seats.slice(0,-1).map(p=>p.id),openSeats:1}},memories:[]}};
 const plan=terminalPlan(card,data);assert.deepEqual(parseTerminalResult('{"id":"p15","accepted":true,"reply":"参加"}',plan),{id:'p15',accepted:true,reply:'参加'});
 data.context.recruitment.room.memberIds=g.seats.map(p=>p.id);assert.throws(()=>terminalPlan(card,data));data.context.recruitment.kind='mahjong';assert.throws(()=>terminalPlan(card,data));
});
