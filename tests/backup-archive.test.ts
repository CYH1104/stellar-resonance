import {confirmGameInvite} from './helpers/confirm-game-invite';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {IDBFactory} from 'fake-indexeddb';
import {effectScope} from 'vue';
import {PersonaLibrary} from '../src/storage/personaLibrary';
import {accountStorage} from '../src/storage/accountScope';
import {collectWorkspaceArchive,applyWorkspaceArchive} from '../src/storage/workspaceArchive';
import {refreshLocalCharacterImages} from '../src/app/localCharacterImages';
import {defaults,newSession,backup,parseBackup} from '../src/domain/story';
import {createCloudSave,parseCloudSave,parseWorkspaceBackup} from '../src/domain/cloudBackup';
import {cleanBackupArchive,remapBackupArchive,type BackupArchive} from '../src/domain/backupArchive';
import {blankPersona,personaLimits} from '../src/domain/persona';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {HttpGateway} from '../src/gateway/http';
import {useWorkspace} from '../src/app/useWorkspace';
import {IndexedDbRepository} from '../src/storage/repository';

let scope:ReturnType<typeof effectScope>|undefined;
beforeEach(()=>{
 vi.stubGlobal('indexedDB',new IDBFactory());
 const data=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,String(v));},removeItem:(k:string)=>{data.delete(k);}});
 vi.stubGlobal('window',new EventTarget());vi.stubGlobal('__ACADEMY_ACCOUNT__',{id:'backup-'+crypto.randomUUID()});refreshLocalCharacterImages();
});
afterEach(()=>{scope?.stop();scope=undefined;vi.restoreAllMocks();vi.unstubAllGlobals();});
const persona=()=>Object.fromEntries(Object.keys(personaLimits).map(k=>[k,'资料_'+k])) as unknown as ReturnType<typeof blankPersona>;
async function seed(){
 const library=new PersonaLibrary();await library.save({id:'archive-a',name:'独立人设',persona:persona(),updatedAt:'2026-10-25T01:00:00Z',memo:'未绑定的备忘录',useAsHomeImage:true,remark:'个人备注',sourceSessionIds:['session-source'],portrait:new Blob(['LOCAL_PORTRAIT'],{type:'image/png'}),avatar:new Blob(['LOCAL_AVATAR'],{type:'image/png'})});
 await library.saveDraft({id:'draft-a',name:'草稿',persona:{...blankPersona(),name:' 草稿 ',rawText:'  原始人设\n\n未整理内容  '},memo:'草稿备忘录',updatedAt:'2026-10-25T02:00:00Z'});
 accountStorage.setItem('academy:master-persona:v1',JSON.stringify({name:'独立人设',department:'学院',spiritLevel:'A',personaId:'archive-a'}));
 accountStorage.setItem('academy:master-image-file','archive-a');
 accountStorage.setItem('terminal-nickname-images',JSON.stringify({'角色甲':'https://example.org/a.png'}));
 return library;
}
it('round-trips all persona fields, metadata, draft, master selection and local media in a versioned local backup',async()=>{
 const library=await seed(),archive=await collectWorkspaceArchive({title:'未建立的会话',opening:'开场',wish:'人设愿望',persona:persona()});
 const snapshot={version:1 as const,preferences:defaults(),sessions:[],archive};const text=backup(snapshot);
 expect(JSON.parse(text).version).toBe(2);const parsed=parseBackup(text);expect(parsed.version).toBe(1);expect(parsed.archive).toEqual(archive);
 expect(parsed.archive!.personas![0].persona).toEqual(persona());expect(parsed.archive!.draft!.persona.rawText).toBe('  原始人设\n\n未整理内容  ');
 await library.remove('archive-a');await library.clearDraft();accountStorage.removeItem('academy:master-persona:v1');
 await applyWorkspaceArchive(parsed.archive!,'replace');const state=await library.readBackupState();
 expect(state.files[0].memo).toBe('未绑定的备忘录');expect(await state.files[0].portrait!.text()).toBe('LOCAL_PORTRAIT');expect(await state.files[0].avatar!.text()).toBe('LOCAL_AVATAR');expect(state.draft!.memo).toBe('草稿备忘录');
 expect(JSON.parse(accountStorage.getItem('academy:master-persona:v1')!).personaId).toBe('archive-a');expect(accountStorage.getItem('academy:master-image-file')).toBe('archive-a');
});
it('cloud v2 retains independent personas and complete terminal data, excludes only media/credentials/logs, and keeps local media on restore',async()=>{
 const library=await seed(),archive=await collectWorkspaceArchive(),s=newSession('终端',persona(),'开场');s.terminal=emptyTerminal();
 s.terminal.contacts=[{id:'contact-a',name:'好友',present:false}];s.terminal.friends=[{id:'contact-a',status:'accepted',reply:'同意',note:'备注'}];
 s.terminal.conversations=[{id:'dm',title:'好友',group:false,members:['contact-a'],announcement:'',unread:1,messages:[{id:'m',sender:'contact-a',text:'私聊记录',at:'12:00'}]}];
 s.terminal.rooms=[{id:'r',name:'国王游戏',style:'日常',members:['player','contact-a'],invitations:{'contact-a':'accepted'},inviteReplies:{'contact-a':'一起玩'},inviteNotes:{'contact-a':'邀请'},rounds:[{number:1,king:'player',numbers:{'contact-a':1},command:'打招呼',targets:[1],replies:[{id:'contact-a',text:'你好',refused:false,penalty:''}],phase:'complete',interactions:[{id:'i',kind:'chat',text:'继续聊',replies:[],status:'ready'}]}]}];
 const text=createCloudSave({version:1,sessions:[s],preferences:defaults(),archive},defaults(),archive.nicknameImages);
 expect(JSON.parse(text).schema).toBe('stellar-cloud-save-v2');expect(text).not.toContain('TE9DQUxf');expect(text).not.toContain('data:image');
 const cloud=parseCloudSave(text);expect(cloud.snapshot.archive!.personas![0].memo).toBe('未绑定的备忘录');expect(cloud.snapshot.sessions[0].terminal).toEqual({...s.terminal,conversations:s.terminal.conversations.map(c=>({...c,avatar:''}))});
 expect(cloud.snapshot.archive!.personas![0].portrait).toBeUndefined();await applyWorkspaceArchive(cloud.snapshot.archive!,'replace',true);
 expect(await (await library.list())[0].portrait!.text()).toBe('LOCAL_PORTRAIT');expect(parseWorkspaceBackup(text).cloud).toBe(true);
});
it('rejects unknown versions/sections before writing and remaps session links consistently',()=>{
 expect(()=>parseBackup(JSON.stringify({version:3}))).toThrow('版本');expect(()=>parseBackup(JSON.stringify({version:2,sessions:[],preferences:defaults()}))).toThrow('缺少');
 expect(()=>cleanBackupArchive({version:2,personas:[]})).toThrow('版本');expect(()=>cleanBackupArchive({version:1,newFeature:{}})).toThrow();
 const source:BackupArchive={version:1,personas:[{id:'file',name:'人设',persona:persona(),updatedAt:'',sourceSessionIds:['old']}],hiddenPersonaSessionIds:['old'],masterPersona:{name:'人设',department:'',spiritLevel:'',personaId:'session/old'}};
 const mapped=remapBackupArchive(source,new Map([['old','new']]));expect(mapped.personas![0].sourceSessionIds).toEqual(['new']);expect(mapped.hiddenPersonaSessionIds).toEqual(['new']);expect(mapped.masterPersona!.personaId).toBe('session/new');expect(source.personas![0].sourceSessionIds).toEqual(['old']);
});
it('rolls back a metadata write failure and rejects a library changed after the backup read',async()=>{
 const library=await seed(),before=await collectWorkspaceArchive();
 const incoming:BackupArchive={version:1,personas:[{id:'incoming',name:'新人设',persona:persona(),updatedAt:''}],nicknameImages:{'新头像':'https://example.org/new.png'}};
 const original=localStorage.setItem;let failed=false;vi.spyOn(localStorage,'setItem').mockImplementation((k,v)=>{if(k.endsWith('terminal-nickname-images')&&!failed){failed=true;throw Error('quota');}original(k,v);});
 await expect(applyWorkspaceArchive(incoming,'replace')).rejects.toThrow('quota');expect((await library.list())[0].id).toBe('archive-a');expect(accountStorage.getItem('terminal-nickname-images')).toContain('角色甲');
 await library.save({id:'other-tab',name:'其他页',persona:persona(),updatedAt:''});await expect(applyWorkspaceArchive(incoming,'replace',false,before)).rejects.toThrow('其他页面');expect((await library.list()).map(f=>f.id)).toContain('other-tab');
});
async function workspace(){
 vi.spyOn(HttpGateway.prototype,'bootstrap').mockResolvedValue(undefined);scope=effectScope();const w=scope.run(()=>useWorkspace())!;await vi.waitFor(()=>expect(w.loading.value).toBe(false));
 const s=newSession('本地会话',persona(),'开场');s.id='local-session';w.sessions.value.push(s);w.sessionId.value=s.id;await w.save();return w;
}
it('parser configuration round-trips through complete local/cloud restore and recovery, with failure and version protection',async()=>{
 await seed();const w=await workspace();const one={version:1 as const,enabled:true,tags:['foundation','ecot']},two={version:1 as const,enabled:false,tags:['other']};
 w.preferences.presetOutputParsing={legacy:one};await w.save();const cloud=await w.createCloudWorkspaceBackup();expect(parseCloudSave(cloud).snapshot.preferences.presetOutputParsing).toEqual({legacy:one});
 const local=backup((await new IndexedDbRepository().read())!);w.preferences.presetOutputParsing={legacy:two};await w.save();
 expect(await w.importBackup(local,true)).toBe(true);expect(w.preferences.presetOutputParsing).toEqual({legacy:one});await w.undoCloudRestore();expect(w.preferences.presetOutputParsing).toEqual({legacy:two});
 await w.restoreCloudSave(cloud);expect(w.preferences.presetOutputParsing).toEqual({legacy:one});await w.undoCloudRestore();expect(w.preferences.presetOutputParsing).toEqual({legacy:two});
 const newer=JSON.parse(cloud);newer.snapshot.preferences.presetOutputParsing.legacy.version=2;await expect(w.restoreCloudSave(JSON.stringify(newer))).rejects.toThrow();expect(w.preferences.presetOutputParsing).toEqual({legacy:two});
 const write=IndexedDbRepository.prototype.write;let failed=false;vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(!failed&&value.preferences.presetOutputParsing?.legacy.enabled){failed=true;throw Error('parser-write-failed');}return write.call(this,value,recovery);});
 await expect(w.restoreCloudSave(cloud)).rejects.toThrow('parser-write-failed');expect(w.preferences.presetOutputParsing).toEqual({legacy:two});expect((await new IndexedDbRepository().read())!.preferences.presetOutputParsing).toEqual({legacy:two});expect((await new PersonaLibrary().list())[0].id).toBe('archive-a');
});
it('uses the real export/import pipeline to merge colliding persona IDs, rebind session IDs, and undo the complete workspace',async()=>{
 const library=await seed(),w=await workspace(),archive=await collectWorkspaceArchive(),s=newSession('导入会话',persona(),'开场');s.id='session-source';
 const text=backup({version:1,sessions:[s],preferences:defaults(),archive});expect(await w.importBackup(text)).toBe(true);
 const imported=w.sessions.value.find(s=>s.name==='导入会话（导入）')!;expect(imported.id).not.toBe('session-source');
 const files=await library.list();expect(files).toHaveLength(2);expect(files.find(f=>f.id!=='archive-a')!.sourceSessionIds).toEqual([imported.id]);
 const repo=new IndexedDbRepository(),state=await repo.read(),recovery=await repo.readCloudRecovery('workspace');expect(state!.archive!.personas).toHaveLength(2);expect(recovery!.archive!.personas![0].memo).toBe('未绑定的备忘录');
 await w.undoCloudRestore();expect(w.sessions.value.map(s=>s.name)).toEqual(['本地会话']);expect((await library.list()).map(f=>f.id)).toEqual(['archive-a']);
 const cloud=parseCloudSave(await w.createCloudWorkspaceBackup());expect(cloud.snapshot.archive!.personas).toHaveLength(1);expect(cloud.snapshot.sessions[0].persona).toEqual(w.sessions.value[0].persona);
});
it('keeps local personas when importing an old v1 backup, and rolls back persona restore if the workspace write fails',async()=>{
 const library=await seed(),w=await workspace(),legacy=newSession('旧版文件',persona(),'开场');
 expect(await w.importBackup(backup({version:1,sessions:[legacy],preferences:defaults()}),true)).toBe(true);expect((await library.list())[0].id).toBe('archive-a');
 const incoming=newSession('FAIL_WRITE',persona(),'开场'),archive:BackupArchive={version:1,personas:[{id:'new-persona',name:'新档案',persona:persona(),updatedAt:''}]};
 const original=IndexedDbRepository.prototype.write;vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(value.sessions.some(s=>s.name==='FAIL_WRITE'))throw Error('simulated-write-failure');return original.call(this,value,recovery);});
 await expect(w.restoreCloudSave(createCloudSave({version:1,sessions:[incoming],preferences:defaults(),archive},defaults()))).rejects.toThrow('simulated-write-failure');
 expect((await library.list())[0].id).toBe('archive-a');expect(w.sessions.value[0].name).toBe('旧版文件');expect(w.backupWorking.value).toBe(false);
 const recovery=await new IndexedDbRepository().readCloudRecovery('workspace');expect(recovery!.archive!.personas![0].id).toBe('archive-a');
});
it('detects an interrupted restore on boot and recovers both the workspace and persona library',async()=>{
 const library=await seed(),w=await workspace(),repo=new IndexedDbRepository();await repo.read();
 const original={version:1 as const,sessions:JSON.parse(JSON.stringify(w.sessions.value)),preferences:defaults(),archive:await collectWorkspaceArchive()};
 await repo.prepareCloudRecovery(original);await library.save({id:'half-applied',name:'中断中的资料',persona:persona(),updatedAt:''});
 scope!.stop();scope=effectScope();const reopened=scope.run(()=>useWorkspace())!;await vi.waitFor(()=>expect(reopened.loading.value).toBe(false));
 expect(reopened.restoreInterrupted.value).toBe(true);await expect(reopened.createCloudWorkspaceBackup()).rejects.toThrow('中断');
 await reopened.undoCloudRestore();expect(reopened.restoreInterrupted.value).toBe(false);expect((await library.list()).map(f=>f.id)).toEqual(['archive-a']);expect(await new IndexedDbRepository().hasInterruptedRestore()).toBe(false);
});
it('serializes restore operations across pages and releases the lease after completion',async()=>{
 const first=new IndexedDbRepository(),second=new IndexedDbRepository();const release=await first.lockRestore();
 await expect(second.lockRestore()).rejects.toThrow('另一页面');await release();const next=await second.lockRestore();await next();
});
it('roundtrips independent long-text drafts through cloud, append import and overwrite recovery without activating them',async()=>{
 await seed();const w=await workspace(),s=newSession('草稿',{name:'已确认的人设',appearance:'',background:'',personality:''},'');w.sessions.value.push(s);w.sessionId.value=s.id;await w.save();
 await w.saveEditorDraft('session-persona:'+s.id,JSON.stringify({...s.persona,name:'尚未确认的人设'}));await w.saveEditorDraft('preset:prompt-a',JSON.stringify({content:'未确认预设'}));
 const cloud=await w.createCloudWorkspaceBackup(),value=parseCloudSave(cloud).snapshot;
 expect(value.archive!.editorDrafts!['session-persona:'+s.id]).toContain('尚未确认的人设');expect(value.sessions.find(next=>next.id===s.id)!.persona.name).toBe('已确认的人设');
 expect(await w.importBackup(cloud)).toBe(true);const appended=w.sessions.value.find(next=>next.id!==s.id&&next.name===s.name+'（导入）')!;
 expect(await w.readEditorDraft('session-persona:'+appended.id)).toContain('尚未确认的人设');
 await w.saveEditorDraft('preset:prompt-a','新的本地草稿');await w.restoreCloudSave(cloud);expect(await w.readEditorDraft('preset:prompt-a')).toContain('未确认预设');
 await w.undoCloudRestore();expect(await w.readEditorDraft('preset:prompt-a')).toBe('新的本地草稿');expect(w.sessions.value).toHaveLength(value.sessions.length*2);
});

it('truth chronology survives full local/cloud replace, import remapping and recovery; legacy rounds still load',async()=>{
 const {createPartyRoom,startPartyRound,chooseTruth,finishTruth}=await import('../src/domain/partyGames');const {partyDialogueLines}=await import('../src/domain/partyDialogueView');
 await seed();const w=await workspace(),s=w.sessions.value[0];s.terminal=emptyTerminal();s.initial.characters=[{id:'a',name:'甲',present:true},{id:'b',name:'乙',present:true}];const room=createPartyRoom('truth',['a','b'],'顺序','轻松','chronology');room.invitations={a:'accepted',b:'accepted'};s.terminal.partyRooms=[room];
 const rr=startPartyRound(room,undefined,()=>0);if(rr.kind!=='truth')throw Error();chooseTruth(room,'player','truth');rr.dialogueVersion=1;rr.replies=[{id:'player',text:'先想想'},{id:'a',text:'等你'}];finishTruth(room,'player','答案',false);rr.replies.push({id:'b',text:'明白了'});await w.save();
 const expected=['先想想','等你','答案','明白了'],local=backup((await new IndexedDbRepository().read())!),cloud=await w.createCloudWorkspaceBackup();
 const order=()=>partyDialogueLines(w.sessions.value.find(s=>s.terminal?.partyRooms?.length)!.terminal!.partyRooms![0].rounds[0]).map(x=>x.text);
 for(const file of [local,cloud]){expect(partyDialogueLines(parseWorkspaceBackup(file).snapshot.sessions[0].terminal!.partyRooms![0].rounds[0]).map(x=>x.text)).toEqual(expected);}
 w.sessions.value[0].terminal=emptyTerminal();await w.save();expect(await w.importBackup(local,true)).toBe(true);expect(order()).toEqual(expected);await w.undoCloudRestore();expect(w.sessions.value[0].terminal!.partyRooms||[]).toEqual([]);
 await w.restoreCloudSave(cloud);expect(order()).toEqual(expected);await w.undoCloudRestore();expect(w.sessions.value[0].terminal!.partyRooms||[]).toEqual([]);
 expect(await w.importBackup(local)).toBe(true);expect(order()).toEqual(expected);await w.undoCloudRestore();
 const legacy=JSON.parse(local);delete legacy.sessions[0].terminal.partyRooms[0].rounds[0].choiceReplyOffset;delete legacy.sessions[0].terminal.partyRooms[0].rounds[0].answerReplyOffset;expect(()=>parseBackup(JSON.stringify(legacy))).not.toThrow();
 const broken=JSON.parse(local);broken.sessions[0].terminal.partyRooms[0].rounds[0].answerReplyOffset=999;expect(()=>parseBackup(JSON.stringify(broken))).toThrow();
});
it('landlord presets survive complete local/cloud overwrite, recovery and failed writes',async()=>{
 const {createPartyRoom}=await import('../src/domain/partyGames'),{fallbackLandlordPhrases}=await import('../src/domain/landlordSpeech');await seed();const w=await workspace(),s=w.sessions.value.find(s=>s.id==='local-session')!;
 s.initial.characters=[{id:'a',name:'甲',present:true},{id:'b',name:'乙',present:true}];const room=createPartyRoom('landlord',['a','b'],'台词备份','休闲','phrases-room');room.landlordPhrases={a:fallbackLandlordPhrases(),b:fallbackLandlordPhrases()};s.terminal={...emptyTerminal(),partyRooms:[room]};await w.save();const cloud=await w.createCloudWorkspaceBackup();let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:synthetic-download';});vi.stubGlobal('document',{createElement:()=>({click(){}})});expect(await w.exportBackup()).toBe(true);const local=await downloaded!.text();
 const current=()=>w.sessions.value.find(s=>s.id==='local-session')!.terminal!.partyRooms![0];const saved=JSON.parse(JSON.stringify(current()));expect(parseCloudSave(cloud).snapshot.archive!.personas).toHaveLength(1);expect(parseBackup(local).archive!.personas).toHaveLength(1);
 current().landlordPhrases!.a.waiting=['本地修改的台词'];await w.save();expect(await w.importBackup(local,true)).toBe(true);expect(current()).toEqual(saved);await w.undoCloudRestore();expect(current().landlordPhrases!.a.waiting).toEqual(['本地修改的台词']);
 await w.restoreCloudSave(cloud);expect(current()).toEqual(saved);await w.undoCloudRestore();expect(current().landlordPhrases!.a.waiting).toEqual(['本地修改的台词']);
 const write=IndexedDbRepository.prototype.write;let failed=false;vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){const restored=value.sessions.find(s=>s.id==='local-session')?.terminal?.partyRooms?.[0];if(!failed&&restored?.landlordPhrases?.a.waiting[0]===saved.landlordPhrases.a.waiting[0]){failed=true;throw Error('phrase-write-failed');}return write.call(this,value,recovery);});
 await expect(w.restoreCloudSave(cloud)).rejects.toThrow('phrase-write-failed');expect(current().landlordPhrases!.a.waiting).toEqual(['本地修改的台词']);expect((await new IndexedDbRepository().readCloudRecovery('workspace'))!.sessions.find(s=>s.id==='local-session')!.terminal!.partyRooms![0].landlordPhrases!.a.waiting).toEqual(['本地修改的台词']);
});
it('mahjong replay, presets, deposits and both games settlement voices round-trip complete local/cloud backups and recovery',async()=>{
 const {createPartyRoom,startPartyRound,applyPartyLandlordAction}=await import('../src/domain/partyGames');const {applyMahjongStep,mahjongScores,fallbackMahjongPhrases}=await import('../src/domain/mahjong');const {rig,styles}=await import('./helpers/mahjong');
 await seed();const w=await workspace(),s=w.sessions.value.find(s=>s.id==='local-session')!;s.initial.characters=['a','b','c'].map(id=>({id,name:id,present:true}));
 const mj=createPartyRoom('mahjong',['a','b','c'],'日麻备份','轻松','mj');mj.invitations={a:'accepted',b:'accepted',c:'accepted'};mj.mahjongStyles={a:styles.a,b:styles.b,c:styles.c};mj.mahjongPhrases=Object.fromEntries(['a','b','c'].map(id=>[id,fallbackMahjongPhrases()]));const rr=rig({0:'m1199p1199s11z557'},'z7');applyMahjongStep(rr,{hule:'-'},styles);rr.settlementTalk={version:1,status:'ready',lines:['a','b','c'].map(id=>({id,text:'这局服气。'}))};mj.rounds=[rr];mj.scores=mahjongScores(rr);startPartyRound(mj,undefined,()=>0);
 const ddz=createPartyRoom('landlord',['a','b'],'斗地主备份','轻松','ddz');ddz.invitations={a:'accepted',b:'accepted'};ddz.landlordStyles={a:{...styles.a,cooperation:3},b:{...styles.b,cooperation:3}};const d=startPartyRound(ddz,undefined,()=>0);if(d.kind!=='landlord')throw Error();while(d.phase==='bidding')applyPartyLandlordAction(ddz,d.turn,{kind:'bid',score:0});d.settlementTalk={version:1,status:'ready',lines:[{id:'a',text:'再发吧。'},{id:'b',text:'这次我来。'}]};
 s.terminal={...emptyTerminal(),partyRooms:[mj,ddz]};await w.save();const cloud=await w.createCloudWorkspaceBackup();let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:test-backup';});vi.stubGlobal('document',{createElement:()=>({click(){}})});expect(await w.exportBackup()).toBe(true);const local=await downloaded!.text();const current=()=>w.sessions.value.find(s=>s.id==='local-session')!.terminal!.partyRooms!;const saved=JSON.parse(JSON.stringify(current()));
 expect(parseBackup(local).sessions.find(s=>s.id==='local-session')!.terminal!.partyRooms).toEqual(saved);expect(parseCloudSave(cloud).snapshot.sessions.find(s=>s.id==='local-session')!.terminal!.partyRooms).toEqual(saved);
 const changed=()=>{current()[0].mahjongPhrases!.a.waiting=['恢复前台词'];(current()[0].rounds[0] as import('../src/domain/mahjong').MahjongRound).settlementTalk!.lines[0].text='恢复前发言';};changed();await w.save();const before=JSON.parse(JSON.stringify(current()));expect(await w.importBackup(local,true)).toBe(true);expect(current()).toEqual(saved);await w.undoCloudRestore();expect(current()).toEqual(before);await w.restoreCloudSave(cloud);expect(current()).toEqual(saved);await w.undoCloudRestore();expect(current()).toEqual(before);
 const write=IndexedDbRepository.prototype.write;let fail=true;vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(fail&&(value.sessions.find(s=>s.id==='local-session')?.terminal?.partyRooms?.[0].rounds[0] as import('../src/domain/mahjong').MahjongRound)?.settlementTalk?.lines[0].text==='这局服气。'){fail=false;throw Error('mahjong-write-failed');}return write.call(this,value,recovery);});await expect(w.restoreCloudSave(cloud)).rejects.toThrow('mahjong-write-failed');expect(current()).toEqual(before);expect((await new IndexedDbRepository().readCloudRecovery('workspace'))!.sessions.find(s=>s.id==='local-session')!.terminal!.partyRooms).toEqual(before);
 const future=JSON.parse(local);future.sessions.find((s:any)=>s.id==='local-session').terminal.partyRooms[0].rounds[0].rulesVersion=2;expect(()=>parseBackup(JSON.stringify(future))).toThrow();
});

it('werewolf partial nights survive full archive restore, remapping and recovery, with atomic failure protection',async()=>{
 const {createWerewolf,actWerewolf,wolfRole}=await import('../src/domain/werewolf');const {terminalAnchor}=await import('../src/domain/terminalLedger');
 await seed();const w=await workspace(),s=w.sessions.value[0];s.terminal=emptyTerminal();
 let g=createWerewolf(['player','a','b','c','d','e'].map(id=>({id,name:id})),terminalAnchor(s),'星历578年9月1日');g.seats=['player','a','b','c','d','e'].map(id=>({id,name:id}));g.version=1;g.roles=['villager','wolf','wolf','seer','witch','villager'];
 g=actWerewolf(g,[{type:'council',opinions:[{id:'a',target:'e',reason:'怀疑他是神职'},{id:'b',target:'a',reason:'讨论自刀'}],target:'e'},{type:'inspect',actor:'c',target:'d'}]);s.terminal.werewolfGames=[g];s.terminal.avatar='data:image/png;base64,AAAA';await w.save();
 const local=backup((await new IndexedDbRepository().read())!),cloud=await w.createCloudWorkspaceBackup();expect(parseCloudSave(cloud).snapshot.sessions[0].terminal!.avatar).toBe('');
 const current=()=>w.sessions.value.find(s=>s.terminal?.werewolfGames?.length)?.terminal!.werewolfGames![0];
 for(const text of [local,cloud])expect(parseWorkspaceBackup(text).snapshot.sessions[0].terminal!.werewolfGames![0]).toEqual(g);
 w.sessions.value[0].terminal=emptyTerminal();await w.save();expect(await w.importBackup(local,true)).toBe(true);expect(current()).toEqual(g);await w.undoCloudRestore();expect(current()).toBeUndefined();
 await w.restoreCloudSave(cloud);expect(current()).toEqual(g);expect(wolfRole(current()!,'c')).toBe('seer');await w.undoCloudRestore();expect(current()).toBeUndefined();
 expect(await w.importBackup(local)).toBe(true);expect(current()).toEqual(g);expect(w.sessions.value.find(x=>x.terminal?.werewolfGames?.length)!.id).not.toBe(s.id);await w.undoCloudRestore();
 const write=IndexedDbRepository.prototype.write;let failed=false;vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(!failed&&value.sessions.some(s=>s.terminal?.werewolfGames?.length)){failed=true;throw Error('werewolf-write-failed');}return write.call(this,value,recovery);});
 await expect(w.restoreCloudSave(cloud)).rejects.toThrow('werewolf-write-failed');expect(current()).toBeUndefined();expect((await new IndexedDbRepository().read())!.sessions.some(s=>s.terminal?.werewolfGames?.length)).toBe(false);
 const malformed=JSON.parse(cloud);malformed.snapshot.sessions[0].terminal.werewolfGames[0].unrecognizedField=true;await expect(w.restoreCloudSave(JSON.stringify(malformed))).rejects.toThrow();expect(current()).toBeUndefined();
});

it('rejects stale cross-page terminal writes without dropping an already saved werewolf action',async()=>{
 const {createWerewolf,actWerewolf}=await import('../src/domain/werewolf');const {terminalAnchor}=await import('../src/domain/terminalLedger');
 await seed();const w=await workspace(),s=w.sessions.value[0];s.terminal=emptyTerminal();const g=createWerewolf(['player','a','b','c','d','e'].map(id=>({id,name:id})),terminalAnchor(s),'星历578');g.seats=['player','a','b','c','d','e'].map(id=>({id,name:id}));g.version=1;g.roles=['villager','wolf','wolf','seer','witch','villager'];s.terminal.werewolfGames=[g];await w.save();
 const first=new IndexedDbRepository(),second=new IndexedDbRepository(),a=(await first.read())!,b=(await second.read())!;
 a.sessions[0].terminal!.werewolfGames![0]=actWerewolf(g,[{type:'inspect',actor:'c',target:'a'}]);await first.writeTerminalSession(a.sessions[0]);
 b.sessions[0].terminal!.werewolfGames![0]=actWerewolf(g,[{type:'inspect',actor:'c',target:'b'}]);await expect(second.writeTerminalSession(b.sessions[0])).rejects.toThrow();expect((await new IndexedDbRepository().read())!.sessions[0].terminal!.werewolfGames![0].actions).toEqual([{type:'inspect',actor:'c',target:'a'}]);
});

it('preserves story invitations and hosted histories through full download/cloud/import/recovery and cross-page conflicts',async()=>{
 const {applyStoryGameInvites}=await import('../src/domain/storyGameInvites');const {terminalAnchor,terminalOrigin}=await import('../src/domain/terminalLedger');const {createHostedPartyRoom,startPartyRound,chooseTruth,finishTruth}=await import('../src/domain/partyGames');
 await seed();const w=await workspace(),s=w.sessions.value[0];s.terminal=emptyTerminal();s.initial.characters=['a','b','c'].map(id=>({id,name:id,present:true}));const quote='a想玩真心话大冒险，邀请朋友开局。';s.turns.push({id:'game-turn',input:'休息',selected:0,variants:[{id:'game-variant',text:quote,status:'complete',outcome:{event:'休息'},createdAt:'now'}]});
 const invite=applyStoryGameInvites(s,[{kind:'truth',hostId:'a',members:['a','b','c'],quote,message:'一起来玩。'}],quote,terminalAnchor(s),terminalOrigin(s,s.turns.length-1)!,s.initial.characters)[0];confirmGameInvite(invite,['a','b','c']);invite.status='spectating';invite.targetId='hosted-table';
 const room=createHostedPartyRoom('truth',invite.members,'a',invite.id,'朋友小聚','hosted-table');const round=startPartyRound(room,terminalAnchor(s),()=>0);if(round.kind!=='truth')throw Error('fixture');chooseTruth(room,round.target,'truth');finishTruth(room,round.target,'朋友的回答',false);s.terminal.partyRooms=[room];
 const negotiation=JSON.parse(JSON.stringify(invite));negotiation.id='unfinished-invite';negotiation.kind='landlord';delete negotiation.targetId;negotiation.recruitment.guests=[{id:'b',accepted:false,reply:'今天不想玩'}];negotiation.members=['a'];negotiation.status='negotiating';s.terminal.gameInvitations!.push(negotiation);
 s.terminal.avatar='data:image/png;base64,AAAA';await w.save();
 let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:test'});vi.stubGlobal('document',{createElement:()=>({click(){}})});expect(await w.exportBackup()).toBe(true);const local=await downloaded!.text(),cloud=await w.createCloudWorkspaceBackup(),saved=JSON.parse(JSON.stringify({invite,room,negotiation}));
 const current=()=>w.sessions.value.find(s=>s.terminal?.gameInvitations?.length)?.terminal;
 for(const text of [local,cloud]){const t=parseWorkspaceBackup(text).snapshot.sessions.find(s=>s.terminal?.gameInvitations?.length)!.terminal!;expect(t.gameInvitations![0]).toEqual(saved.invite);expect(t.gameInvitations![1]).toEqual(saved.negotiation);expect(t.partyRooms![0]).toEqual(saved.room);}expect(parseCloudSave(cloud).snapshot.sessions.find(s=>s.terminal?.gameInvitations?.length)!.terminal!.avatar).toBe('');
 s.terminal=emptyTerminal();await w.save();await w.restoreCloudSave(cloud);expect(current()!.gameInvitations![0]).toEqual(saved.invite);expect(current()!.gameInvitations![1]).toEqual(saved.negotiation);await w.undoCloudRestore();expect(current()).toBeUndefined();
 expect(await w.importBackup(local,true)).toBe(true);expect(current()!.partyRooms![0]).toEqual(saved.room);expect(current()!.gameInvitations![1]).toEqual(saved.negotiation);await w.undoCloudRestore();expect(current()).toBeUndefined();
 expect(await w.importBackup(local)).toBe(true);expect(current()!.gameInvitations![1]).toEqual(saved.negotiation);expect(current()!.gameInvitations![0].targetId).toBe(current()!.partyRooms![0].id);expect(w.sessions.value.find(x=>x.terminal?.gameInvitations?.length)!.id).not.toBe(s.id);await w.undoCloudRestore();
 const write=IndexedDbRepository.prototype.write;let failed=false;const spy=vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(!failed&&value.sessions.some(s=>s.terminal?.gameInvitations?.length)){failed=true;throw Error('invite-write-failed');}return write.call(this,value,recovery);});
 await expect(w.restoreCloudSave(cloud)).rejects.toThrow('invite-write-failed');expect(current()).toBeUndefined();expect((await new IndexedDbRepository().readCloudRecovery('workspace'))!.sessions.some(s=>s.terminal?.gameInvitations?.length)).toBe(false);spy.mockRestore();
 const future=JSON.parse(cloud);future.snapshot.sessions.find((s:any)=>s.terminal?.gameInvitations?.length).terminal.gameInvitations[0].version=3;await expect(w.restoreCloudSave(JSON.stringify(future))).rejects.toThrow();expect(current()).toBeUndefined();
 await w.restoreCloudSave(cloud);const first=new IndexedDbRepository(),second=new IndexedDbRepository(),a=(await first.read())!,b=(await second.read())!,sa=a.sessions.find(s=>s.terminal?.gameInvitations?.length)!,sb=b.sessions.find(s=>s.terminal?.gameInvitations?.length)!;
 sa.terminal!.gameInvitations![0].message='已经保存的新消息';await first.writeTerminalSession(sa);sb.terminal!.gameInvitations![0].message='旧页面尝试覆盖';await expect(second.writeTerminalSession(sb)).rejects.toThrow();expect((await new IndexedDbRepository().read())!.sessions.find(s=>s.terminal?.gameInvitations?.length)!.terminal!.gameInvitations![0].message).toBe('已经保存的新消息');
});

it('waiting-room requests survive complete export, upload, append remapping, replace recovery and failed/conflicting writes',async()=>{
 const {terminalAnchor}=await import('../src/domain/terminalLedger');await seed();const w=await workspace(),s=w.sessions.value[0];s.terminal=emptyTerminal();
 const lobby={version:1 as const,id:'waiting',kind:'landlord' as const,name:'等候房间',style:'轻松',at:'2026-11-27T15:00:00Z',anchor:terminalAnchor(s),initialMembers:['player'],requests:[{id:'ask-a',helperId:'a',input:'请帮忙联系朋友',maxGuests:2,excludedIds:['player'],host:{accepted:true,reply:'我问问',friendEstimate:2,candidates:[{id:'b',basis:'inference' as const,reason:'可能熟悉'},{id:'c',basis:'memory' as const,reason:'已知交情'}],selectedIds:['b','c']},guests:[{id:'b',accepted:false,reply:'今天不来'}]}]};s.terminal.gameLobbies=[lobby];s.terminal.avatar='data:image/png;base64,AAAA';await w.save();
 let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:lobby'});vi.stubGlobal('document',{createElement:()=>({click(){}})});expect(await w.exportBackup()).toBe(true);const local=await downloaded!.text(),cloud=await w.createCloudWorkspaceBackup(),saved=JSON.parse(JSON.stringify(lobby));const current=()=>w.sessions.value.find(s=>s.terminal?.gameLobbies?.length)?.terminal?.gameLobbies;
 for(const text of [local,cloud])expect(parseWorkspaceBackup(text).snapshot.sessions[0].terminal!.gameLobbies).toEqual([saved]);expect(parseCloudSave(cloud).snapshot.sessions[0].terminal!.avatar).toBe('');expect(parseCloudSave(cloud).snapshot.archive!.personas).toHaveLength(1);
 s.terminal=emptyTerminal();await w.save();await w.restoreCloudSave(cloud);expect(current()).toEqual([saved]);await w.undoCloudRestore();expect(current()).toBeUndefined();
 expect(await w.importBackup(local,true)).toBe(true);expect(current()).toEqual([saved]);await w.undoCloudRestore();expect(current()).toBeUndefined();expect(await w.importBackup(local)).toBe(true);expect(current()).toEqual([saved]);expect(w.sessions.value.find(s=>s.terminal?.gameLobbies?.length)!.id).not.toBe(s.id);await w.undoCloudRestore();
 const write=IndexedDbRepository.prototype.write;let failed=false;const spy=vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(!failed&&value.sessions.some(s=>s.terminal?.gameLobbies?.length)){failed=true;throw Error('lobby-write-failed');}return write.call(this,value,recovery);});await expect(w.restoreCloudSave(cloud)).rejects.toThrow('lobby-write-failed');expect(current()).toBeUndefined();expect((await new IndexedDbRepository().readCloudRecovery('workspace'))!.sessions.some(s=>s.terminal?.gameLobbies?.length)).toBe(false);spy.mockRestore();
 const future=JSON.parse(cloud);future.snapshot.sessions[0].terminal.gameLobbies[0].version=2;await expect(w.restoreCloudSave(JSON.stringify(future))).rejects.toThrow();expect(current()).toBeUndefined();await w.restoreCloudSave(cloud);
 const first=new IndexedDbRepository(),second=new IndexedDbRepository(),a=(await first.read())!,b=(await second.read())!;a.sessions[0].terminal!.gameLobbies![0].name='最新房间';await first.writeTerminalSession(a.sessions[0]);b.sessions[0].terminal!.gameLobbies![0].name='旧页覆盖';await expect(second.writeTerminalSession(b.sessions[0])).rejects.toThrow();expect((await new IndexedDbRepository().read())!.sessions[0].terminal!.gameLobbies![0].name).toBe('最新房间');
});
it('NPC profiles, drafts and terminal friends survive actual downloads, cloud restore, append import and recovery',async()=>{
 const {saveNpcWorldbook,npcTerminalActors}=await import('../src/domain/npcWorldbooks');await seed();const w=await workspace(),s=w.sessions.value[0],id='npc-00000000-0000-4000-8000-000000000001',p={...blankPersona(),name:'林星',identity:'图书管理员',background:'保留的背景'};
 const books=saveNpcWorldbook([],id,p).books,draft=JSON.stringify({version:1,id,wish:'继续完善',persona:p,references:{userPersonaId:'session/'+s.id,worldbooks:false,preset:true}});w.preferences.worldbooks=books;w.preferences.defaultWorldbookIds=[books[0].id];s.worldbookIds=[books[0].id];s.terminal=emptyTerminal();s.terminal.contacts=npcTerminalActors(books,[]);s.terminal.friends=[{id,status:'accepted',reply:'你好',note:''}];await w.save();await w.saveEditorDraft('npc-generator',draft);
 let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:npc'});vi.stubGlobal('document',{createElement:()=>({click(){}})});const exported=await w.exportBackup();expect(exported,w.problem.value).toBe(true);const local=await downloaded!.text(),cloud=await w.createCloudWorkspaceBackup();
 for(const text of [local,cloud]){const snap=parseWorkspaceBackup(text).snapshot;expect(snap.preferences.worldbooks).toEqual(books);expect(snap.archive!.editorDrafts!['npc-generator']).toBe(draft);expect(snap.sessions[0].terminal!.friends[0].id).toBe(id);}
 w.preferences.worldbooks=[];w.preferences.defaultWorldbookIds=[];s.worldbookIds=[];s.terminal=emptyTerminal();await w.save();await w.saveEditorDraft('npc-generator',null);
 await w.restoreCloudSave(cloud);expect(w.preferences.worldbooks).toEqual(books);expect(await w.readEditorDraft('npc-generator')).toBe(draft);expect(w.sessions.value[0].terminal!.friends[0].id).toBe(id);await w.undoCloudRestore();expect(w.preferences.worldbooks).toEqual([]);expect(await w.readEditorDraft('npc-generator')).toBeUndefined();
 expect(await w.importBackup(local)).toBe(true);const appended=w.sessions.value.find(x=>x.terminal?.friends.some(f=>f.id===id))!;expect(appended.id).not.toBe(s.id);expect(appended.worldbookIds).toHaveLength(1);expect(w.preferences.worldbooks!.find(b=>b.id===appended.worldbookIds![0])!.entries[0].title).toBe('林星');expect(appended.terminal!.contacts![0].id).toBe(id);expect(JSON.parse((await w.readEditorDraft('npc-generator'))!).references).toEqual({userPersonaId:'session/'+appended.id,worldbooks:false,preset:true});await w.undoCloudRestore();expect(w.preferences.worldbooks).toEqual([]);
 const write=IndexedDbRepository.prototype.write;const fail=vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(value.preferences.worldbooks?.some(b=>b.name==='NPC世界书'))throw Error('npc-write-failed');return write.call(this,value,recovery);});await expect(w.restoreCloudSave(cloud)).rejects.toThrow('npc-write-failed');expect(w.preferences.worldbooks).toEqual([]);expect(await w.readEditorDraft('npc-generator')).toBeUndefined();fail.mockRestore();
 await w.restoreCloudSave(cloud);const first=new IndexedDbRepository(),second=new IndexedDbRepository(),a=(await first.read())!,b=(await second.read())!;a.preferences.worldbooks=saveNpcWorldbook(a.preferences.worldbooks!,id,{...p,name:'新名字'}).books;await first.write(a);b.preferences.worldbooks=saveNpcWorldbook(b.preferences.worldbooks!,id,{...p,name:'旧页面覆盖'}).books;await expect(second.write(b)).rejects.toThrow();expect((await first.read())!.preferences.worldbooks![0].entries[0].title).toBe('新名字');
});

it('stickers and reply snapshots survive full export, cloud/local overwrite, remapping and failed-restore recovery',async()=>{
 await seed();const w=await workspace(),s=w.sessions.value[0];s.terminal=emptyTerminal();s.terminal.stickers=[{name:'开心',url:'https://example.org/happy.gif'}];s.terminal.conversations=[{id:'dm-sticker',title:'朋友',group:false,members:['guide'],announcement:'',unread:0,messages:[{id:'sticker-message',sender:'player',text:'[表情包：开心]',at:'2026-11-29T00:00:00Z',sticker:s.terminal.stickers[0],replyTo:{messageId:'older',sender:'guide',name:'朋友',text:'晚上见'}}]}];await w.save();
 let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:test-backup';});vi.stubGlobal('document',{createElement:()=>({click(){}})});expect(await w.exportBackup()).toBe(true);const local=await downloaded!.text(),cloud=await w.createCloudWorkspaceBackup();
 const current=()=>w.sessions.value.find(x=>x.id==='local-session')!.terminal!;const expected=JSON.parse(JSON.stringify({stickers:s.terminal.stickers,message:s.terminal.conversations[0].messages[0]}));
 for(const text of [local,cloud]){const restored=parseWorkspaceBackup(text).snapshot.sessions[0].terminal!;expect(restored.stickers).toEqual(expected.stickers);expect(restored.conversations[0].messages[0]).toEqual(expected.message);}
 current().stickers=[];current().conversations=[];await w.save();expect(await w.importBackup(local,true)).toBe(true);expect(current().stickers).toEqual(expected.stickers);await w.undoCloudRestore();expect(current().stickers).toEqual([]);
 await w.restoreCloudSave(cloud);expect(current().conversations[0].messages[0]).toEqual(expected.message);await w.undoCloudRestore();expect(current().conversations).toEqual([]);
 expect(await w.importBackup(local)).toBe(true);const appended=w.sessions.value.find(x=>x.id!=='local-session')!;expect(appended.terminal!.stickers).toEqual(expected.stickers);expect(appended.terminal!.conversations[0].messages[0].replyTo).toEqual(expected.message.replyTo);await w.undoCloudRestore();
 const write=IndexedDbRepository.prototype.write;let failed=false;vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){if(!failed&&value.sessions.some(x=>x.terminal?.stickers?.length)){failed=true;throw Error('sticker-write-failed');}return write.call(this,value,recovery);});await expect(w.restoreCloudSave(cloud)).rejects.toThrow('sticker-write-failed');expect(current().stickers).toEqual([]);expect((await new IndexedDbRepository().readCloudRecovery('workspace'))!.sessions[0].terminal!.stickers).toEqual([]);
 const invalid=JSON.parse(cloud);invalid.snapshot.sessions[0].terminal.stickers[0].url='javascript:alert(1)';await expect(w.restoreCloudSave(JSON.stringify(invalid))).rejects.toThrow();expect(current().stickers).toEqual([]);
 const a=new IndexedDbRepository(),b=new IndexedDbRepository(),release=await a.lockRestore();await expect(b.lockRestore()).rejects.toThrow('另一页面');await release();
});

it('werewolf v1-v4 actions, board ballots, recap and old memories survive real download, imports, cloud overwrite, recovery and rejected writes',async()=>{
 const {scenario,dawn,speakAll,exile,toVote,elected}=await import('./helpers/werewolfScenario');
 const {actWerewolf,replayWerewolf,wolfSpectatorView,addWolfRecap}=await import('../src/domain/werewolf');
 const {terminalAnchor}=await import('../src/domain/terminalLedger');
 await seed();const w=await workspace(),s=w.sessions.value[0],repo=new IndexedDbRepository();s.terminal=emptyTerminal();
 let complete=toVote(dawn(scenario(6),'p1'));complete=speakAll(exile(complete,null));complete=toVote(dawn(complete,'p2'));complete=addWolfRecap(complete,'p1','我是狼人，第一晚出局以后只能看队友发挥了。');
 const {setupV4,gameV4,nightV4,finishV4}=await import('./helpers/werewolfV4Scenario');
 const games=[scenario(6,'villager',1),scenario(8,'villager',2),exile(elected(),'player'),complete,setupV4(16),nightV4(gameV4(14,'magician','wolfBeauty'),'player',{magic:['player','p1'],noDawn:true}),addWolfRecap(finishV4(gameV4(16)),'p1','当时我想保护情侣。')].map((g,i)=>({...g,id:'backup-wolf-'+i,anchor:terminalAnchor(s)}));
 s.terminal.werewolfGames=structuredClone(games);s.memories=[{id:'old-memory',kind:'note',text:'必须保留的旧记忆',createdAt:'2026-11-01T01:00:00Z'}];await w.save();
 let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:werewolf-download';});vi.stubGlobal('document',{createElement:()=>({click(){}})});
 expect(await w.exportBackup()).toBe(true);const local=await downloaded!.text(),cloud=await w.createCloudWorkspaceBackup(),current=()=>w.sessions.value.find(s=>s.id==='local-session')!;
 for(const file of [local,cloud]){const loaded=parseWorkspaceBackup(file).snapshot;expect(loaded.sessions[0].terminal!.werewolfGames).toEqual(games);expect(loaded.sessions[0].memories).toEqual(s.memories);expect(loaded.archive!.personas).toHaveLength(1);}
 current().terminal!.werewolfGames![2]=actWerewolf(games[2],[{type:'badge',actor:'player',target:'p4'}]);current().memories.push({id:'new-memory',kind:'note',text:'覆盖前的新记忆',createdAt:'2026-12-01T01:00:00Z'});await w.save();
 const before=JSON.parse(JSON.stringify(current())),checkRecovered=async()=>{expect(current()).toEqual(before);expect((await repo.read())!.sessions.find(s=>s.id==='local-session')).toEqual(before);};
 expect(await w.importBackup(local,true)).toBe(true);expect(current().terminal!.werewolfGames).toEqual(games);expect(wolfSpectatorView(current().terminal!.werewolfGames![3]).revealedRoles).toHaveLength(6);expect((await repo.readCloudRecovery('workspace'))!.sessions.find(s=>s.id==='local-session')).toEqual(before);await w.undoCloudRestore();await checkRecovered();
 await w.restoreCloudSave(cloud);expect(current().terminal!.werewolfGames).toEqual(games);expect(replayWerewolf(current().terminal!.werewolfGames![2]).phase).toBe('badge');await w.undoCloudRestore();await checkRecovered();
 expect(await w.importBackup(local)).toBe(true);const imported=w.sessions.value.find(s=>s.id!=='local-session')!;expect(imported.id).not.toBe('local-session');expect(imported.terminal!.werewolfGames).toEqual(games);expect(imported.memories[0].text).toBe('必须保留的旧记忆');await w.undoCloudRestore();await checkRecovered();
 for(const change of [(g:any)=>g.version=5,(g:any)=>g.unknownField=true,(g:any)=>g.recap={version:2,lines:[]}]){const bad=JSON.parse(cloud);change(bad.snapshot.sessions[0].terminal.werewolfGames[2]);await expect(w.restoreCloudSave(JSON.stringify(bad))).rejects.toThrow();await checkRecovered();}
 for(const change of [(g:any)=>g.board.version=2,(g:any)=>g.board.extra='unknown']){const bad=JSON.parse(cloud);change(bad.snapshot.sessions[0].terminal.werewolfGames[4]);await expect(w.restoreCloudSave(JSON.stringify(bad))).rejects.toThrow();await checkRecovered();}
 const write=IndexedDbRepository.prototype.write;let failed=false;vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,value,recovery){const restored=value.sessions.find(s=>s.id==='local-session');if(!failed&&restored?.memories.length===1){failed=true;throw Error('werewolf-write-failed');}return write.call(this,value,recovery);});
 await expect(w.restoreCloudSave(cloud)).rejects.toThrow('werewolf-write-failed');expect(failed).toBe(true);await checkRecovered();expect((await repo.readCloudRecovery('workspace'))!.sessions.find(s=>s.id==='local-session')).toEqual(before);expect((await new PersonaLibrary().list())[0].id).toBe('archive-a');
});it('drawing games survive real download, append import, cloud overwrite and complete undo with old memory',async()=>{
 const {createDrawingGame,actDrawing}=await import('../src/domain/drawingGame'),{terminalAnchor,recordTerminalChat,syncTerminalMemoryNotes}=await import('../src/domain/terminalLedger');await seed();const w=await workspace(),s=w.active.value!;s.terminal=emptyTerminal();recordTerminalChat(s.terminal,terminalAnchor(s),{id:'old',title:'旧聊天',group:true},['player','a'],'明天一起上课',[],['player','a']);syncTerminalMemoryNotes(s);let g=createDrawingGame([{id:'player',name:'老师'},{id:'a',name:'同学'}],terminalAnchor(s),'朋友画室',()=>.999);g=actDrawing(g,{type:'paint',strokes:[{color:'#243347',width:6,points:[[1,1],[400,300]]}]});g=actDrawing(g,{type:'wave'});s.terminal.drawingGames=[g];await w.save();
 let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:drawing-download';});vi.stubGlobal('document',{createElement:()=>({click(){}})});expect(await w.exportBackup()).toBe(true);const local=await downloaded!.text(),cloud=await w.createCloudWorkspaceBackup(),saved=JSON.parse(JSON.stringify(s)),current=()=>w.sessions.value.find(s=>s.id==='local-session')!,content=(session:typeof s)=>{const {updatedAt,...rest}=session;expect(Number.isFinite(Date.parse(updatedAt))).toBe(true);return rest;};
 expect(parseBackup(local).sessions[0]).toEqual(saved);expect(parseCloudSave(cloud).snapshot.sessions[0]).toEqual(saved);
 expect(await w.importBackup(local)).toBe(true);expect(w.sessions.value.find(s=>s.id!=='local-session')!.terminal!.drawingGames).toEqual([g]);await w.undoCloudRestore();expect(content(current())).toEqual(content(saved));
 current().terminal!.drawingGames![0]=actDrawing(g,{type:'finish'});await w.save();const before=JSON.parse(JSON.stringify(current()));await w.restoreCloudSave(cloud);expect(content(current())).toEqual(content(saved));expect((await new IndexedDbRepository().readCloudRecovery('workspace'))!.sessions[0]).toEqual(before);await w.undoCloudRestore();expect(content(current())).toEqual(content(before));
 expect(await w.importBackup(local,true)).toBe(true);expect(content(current())).toEqual(content(saved));await w.undoCloudRestore();expect(content(current())).toEqual(content(before));
 const bad=JSON.parse(cloud);bad.snapshot.sessions[0].terminal.drawingGames[0].version=9;await expect(w.restoreCloudSave(JSON.stringify(bad))).rejects.toThrow();expect(content(current())).toEqual(content(before));expect((await new PersonaLibrary().list())[0].memo).toBe('未绑定的备忘录');
});

it('lightweight room NPCs and existing memories survive full backup restore, failed write and future-version rejection',async()=>{
 await seed();const w=await workspace(),s=w.active.value!;s.terminal=emptyTerminal();s.terminal.gameNpcs=[{version:1,id:'game-npc:stable',name:'叶青',identity:'破军系学生',personality:'寡言，喜欢先听再说'}];const {terminalAnchor,recordTerminalChat,syncTerminalMemoryNotes}=await import('../src/domain/terminalLedger');recordTerminalChat(s.terminal,terminalAnchor(s),{id:'game-test',title:'狼人杀',group:true},['player','game-npc:stable'],'叶青参加了狼人杀，复盘时说自己第一天投错了票。',[],['player','game-npc:stable']);syncTerminalMemoryNotes(s);await w.save();
 const before=JSON.parse(JSON.stringify(s)),cloud=await w.createCloudWorkspaceBackup();let downloaded:Blob|undefined;vi.spyOn(URL,'createObjectURL').mockImplementation(blob=>{downloaded=blob as Blob;return 'blob:game-npc';});vi.stubGlobal('document',{createElement:()=>({click(){}})});await w.exportBackup();const local=await downloaded!.text();expect(parseBackup(local).sessions[0]).toEqual(before);expect(parseCloudSave(cloud).snapshot.sessions[0]).toEqual(before);
 expect(await w.importBackup(local)).toBe(true);const imported=w.sessions.value.find(x=>x.id!=='local-session')!;expect(imported.terminal!.gameNpcs).toEqual(before.terminal.gameNpcs);expect(imported.memories.map(m=>m.text)).toEqual(before.memories.map((m:any)=>m.text));await w.undoCloudRestore();
 const current=()=>w.sessions.value.find(x=>x.id==='local-session')!;current().terminal!.gameNpcs![0].personality='热心，喜欢讲笑话';await w.save();const changed=JSON.parse(JSON.stringify(current()));await w.restoreCloudSave(cloud);expect(current().terminal!.gameNpcs).toEqual(before.terminal.gameNpcs);expect((await new IndexedDbRepository().readCloudRecovery('workspace'))!.sessions[0]).toEqual(changed);await w.undoCloudRestore();expect(current().terminal!.gameNpcs).toEqual(changed.terminal.gameNpcs);
 const bad=JSON.parse(cloud);bad.snapshot.sessions[0].terminal.gameNpcs[0].version=2;await expect(w.restoreCloudSave(JSON.stringify(bad))).rejects.toThrow();expect(current().terminal!.gameNpcs).toEqual(changed.terminal.gameNpcs);
 const write=IndexedDbRepository.prototype.write;let failed=false;const spy=vi.spyOn(IndexedDbRepository.prototype,'write').mockImplementation(async function(this:IndexedDbRepository,v,r){if(!failed&&v.sessions[0]?.terminal?.gameNpcs?.[0].personality===before.terminal.gameNpcs[0].personality){failed=true;throw Error('npc-write-failure');}return write.call(this,v,r);});await expect(w.restoreCloudSave(cloud)).rejects.toThrow('npc-write-failure');expect(current().terminal!.gameNpcs).toEqual(changed.terminal.gameNpcs);expect(current().memories).toEqual(changed.memories);spy.mockRestore();expect((await new PersonaLibrary().list())[0].memo).toBe('未绑定的备忘录');
});
