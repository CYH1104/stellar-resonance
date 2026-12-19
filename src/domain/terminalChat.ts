import {builtinStickers} from '../data/builtinStickers.ts';
import type {TerminalMessage} from './personalTerminal';
import {replaceTerminalStickerTags} from './terminalStickerTags.ts';
export interface TerminalSticker {name:string;url:string}
/** Personal entries take priority by name; no mutation or save migration. */
export function availableStickers(stickers:readonly TerminalSticker[]=[]):TerminalSticker[]{const names=new Set(stickers.map(s=>s.name));return [...stickers,...builtinStickers().filter(s=>!names.has(s.name))];}
export interface TerminalQuote {messageId:string;sender:string;name:string;text:string}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function cleanSticker(value:unknown):TerminalSticker {
 if(!object(value)||Object.keys(value).some(k=>!['name','url'].includes(k))||typeof value.name!=='string'||!value.name.trim()||value.name.length>60||typeof value.url!=='string'||value.url.length>4000)throw Error('表情包需要1～60字的名字和HTTP/HTTPS图片URL');
 let url:URL;try{url=new URL(value.url.trim());}catch{throw Error('表情包URL格式不正确');}
 if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error('表情包仅支持无账号密码的HTTP/HTTPS图片URL');
 return {name:value.name.trim(),url:url.href};
}
export function cleanStickers(value:unknown):TerminalSticker[]{
 if(!Array.isArray(value)||value.length>200)throw Error('最多保存200个表情包');
 const rows=value.map(cleanSticker);if(new Set(rows.map(s=>s.name)).size!==rows.length)throw Error('表情包名字不能重复');return rows;
}
export function importStickers(current:TerminalSticker[],input:string):TerminalSticker[]{
 if(input.length>820000)throw Error('表情包导入内容过长');
 const incoming=input.split(/\r?\n/).map(s=>s.trim()).filter(Boolean).map(line=>{
  const match=/^(.+?)(?:\s*\+\s*|\s+)(https?:\/\/\S+)$/i.exec(line);
  if(!match)throw Error('每行按“表情包名字 + URL”填写');return cleanSticker({name:match[1],url:match[2]});
 });
 if(!incoming.length)throw Error('请先填写表情包名字和URL');
 const merged=new Map(cleanStickers(current).map(s=>[s.name,s]));for(const row of incoming)merged.set(row.name,row);return cleanStickers([...merged.values()]);
}
export function validateQuote(value:unknown):asserts value is TerminalQuote {
 if(!object(value)||Object.keys(value).some(k=>!['messageId','sender','name','text'].includes(k))||typeof value.messageId!=='string'||!value.messageId||value.messageId.length>128||typeof value.sender!=='string'||!value.sender||value.sender.length>128||typeof value.name!=='string'||!value.name.trim()||value.name.length>100||typeof value.text!=='string'||!value.text.trim()||value.text.length>300)throw Error('引用消息格式不正确');
}
export function terminalChatText(m:Pick<TerminalMessage,'text'|'sticker'|'replyTo'>):string {
 const label=m.sticker?'[表情包：'+m.sticker.name+']':'';
 const text=m.sticker?(m.text&&!m.text.includes(label)?m.text+'\n'+label:m.text||label):m.text;
 return m.replyTo?'[回复 '+m.replyTo.name+'：'+m.replyTo.text+']\n'+text:text;
}

/** Wire tags keep automatic batches readable by old clients. Only a saved catalogue URL
 * can become an image; model-supplied URLs never enter the stored sticker field. */
export function characterStickerMessage(text:string,stickers:readonly TerminalSticker[]=[]):{text:string;sticker?:TerminalSticker}{
 let sticker:TerminalSticker|undefined;
 const caption=replaceTerminalStickerTags(text,(tag,name)=>{
  if(sticker)return name===sticker.name?'':tag;
  const found=stickers.find(s=>s.name===name)||builtinStickers().find(s=>s.name===name);if(!found)return tag;
  sticker=cleanSticker(found);return '';
 }).trim();
 return sticker?{text:caption||'[表情包：'+sticker.name+']',sticker}:{text};
}
export function characterStickerNames(stickers:TerminalSticker[]=[]){return availableStickers(stickers.slice(0,200)).map(s=>s.name).filter(name=>!/[\[\]\r\n]/.test(name));}
