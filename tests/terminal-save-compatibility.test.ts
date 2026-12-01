import {describe,it,expect,vi} from 'vitest';
import {IDBFactory} from 'fake-indexeddb';
import {IndexedDbRepository} from '../src/storage/repository';
import {snapshotRows,recordFormat} from '../src/storage/recordSnapshot';
import {newSession,defaults,backup,parseBackup} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {blankPersona} from '../src/domain/persona';
import {terminalAnchor} from '../src/domain/terminalLedger';
import {cleanEditorDrafts,remapBackupArchive} from '../src/domain/backupArchive';
import {actWerewolf,replayWerewolf,wolfRequest,validateWolfRequest,type WerewolfGame} from '../src/domain/werewolf';

function snapshot(shuffled=false){
 const s=newSession('兼容验收',{...blankPersona(),name:'玩家'},'开场');s.terminal=emptyTerminal();
 let g:WerewolfGame={version:2,id:'compat-wolf',at:'2026-11-29T10:00:00Z',storyDate:'星历578',anchor:terminalAnchor(s),seats:['player','a','b','c','d','e'].map(id=>({id,name:id})),roles:['villager','villager','wolf','hunter','seer','wolf'],actions:[]};
 if(shuffled){g.seats=[...g.seats.slice(2),...g.seats.slice(0,2)];g.roles=[...g.roles.slice(2),...g.roles.slice(0,2)];}
 g=actWerewolf(g,[{type:'council',opinions:['b','e'].map(id=>({id,target:'a',reason:'判断'})),target:'a'},{type:'inspect',actor:'d',target:'b'},{type:'dawn'}]);
 while(['speech','lastwords'].includes(replayWerewolf(g).phase)){const r=replayWerewolf(g);g=actWerewolf(g,[{type:'speak',actor:r.order[r.index],text:'我的发言。'}]);}
 const voters=replayWerewolf(g).order;g=actWerewolf(g,[...voters.map(actor=>({type:'vote' as const,actor,target:actor==='b'?'player':'b'})),{type:'tally'},{type:'speak',actor:'b',text:'我的遗言。'}]);
 expect(g.actions).toHaveLength(16);expect(replayWerewolf(g).phase).toBe('night');
 s.terminal.werewolfGames=[g];s.terminal.gameLobbies=[{version:1,id:'compat-lobby',kind:'werewolf',name:'狼人杀',style:'',at:g.at,anchor:g.anchor,initialMembers:['player',...g.seats.filter(x=>x.id!=='player').map(x=>x.id)],requests:[],targetId:g.id}];
 s.terminal.conversations=[{id:'compat-chat',avatar:'',title:'朋友',group:false,members:['b'],announcement:'',unread:0,messages:[{id:'message1',sender:'b',text:'聊天记录保留',at:g.at}]}];
 const editorDrafts={'npc-generator':JSON.stringify({version:1,id:'',wish:'完整人设草稿',persona:{...blankPersona(),name:'NPC'},references:{userPersonaId:'session/'+s.id,worldbooks:true,preset:true}})};
 return {version:1 as const,sessions:[s],preferences:defaults(),archive:{version:1 as const,editorDrafts}};
}
async function seed(name:string,value:ReturnType<typeof snapshot>){
 const opened=indexedDB.open(name,2);opened.onupgradeneeded=()=>{opened.result.createObjectStore('workspace');opened.result.createObjectStore('records');};
 const db=await new Promise<IDBDatabase>((resolve,reject)=>{opened.onsuccess=()=>resolve(opened.result);opened.onerror=()=>reject(opened.error);});
 await new Promise<void>((resolve,reject)=>{const t=db.transaction(['workspace','records'],'readwrite');for(const [key,text]of snapshotRows(value))t.objectStore('records').put(text,key);t.objectStore('workspace').put({format:recordFormat,revision:19,initialized:true},'record-state');t.objectStore('workspace').put(value.archive.editorDrafts,'editor-drafts');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});db.close();
}
describe('mixed-generation terminal save compatibility',()=>{
 it('loads v2 six-player hunter game, lobby and NPC reference draft through record storage without discarding history',async()=>{
  vi.stubGlobal('indexedDB',new IDBFactory());try{const value=snapshot(),name='compat-'+crypto.randomUUID();await seed(name,value);const repo=new IndexedDbRepository(name),loaded=await repo.read();expect(loaded?.sessions[0].terminal).toEqual(value.sessions[0].terminal);expect(await repo.readEditorDrafts()).toEqual(value.archive.editorDrafts);await repo.write(loaded!);expect((await new IndexedDbRepository(name).read())?.sessions[0].terminal).toEqual(value.sessions[0].terminal);
  }finally{vi.unstubAllGlobals();}
 });
 it('keeps every action and reference through local/cloud backups and can continue the restored game',()=>{
  const value=snapshot(),game=value.sessions[0].terminal!.werewolfGames![0];
  for(const loaded of [parseBackup(backup(value)),parseCloudSave(createCloudSave(value,value.preferences)).snapshot]){
   expect(loaded.sessions[0].terminal).toEqual(value.sessions[0].terminal);expect(loaded.archive?.editorDrafts).toEqual(value.archive.editorDrafts);
   const restored=loaded.sessions[0].terminal!.werewolfGames![0];const request=wolfRequest(restored,'werewolf-council','e');expect(()=>validateWolfRequest(request)).not.toThrow();
   const advanced=actWerewolf(restored,[{type:'council',opinions:[{id:'e',target:'player',reason:'第二夜判断'}],target:'player'}]);expect(advanced.actions.slice(0,16)).toEqual(game.actions);expect(advanced.actions).toHaveLength(17);
  }
  const remapped=remapBackupArchive(value.archive,new Map([[value.sessions[0].id,'new-session']]));expect(JSON.parse(remapped.editorDrafts!['npc-generator']).references.userPersonaId).toBe('session/new-session');
 });
 it('still reads old six-player witch games and drafts without reference options',()=>{
  const value=snapshot(),g=value.sessions[0].terminal!.werewolfGames![0];g.version=1;g.roles=['villager','villager','wolf','witch','seer','wolf'];g.actions=[];
  const draft=JSON.parse(value.archive.editorDrafts['npc-generator']);delete draft.references;value.archive.editorDrafts['npc-generator']=JSON.stringify(draft);
  expect(parseBackup(backup(value)).sessions[0].terminal!.werewolfGames![0]).toEqual(g);expect(cleanEditorDrafts(value.archive.editorDrafts)).toEqual(value.archive.editorDrafts);
 });
 it('does not silently coerce an unsupported future version or discard unknown draft fields',()=>{
  const value=snapshot();(value.sessions[0].terminal!.werewolfGames![0] as any).version=99;expect(()=>parseBackup(backup(value))).toThrow();
  const draft=JSON.parse(value.archive.editorDrafts['npc-generator']);draft.futureField=true;expect(()=>cleanEditorDrafts({'npc-generator':JSON.stringify(draft)})).toThrow();
 });
});
it('shuffled seats retain action history and unrelated records through IndexedDB and backup restore',async()=>{
 vi.stubGlobal('indexedDB',new IDBFactory());try{
  const value=snapshot(true),name='shuffled-'+crypto.randomUUID(),game=value.sessions[0].terminal!.werewolfGames![0];expect(game.seats.findIndex(p=>p.id==='player')).toBe(4);
  await seed(name,value);const repo=new IndexedDbRepository(name),loaded=await repo.read();expect(loaded!.sessions[0].terminal).toEqual(value.sessions[0].terminal);await repo.write(loaded!);
  expect((await repo.read())!.sessions[0].terminal).toEqual(value.sessions[0].terminal);
  for(const restored of [parseBackup(backup(value)),parseCloudSave(createCloudSave(value,value.preferences)).snapshot]){
   expect(restored.sessions[0].terminal).toEqual(value.sessions[0].terminal);expect(restored.archive).toEqual(value.archive);const g=restored.sessions[0].terminal!.werewolfGames![0];expect(replayWerewolf(g).phase).toBe('night');expect(()=>validateWolfRequest(wolfRequest(g,'werewolf-council','e'))).not.toThrow();
  }
 }finally{vi.unstubAllGlobals();}
});
