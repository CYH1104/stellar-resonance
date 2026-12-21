import 'fake-indexeddb/auto';
import {beforeEach,describe,expect,it} from 'vitest';
import {applyMvu,dataFromState} from '../src/domain/mvu';
import {cleanCustomStatusConfig,customStatusDisplay,customStatusFields,customStatusPanels,customStatusValue,initializeCustomStatusVariables} from '../src/domain/customStatus';
import {CustomStatusLibrary,customStatusLibraryDatabase} from '../src/storage/customStatusLibrary';
import {backup,defaults,newSession,parseBackup} from '../src/domain/story';
import {cleanBackupArchive,cloudBackupArchive} from '../src/domain/backupArchive';
import {sessionConfigurationPatch} from '../src/domain/sessionSettings';

const config={enabled:true,showSidebar:true,showFloors:true,skin:'native' as const,fields:[
 {id:'hp',path:'/custom/status/hp',label:'体力',kind:'progress' as const,min:0,max:100},
 {id:'mood',path:'/custom/status/mood',label:'心情',kind:'enum' as const,options:['平静','开心']},
 {id:'tags',path:'/custom/status/tags',label:'标签',kind:'tags' as const},
]};
const state={player:{id:'player',name:'玩家',present:true},characters:[],variables:initializeCustomStatusVariables({},config.fields)};

describe('custom status data and backup-safe configuration',()=>{
 it('validates paths and field types, then initializes missing nested state once',()=>{
  const clean=cleanCustomStatusConfig(config),variables=initializeCustomStatusVariables({},clean.fields);
  expect(variables).toEqual({status:{hp:0,mood:'平静',tags:[]}});
  expect(customStatusValue(state,'/custom/status/hp')).toBe(0);
  expect(customStatusValue(dataFromState(state),'/custom/status/mood')).toBe('平静');
  expect(()=>cleanCustomStatusConfig({...config,unexpected:true})).toThrow();
  expect(()=>cleanCustomStatusConfig({...config,fields:[{id:'code',path:'/custom/终端码/player',label:'码',kind:'text'}]})).toThrow();
  expect(()=>cleanCustomStatusConfig({...config,fields:[{id:'bad',path:'/custom/status//hp',label:'空路径',kind:'text'}]})).toThrow();
 });

 it('applies status edits through validated MVU operations',()=>{
  const updated=applyMvu(state,[{op:'replace',path:'/custom/status/hp',value:65},{op:'replace',path:'/custom/status/mood',value:'开心'},{op:'add',path:'/custom/status/tags/-',value:'已休息'}]);
  expect(updated.variables).toEqual({status:{hp:65,mood:'开心',tags:['已休息']}});
  const removed=applyMvu(updated,[{op:'remove',path:'/custom/status/tags/0'},{op:'remove',path:'/custom/status/mood'}]);
  expect(removed.variables).toEqual({status:{hp:65,tags:[]}});
 });
 it('keeps multiple independent panels, initializes every panel field, and rejects collisions',()=>{
  const multi=cleanCustomStatusConfig({enabled:true,showSidebar:false,showFloors:false,skin:'native',fields:[],panels:[
   {id:'ship',name:'飞船状态',config:{enabled:true,showSidebar:true,showFloors:false,skin:'terminal',fields:[{id:'fuel',path:'/custom/ship/fuel',label:'燃料',kind:'number',min:0,max:100}]}},
   {id:'base',name:'基地资源',config:{enabled:true,showSidebar:false,showFloors:true,skin:'archive',fields:[{id:'food',path:'/custom/base/food',label:'粮食',kind:'number',min:0}]}}
  ]});
  expect(customStatusPanels(multi).map(panel=>panel.name)).toEqual(['飞船状态','基地资源']);
  expect(customStatusFields(multi).map(field=>field.path)).toEqual(['/custom/ship/fuel','/custom/base/food']);
  expect(initializeCustomStatusVariables({},customStatusFields(multi))).toEqual({ship:{fuel:0},base:{food:0}});
  expect(()=>cleanCustomStatusConfig({...multi,panels:[...multi.panels!,{id:'copy',name:'重复字段',config:{enabled:true,showSidebar:true,showFloors:true,skin:'native',fields:[{id:'same',path:'/custom/ship/fuel',label:'冲突',kind:'text'}]}}]})).toThrow();
 });
 it('persists the body-tail choice and keeps it exclusive from sidebar and floor placement',()=>{
  const config=cleanCustomStatusConfig({enabled:true,showSidebar:true,showFloors:true,appendToStory:true,skin:'native',fields:[{id:'fuel',path:'/custom/ship/fuel',label:'燃料',kind:'number'}]});
  expect(config.appendToStory).toBe(true);
  expect(cleanCustomStatusConfig(config).appendToStory).toBe(true);
  expect(cleanCustomStatusConfig({...config,appendToStory:false}).appendToStory).toBeUndefined();
  expect(()=>cleanCustomStatusConfig({...config,appendToStory:'yes' as any})).toThrow();
 });
 it('stores a global all-status-bars body-tail switch on the save config',()=>{
  const config=cleanCustomStatusConfig({enabled:true,showSidebar:true,showFloors:true,appendAllToStory:true,skin:'native',fields:[],panels:[{id:'ship',name:'飞船',config:{enabled:true,showSidebar:true,showFloors:true,skin:'native',fields:[{id:'fuel',path:'/custom/ship/fuel',label:'燃料',kind:'number'}]}}]});
  expect(config.appendAllToStory).toBe(true);
  expect(cleanCustomStatusConfig(config).appendAllToStory).toBe(true);
 });
 it('shows an explicit pending label for empty AI-created text fields',()=>{
  expect(customStatusDisplay({id:'pregnancy',path:'/custom/status/pregnancy',label:'孕育情况',kind:'text'},'')).toBe('尚未记录');
 });
 it('validates AI supplied first values and saves them into the first rendered panel state',()=>{
  const session=newSession('初始状态测试',{name:'玩家',appearance:'',personality:'',background:''},''),preferences=defaults();
  const blankConfig=cleanCustomStatusConfig({enabled:true,showSidebar:true,showFloors:true,skin:'native',fields:[],panels:[{id:'pregnancy',name:'孕育状态档案',config:{enabled:true,showSidebar:true,showFloors:true,skin:'native',fields:[
   {id:'characters',path:'/custom/assistant/pregnancy/characters',label:'孕育角色',kind:'tags'},
   {id:'details',path:'/custom/assistant/pregnancy/details',label:'孕育详情',kind:'text'},
   {id:'risk',path:'/custom/assistant/pregnancy/risk',label:'风险情况',kind:'enum',options:['稳定','需观察']},
   {id:'month',path:'/custom/assistant/pregnancy/month',label:'孕月',kind:'number',min:0,max:12}
  ]}}]});
  session.customStatusConfig=blankConfig;session.initial.variables=initializeCustomStatusVariables(session.initial.variables,customStatusFields(blankConfig));(session.initial.variables as any).assistant.pregnancy.month=4;
  const config=cleanCustomStatusConfig({enabled:true,showSidebar:true,showFloors:true,skin:'native',fields:[],panels:[{id:'pregnancy',name:'孕育状态档案',config:{enabled:true,showSidebar:true,showFloors:true,skin:'native',fields:[
   {id:'characters',path:'/custom/assistant/pregnancy/characters',label:'孕育角色',kind:'tags',initialValue:['卫锋','秦宸']},
   {id:'details',path:'/custom/assistant/pregnancy/details',label:'孕育详情',kind:'text',initialValue:'卫锋：9个月，胎儿1个；秦宸：2个月，胎儿1个。'},
   {id:'risk',path:'/custom/assistant/pregnancy/risk',label:'风险情况',kind:'enum',options:['稳定','需观察'],initialValue:'稳定'},
   {id:'month',path:'/custom/assistant/pregnancy/month',label:'孕月',kind:'number',min:0,max:12,initialValue:9}
  ]}}]});
  const patch=sessionConfigurationPatch(session,{id:session.id,ids:[],before:[],customStatusConfig:config,beforeCustomStatusConfig:blankConfig},preferences);
  expect(patch.initial?.variables).toEqual({assistant:{pregnancy:{characters:['卫锋','秦宸'],details:'卫锋：9个月，胎儿1个；秦宸：2个月，胎儿1个。',risk:'稳定',month:4}}});
  expect(customStatusDisplay(config.panels![0].config.fields[1]!,(patch.initial?.variables as any).assistant.pregnancy.details)).toContain('9个月');
  expect(()=>cleanCustomStatusConfig({...config,panels:[{...config.panels![0]!,config:{...config.panels![0]!.config,fields:[{id:'fuel',path:'/custom/ship/fuel',label:'燃料',kind:'progress',min:0,max:100,initialValue:101}]}}]})).toThrow();
 });
 it('round-trips the active status configuration and initialized fields through a save backup',()=>{
  const session=newSession('状态测试',{name:'玩家',appearance:'',personality:'',background:''},'');
  const clean=cleanCustomStatusConfig(config);session.customStatusConfig=clean;session.initial.variables=initializeCustomStatusVariables(session.initial.variables,clean.fields);
  const parsed=parseBackup(backup({version:1,sessions:[session],preferences:defaults()}));
  expect(parsed.sessions[0].customStatusConfig).toEqual(clean);
  expect(parsed.sessions[0].initial.variables).toEqual(session.initial.variables);
  expect(()=>parseBackup(backup({version:1,sessions:[{...session,customStatusConfig:{...clean,unknown:true} as any}],preferences:defaults()}))).toThrow();
 });
 it('preserves templates in local and cloud backup archives and rejects malformed template data',()=>{
  const templates=[{id:'hp',name:'状态卡',config}];
  expect(cleanBackupArchive({version:1,customStatusTemplates:templates}).customStatusTemplates).toEqual(templates);
  expect(cloudBackupArchive({version:1,customStatusTemplates:templates}).customStatusTemplates).toEqual(templates);
  expect(()=>cleanBackupArchive({version:1,customStatusTemplates:[...templates,...templates]})).toThrow();
  expect(()=>cleanBackupArchive({version:1,customStatusTemplates:templates,unexpected:true})).toThrow();
 });
});

describe('browser-wide custom status template library',()=>{
 beforeEach(async()=>{await new Promise<void>(resolve=>{const request=indexedDB.deleteDatabase(customStatusLibraryDatabase);request.onsuccess=request.onerror=request.onblocked=()=>resolve();});});
 it('merges one IndexedDB transaction, preserves duplicates by default and rejects unknown formats',async()=>{
  const library=new CustomStatusLibrary(),one={id:'one',name:'体力模板',config};
  expect(await library.merge([one])).toEqual({added:1,updated:0,skipped:0});
  expect(await library.merge([one,{id:'two',name:'心情模板',config}])).toEqual({added:1,updated:0,skipped:1});
  expect((await library.list()).map(row=>row.id)).toEqual(['one','two']);
  const snapshot=await library.export();expect(JSON.parse(snapshot).version).toBe(1);
  await expect(library.import('{"version":99,"entries":[]}')).rejects.toThrow();
  await expect(library.merge([{id:'bad',name:'坏模板',config:{...config,unknown:true}}])).rejects.toThrow();
  expect((await library.list()).map(row=>row.id)).toEqual(['one','two']);
  await library.replaceAll([{id:'three',name:'档案模板',config}]);expect((await library.list()).map(row=>row.id)).toEqual(['three']);
 });
});
