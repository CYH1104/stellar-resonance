import {newSession,defaults} from '../domain/story';
import {createPartyRoom,type PartyKind} from '../domain/partyGames';
import {emptyTerminal,createKingRoom} from '../domain/personalTerminal';
import {terminalAnchor,recordTerminalChat,syncTerminalMemoryNotes} from '../domain/terminalLedger';
import {createWerewolf} from '../domain/werewolf';
import {createDrawingGame} from '../domain/drawingGame';
import type {LocalService} from '../domain/contracts';
export function previewData(){
 const s=newSession('学院生活 · 功能预览',{name:'访客同学',identity:'学院新生',appearance:'整洁的学院制服',personality:'喜欢探索新事物',background:'这里是展示功能的示例人设。'},'午后，学院大厅的光落在终端屏幕上。朋友发来了一条消息，邀请你去游戏室坐坐。');
 s.id='preview-session';s.initial.characters=[{id:'preview-lin',name:'林星',identity:'破军系二年级学生',relationship:'示例同学',present:true},{id:'preview-xu',name:'许澄',identity:'学院教官',relationship:'示例老师',present:true},{id:'preview-zhou',name:'周遥',identity:'学院学生',relationship:'示例同学',present:true},{id:'preview-qiao',name:'乔羽',identity:'学院学生',present:false},{id:'preview-su',name:'苏言',identity:'学院学生',present:false}];
 const t=s.terminal=emptyTerminal();t.groupsReady=true;t.friends=s.initial.characters.map(a=>({id:a.id,status:'accepted',reply:'欢迎来到学院。',note:''}));
 t.conversations=[{id:'preview-chat',title:'林星',members:['preview-lin'],group:false,announcement:'',unread:0,messages:[{id:'preview-message',sender:'preview-lin',text:'下课要不要去游戏室看看？',at:new Date().toISOString()}]},{id:'preview-group',title:'学院同学群',members:s.initial.characters.slice(0,3).map(a=>a.id),group:true,ownerId:'preview-xu',adminIds:[],managementReady:true,joined:true,announcement:'这里展示群聊、成员和群资料。',unread:0,messages:[{id:'preview-group-message',sender:'preview-zhou',text:'今天的训练结束啦，大家辛苦了！',at:new Date().toISOString()}]}];
 const seats=[{id:'player',name:s.persona.name},...s.initial.characters.map(({id,name})=>({id,name}))];t.werewolfGames=[createWerewolf(seats,terminalAnchor(s),'示例局')];t.drawingGames=[createDrawingGame(seats.slice(0,4),terminalAnchor(s),'画室预览')];
 t.partyRooms=(['eleven','truth','liar','landlord','mahjong'] as PartyKind[]).map(kind=>{const ids=s.initial.characters.slice(0,kind==='mahjong'?3:2).map(a=>a.id),r=createPartyRoom(kind,ids,'','朋友小聚','preview-'+kind);for(const id of ids)r.invitations[id]='accepted';return r;});const king=createKingRoom(t,s.initial.characters.slice(0,3).map(a=>a.id),'国王游戏示例','朋友小聚');for(const id of Object.keys(king.invitations))king.invitations[id]='accepted';
 recordTerminalChat(t,terminalAnchor(s),{id:'preview-chat',title:'林星',group:false},['player','preview-lin'],'林星邀请访客同学课后去游戏室看看。',[],['player','preview-lin']);syncTerminalMemoryNotes(s);
 const p=defaults();p.mode='server';p.terminalEnabled=true;p.terminalProfile=p.mainProfile;p.vectorEnabled=false;
 const service:LocalService={runtime:'local-card',dataset:'preview',name:'星穹学院 · 预览',narratorName:'星穹学院',capabilities:{continue:true,terminal:true,keyRequired:false,embeddings:false},greeting:[],characters:s.initial.characters,majorCharacters:[],places:[],counts:{characters:5,departments:0,places:0},missing:[]};return {session:s,preferences:p,service};
}
