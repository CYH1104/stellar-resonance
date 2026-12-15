import {sessionStickers} from './stickerLibrary.ts';
import {cleanForumPhotos,type ForumPhotoRequest} from './forumPhotos.ts';
import type {ForumEntry,ForumPost,Session} from './contracts';
import {terminalAnchor,terminalAnchorActive,terminalAnchorQuery,type TerminalAnchor} from './terminalLedger.ts';
import {characterStickerMessage,cleanSticker} from './terminalChat.ts';
export interface TerminalForumPost extends ForumPost {sourceKey:string;createdAt:string;anchor:TerminalAnchor}
export interface TerminalForum {version:1;posts:TerminalForumPost[];rounds:string[];unread:number}
export interface ForumActivityBatch {posts:(ForumPost&{photoRequest?:ForumPhotoRequest})[];replies:{postId:string;authorId:string;authorName:string;content:string}[]}
export function visibleForumReplies(s:Session,key:string,before=s.turns.length){return (s.forumActivity?.[key]?.replies||[]).filter(r=>!r.anchor||terminalAnchorActive(s,r.anchor,before));}
export function validateForumAnchor(a:TerminalAnchor){if(!a||typeof a!=='object'||Object.keys(a).some(k=>!['key','turnId','variantId','path'].includes(k))||typeof a.key!=='string'||a.key.length>500||typeof a.turnId!=='string'||a.turnId.length>128||typeof a.variantId!=='string'||a.variantId.length>128||!Array.isArray(a.path)||a.path.length!==1||a.path.some(v=>typeof v!=='string'||v.length>500))throw Error('论坛来源不正确');}
export const emptyTerminalForum=():TerminalForum=>({version:1,posts:[],rounds:[],unread:0});
/** A stored sticker can stand alone. Never read deferred bodies or invent missing text. */
export function restoreStickerBodies(post:ForumPost){
 if(!object(post))return;
 const restore=(item:Pick<ForumPost,'content'|'sticker'>)=>{
  if(object(item)&&!Object.hasOwn(item,'content')&&object(item.sticker)){
   // Both story and terminal validators still verify the complete sticker before accepting it.
   item.content='';
  }
 };
 restore(post);
 if(Array.isArray(post.comments))for(const comment of post.comments)restore(comment);
}
/** Normalize the migrated copy, keeping the original story and all media references. */
export function restoreTerminalPosts(s:Session){
 const forum=s.terminalForum;
 if(forum?.version!==1||!Array.isArray(forum.posts))return;
 for(const p of forum.posts){
  if(!object(p))continue;
  restoreStickerBodies(p);
  for(const [key,max] of [['topic',200],['type',80],['time',100]] as const){
   const value=p[key];
   if(typeof value==='string'&&value.length<=max&&!value.trim())delete p[key];
  }
  if(!Object.hasOwn(p,'createdAt'))p.createdAt='';
 }
}
/** Copy legacy generated posts once. Existing player posts, reactions and drafts retain their IDs. */
export function ensureTerminalForum(s:Session){
 if(s.terminalForum)return false;
 const forum=emptyTerminalForum();
 for(let i=0;i<s.turns.length;i++){
  const turn=s.turns[i];
  for(let j=0;j<turn.variants.length;j++){
   const variant=turn.variants[j];if(variant.status!=='complete')continue;
   const view={...s,turns:s.turns.slice(0,i+1).map((t,n)=>n===i?{...t,selected:j}:t)};
   const anchor=terminalAnchor(view);
   for(const post of variant.outcome?.forum||[])forum.posts.push({...JSON.parse(JSON.stringify(post)),sourceKey:`forum/${variant.id}/${post.id}`,createdAt:variant.createdAt===undefined?'':variant.createdAt,anchor});
  }
 }
 s.terminalForum=forum;restoreTerminalPosts(s);return true;
}
/** Index metadata without decoding off-page bodies, pictures or comments. */
function lazyForumMedia<T extends {content:string;sticker?:import('./terminalChat').TerminalSticker}>(source:T,s:Session):T {
 const view={} as T;
 for(const key of Object.keys(source))Object.defineProperty(view,key,{enumerable:true,configurable:true,get:()=>source[key as keyof T]});
 const media=()=>characterStickerMessage(source.content,sessionStickers(s));
 Object.defineProperties(view,{
  content:{enumerable:true,configurable:true,get:()=>media().text},
  sticker:{enumerable:true,configurable:true,get:()=>media().sticker||source.sticker}
 });
 return view;
}
export function visibleTerminalPosts(s:Session,before=s.turns.length):ForumEntry[]{
 const query=terminalAnchorQuery(s,before),result:ForumEntry[]=[];
 for(const p of s.terminalForum?.posts||[]){
  if(!query.active(p.anchor))continue;
  const view=lazyForumMedia(p,s) as unknown as ForumEntry;
  Object.defineProperties(view,{
   key:{enumerable:true,value:p.sourceKey},turnId:{enumerable:true,value:p.anchor.turnId},
   variantId:{enumerable:true,value:p.anchor.variantId},round:{enumerable:true,value:query.round(p.anchor.turnId)},
   comments:{enumerable:true,configurable:true,get:()=>p.comments?.map(c=>lazyForumMedia(c,s))}
  });
  result.push(view);
 }
 return result.reverse();
}
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max:number,empty=false):v is string=>typeof v==='string'&&v.length<=max&&(empty||!!v.trim());
export function validateTerminalForum(s:Session){
 const f=s.terminalForum;if(f===undefined)return;
 if(!object(f)||Object.keys(f).some(k=>!['version','posts','rounds','unread'].includes(k))||f.version!==1||!Array.isArray(f.posts)||f.posts.length>10000||!Array.isArray(f.rounds)||f.rounds.length>10000||f.rounds.some(x=>!text(x,500))||!Number.isSafeInteger(f.unread)||f.unread<0)throw Error('终端论坛记录格式不正确或版本过新');
 const keys=new Set<string>();
 for(const [index,p] of f.posts.entries()){
  const fail=(reason:string):never=>{
   const error=Error(`终端论坛帖子格式不正确（第${index+1}条，${reason}）`);
   const round=s.turns.findIndex(t=>t.id===p?.anchor?.turnId&&t.variants.some(v=>v.id===p.anchor.variantId));
   if(round>=0)Object.assign(error,{turnId:p.anchor.turnId,variantId:p.anchor.variantId,round:round+1});
   throw error;
  };
  if(!object(p))fail('帖子缺失');
  if(Object.keys(p).some(k=>!['id','sourceKey','authorId','authorName','content','topic','type','time','sticker','photos','comments','createdAt','anchor'].includes(k)))fail('含未知字段');
  if(!text(p.id,128))fail('帖子编号');
  if(!text(p.sourceKey,500)||!p.sourceKey.startsWith('forum/')||keys.has(p.sourceKey))fail('来源编号无效或重复');
  if(!text(p.authorName,80)||p.authorId!==undefined&&!text(p.authorId,128))fail('作者信息');
  if(!p.sticker&&(p.content===undefined||typeof p.content==='string'&&!p.content.trim()))fail('缺少正文和表情包');
  if(!text(p.content,3200,!!p.sticker))fail('正文格式或长度');
  if(!text(p.createdAt,100,true))fail('创建时间');
  if(p.topic!==undefined&&!text(p.topic,200))fail('话题');
  if(p.type!==undefined&&!text(p.type,80))fail('类型');
  if(p.time!==undefined&&!text(p.time,100))fail('显示时间');
  keys.add(p.sourceKey);if(p.sticker!==undefined)cleanSticker(p.sticker);if(p.photos!==undefined)cleanForumPhotos(p.photos);
  const a=p.anchor;if(!object(a)||Object.keys(a).some(k=>!['key','turnId','variantId','path'].includes(k))||!text(a.key,500)||!text(a.turnId,128,true)||!text(a.variantId,128,true)||!Array.isArray(a.path)||a.path.length!==1||a.path.some(v=>!text(v,500)))throw Error('终端论坛来源不正确');
  if(p.comments!==undefined){if(!Array.isArray(p.comments)||p.comments.length>100)throw Error('终端论坛评论格式不正确');for(const c of p.comments){if(!object(c)||Object.keys(c).some(k=>!['id','authorId','authorName','content','sticker'].includes(k))||!text(c.id,128)||!text(c.authorName,80)||!text(c.content,1200,!!c.sticker)||c.authorId!==undefined&&!text(c.authorId,128))throw Error('终端论坛评论格式不正确');if(c.sticker!==undefined)cleanSticker(c.sticker);}}
 }
}
/** Stage a complete batch before changing the save; arbitrary author or target objects are rejected. */
export function appendTerminalForumActivity(s:Session,batch:ForumActivityBatch,available:ForumEntry[],roundId?:string,originAnchor=terminalAnchor(s)){
 ensureTerminalForum(s);const current=s.terminalForum!;if(roundId&&current.rounds.includes(roundId))return;
 if(!batch||!Array.isArray(batch.posts)||batch.posts.length<1||batch.posts.length>5||!Array.isArray(batch.replies)||batch.replies.length>8)throw Error('论坛动态格式不正确');
 const next=JSON.parse(JSON.stringify(current)) as TerminalForum,activity=JSON.parse(JSON.stringify(s.forumActivity||{})) as NonNullable<Session['forumActivity']>,anchor=originAnchor,at=new Date().toISOString();
 const validAuthor=(v:{authorId?:string;authorName:string;content:string})=>text(v.authorId,128)&&v.authorId!=='player'&&text(v.authorName,80)&&text(v.content,3000);
 for(const p of batch.posts){if(!validAuthor(p)||p.comments?.some(c=>!validAuthor(c)))throw Error('论坛动态作者不正确');const id=crypto.randomUUID();const {photoRequest,...post}=p;next.posts.push({...post,id,sourceKey:'forum/terminal/'+id,anchor,createdAt:at,...(photoRequest?{photos:[{id:crypto.randomUUID(),...photoRequest,url:''}]}:{})});}
 let savedReplies=0;
 for(const r of batch.replies){const post=available.find(p=>p.key===r.postId);if(!post||!validAuthor(r)||r.content.length>1000)throw Error('论坛回复来源不正确');const a=activity[post.key]||={liked:false,replies:[]};if(a.replies.length>=100)continue;const media=characterStickerMessage(r.content,sessionStickers(s));a.replies.push({id:crypto.randomUUID(),createdAt:at,anchor,kind:'ai',authorId:r.authorId,authorName:r.authorName,replyTo:post.id,...media});savedReplies++;}
 if(roundId)next.rounds.push(roundId);next.unread+=batch.posts.length+savedReplies;
 validateTerminalForum({...s,terminalForum:next});s.terminalForum=next;s.forumActivity=activity;s.updatedAt=at;return next.posts.slice(-batch.posts.length);
}
