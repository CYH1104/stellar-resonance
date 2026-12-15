import {sessionStickers} from './stickerLibrary.ts';
import {cleanForumPhotos,type ForumPhoto} from './forumPhotos.ts';
import type {ForumPost,Session} from './contracts';
import {availableStickers,cleanSticker,type TerminalSticker} from './terminalChat.ts';
import {terminalAnchor,terminalAnchorActive,terminalAnchorQuery,type TerminalAnchor} from './terminalLedger.ts';
import {forumProfile,ensureForumProfiles} from './forumProfiles.ts';
export interface ForumDraft {text:string;sticker?:TerminalSticker;photos?:ForumPhoto[]}
export interface PlayerForumPost extends ForumPost {authorId:'player';anchor:TerminalAnchor;createdAt:string}
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const text=(v:unknown,max:number,empty=false):v is string=>typeof v==='string'&&v.length<=max&&(empty||!!v.trim());
const safeKey=(v:string)=>!!v&&v.length<=500&&!['__proto__','prototype','constructor'].includes(v);
export function validateForumDraft(v:unknown,max=3000):asserts v is ForumDraft {if(!object(v)||Object.keys(v).some(k=>!['text','sticker','photos'].includes(k))||!text(v.text,max,true))throw Error('论坛草稿不正确');if(v.sticker!==undefined)cleanSticker(v.sticker);if(v.photos!==undefined){if(max!==3000)throw Error('配图仅用于终端帖子正文');cleanForumPhotos(v.photos);}}
export function validateForumSession(s:Session){
 if(s.forumDrafts!==undefined){if(!object(s.forumDrafts)||Object.keys(s.forumDrafts).length>1000)throw Error('论坛草稿不正确');for(const [k,v] of Object.entries(s.forumDrafts)){if(!safeKey(k))throw Error('论坛草稿标识不正确');validateForumDraft(v,k==='new-post'?3000:1000);}}
 if(s.forumPosts!==undefined){if(!Array.isArray(s.forumPosts)||s.forumPosts.length>1000||new Set(s.forumPosts.map(p=>p?.id)).size!==s.forumPosts.length)throw Error('论坛发帖记录不正确');for(const p of s.forumPosts){if(!object(p)||Object.keys(p).some(k=>!['id','authorId','authorName','content','sticker','photos','createdAt','anchor','type'].includes(k))||!text(p.id,128)||p.authorId!=='player'||!text(p.authorName,80)||!text(p.content,3000,true)||!p.content.trim()&&!p.sticker&&!p.photos?.length||!text(p.createdAt,100)||p.type!==undefined&&!text(p.type,40))throw Error('论坛发帖记录不正确');if(p.sticker!==undefined)cleanSticker(p.sticker);if(p.photos!==undefined)cleanForumPhotos(p.photos);const a=p.anchor;if(!object(a)||Object.keys(a).some(k=>!['key','turnId','variantId','path'].includes(k))||!text(a.key,500)||!text(a.turnId,128,true)||!text(a.variantId,128,true)||!Array.isArray(a.path)||a.path.length!==1||a.path.some(v=>!text(v,500)))throw Error('论坛分支来源不正确');}}
}
export function selectedForumSticker(s:Session,sticker?:TerminalSticker){if(!sticker)return undefined;const clean=cleanSticker(sticker),found=availableStickers(sessionStickers(s)).find(x=>x.name===clean.name&&x.url===clean.url);if(!found)throw Error('请从表情包列表中选择');return {...found};}
export function postToForum(s:Session,draft:ForumDraft):string {validateForumDraft(draft);if(!draft.text.trim()&&!draft.sticker&&!draft.photos?.length)throw Error('请填写内容、选择表情包或生成配图');if((s.forumPosts?.length||0)>=1000)throw Error('本存档发帖数量已达上限');const sticker=selectedForumSticker(s,draft.sticker),id=crypto.randomUUID();ensureForumProfiles(s);(s.forumPosts||=[]).push({id,authorId:'player',authorName:forumProfile(s,'player').nickname,content:draft.text.trim(),...(sticker?{sticker}:{}),...(draft.photos?.length?{photos:cleanForumPhotos(draft.photos)}:{}),createdAt:new Date().toISOString(),anchor:terminalAnchor(s),type:'动态'});s.updatedAt=new Date().toISOString();return 'forum/player/'+id;}
export function visiblePlayerForum(s:Session,before=s.turns.length){
 const query=terminalAnchorQuery(s,before);
 return (s.forumPosts||[]).filter(p=>query.active(p.anchor)).map(p=>{
  const view={} as PlayerForumPost&{key:string;turnId:string;variantId:string;round:number};
  for(const key of Object.keys(p))Object.defineProperty(view,key,{enumerable:true,get:()=>p[key as keyof PlayerForumPost]});
  Object.defineProperties(view,{key:{enumerable:true,value:'forum/player/'+p.id},turnId:{enumerable:true,value:p.anchor.turnId},variantId:{enumerable:true,value:p.anchor.variantId},round:{enumerable:true,value:query.round(p.anchor.turnId)}});
  return view;
 }).reverse();
}
