import {sha256} from '@noble/hashes/sha2.js';
import {bytesToHex} from '@noble/hashes/utils.js';
import type {ForumComment,ForumReaction} from './contracts';
import type {TerminalSticker} from './terminalChat';

export interface ForumCommentRow {
 id:string;authorName:string;authorId?:string;replyTo?:string;user:boolean;
 readonly text:string;readonly sticker:TerminalSticker|undefined;
}
export interface ForumCommentThread {root:ForumCommentRow;replies:ForumCommentRow[]}
/** Only metadata is read here. Off-screen text and media can still be unloaded. */
export function forumCommentRows(built:ForumComment[],activity:ForumReaction['replies']):ForumCommentRow[]{
 return [
  ...built.map(c=>({id:c.id,authorName:c.authorName,authorId:c.authorId,user:false,
   get text(){return c.content;},get sticker(){return c.sticker;}})),
  ...activity.map(c=>({id:c.id,authorName:c.authorName||'我',authorId:c.kind==='ai'?c.authorId:'player',replyTo:c.replyTo,user:c.kind!=='ai',
   get text(){return c.text;},get sticker(){return c.sticker;}}))
 ];
}
/** Old AI replies to the post itself, orphaned links and cyclic legacy links stay visible. */
export function forumCommentThreads(rows:ForumCommentRow[],postId:string):ForumCommentThread[]{
 const byId=new Map<string,ForumCommentRow>(),duplicates=new Set<string>();
 for(const row of rows){if(byId.has(row.id))duplicates.add(row.id);byId.set(row.id,row);}
 const rootOf=(row:ForumCommentRow)=>{
  const seen=new Set<ForumCommentRow>();let current=row;
  while(current.replyTo&&current.replyTo!==postId&&!duplicates.has(current.replyTo)){
   if(seen.has(current))return row;seen.add(current);
   const parent=byId.get(current.replyTo);if(!parent)break;current=parent;
  }
  return current;
 };
 const groups=new Map<ForumCommentRow,ForumCommentThread>();
 for(const row of rows){const root=rootOf(row);if(!groups.has(root))groups.set(root,{root,replies:[]});if(row!==root)groups.get(root)!.replies.push(row);}
 return [...groups.values()];
}
/** Existing draft maps already support arbitrary bounded keys; no save-format change. */
export function forumReplyDraftKey(postKey:string,replyTo?:string){
 return replyTo?'forum-reply/'+bytesToHex(sha256(new TextEncoder().encode(JSON.stringify([postKey,replyTo])))):postKey;
}
