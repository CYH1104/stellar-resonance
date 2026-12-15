import type {TerminalMessage} from '../domain/personalTerminal';
import {characterStickerMessage,type TerminalSticker} from '../domain/terminalChat';

/** Display projection only: keep stored replies, pagination and API history intact. */
export function terminalMessageBubbles(messages:readonly TerminalMessage[],privateChat:boolean,stickers:readonly TerminalSticker[]=[]){
 const rows: (TerminalMessage & {bubbleKey:string})[]=[];
 let lastBatch='';
 for(const stored of messages){
  const message=stored.sticker||stored.sender==='player'?stored:{...stored,...characterStickerMessage(stored.text,stickers)};
  // Only adjacent automatic messages in this private conversation may share a bubble.
  const batch=privateChat&&!message.sticker&&!message.replyTo&&message.sender!=='player'
   ?message.source?.match(/^((?:auto|main):.+:private:)\d+$/)?.[1]||'':'';
  const previous=rows.at(-1);
  if(batch){
   const lines=message.text.split(/\r?\n\s*\r?\n/).map(s=>s.trim()).filter(Boolean);
   const merge=previous&&batch===lastBatch&&previous.sender===message.sender;
   const text=[...new Set([...(merge?previous.text.split('\n\n'):[]),...lines])].join('\n\n');
   if(merge)previous.text=text;
   else rows.push({...message,text:text||message.text,bubbleKey:JSON.stringify([message.id,0])});
   lastBatch=batch;continue;
  }
  lastBatch='';
  const parts=privateChat&&message.sender!=='player'
   ?message.text.split(/\r?\n[\t ]*\r?\n(?:[\t ]*\r?\n)*/).filter(part=>part.trim())
   :[message.text];
  const texts=parts.length?parts:[message.text];
  rows.push(...texts.map((text,index)=>{const row={...message,text,bubbleKey:JSON.stringify([message.id,index])};if(index<texts.length-1)delete row.sticker;return row;}));
 }
 return rows;
}
