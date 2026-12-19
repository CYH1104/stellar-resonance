import type {TerminalSticker} from './terminalChat';
import {replaceTerminalStickerTags} from './terminalStickerTags';

export type InlinePart = string | TerminalSticker;
export const stickerLabel=(sticker:TerminalSticker)=>'[表情包：'+sticker.name+']';
export function forumLayout(text:string,first:TerminalSticker|undefined,library:readonly TerminalSticker[]){
 const parts=stickerParts(text,first,library);
 return {
  caption:parts.filter((p):p is string=>typeof p==='string').join(''),
  stickers:parts.filter((p):p is TerminalSticker=>typeof p!=='string')
 };
}

// Existing drafts and older messages kept a single sticker outside the caption.
// Keep its URL as a snapshot. Additional tags resolve only against this save's catalogue.
export function stickerParts(text:string, first:TerminalSticker|undefined, library:readonly TerminalSticker[]):InlinePart[]{
 if(!first)return text?[text]:[];
 const result:InlinePart[]=[];
 let cursor=0,matched=false;
 const label=stickerLabel(first);
 if(!text.includes(label))return text?[text,first]:[first];
 replaceTerminalStickerTags(text,(tag,name,offset)=>{
   const sticker=name===first.name?first:library.find(s=>s.name===name);
   if(!sticker)return tag;
   if(offset>cursor)result.push(text.slice(cursor,offset));
   result.push(sticker);
   if(sticker===first)matched=true;
   cursor=offset+tag.length;
   return tag;
 });
 if(!matched)return text.split(label).flatMap((s,i):InlinePart[]=>[...(i?[first]:[]),...(s?[s]:[])]);
 if(cursor<text.length)result.push(text.slice(cursor));
 return result;
}
