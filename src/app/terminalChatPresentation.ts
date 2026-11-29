export interface MentionPart {text:string;mention:boolean}
/** Text segments only: message HTML is always rendered through Vue interpolation. */
export function terminalMentionParts(text:string,names:string[]):MentionPart[]{
 const tokens=[...new Set(names.filter(Boolean))].sort((a,b)=>b.length-a.length).map(name=>'@'+name);
 const parts:MentionPart[]=[];let start=0,index=0;
 while(index<text.length){const token=text[index]==='@'&&tokens.find(t=>text.startsWith(t,index)&&(!text[index+t.length]||/[\s，。！？、：；,.!?;:()（）]/u.test(text[index+t.length])));
  if(!token){index++;continue;}if(index>start)parts.push({text:text.slice(start,index),mention:false});parts.push({text:token,mention:true});index+=token.length;start=index;
 }
 if(start<text.length)parts.push({text:text.slice(start),mention:false});return parts;
}
export function shouldSendTerminalKey(event:Pick<KeyboardEvent,'key'|'isComposing'|'keyCode'|'shiftKey'|'ctrlKey'|'metaKey'|'altKey'>,enter:boolean){
 return event.key==='Enter'&&!event.isComposing&&event.keyCode!==229&&!event.shiftKey&&!event.altKey&&(enter||event.ctrlKey||event.metaKey);
}
