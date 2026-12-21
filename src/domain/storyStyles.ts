import {captureValue,injectsHtml,ruleApplies,rulePattern,type RegexContext,type RegexRule} from './regex';
import {builtinOutput} from './builtinOutput';
import {renderChunks} from './renderChunks';

export interface StyledRange {start:number;end:number;html:string}
export interface StyledChunk {index:number;source:string;ranges:StyledRange[]}
const slot=/\$(\d+)|\$<([^<>]+)>|\{\{(match|user|char)\}\}/gi;
// Only text nodes may contain substitutions. The frame also disallows scripts and network access.
function staticTemplate(template:string){
  if(!/\$\d+|\$<[^<>]+>|\{\{match\}\}/i.test(template))return false;
  const marked=template.replace(slot,'\x00');
  const body=marked.replace(/<style>[^<\x00]*<\/style>/gi,'');
  const tag=/<\/?(?:div|span|section|article|header|footer|aside|main|p|h[1-6]|blockquote|strong|em|b|i|small|ul|ol|li|br|hr|table|thead|tbody|tr|td|th|details|summary|dl|dt|dd|progress|meter|figure|figcaption|svg|path|circle|rect|line|polyline|polygon)(?:\s+(?:class|id|style|title|open|viewBox|d|fill|stroke|stroke-width|cx|cy|r|x|y|width|height|points|value|max|low|high|optimum|role|aria-label)\s*=\s*(?:"[^"<>\x00]*"|'[^'<>\x00]*'))*\s*\/?>/gi;
  const withBooleanAttrs=body.replace(/\s+(?:open|hidden|reversed|multiple|controls|loop|muted|autoplay)(?=[\s/>])/gi,'');
  return !withBooleanAttrs.replace(tag,'').includes('<') && /<[a-z]/i.test(body);
}
function escapeText(text:string){return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');}
function expand(rule:RegexRule,context:RegexContext,args:any[]){
  let captured=false,size=0;
  const html=rule.replaceString.replace(slot,(_,n:string,name:string,key?:string)=>{
    const macro=key?.toLowerCase();
    const variable=macro==='user'||macro==='char';
    const value=variable?context[macro]||'':captureValue(rule,context,args,macro==='match'?'0':n,name);
    if(!variable&&value.trim())captured=true;
    size+=value.length;
    if(size>500000)throw Error('替换结果过大');
    return escapeText(value);
  });
  return captured?html:undefined;
}
// Run in the regex worker after text cleanup. Match visible prose only, never HTML pages or state.
export function storyStyles(text:string,rules:RegexRule[],context:RegexContext,streaming:boolean,errors:string[],progress:(name:string)=>void){
  const styled:StyledChunk[]=[];
  if(context.scope!=='display'||context.placement!==2)return styled;
  const templates=rules.filter(r=>ruleApplies(r,context)&&injectsHtml(r)&&staticTemplate(r.replaceString));
  if(!templates.length)return styled;
  const chunks=renderChunks(builtinOutput(text,streaming,true).prose,true);
  let count=0,size=0;
  for(const rule of templates){
    progress(rule.scriptName);
    try{
      const pattern=rulePattern(rule,context);
      for(const [index,chunk] of chunks.entries()){
        if(chunk.kind!=='story')continue;
        const source=chunk.text;
        let entry=styled.find(item=>item.index===index);
        source.replace(pattern,(...args:any[])=>{
          const match:string=args[0],start:number=args.at(typeof args.at(-1)==='object'?-3:-2),end=start+match.length;
          if(!match||entry?.ranges.some(r=>start<r.end&&end>r.start))return match;
          const html=expand(rule,context,args);
          if(!html)return match;
          if(++count>64||(size+=html.length)>500000)throw Error('样式内容过多，剩余部分保留原文');
          if(!entry){entry={index,source,ranges:[]};styled.push(entry);}
          entry.ranges.push({start,end,html});
          return match;
        });
      }
    }catch(e){errors.push(rule.scriptName+'：'+(e instanceof Error?e.message:'正则错误'));}
    if(count>64||size>500000)break;
  }
  for(const item of styled)item.ranges.sort((a,b)=>a.start-b.start);
  return styled;
}
