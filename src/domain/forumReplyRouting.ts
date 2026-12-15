import {sha256} from '@noble/hashes/sha2.js';
import {bytesToHex} from '@noble/hashes/utils.js';
export interface ForumAIReply {authorName:string;authorId:string;content:string;replyTo?:string;replyIndex?:number}
/** Stable IDs remember the generation trigger without adding fields to old backup formats. */
export function forumReplyBatchPrefix(key:string,triggerId:string){return 'forum-ai-'+bytesToHex(sha256(new TextEncoder().encode(JSON.stringify([key,triggerId]))))+'-';}
export function hasForumAIResponse(rows:{id:string;kind?:string;replyTo?:string}[],key:string,triggerId:string){const prefix=forumReplyBatchPrefix(key,triggerId);return rows.some(r=>r.kind==='ai'&&(r.id.startsWith(prefix)||r.replyTo===triggerId));}
