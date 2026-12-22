import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adaptStateOutput,outputManifest} from '../server/state-output.mjs';
import {cleanCustomStatusConfig,cleanCustomStatusValue} from '../src/domain/customStatus.ts';
import {applyMvu} from '../src/domain/mvu.ts';
import {newSession,stateAt,finishVariant,backup,parseBackup,defaults} from '../src/domain/story.ts';

const path='/custom/assistant/archive/character-details';
const field={id:'details',path,label:'角色详情',kind:'list',guidance:'每个角色一项，多行完整档案。'};
const config=cleanCustomStatusConfig({enabled:true,showSidebar:false,showFloors:false,fields:[],skin:'native',panels:[{id:'archive',name:'角色档案',config:{enabled:true,showSidebar:true,showFloors:true,skin:'archive',fields:[field]}}]});
const detail='角色甲 | 舰队工程师（当前不在场）\n'+('检修记录：完成引擎维护，等待下一次调度。\n'.repeat(20));
function run(value,action='set'){
 const state={player:{id:'player',name:'玩家',present:true},characters:[],variables:{assistant:{archive:{'character-details':[]}}}};
 const warnings=[],options={requestId:'long-list',customStatusConfig:config};
 const result=adaptStateOutput({schemaVersion:'state-output-v1',requestId:'long-list',event:'更新档案',presentCharacterIds:[],characters:[],customUpdates:[{path,action,value,reason:'依据本轮明确记录更新完整角色档案。'}]},state,options,code=>warnings.push(code));
 return {state,options,warnings,result};
}
test('multi-line list entries over 200 characters update atomically and survive backup',()=>{
 assert.ok(detail.length>200&&detail.length<2000);
 const {state,options,warnings,result}=run([detail]);
 assert.ok(!warnings.includes('STATE_CUSTOM_REJECTED'),'long configured list must not reject the entire MVU transaction');
 assert.deepEqual(cleanCustomStatusValue(field,[detail]),[detail]);
 const next=applyMvu(state,result.raw.mvu);assert.deepEqual(next.variables.assistant.archive['character-details'],[detail]);
 assert.equal(outputManifest(state,options).customVariableSchema[path].itemMaxLength,2000);
 const session=newSession('回归测试',{name:'玩家',appearance:'',personality:'',background:''},'');session.initial=next;session.customStatusConfig=config;
 assert.deepEqual(parseBackup(backup({version:1,sessions:[session],preferences:defaults()})).sessions[0].initial.variables,next.variables);
});
test('append supports long list entries while invalid types and oversized values stay rejected',()=>{
 const {state,warnings,result}=run(detail,'add');assert.ok(!warnings.includes('STATE_CUSTOM_REJECTED'));assert.deepEqual(applyMvu(state,result.raw.mvu).variables.assistant.archive['character-details'],[detail]);
 for(const value of [['x'.repeat(2001)],[{text:detail}]]){const bad=run(value);assert.ok(bad.warnings.includes('STATE_CUSTOM_REJECTED'));assert.equal(bad.result.raw.mvu,undefined);}
 assert.throws(()=>cleanCustomStatusValue({...field,kind:'tags'},[detail]));
});
test('recreates configured panel paths when an earlier whole-custom MVU snapshot removed them',()=>{
 const session=newSession('恢复状态栏',{name:'玩家',appearance:'',personality:'',background:''},'');session.customStatusConfig=config;session.initial={player:{id:'player',name:'玩家',present:true},characters:[],variables:{'时间地点':{地点:'教官公寓'}}};
 const state=stateAt(session),warnings=[];
 const raw={schemaVersion:'state-output-v1',requestId:'long-list',event:'恢复状态栏',presentCharacterIds:[],characters:[],customUpdates:[{path,value:[detail],action:'set',reason:'正文和已有记录明确了角色的孕育详情。'}]};
 const result=adaptStateOutput(raw,state,{requestId:'long-list',customStatusConfig:config},code=>warnings.push(code));
 assert.ok(!warnings.includes('STATE_CUSTOM_REJECTED'));
 assert.deepEqual(result.raw.mvu,[{op:'replace',path:'/custom',value:{'时间地点':{地点:'教官公寓'},assistant:{archive:{'character-details':[detail]}}}}]);
 const replay=applyMvu(state,result.raw.mvu);assert.deepEqual(replay.variables.assistant.archive['character-details'],[detail]);
});
test('keeps a previously populated configured list when later full custom snapshots omit its path',()=>{
 const session=newSession('保留状态栏档案',{name:'玩家',appearance:'',personality:'',background:''},'');session.customStatusConfig=config;
 session.initial={player:{id:'player',name:'玩家',present:true},characters:[],variables:{assistant:{archive:{'character-details':[detail]}}}};
 const variant={id:'replace-custom',text:'剧情',status:'incomplete',createdAt:''};session.turns.push({id:'replace-custom-turn',input:'继续',variants:[variant],selected:0});
 finishVariant(session,0,variant,{event:'其他变量按正文重建',mvu:[{op:'replace',path:'/custom',value:{'时间地点':{地点:'公寓'}}}]});
 assert.deepEqual(stateAt(session).variables.assistant.archive['character-details'],[detail]);
});
