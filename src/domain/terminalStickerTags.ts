/** Shared wire-tag syntax: spelling variants never bypass the server sticker policy. */
export function replaceTerminalStickerTags(text:string,replace:(tag:string,name:string)=>string):string{
 const tags=/\[[\t \u00a0\u3000]*表情包[\t \u00a0\u3000]*[：:]([^\[\]\r\n]{1,120})\]|【[\t \u00a0\u3000]*表情包[\t \u00a0\u3000]*[：:]([^【】\r\n]{1,120})】|［[\t \u00a0\u3000]*表情包[\t \u00a0\u3000]*[：:]([^［］\r\n]{1,120})］/gu;
 return text.replace(tags,(tag,square:string|undefined,corner:string|undefined,fullwidth:string|undefined)=>{
  const name=(square??corner??fullwidth??'').trim();return name&&name.length<=60?replace(tag,name):tag;
 });
}
export function hasTerminalStickerTag(text:string):boolean{
 let found=false;replaceTerminalStickerTags(text,tag=>{found=true;return tag;});return found;
}
