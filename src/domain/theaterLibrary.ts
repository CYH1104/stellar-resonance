import {cleanRegexRules,type RegexRule} from './regex';
import {cleanTheaterShare,type TheaterShare} from './theaterShare';
import type {TheaterSetting} from './contracts';

export interface TheaterLibraryEntry {id:string;theater:TheaterShare;regexRules:RegexRule[]}
export const MAX_THEATER_LIBRARY=100;
const maxRules=500;
const entryKeys=new Set(['id','theater','regexRules']);
const theaterKeys=new Set(['version','title','kind','instruction','templateId']);
const regexKeys=new Set(['id','setId','allowSandboxHtml','scriptName','findRegex','replaceString','trimStrings','placement','disabled','markdownOnly','promptOnly','runOnEdit','substituteRegex','minDepth','maxDepth']);

function assertPlain(value:unknown,message:string):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error(message);
  return value as Record<string,unknown>;
}
function assertKeys(value:Record<string,unknown>,allowed:Set<string>,message:string){
  if(Object.keys(value).some(key=>!allowed.has(key)))throw new Error(message);
}

export function cleanLocalTheaterRegexRules(value:unknown):RegexRule[]{
  if(!Array.isArray(value)||value.length>maxRules)throw new Error('本地小剧场库正则格式不正确');
  const seen=new Set<string>();
  return value.map(raw=>{
    const item=assertPlain(raw,'本地小剧场库正则格式不正确');
    assertKeys(item,regexKeys,'本地小剧场库包含无法识别的正则字段');
    const [rule]=cleanRegexRules([item]);
    if(!rule||seen.has(rule.id))throw new Error('本地小剧场库正则格式不正确');
    seen.add(rule.id);
    const {setId,...withoutSet}=rule;
    return {...withoutSet,placement:[7],markdownOnly:true,promptOnly:false};
  });
}

export function cleanTheaterLibraryEntry(value:unknown):TheaterLibraryEntry{
  const item=assertPlain(value,'本地小剧场库格式不正确');
  assertKeys(item,entryKeys,'本地小剧场库包含无法识别的字段');
  if(typeof item.id!=='string'||!item.id.trim()||item.id.length>128)throw new Error('本地小剧场库格式不正确');
  const theater=assertPlain(item.theater,'本地小剧场库格式不正确');
  assertKeys(theater,theaterKeys,'本地小剧场库包含无法识别的小剧场字段');
  return {id:item.id.trim(),theater:cleanTheaterShare(theater),regexRules:cleanLocalTheaterRegexRules(item.regexRules)};
}

export function cleanTheaterLibrary(value:unknown):TheaterLibraryEntry[]{
  if(!Array.isArray(value)||value.length>MAX_THEATER_LIBRARY)throw new Error('本地小剧场库格式不正确');
  const ids=new Set<string>();
  return value.map(item=>{
    const entry=cleanTheaterLibraryEntry(item);
    if(ids.has(entry.id))throw new Error('本地小剧场库包含重复 ID');
    ids.add(entry.id);
    return entry;
  });
}

export function libraryEntryFromSetting(s:TheaterSetting,rules:RegexRule[],id:string):TheaterLibraryEntry|undefined{
  if(s.slot<3||!['custom','fanfic','group'].includes(s.kind))return;
  const selected=s.regexIds===undefined?rules:rules.filter(rule=>s.regexIds!.includes(rule.id));
  return cleanTheaterLibraryEntry({id,theater:{version:1,title:s.title,kind:s.kind,instruction:s.instruction,...(s.templateId?{templateId:s.templateId}: {})},regexRules:selected});
}

export function theaterSettingFromLibrary(entry:TheaterLibraryEntry,slot:number,setId?:string):{setting:TheaterSetting;rules:RegexRule[]} {
  const rules=cleanLocalTheaterRegexRules(entry.regexRules).map(rule=>({...rule,id:crypto.randomUUID(),...(setId?{setId}: {})}));
  const setting:TheaterSetting={slot,kind:entry.theater.kind,enabled:false,title:entry.theater.title,instruction:entry.theater.instruction,...(entry.theater.templateId?{templateId:entry.theater.templateId as TheaterSetting['templateId']}: {}),...(rules.length?{regexIds:rules.map(rule=>rule.id)}:{regexIds:[]})};
  return {setting,rules};
}

