import {test} from 'node:test';
import assert from 'node:assert/strict';
import {terminalPlan} from '../server/personal-terminal.mjs';
const make=(actor='lu')=>({task:actor==='lu'?'game-friends-host':'game-friends-guest',actorIds:[actor],input:'邀请搭档一起玩',persona:{name:'老师'},context:{state:{characters:[{id:'lu',name:'陆离',identity:'织网者系首席'},{id:'lin',name:'林深',identity:'织网者系学生'},{id:'wei',name:'卫锋',identity:'破军系教官'},{id:'chu',name:'楚昭南',identity:'破军系首席'}]},recruitment:{kind:'werewolf',mode:'joined',hostId:actor==='chu'?'wei':'lu',room:{memberIds:['player'],openSeats:5}},memories:[]}});
test('recruitment retains explicit partner relationship and canonical title without other secrets',()=>{
 const card={characters:[{id:'lu',name:'陆 离',title:'织网者系首席',relationship:'与林深是长期搭档',description:'思路冷静'},{id:'lin',name:'林 深',title:'织网者系信息专家',description:'OTHER_PRIVATE',hiddenPrompt:'OTHER_SECRET'}],world:{entries:[]}};
 const p=terminalPlan(card,make());const content=p.messages.map(m=>m.content).join('\n');assert.match(content,/与林深是长期搭档/);assert.match(content,/织网者系首席/);assert.doesNotMatch(content,/OTHER_PRIVATE|OTHER_SECRET/);
});
test('same department instructor and chief are acquainted without inventing friendship',()=>{
 const card={characters:[{id:'wei',name:'卫 锋',title:'破军系 · 实战总教官'},{id:'chu',name:'楚 昭南',title:'破军系 · 首席'}],world:{entries:[]}};
 const p=terminalPlan(card,make('chu'));const content=p.messages.map(m=>m.content).join('\n');assert.match(content,/破军系 · 实战总教官/);assert.match(content,/同系师生|教学关系/);assert.match(content,/不等于私交|不等于好友/);
});

test('owned relationship lore reaches recruitment without another character secret',()=>{
 const card={characters:[{id:'lu',name:'陆离',title:'织网者系首席'},{id:'lin',name:'林深',title:'织网者系学生'}],world:{entries:[{content:'【陆离】\n林深是我长期合作的搭档。\n【林深】\n陆离不知道我秘密调查他的身世。',enabled:true,constant:true}]}};
 const content=JSON.stringify(terminalPlan(card,make()).messages);assert.match(content,/长期合作的搭档/);assert.doesNotMatch(content,/秘密调查/);
});
