import {afterEach,expect,it,vi} from 'vitest';
import {createSSRApp,h,reactive} from 'vue';
import {renderToString} from 'vue/server-renderer';
import {blankPersona} from '../src/domain/persona';
import {localNpcs,saveNpcWorldbook,npcTerminalActors,npcRequestProfiles} from '../src/domain/npcWorldbooks';
import {newWorldbook,cleanWorldbooks,importWorldbook,exportWorldbook} from '../src/domain/worldbooks';
import {backup,parseBackup,defaults,newSession} from '../src/domain/story';
import {createCloudSave,parseWorkspaceBackup} from '../src/domain/cloudBackup';
import {cleanBackupArchive,cloudBackupArchive,remapBackupArchive} from '../src/domain/backupArchive';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {usePersonalTerminal} from '../src/app/usePersonalTerminal';
import {HttpGateway} from '../src/gateway/http';
import type {ViewModel} from '../src/app/useWorkspace';
const id='npc-00000000-0000-4000-8000-000000000001',other='npc-00000000-0000-4000-8000-000000000002';
const persona={...blankPersona(),name:'林星',identity:'图书管理员',personality:'说话很慢',background:'收藏星图',rawText:'完整原文'};
afterEach(()=>vi.restoreAllMocks());
it('creates or reuses the NPC book and updates exact identities without merging same-name people',()=>{
 const base={...newWorldbook('book'),name:'NPC 世界书'};
 const a=saveNpcWorldbook([base],id,persona);expect(a.books).toHaveLength(1);expect(a.npc.bookId).toBe('book');expect(base.entries).toEqual([]);
 const b=saveNpcWorldbook(a.books,other,persona);expect(localNpcs(b.books)).toHaveLength(2);
 const c=saveNpcWorldbook(b.books,id,{...persona,personality:'外向'});expect(localNpcs(c.books).map(n=>n.persona.personality)).toEqual(['外向','说话很慢']);
 const roundtrip=importWorldbook(exportWorldbook(c.books[0]));expect(localNpcs([roundtrip]).map(n=>n.persona)).toEqual(localNpcs(c.books).map(n=>n.persona));
});
it('rejects unknown NPC versions and conflicting duplicate identities before import',()=>{
 const a=saveNpcWorldbook([],id,persona).books;const bad=structuredClone(a);const extra=JSON.parse(bad[0].entries[0].extra);extra.extensions.academy_npc.version=2;bad[0].entries[0].extra=JSON.stringify(extra);expect(()=>cleanWorldbooks(bad)).toThrow('版本');
 const b=saveNpcWorldbook([],id,{...persona,background:'另一份资料'}).books;expect(()=>cleanWorldbooks([...a,...b])).toThrow('不同版本');
 const duplicate={...structuredClone(a[0]),id:'duplicate'};const updated=saveNpcWorldbook([...a,duplicate],id,{...persona,personality:'外向'});expect(updated.books.every(b=>localNpcs([b])[0].persona.personality==='外向')).toBe(true);
});
it('retains NPC worldbook, friend records and drafts in local/cloud backups and recovery archives',()=>{
 const books=saveNpcWorldbook([],id,persona).books,p={...defaults(),worldbooks:books,defaultWorldbookIds:[books[0].id]};
 const s=newSession('测试',{...blankPersona(),name:'玩家'},'');s.terminal=emptyTerminal();s.terminal.contacts=npcTerminalActors(books,[]);s.terminal.friends=[{id,status:'accepted',reply:'好',note:''}];s.worldbookIds=[books[0].id];
 const text=JSON.stringify({version:1,id,persona,wish:'NPC 描述'}),archive=cleanBackupArchive({version:1,editorDrafts:{'npc-generator':text}}),snapshot={version:1 as const,sessions:[s],preferences:p,archive};
 const local=parseBackup(backup(snapshot));expect(local.preferences.worldbooks).toEqual(books);expect(local.sessions[0].terminal?.friends).toEqual(s.terminal.friends);expect(local.archive).toEqual(archive);
 const cloud=parseWorkspaceBackup(createCloudSave(snapshot,p)).snapshot;expect(cloud.preferences.worldbooks).toEqual(books);expect(cloud.archive?.editorDrafts).toEqual(archive.editorDrafts);
 expect(remapBackupArchive(archive,new Map([[s.id,'new-session']]))).toEqual(archive);expect(cloudBackupArchive(archive)).toEqual(archive);
 expect(cleanBackupArchive({version:1}).editorDrafts).toBeUndefined();expect(()=>cleanBackupArchive({version:1,editorDrafts:{'npc-generator':JSON.stringify({version:2})}})).toThrow();
});
it('exposes only enabled NPCs and sends only explicitly participating profiles',()=>{
 const books=saveNpcWorldbook(saveNpcWorldbook([],id,persona).books,other,{...persona,name:'另一个'}).books;
 expect(npcRequestProfiles(books,[id]).map(n=>n.id)).toEqual([id]);books[0].entries[0].enabled=false;expect(npcTerminalActors(books,[]).map(n=>n.id)).toEqual([other]);expect(npcRequestProfiles(books,[id])).toEqual([]);
});
async function fixture(){
 const s=newSession('测试',{...blankPersona(),name:'玩家'},'');s.terminal=emptyTerminal();
 const w=reactive({active:s,state:s.initial,preferences:{...defaults(),terminalProfile:'main',worldbooks:saveNpcWorldbook([],id,persona).books},credentials:{},loading:false,busy:false,terminalBusy:false,theaters:[],storageStatus:'saved',saveTerminal:vi.fn(async()=>{}),connectionReady:()=>true,scopedRecall:async()=>[],indexTerminalNotes:()=>{}}) as unknown as ViewModel;
 let u!:ReturnType<typeof usePersonalTerminal>;await renderToString(createSSRApp({setup(){u=usePersonalTerminal(w);return()=>h('div');}}));return {w,u};
}
it('finds local NPC by name, preserves persona identity, and allows acceptance or refusal through terminal API',async()=>{
 const {w,u}=await fixture();const call=vi.spyOn(HttpGateway.prototype,'terminal').mockResolvedValue({accepted:false,reply:'今天不方便。'});
 u.addMode.value='name';u.search.value='林星';await u.lookupCode();expect(u.lookup.value?.id).toBe(id);u.note.value='一起聊星图';await u.friendApply(id);
 expect(w.active!.terminal!.contacts?.[0].id).toBe(id);expect(w.active!.terminal!.friends[0].status).toBe('declined');expect((call.mock.calls[0][0] as any).context.npcProfiles[0].persona).toEqual(persona);
 call.mockResolvedValue({accepted:true,reply:'可以。'});await u.friendApply(id);expect(w.active!.terminal!.friends[0].status).toBe('accepted');await u.openChat(id);expect(u.conversation.value?.members).toEqual([id]);
});
it('does not call the model or report a sent request when persisting the contact fails',async()=>{
 const {w,u}=await fixture();vi.mocked(w.saveTerminal).mockRejectedValue(Error('disk failed'));const call=vi.spyOn(HttpGateway.prototype,'terminal');u.note.value='你好';await u.friendApply(id);expect(call).not.toHaveBeenCalled();expect(u.error.value).toBe('disk failed');expect(w.active!.terminal!.friends).toEqual([]);
});
it('refreshes renamed contacts and uses an enabled copy when the first worldbook copy is disabled',()=>{
 const books=saveNpcWorldbook([],id,persona).books,contact=npcTerminalActors(books,[])[0];contact.relationship='好友';contact.affinity=25;const updated=saveNpcWorldbook(books,id,{...persona,name:'林新星'}).books;
 const roster=npcTerminalActors(updated,[],[contact]);expect(roster[0].name).toBe('林新星');expect(roster[0].relationship).toBe('好友');expect(roster[0].affinity).toBe(25);expect(npcRequestProfiles(updated,[id])[0].persona.name).toBe(roster[0].name);
 const disabled=structuredClone(updated[0]);disabled.id='disabled-copy';disabled.entries[0].enabled=false;expect(localNpcs([disabled,...updated])[0].enabled).toBe(true);
});
