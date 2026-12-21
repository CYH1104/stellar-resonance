/** Commit only closed structural units while streaming. Never run preset regex on a partial unit. */
export function committedRenderText(source:string,streaming=false):string{
 if(!streaming)return source;
 const stack:string[]=[];let safe=0,i=0;
 const voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
 while(i<source.length){
  if(source.startsWith('```',i)){
   const line=source.indexOf('\n',i+3);if(line<0)break;
   const close=/^[ \t]*```[ \t]*(?:\r?\n|$)/gm;close.lastIndex=line+1;const end=close.exec(source);if(!end)break;
   i=close.lastIndex;if(!stack.length)safe=i;continue;
  }
  if(source.startsWith('<!--',i)){const end=source.indexOf('-->',i+4);if(end<0)break;i=end+3;continue;}
  if(source[i]==='<'){
   const declaration=source.slice(i).match(/^<!doctype\s[^>]*>/i);if(declaration){i+=declaration[0].length;continue;}
   const tag=source.slice(i).match(/^<(\/?)([\p{L}_][\p{L}\p{N}_:-]*)(?=[\s/>])(?:[^>"']|"[^"]*"|'[^']*')*>/u);
   if(tag){
    const name=tag[2].toLowerCase();i+=tag[0].length;
    if(tag[1]){if(stack.at(-1)!==name)break;stack.pop();}
    else if(!voids.has(name)&&!tag[0].endsWith('/>')){
     if(['script','style','textarea','title'].includes(name)){const close=new RegExp('</'+name+'\\s*>','ig');close.lastIndex=i;const end=close.exec(source);if(!end)break;i=close.lastIndex;}
     else stack.push(name);
    }
    if(!stack.length)safe=i;continue;
   }
   if(/^<\/?[\p{L}_!]/u.test(source.slice(i)))break;
  }
  if(!stack.length&&source.startsWith('\n\n',i))safe=i+2;
  i++;
 }
 return source.slice(0,safe);
}
export interface RenderChunk {kind:'html'|'story';text:string}
/** Extract balanced local HTML while keeping surrounding prose in the story renderer. */
function localChunks(source:string):RenderChunk[]{
 const chunks:RenderChunk[]=[];
 const startTag=/<(?:div|span|style|section|article|table|details|p|img|svg|button|h[1-6]|figure|blockquote|header|footer|aside|main|dl|ul|ol|pre)\b[^>]*>/gi;
 const tags=/<\/?([a-z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
 const voids=new Set(['area','br','col','hr','img','input','link','meta','source','wbr']);
 let cursor=0,match:RegExpExecArray|null;
 while((match=startTag.exec(source))){
  const stack:string[]=[];let end=match.index,valid=false;tags.lastIndex=match.index;
  let token:RegExpExecArray|null;
  while((token=tags.exec(source))){
   const name=token[1]!.toLowerCase(),close=token[0].startsWith('</');
   if(close){if(stack.pop()!==name)break;}
   else if(!voids.has(name)&&!token[0].endsWith('/>')){
    if(['style','script','textarea','title'].includes(name)){
     const closing=new RegExp('</'+name+'\\s*>','ig');closing.lastIndex=tags.lastIndex;const found=closing.exec(source);if(!found)break;tags.lastIndex=closing.lastIndex;
    }else stack.push(name);
   }
   if(!stack.length){end=tags.lastIndex;valid=true;break;}
  }
  if(!valid)continue;
  const before=source.slice(cursor,match.index);
  if(before.trim())chunks.push({kind:'story',text:before});
  const previous=chunks.at(-1),html=source.slice(match.index,end);
  if(!before.trim()&&previous?.kind==='html')previous.text+=before+html;
  else chunks.push({kind:'html',text:html});
  cursor=end;startTag.lastIndex=end;
 }
 if(source.slice(cursor).trim())chunks.push({kind:'story',text:source.slice(cursor)});
 return chunks;
}
const styleSource=/<(style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const takeStyles=(text:string)=>{styleSource.lastIndex=0;return text.match(styleSource)||[];};
const fenceOpening=/^[ \t]*```[^\n]*(?:\r?\n|$)/;
const fencedHtml=/^([ \t]*```[^\n]*\r?\n)([\s\S]*\r?\n)([ \t]*```[ \t]*)$/;
function injectStyles(text:string,styles:string[]){
 if(!styles.length)return text;
 const injected=styles.join('\n')+'\n',opening=fenceOpening.exec(text);
 return opening?text.slice(0,opening[0].length)+injected+text.slice(opening[0].length):injected+text;
}
const fullDocument=/^\s*(?:<!doctype\s+html|<html\b)/i;
/** What is left of a chunk once its own style blocks are ignored: the part the reader actually sees. */
const visibleMarkup=(text:string)=>text.replace(styleSource,'').trim();
/** A style block alone in its own frame renders nothing, and the markup it styles loses every rule. */
function attachStyleBlocks(chunks:RenderChunk[]):RenderChunk[]{
 const out:RenderChunk[]=[];const carried:string[]=[];
 for(const chunk of chunks){
  if(chunk.kind!=='html'){out.push(chunk);continue;}
  // Fence markers hide the doctype from the checks below, so they all read what is inside the fence.
  const fence=fencedHtml.exec(chunk.text),inner=fence?fence[2]!:chunk.text;
  // A complete document owns its head: moving its styles would put them in front of the doctype and
  // turn the page into a fragment, which drops html lang and every body attribute.
  if(fullDocument.test(inner)){out.push(chunk);continue;}
  const styles=takeStyles(chunk.text);
  // A frame holding nothing but a style block renders blank; its rules belong to the markup after it.
  if(!visibleMarkup(inner)){carried.push(...styles);continue;}
  // Every other frame keeps the styles it already has, so a self-contained fence never makes its
  // private rules visible to the fences and fragments that follow it.
  out.push({kind:'html',text:injectStyles(chunk.text,carried)});
 }
 return out;
}
/** Each closed HTML fence owns a stable iframe; later fences do not reload earlier ones. */
export function renderChunks(source:string,embedded=false):RenderChunk[]{
 const chunks:RenderChunk[]=[];const fence=/```[ \t]*html[^\n]*\r?\n[\s\S]*?^[ \t]*```[ \t]*(?:\r?\n|$)/gim;let start=0;
 const append=(text:string)=>{if(!text.trim())return;if(/^\s*(?:<!doctype\s+html|<html\b)/i.test(text))chunks.push({kind:'html',text});else chunks.push(...localChunks(text));};
 for(const match of source.matchAll(fence)){append(source.slice(start,match.index));chunks.push({kind:'html',text:match[0].trimEnd()});start=match.index!+match[0].length;}
 append(source.slice(start));return attachStyleBlocks(chunks);
}
