import {it,expect,vi,afterEach} from 'vitest';
import {createSSRApp,h,reactive} from 'vue';
import {renderToString} from 'vue/server-renderer';
import {sessionLore} from '../src/app/useWorldbooks';
import {newSession,defaults,backup,parseBackup,stateAt,finishVariant} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {blankPersona} from '../src/domain/persona';
import {saveNpcWorldbook,registerNpcActors,npcRequestProfiles} from '../src/domain/npcWorldbooks';
import {ensureTerminalCodes} from '../src/app/terminalCodeRegistry';
import {terminalCodeBindings} from '../src/domain/terminalCodeVariables';
import {applyTerminalBatch} from '../src/domain/terminalMain';
import {emptyTerminal,validateTerminal,syncStoryGroups,storyGroupsNeedSync,type StoryGroupSource} from '../src/domain/personalTerminal';
import {cleanStickers,importStickers,terminalChatText} from '../src/domain/terminalChat';
import {createWerewolf,werewolfRoles,validateWerewolf} from '../src/domain/werewolf';
import {terminalAnchor} from '../src/domain/terminalLedger';
import {usePersonalTerminal} from '../src/app/usePersonalTerminal';
import {HttpGateway} from '../src/gateway/http';
import GroupAvatar from '../src/components/GroupAvatar.vue';
import type {ViewModel} from '../src/app/useWorkspace';
const npcId='npc-00000000-0000-4000-8000-000000000007';
afterEach(()=>vi.restoreAllMocks());
function base(){const s=newSession('测试',{...blankPersona(),name:'玩家',background:'与林星相恋多年'},'开场');s.initial.characters=[];s.terminal=emptyTerminal();return s;}
it('registers a local NPC for status, codes, social requests and theater selection while preserving affinity',()=>{
 const s=base(),p={...blankPersona(),name:'林星',identity:'研究员',background:'与玩家相恋多年'};const {books}=saveNpcWorldbook([],npcId,p);
 expect(registerNpcActors(s,books)).toBe(true);expect(registerNpcActors(s,books)).toBe(false);expect(s.initial.characters[0].affinity).toBeUndefined();
 ensureTerminalCodes(s);const code=terminalCodeBindings(stateAt(s))[npcId];expect(code).toMatch(/^\d{11}$/);ensureTerminalCodes(s);expect(terminalCodeBindings(stateAt(s))[npcId]).toBe(code);
 expect(npcRequestProfiles(books,[npcId])[0].persona.background).toBe(p.background);
 s.turns=[{id:'t',input:'继续',selected:0,variants:[{id:'v',text:'林星向你走来。',createdAt:'now',status:'complete',outcome:{event:'重逢'}}]}];
 expect(applyTerminalBatch(s,{groups:[],privateMessages:[],friendRequests:[{id:npcId,reason:'我们认识多年，想与你保持联系'}]},0)).toBe(true);
 expect(s.terminal!.friends[0]).toMatchObject({id:npcId,direction:'incoming'});
 s.initial.characters[0].affinity=82;s.initial.characters[0].relationship='多年恋人';registerNpcActors(s,saveNpcWorldbook(books,npcId,{...p,identity:'老师'}).books);
 expect(s.initial.characters[0]).toMatchObject({affinity:82,relationship:'多年恋人',identity:'老师'});
});
it('imports named URLs transactionally, replaces matching names and rejects executable/credential URLs',()=>{
 const original=importStickers([],'开心 + https://example.test/happy.gif\n贴贴 https://example.test/love.webp');expect(original).toHaveLength(2);
 expect(importStickers(original,'开心 + https://example.test/new.png')[0].url).toContain('new.png');
 for(const url of ['javascript:alert(1)','data:image/png;base64,AAAA','https://user:pass@example.test/a'])expect(()=>cleanStickers([{name:'坏',url}])).toThrow();
 expect(()=>importStickers(original,'错误内容')).toThrow();expect(original[0].url).toContain('happy.gif');
});
it('backs up stickers and quoted chat locally and in cloud without losing old terminal data',()=>{
 const s=base();s.terminal!.stickers=importStickers([],'开心 + https://example.test/happy.gif');s.terminal!.conversations=[{id:'g',title:'群',avatar:'',group:true,members:[npcId],announcement:'',unread:0,messages:[{id:'m',sender:'player',text:'[表情包：开心]',at:'2026-11-29T00:00:00Z',sticker:s.terminal!.stickers[0],replyTo:{messageId:'old',sender:npcId,name:'林星',text:'晚上见'},knownBy:['player',npcId]}]}];
 validateTerminal(s.terminal!);const snapshot={version:1 as const,sessions:[s],preferences:defaults()};expect(parseBackup(backup(snapshot)).sessions[0].terminal).toEqual(s.terminal);
 const cloud=parseCloudSave(createCloudSave(s,snapshot.preferences));expect(cloud.snapshot.sessions[0].terminal).toEqual(s.terminal);expect(()=>validateTerminal(emptyTerminal())).not.toThrow();
});
it('read-only sync preflight matches real synchronization, including old archived messages and edited sources',()=>{
 const t=emptyTerminal(),sources:StoryGroupSource[]=[{key:'source',slot:2,title:'剧情群',at:'now',messages:[{speaker:'林星',content:'你好'}]}];
 expect(storyGroupsNeedSync(t,sources)).toBe(true);syncStoryGroups(t,sources,[{id:npcId,name:'林星'}],'玩家');const frozen=JSON.stringify(t);expect(storyGroupsNeedSync(t,sources)).toBe(false);expect(JSON.stringify(t)).toBe(frozen);
 sources[0].messages[0].content='再见';expect(storyGroupsNeedSync(t,sources)).toBe(true);syncStoryGroups(t,sources,[],'玩家');expect(storyGroupsNeedSync(t,sources)).toBe(false);expect(storyGroupsNeedSync(t,[])).toBe(true);
 t.conversations[0].messages.push({id:'auto',sender:npcId,text:'自动消息',source:'auto:old',archived:true,at:'now'});expect(storyGroupsNeedSync(t,sources)).toBe(true);syncStoryGroups(t,sources,[],'玩家');expect(storyGroupsNeedSync(t,sources)).toBe(false);
});
it('rejects creation above sixteen, but reads a previously saved larger game',()=>{
 const s=base(),seats=Array.from({length:17},(_,i)=>({id:i?'n'+i:'player',name:'角色'+i}));expect(()=>createWerewolf(seats,terminalAnchor(s),'今天')).toThrow();
 const legacy={...createWerewolf(seats.slice(0,16),terminalAnchor(s),'今天'),version:2 as const,seats,roles:werewolfRoles(17,2)};delete legacy.board;expect(()=>validateWerewolf(legacy)).not.toThrow();
});
async function chat(){const s=base();s.initial.characters=[{id:'a',name:'甲',present:true},{id:'b',name:'乙',present:true}];s.terminal!.conversations=[{id:'g',title:'测试群',group:true,members:['a','b'],announcement:'',unread:0,joined:true,ownerId:'a',managementReady:true,messages:[{id:'m1',sender:'a',text:'今晚一起看星星',at:'now',knownBy:['player','a','b']}]}];const p=defaults();p.terminalEnabled=true;p.terminalProfile='main';p.profiles[0].model='synthetic';const w=reactive({active:s,state:s.initial,preferences:p,credentials:{},terminalEpoch:0,loading:false,busy:false,terminalBusy:false,backupWorking:false,theaters:[],storageStatus:'saved',saveTerminal:async(s:any)=>validateTerminal(s.terminal),save:async()=>{},connectionReady:()=>true,connectProfile:async()=>true,scopedRecall:async()=>[],indexTerminalNotes:()=>{}}) as unknown as ViewModel;let u!:ReturnType<typeof usePersonalTerminal>;await renderToString(createSSRApp({setup(){u=usePersonalTerminal(w);return()=>h('div');}}));u.conversationId.value='g';u.page.value='chat';return {u,w};}
it('real chat flow mentions and replies, persists stickers before AI failure and preserves retry context',async()=>{
 const {u,w}=await chat(),calls:any[]=[];vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async data=>{calls.push(data);if(calls.length===1)throw Error('synthetic failure');return {messages:[{id:'a',text:'收到你的表情啦'}],topic:'聊天'};});
 u.mention('a');expect(u.draft.value).toBe('@甲 ');u.quoteMessage('m1');u.selectedSticker.value={name:'开心',url:'https://example.test/happy.gif'};await u.sendChat();
 expect(w.active!.terminal!.conversations[0].messages).toHaveLength(2);const sent=w.active!.terminal!.conversations[0].messages[1];expect(sent.replyTo?.messageId).toBe('m1');expect(sent.sticker?.name).toBe('开心');expect(calls.length,u.error.value).toBe(1);expect(calls[0].input).toBe(terminalChatText(sent));
 await u.sendChat(true);expect(calls[1].input).toBe(calls[0].input);expect(w.active!.terminal!.conversations[0].messages).toHaveLength(3);
 const html=await renderToString(createSSRApp(GroupAvatar,{w,conversation:w.active!.terminal!.conversations[0]}));expect(html).toContain('3位群成员的拼接头像');
});
it('refuses quoting an old group message when the recipient membership has expanded',async()=>{const {u,w}=await chat();w.active!.terminal!.conversations[0].messages[0].knownBy=['player','a'];u.quoteMessage('m1');expect(u.replyTo.value).toBeUndefined();expect(u.error.value).toContain('知情范围');});

it('old enabled bound NPC lore participates in stories and theaters without modifying saved entries',()=>{
 const s=base(),p=defaults(),{books}=saveNpcWorldbook([],npcId,{...blankPersona(),name:'林星',background:'多年恋人独特背景'});books[0].entries[0].constant=false;p.worldbooks=books;s.worldbookIds=[books[0].id];registerNpcActors(s,books);
 expect(JSON.stringify(sessionLore(p,s,0,'继续','seed','林星'))).toContain('多年恋人独特背景');expect(books[0].entries[0].constant).toBe(false);
 books[0].entries[0].enabled=false;expect(JSON.stringify(sessionLore(p,s,0,'继续','seed','林星'))).not.toContain('多年恋人独特背景');books[0].entries[0].enabled=true;s.worldbookIds=[];expect(JSON.stringify(sessionLore(p,s,0,'继续','seed','林星'))).not.toContain('多年恋人独特背景');
});
it('rechecks quote recipients when membership changes before send',async()=>{const {u,w}=await chat();u.quoteMessage('m1');expect(u.replyTo.value).toBeDefined();w.active!.terminal!.conversations[0].members.push('c');u.draft.value='引用';await u.sendChat();expect(u.error.value).toContain('群成员已变化');expect(w.active!.terminal!.conversations[0].messages).toHaveLength(1);});

it('does not move an existing branch-owned NPC registration into initial state or change its affinity',()=>{
 const s=base(),p={...blankPersona(),name:'林星',identity:'研究员'},v={id:'v',text:'旧正文',status:'incomplete' as const,createdAt:'now'};s.turns.push({id:'t',input:'继续',selected:0,variants:[v]});finishVariant(s,0,v,{event:'见面',mvu:[{op:'insert',path:'/characters/'+npcId,value:{id:npcId,name:'林星',present:true,affinity:82}}]});const before=stateAt(s);
 expect(registerNpcActors(s,saveNpcWorldbook([],npcId,p).books)).toBe(false);expect(stateAt(s)).toEqual(before);expect(s.initial.characters).toHaveLength(0);expect(stateAt(parseBackup(backup({version:1,sessions:[s],preferences:defaults()})).sessions[0])).toEqual(before);
});

it('omits unknown NPC spirit levels so legacy incomplete profiles remain valid backups',()=>{
 const s=base(),books=saveNpcWorldbook([],npcId,{...blankPersona(),name:'旧NPC',mentalPowerLevel:'  '}).books;registerNpcActors(s,books);expect(s.initial.characters[0].mentalPowerLevel).toBeUndefined();
 expect(parseBackup(backup({version:1,sessions:[s],preferences:defaults()})).sessions[0].initial.characters[0].name).toBe('旧NPC');
});
