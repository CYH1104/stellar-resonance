import {createApp,h,reactive,nextTick} from 'vue';
import FloatingGroupChat from '../../../src/components/FloatingGroupChat.vue';
import type {ViewModel} from '../../../src/app/useWorkspace';
import {defaults,newSession} from '../../../src/domain/story';
import {emptyTerminal,validateTerminal} from '../../../src/domain/personalTerminal';
import {HttpGateway} from '../../../src/gateway/http';
import '../../../src/styles/tokens.css';import '../../../src/styles/layout.css';import '../../../src/styles/palette.css';import '../../../src/styles/terminal-workspace.css';import '../../../src/styles/refinements.css';
const session=newSession('合成聊天验收',{name:'测试玩家',appearance:'',personality:'',background:''},'开场');session.terminal=emptyTerminal();session.initial.characters=[{id:'a',name:'好友甲',present:true},{id:'b',name:'好友乙',present:true}];session.terminal.friends=['a','b'].map(id=>({id,status:'accepted',reply:'',note:''}));
session.terminal.stickers=['横图','竖图','动图'].map((name,i)=>({name,url:location.origin+'/tests/browser/terminal-chat/'+['wide.svg','tall.svg','sample.gif'][i]}));
const preferences=defaults();preferences.terminalEnabled=true;preferences.terminalProfile='main';preferences.profiles[0].model='synthetic';let failSave=false;const calls:unknown[]=[];
HttpGateway.prototype.terminal=async input=>{calls.push(input);return {messages:[{id:'a',text:'收到啦[表情包：竖图]'}],topic:'朋友聊天'} as any;};
const w=reactive({active:session,state:session.initial,preferences,credentials:{},terminalEpoch:0,busy:false,terminalBusy:false,backupWorking:false,storageStatus:'saved',loading:false,theaters:[],localService:{characters:[]},save:async()=>{},saveTerminal:async(s:any)=>{if(failSave){failSave=false;throw Error('合成保存失败');}validateTerminal(s.terminal);},connectionReady:()=>true,connectProfile:async()=>true,scopedRecall:async()=>[],indexTerminalNotes:()=>{}});
const vm=createApp({render:()=>h(FloatingGroupChat,{w:w as unknown as ViewModel})}).mount('#academy-workspace');
function find(name:string){const walk=(n:any):any=>{if(!n)return;if(n.component){const c=n.component;if(c.type.__name===name)return c;const found=walk(c.subTree);if(found)return found;}if(Array.isArray(n.children))for(const ch of n.children){const found=walk(ch);if(found)return found;}};return walk(vm.$.subTree);}
(window as any).fixture={w,calls,find,failNextSave(){failSave=true;},async chat(group=true){w.active.terminal!.conversations=[{id:'chat',title:group?'朋友群':'好友甲',group,members:group?['a','b']:['a'],...(group?{ownerId:'player',adminIds:[],managementReady:true}:{}),announcement:'',unread:0,messages:[{id:'hello',sender:'a',text:'晚上一起吃饭吧',at:'2026-12-01T10:00:00Z',knownBy:group?['player','a','b']:['player','a']},{id:'mine',sender:'player',text:'好呀',at:'2026-12-01T10:01:00Z'},{id:'sticker',sender:'a',text:'[表情包：横图]',sticker:session.terminal!.stickers![0],at:'2026-12-01T10:02:00Z'}]}];find('PersonalTerminal').setupState.u.openConversation('chat');await nextTick();}};
