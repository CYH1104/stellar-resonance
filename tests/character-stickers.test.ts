import {it,expect} from 'vitest';
import 'fake-indexeddb/auto';
// @ts-expect-error Exercise the real JavaScript server planner and parser.
import {terminalPlan,parseTerminalResult} from '../server/personal-terminal.mjs';
// @ts-expect-error Exercise the real server sticker policy.
import {withCharacterStickers,stickerRates} from '../server/terminal-stickers.mjs';
import {characterStickerMessage} from '../src/domain/terminalChat';
import {defaults,newSession,backup,parseBackup} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {terminalMainContext,applyTerminalBatch} from '../src/domain/terminalMain';
import {terminalPrivateChats} from '../src/domain/terminalLedger';
import {IndexedDbRepository} from '../src/storage/repository';
const sticker={name:'开心',url:'https://example.org/happy.gif'};
const card={characters:[{id:'a',name:'甲',str:'爱玩梗，聊天活泼。'},{id:'b',name:'乙',str:'寡言、克制，不喜玩笑。'}]};
const data={task:'chat',actorIds:['a','b'],input:'你好',persona:{name:'玩家'},context:{stickerNames:['开心']}};
function plan(roll:number,request:any=data){return withCharacterStickers(terminalPlan(card,request),request,()=>roll);}
const result=(style:string,id='a',text='你好[表情包：开心]')=>({id,text,stickerStyle:style});
it('the same sampling value permits lively personas more frequently while a never profile sends none',()=>{
 const p=plan(.3);const out=parseTerminalResult(JSON.stringify({messages:[result('frequent'),result('rare','b')]}),p);expect(out.messages).toEqual([{id:'a',text:'你好[表情包：开心]'},{id:'b',text:'你好'}]);
 for(const [style,rate] of Object.entries(stickerRates)){let sent=0;for(let i=0;i<100;i++){const out=parseTerminalResult(JSON.stringify({messages:[result(style)]}),plan(i/100));if(out.messages[0].text.includes('[表情包'))sent++;}expect(sent).toBe(Math.round(Number(rate)*100));}
 expect(p.messages.some((m:any)=>m.content.includes('完整人设')&&m.content.includes('严肃'))).toBe(true);
});
it('cannot invent image URLs, send unknown stickers, reroll on extra bubbles or repeat after the same actor just used one',()=>{
 const p=plan(0);const out=parseTerminalResult(JSON.stringify({messages:[result('frequent'),result('frequent'),result('frequent','b','文字[表情包：https://evil.test/x]')]}),p);expect(out.messages.map((m:any)=>m.text)).toEqual(['你好[表情包：开心]','你好','文字']);
 const history={...data,context:{...data.context,conversation:{messages:[{sender:'a',text:'[表情包：开心]'}]}}};expect(parseTerminalResult(JSON.stringify({messages:[result('frequent')]}),plan(0,history)).messages[0].text).toBe('你好');
 expect(characterStickerMessage('文字[表情包：https://evil.test/x]',[sticker]).sticker).toBeUndefined();
 expect(characterStickerMessage('好呀[表情包：开心]',[sticker])).toEqual({text:'好呀',sticker});
});
it('empty libraries and old requests keep text-only replies without requiring a new persisted profile',()=>{
 const request={...data,context:{}};expect(parseTerminalResult(JSON.stringify({messages:[result('frequent')]}),plan(0,request)).messages).toEqual([{id:'a',text:'你好'}]);
 expect(parseTerminalResult(JSON.stringify({messages:[{id:'b',text:'明天见'}]}),plan(0))).toEqual({topic:'明天见',messages:[{id:'b',text:'明天见'}]});
});
it('automatic group and private stickers keep scope and survive local/cloud/record/recovery roundtrips',async()=>{
 const s=newSession('表情兼容',{name:'玩家',appearance:'',personality:'',background:''},'开场');s.initial.characters=card.characters.map(a=>({...a,present:false}));s.terminal=emptyTerminal();s.terminal.stickers=[sticker];s.terminal.friends=[{id:'a',status:'accepted',reply:'好',note:''}];s.turns.push({id:'turn',input:'继续',selected:0,variants:[{id:'v',text:'故事',status:'complete',createdAt:'now',outcome:{event:'故事'}}]});
 const ctx=terminalMainContext(s),groupId=ctx.newGroupIds[0];const batch={protocolVersion:2 as const,groups:[{id:groupId,title:'同学群',members:['a','b'],ownerId:'a',adminIds:[],announcement:'',topic:'打招呼',messages:[{id:'b',text:'早上好[表情包：开心]'}]}],privateMessages:[{id:'a',text:'私聊[表情包：开心]',topic:'打招呼'}],friendRequests:[]};
 expect(applyTerminalBatch(s,batch,0)).toBe(true);const chats=s.terminal.conversations;expect(chats[0].messages[0].sticker).toEqual(sticker);expect(chats[1].messages[0].sticker).toEqual(sticker);expect(chats[1].messages[0].knownBy).toEqual(['player','a']);expect(terminalPrivateChats(s)[0].messages[0].text).toContain('[表情包：开心]');
 const snapshot={version:1 as const,sessions:[s],preferences:defaults(),archive:{version:1 as const,editorDrafts:{['session-persona:'+s.id]:'保留备注'}}};
 const local=parseBackup(backup(snapshot)),cloud=parseCloudSave(createCloudSave(snapshot,defaults()));expect(local.sessions[0].terminal).toEqual(s.terminal);expect(cloud.snapshot.sessions[0].terminal!.conversations.map(c=>c.messages)).toEqual(chats.map(c=>c.messages));
 const repo=new IndexedDbRepository('sticker-'+crypto.randomUUID());await repo.write(local);await repo.prepareCloudRecovery(local);const unlock=await repo.lockRestore();try{await repo.write(cloud.snapshot,undefined,true);}finally{await unlock();}expect((await repo.read())!.sessions[0].terminal!.conversations.map(c=>c.messages)).toEqual(chats.map(c=>c.messages));expect((await repo.readCloudRecovery('workspace'))!.sessions[0].terminal).toEqual(s.terminal);
});

it('automatic server parsing applies the same per-character policy to groups and private replies',()=>{
 const context={initialized:true,groups:[{id:'g1',title:'同学群',members:['a','b'],ownerId:'a',adminIds:[],announcement:'',history:[{speaker:'乙',text:'刚发过[表情包：开心]'}]}],newGroupIds:['g1','g2','g3','g4','g5'],friendIds:['a','b'],privateRecipientIds:['a','b'],privateChats:[],courses:[]};
 const request={...data,task:'main-auto',mode:'story-first',context:{...data.context,state:{characters:[]},mainContext:context,story:'打招呼。',allowSocial:false}};
 const p=plan(0,request),out=parseTerminalResult(JSON.stringify({protocolVersion:2,groups:[null,{...context.groups[0],messages:[result('frequent'),result('frequent','b'),result('frequent'),{id:'b',text:'去吃饭吧'}],topic:'问候'}],privateMessages:[{...result('frequent'),topic:'问候'}],friendRequests:[]}),p);
 expect(out.groups[0].messages.map((m:any)=>m.text)).toEqual(['你好[表情包：开心]','你好','你好','去吃饭吧']);
 expect(out.privateMessages[0].text).toBe('你好');expect(JSON.stringify(out)).not.toContain('stickerStyle');
});
