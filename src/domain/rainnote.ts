import {unwrapStoryTags} from './storyMarkup.ts';
import type {RegexContext,RegexRule} from './regex';

// Match the preset's five fields, independently of its name, id and language.
export const rainnotePattern=String.raw`<rainnote>\s*\[Header\s*\|\s*([^|\]]+?)\s*\|\s*([^\]]+?)\s*\]\s*\[Raindrop\s*\|\s*([^\]]+?)\s*\]\s*\[Quote\s*\|\s*([^|\]]+?)\s*\|\s*([^\]]+?)\s*\]\s*</rainnote>`;
const structure=/^<rainnote>\s*\[Header\s*\|([^|\]]+)\|([^\]]+)\]\s*\[Raindrop\s*\|([^\]]+)\]\s*\[Quote\s*\|([^|\]]+)\|([^\]]+)\]\s*<\/rainnote>$/;
function fields(block:string){
 const values=structure.exec(block)?.slice(1).map(field=>field.trim());
 return values?.every(Boolean)?values:undefined;
}
export function requestsRainnote(prompt:string){
 const start=prompt.indexOf('<rainnote>'),end=prompt.indexOf('</rainnote>',start);
 return start>=0&&end>start&&!!fields(prompt.slice(start,end+11));
}
function leadingNote(text:string){
 const start=text.indexOf('<rainnote>');
 if(start<0)return;
 // Check only the visible prefix. Keep the original wrappers around the remaining story.
 const prefix=unwrapStoryTags(text.slice(0,start)).trim().replace(/^<rainchain>[\s\S]*?<\/rainchain>\s*/,'');
 if(prefix&&!/^【[^【】\n]*\|[^【】\n]*】$/.test(prefix))return;
 const end=text.indexOf('</rainnote>',start);
 if(end<0)return;
 const values=fields(text.slice(start,end+11));
 if(values)return {values,body:(text.slice(0,start)+text.slice(end+11)).trimStart()};
}
export function storyWithoutRainnote(text:string){return leadingNote(text)?.body??text;}

// Imported regexes stay out of the main thread. Support only the known capture
// layout and a static template. All five substitutions must be in text nodes.
function staticTemplate(rule:RegexRule,context:RegexContext){
 if(rule.disabled||!rule.markdownOnly||rule.promptOnly||!rule.placement.includes(2)||rule.trimStrings.length||context.edited&&!rule.runOnEdit)return false;
 const depth=context.depth;
 if(depth!==undefined&&(rule.minDepth!=null&&depth<rule.minDepth||rule.maxDepth!=null&&rule.maxDepth>=0&&depth>rule.maxDepth))return false;
 if(rule.findRegex!==rainnotePattern)return false;
 const template=rule.replaceString.trim(),end=template.indexOf('</style>');
 if(!template.startsWith('<style>')||end<8||/[<$]/.test(template.slice(7,end))||template.includes('{{'))return false;
 const body=template.slice(end+8).replace(/<(?:div|span)(?: class="[\w -]+")?>|<\/(?:div|span)>/g,'');
 return !/[<>]/.test(body)&&body.match(/\$/g)?.length===5&&[1,2,3,4,5].every(n=>body.includes('$'+n))&&!/\$(?![1-5](?!\d))/.test(body);
}
export function rainnoteCard(text:string,rules:RegexRule[],context?:RegexContext){
 if(context?.scope!=='display'||context.placement!==2)return;
 const note=leadingNote(text);
 if(!note)return;
 const template=rules.find(rule=>staticTemplate(rule,context))?.replaceString;
 if(!template)return;
 const html=template.replace(/\$([1-5])/g,(_,n)=>note.values[Number(n)-1].replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'));
 return {html,body:note.body};
}
