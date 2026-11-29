import test from 'node:test';import assert from 'node:assert/strict';
import {terminalPlan} from '../server/personal-terminal.mjs';
import {blankPersona} from '../src/domain/persona.ts';
const id='npc-00000000-0000-4000-8000-000000000001',other='npc-00000000-0000-4000-8000-000000000002';
const profile=(id,name,secret)=>({version:1,id,persona:{...blankPersona(),name,background:secret}});
const card={characters:[],world:{name:'世界',entries:[]}};
function request(){return {task:'friend',actorIds:[id],input:'你好',persona:{...blankPersona(),name:'玩家'},context:{state:{characters:[{id,name:'林星',present:false},{id:other,name:'另一个',present:false}]},audience:['player',id],npcProfiles:[profile(id,'林星','OWN_NPC_DETAILS'),profile(other,'另一个','UNINVOLVED_SECRET')]}};}
test('friend and chat receive the selected local NPC profile, never another NPC profile',()=>{for(const task of ['friend','chat']){const data=request();data.task=task;const plan=terminalPlan(card,data);const text=JSON.stringify(plan.messages);assert.ok(text.includes('OWN_NPC_DETAILS'));assert.ok(!text.includes('UNINVOLVED_SECRET'));}});
test('local profiles cannot overwrite server characters or use mismatched names and unknown formats',()=>{assert.throws(()=>terminalPlan({ ...card,characters:[{id,name:'林星',present:false}]},request()));for(const mutate of [d=>d.context.npcProfiles[0].persona.name='别人',d=>d.context.npcProfiles[0].version=2]){const d=request();mutate(d);assert.throws(()=>terminalPlan(card,d));}});
test('specialized landlord and mahjong routes accept NPC metadata without exposing nonparticipants',()=>{
 const outsider='npc-00000000-0000-4000-8000-000000000003',roster=[{id,name:'林星',present:false},{id:other,name:'另一位',present:false},{id:outsider,name:'未参加',present:false}],third={id:'c',name:'丙',present:false};
 for(const task of ['party-landlord-style','party-mahjong-style']){const npcs=task==='party-landlord-style'?roster.slice(0,2):[...roster.slice(0,2),third],participants=[{id:'player',name:'玩家'},...npcs.map(({id,name})=>({id,name}))],party={kind:task==='party-landlord-style'?'landlord':'mahjong',participants,...(task==='party-landlord-style'?{missingTolerances:participants.map(p=>p.id)}:{})};
 const data={task,actorIds:npcs.map(a=>a.id),input:'开局',persona:{...blankPersona(),name:'玩家'},context:{state:{characters:[...roster,third]},audience:participants.map(p=>p.id),party,npcProfiles:[profile(id,'林星','OWN_GAME_PERSONA'),profile(outsider,'未参加','UNINVOLVED_SECRET')]}};
 const text=JSON.stringify(terminalPlan(card,data).messages);assert.ok(text.includes('OWN_GAME_PERSONA'));assert.ok(!text.includes('UNINVOLVED_SECRET'));data.context.npcProfiles=[];assert.doesNotThrow(()=>terminalPlan(card,data));
 }
});

test('automatic social review includes authored local NPCs and their relationship references',()=>{
 const d=request();d.task='main-auto';d.mode='story-first';d.context.story='林星与玩家是多年恋人，今天见面时交换了终端码。';d.context.allowSocial=true;d.context.mainContext={initialized:true,groups:[],newGroupIds:['g1','g2','g3','g4','g5'],friendIds:[],courses:[]};const plan=terminalPlan(card,d);assert.ok(plan.roster.some(a=>a.id===id));assert.ok(JSON.stringify(plan.messages).includes('OWN_NPC_DETAILS'));assert.ok(JSON.stringify(plan.messages).includes('friendRequests'));
});

test('automatic review handles more than fifty registered NPCs while individual conversations retain their limit',()=>{
 const d=request();d.task='main-auto';d.mode='story-first';d.context.story='玩家在学院里生活。';d.context.allowSocial=true;d.context.mainContext={initialized:true,groups:[],newGroupIds:['g1','g2','g3','g4','g5'],friendIds:[],courses:[]};d.context.state.characters=Array.from({length:51},(_,i)=>({id:'npc-00000000-0000-4000-8000-'+String(i).padStart(12,'0'),name:'NPC'+i,present:false}));d.actorIds=d.context.state.characters.map(a=>a.id);d.context.npcProfiles=d.context.state.characters.map(a=>profile(a.id,a.name,'角色资料'));assert.equal(terminalPlan(card,d).ids.length,51);d.task='chat';assert.throws(()=>terminalPlan(card,d));
});
