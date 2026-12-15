import {validateForumAnchor} from './terminalForum.ts';
import {terminalAnchorActive as anchorActive,type TerminalAnchor} from './terminalLedger.ts';
import type {ForumPost,Session,WorldState} from './contracts';
import {emptyTerminal,type PersonalTerminal} from './personalTerminal.ts';
import {normalizeActorName} from './dynamicActors.ts';
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max:number,empty=false):v is string=>typeof v==='string'&&v.length<=max&&(empty||!!v.trim());
const id=(v:unknown):v is string=>text(v,128)&&!['__proto__','constructor','prototype'].includes(v);
export interface ForumIdentity {nickname:string;bio?:string;changes?:{nickname:string;reason:string;source:string;anchor:TerminalAnchor}[]}
export function validateForumTerminalFields(t:PersonalTerminal){
 if(!object(t))throw Error('终端存档格式不正确');
 if(t.forumNickname!==undefined&&!text(t.forumNickname,30,true))throw Error('论坛昵称最多30字');
 if(t.friendGroups!==undefined){if(!Array.isArray(t.friendGroups)||t.friendGroups.length>30||new Set(t.friendGroups.map(g=>g?.id)).size!==t.friendGroups.length)throw Error('好友分组不正确');for(const g of t.friendGroups)if(!object(g)||Object.keys(g).some(k=>!['id','name'].includes(k))||!id(g.id)||!text(g.name,30))throw Error('好友分组不正确');}
 if(t.forumProfiles!==undefined){if(!object(t.forumProfiles)||Object.keys(t.forumProfiles).length>1000)throw Error('论坛资料不正确');for(const [actor,p] of Object.entries(t.forumProfiles))if(!id(actor)||!object(p)||Object.keys(p).some(k=>!['nickname','bio','changes'].includes(k))||!text(p.nickname,30)||p.bio!==undefined&&!text(p.bio,160,true))throw Error('论坛资料不正确');
  for(const profile of Object.values(t.forumProfiles||{})){if(profile.changes!==undefined){if(!Array.isArray(profile.changes)||profile.changes.length>1000)throw Error('改名记录不正确');for(const c of profile.changes){if(!object(c)||Object.keys(c).some(k=>!['nickname','reason','source','anchor'].includes(k))||!text(c.nickname,30)||/[\r\n<>]/.test(c.nickname)||!text(c.reason,300)||!text(c.source,128))throw Error('改名记录不正确');validateForumAnchor(c.anchor);}}}
 }
 for(const f of t.friends||[])if(f.groupId!==undefined&&(!id(f.groupId)||!t.friendGroups?.some(g=>g.id===f.groupId)))throw Error('好友分组不存在');
}
export function forumActors(session:Session,state?:WorldState){
 const actors=new Map<string,{id:string;name:string}>();
 for(const a of session.initial.characters)actors.set(a.id,{id:a.id,name:a.name});
 for(const turn of session.turns){const v=turn.variants[turn.selected];if(v?.status==='complete')for(const a of v.outcome?.characters||[])if(a.name)actors.set(a.id,{id:a.id,name:a.name});}
 for(const a of [...state?.characters||[],...session.terminal?.contacts||[],...session.terminal?.gameNpcs||[]])actors.set(a.id,{id:a.id,name:a.name});
 actors.set('player',{id:'player',name:state?.player.name||session.persona.name});return [...actors.values()];
}
/** IDs own identity. Legacy aliases are matched exactly and only when unambiguous. */
export function forumAuthorId(session:Session,post:Pick<ForumPost,'authorId'|'authorName'>,state?:WorldState):string|undefined {
 const actors=forumActors(session,state);if(post.authorId)return actors.some(a=>a.id===post.authorId)?post.authorId:undefined;
 const name=post.authorName.trim();const matches=actors.filter(a=>a.name.trim()===name||(session.terminal?.forumProfiles?.[a.id]?.nickname===name||session.terminal?.forumProfiles?.[a.id]?.changes?.some(c=>c.nickname===name))||a.id==='player'&&session.terminal?.forumNickname===name);
 return matches.length===1?matches[0].id:undefined;
}
const nicknameStarts=['晚风里的','下课后的','窗边的','路过的','借来的','慢半拍的','睡不醒的','等雨停的','追着云的','偷偷发芽的','午后醒来的','爱看星星的','绕远路的','晒太阳的','刚好路过的','不赶时间的','晚自习后的','清晨醒来的','听雨的','收集落叶的','忘带伞的','等下课的','翻书的','看月亮的','散步中的','打盹的','今天早起的','捡到春天的','在树下的','捧着热茶的','写到一半的','藏在口袋的'];
const nicknameEnds=['橘子汽水','云朵','月光','小熊','白桃','纸飞机','旧书签','薄荷糖','小饼干','蒲公英','晴天','晚霞','猫尾草','小蘑菇','一颗栗子','半块年糕','棉花糖','小风铃','星星','小橘猫','热可可','牛角包','小海獭','绿豆沙','白砂糖','向日葵','红豆面包','柠檬茶','小蜗牛','蓝莓','小纸船','桂花糕'];
/** Stable without storage or randomness, so the first model request already has a public alias. */
function generatedNickname(sessionId:string,actorId:string){
 let hash=2166136261;for(const char of JSON.stringify([sessionId,actorId]))hash=Math.imul(hash^char.charCodeAt(0),16777619);
 return nicknameStarts[(hash>>>0)%nicknameStarts.length]+nicknameEnds[(hash>>>16)%nicknameEnds.length];
}
function recordedNickname(session:Session,actorId:string,actors:{name:string}[]){
 const realNames=actors.map(a=>normalizeActorName(a.name)).filter(Boolean);
 const usable=(p:{authorId?:string;authorName?:string})=>p.authorId===actorId&&text(p.authorName,30)&&!realNames.some(name=>normalizeActorName(p.authorName!).includes(name));
 for(const turn of session.turns){
  const v=turn.variants[turn.selected];if(v?.status!=='complete')continue;
  for(const post of v.outcome?.forum||[]){
   for(const author of [post,...post.comments||[],...session.forumActivity?.[`forum/${v.id}/${post.id}`]?.replies||[]])if(usable(author))return author.authorName!.trim();
  }
 }
 for(const post of session.terminalForum?.posts||[])for(const author of [post,...post.comments||[],...session.forumActivity?.[post.sourceKey]?.replies||[]])if(usable(author))return author.authorName!.trim();
 for(const post of session.forumPosts||[])for(const reply of session.forumActivity?.['forum/player/'+post.id]?.replies||[])if(usable(reply))return reply.authorName!.trim();
}
export function forumProfile(session:Session,actorId:string,state?:WorldState):{nickname:string;bio:string}{
 const saved=session.terminal?.forumProfiles?.[actorId];
 if(actorId==='player')return {nickname:session.terminal?.forumNickname?.trim()||session.persona.name,bio:session.terminal?.bio||''};
 const change=saved?.changes?.filter(c=>anchorActive(session,c.anchor)).at(-1);
 return {nickname:change?.nickname||saved?.nickname||recordedNickname(session,actorId,forumActors(session,state))||generatedNickname(session.id,actorId),bio:saved?.bio||''};
}
/** Called by normal save actions only. Reading/importing an old save never rewrites it. */
export function ensureForumProfiles(session:Session,state?:WorldState):boolean{
 const missing=forumActors(session,state).filter(a=>a.id!=='player'&&!Object.hasOwn(session.terminal?.forumProfiles||{},a.id));
 if(!missing.length)return false;
 const profiles={...session.terminal?.forumProfiles};
 for(const actor of missing)profiles[actor.id]={nickname:forumProfile(session,actor.id,state).nickname};
 (session.terminal||=emptyTerminal()).forumProfiles=profiles;
 return true;
}
export function forumPostsForActor<T extends ForumPost>(posts:T[],session:Session,actorId:string,state?:WorldState):T[]{return posts.filter(post=>forumAuthorId(session,post,state)===actorId);}
export function forumDisplayName(session:Session,post:Pick<ForumPost,'authorId'|'authorName'>,state?:WorldState){const id=forumAuthorId(session,post,state);return id?forumProfile(session,id,state).nickname:post.authorName;}

export function needsForumIdentity(s:Session,id:string){const p=s.terminal?.forumProfiles?.[id];return id!=='player'&&(!p||p.nickname===generatedNickname(s.id,id));}
export function applyForumIdentityChanges(t:PersonalTerminal,updates:{by:string;nickname:string;reason:string}[],allowed:string[],anchor:TerminalAnchor,source:string){
 const seen=new Set<string>();for(const u of updates){if(!allowed.includes(u.by)||u.by==='player'||seen.has(u.by)||!text(u.nickname,30)||/[\r\n<>]/.test(u.nickname)||!text(u.reason,300))throw Error('角色改名动作不正确');seen.add(u.by);}
 for(const u of updates){const p=(t.forumProfiles||={})[u.by];if(!p)throw Error('角色昵称尚未初始化');if((p.changes?.length||0)>=1000)throw Error('角色改名记录已达上限');if(p.changes?.some(c=>c.source===source&&c.anchor.key===anchor.key&&c.nickname===u.nickname))continue;(p.changes||=[]).push({nickname:u.nickname,reason:u.reason,source,anchor});}
}
