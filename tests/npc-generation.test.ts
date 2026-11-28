import {expect,it} from 'vitest';
import {blankPersona} from '../src/domain/persona';
import {defaultNpcReferences,npcGenerationContext,mergeNpcPersonaDraft,missingNpcFields} from '../src/domain/npcGeneration';
import {cleanNpcDraft} from '../src/domain/npcProfile';
import {backup,parseBackup,defaults,newSession} from '../src/domain/story';
import {newWorldbook,newWorldEntry} from '../src/domain/worldbooks';
import {cleanBackupArchive,remapBackupArchive,cloudBackupArchive} from '../src/domain/backupArchive';
import {createCloudSave,parseWorkspaceBackup} from '../src/domain/cloudBackup';
import {completeNpcFixture} from './fixtures/npc-persona.ts';
const user={...blankPersona(),name:'选中玩家',background:'REFERENCE_USER'};
it('only includes selected user, bound enabled books, and effective entries from the current preset',()=>{
 const p=defaults(),book=newWorldbook('bound'),other=newWorldbook('unbound');book.entries=[{...newWorldEntry(),content:'SELECTED_BOOK'},{...newWorldEntry(),enabled:false,content:'DISABLED_BOOK'}];other.entries=[{...newWorldEntry(),content:'UNBOUND_BOOK'}];p.worldbooks=[book,other];
 p.presets=[{id:'on',name:'选中',setId:'chosen',content:'SELECTED_PRESET',enabled:true},{id:'off',name:'停用',setId:'chosen',content:'DISABLED_PRESET',enabled:false},{id:'other',name:'其他',setId:'other',content:'OTHER_PRESET',enabled:true},{id:'group',name:'组',setId:'chosen',content:'DISABLED_GROUP',enabled:true,group:{id:'g',name:'组',order:0,collapsed:false,enabled:false}},{id:'marker',name:'标记',setId:'chosen',content:'MARKER',enabled:true,marker:true}];
 const context=npcGenerationContext({userPersonaId:'u',worldbooks:true,preset:true},[{id:'u',persona:user},{id:'v',persona:{...user,name:'UNSELECTED_USER'}}],p,['bound'],'chosen');
 expect(context.userPersona?.name).toBe('选中玩家');expect(context.worldbookEntries.map(e=>e.content)).toEqual(['SELECTED_BOOK']);expect(context.presetEntries.map(e=>e.content)).toEqual(['SELECTED_PRESET']);expect(JSON.stringify(context)).not.toContain('UNSELECTED_USER');
 const disabled=npcGenerationContext({userPersonaId:'',worldbooks:false,preset:false},[{id:'u',persona:user}],p,['bound'],'chosen');expect(disabled.userPersona).toBeUndefined();expect(disabled.worldbookEntries).toEqual([]);expect(disabled.presetEntries).toEqual([]);
 expect(()=>npcGenerationContext({...defaultNpcReferences(),userPersonaId:'missing'},[],p,[],'')).toThrow('不存在');
 p.worldbooks[0].entries[0].content='a'.repeat(180001);expect(()=>npcGenerationContext(defaultNpcReferences(),[],p,['bound'],'')).toThrow('18 万');
});
it('fills all form fields and appends extended details while preserving handwritten notes and pheromone',()=>{
 const original={...blankPersona(),name:'手填姓名',personality:'手填性格',other:'原始备注不可覆盖\n信息素：雨后松木'},generated=completeNpcFixture();const result=mergeNpcPersonaDraft(original,generated);
 expect(result.name).toBe(original.name);expect(result.personality).toBe(original.personality);expect(result.other).toContain('原始备注不可覆盖');expect(result.other).toContain('信息素：雨后松木');expect(result.other).not.toContain('信息素：雪松');expect(missingNpcFields(result)).toEqual([]);
 expect(mergeNpcPersonaDraft(result,generated)).toEqual(result);
});
it('completes a partially handwritten extra section without erasing its populated values',()=>{
 const original={...blankPersona(),other:'【基本信息】\n年龄：40岁\n身高：\n\n【社交关系】\n原有朋友关系\n信息素：无'},result=mergeNpcPersonaDraft(original,completeNpcFixture());
 expect(result.other).toContain('年龄：40岁');expect(result.other).toContain('身高：身高具体的生活细节与缘由');expect(result.other).toContain('原有朋友关系');expect(result.other).not.toContain('年龄：26岁');expect(missingNpcFields(result)).toEqual([]);
});
it('identifies omitted ordinary, derived, and extra fields',()=>{
 const result=completeNpcFixture();result.spiritPersonality='';result.pairingPreference='';result.other=result.other.replace('信息素：雪松','').replace('身高：身高具体的生活细节与缘由','身高：');
 expect(missingNpcFields(result)).toEqual(expect.arrayContaining(['精神体性格','配对偏好','信息素','其他／基本信息／身高']));
});
it('retains reference selections across local/cloud/recovery archives and remaps session persona references on append',()=>{
 const draft={version:1,id:'',wish:'详细人物',persona:blankPersona(),references:{userPersonaId:'session/old',worldbooks:false,preset:true}};
 const text=JSON.stringify(draft),archive=cleanBackupArchive({version:1,editorDrafts:{'npc-generator':text}}),snapshot={version:1 as const,sessions:[newSession('测试',user,'')],preferences:defaults(),archive};
 expect(cleanNpcDraft(JSON.parse(parseBackup(backup(snapshot)).archive!.editorDrafts!['npc-generator'])).references).toEqual(draft.references);
 expect(parseWorkspaceBackup(createCloudSave(snapshot,snapshot.preferences)).snapshot.archive?.editorDrafts).toEqual(archive.editorDrafts);
 expect(cloudBackupArchive(archive)).toEqual(archive);
 expect(JSON.parse(remapBackupArchive(archive,new Map([['old','new']])).editorDrafts!['npc-generator']).references.userPersonaId).toBe('session/new');
 expect(JSON.parse(remapBackupArchive(archive,new Map()).editorDrafts!['npc-generator']).references.userPersonaId).toBe('');
 expect(cleanNpcDraft({...draft,references:undefined}).references).toBeUndefined();
 expect(()=>cleanNpcDraft({...draft,references:{...draft.references,worldbooks:'yes'}})).toThrow();
 expect(()=>cleanNpcDraft({...draft,references:{...draft.references,unknown:true}})).toThrow();
});
