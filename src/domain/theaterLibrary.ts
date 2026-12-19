import type {TheaterLibraryEntry,TheaterSetting} from './contracts';
import {theaterTemplates} from './theaters.ts';

const libraryKinds=new Set(['custom','fanfic','group']);
export const MAX_THEATER_LIBRARY=100;

export function cleanTheaterLibrary(value:unknown):TheaterLibraryEntry[]{
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>MAX_THEATER_LIBRARY)throw new Error('小剧场库格式不正确');
  const ids=new Set<string>();
  return value.map((entry:any)=>{
    if(!entry||typeof entry.id!=='string'||!entry.id.trim()||entry.id.length>128||ids.has(entry.id)||typeof entry.title!=='string'||!entry.title.trim()||entry.title.length>80||typeof entry.instruction!=='string'||entry.instruction.length>4000||!libraryKinds.has(entry.kind)||(entry.templateId!==undefined&&!theaterTemplates.some(t=>t.id===entry.templateId)))throw new Error('小剧场库格式不正确');
    ids.add(entry.id);
    return {id:entry.id,title:entry.title.trim(),kind:entry.kind,instruction:entry.instruction,...(entry.templateId?{templateId:entry.templateId}: {})};
  });
}

export function libraryEntryFromSetting(s:TheaterSetting,id:string):TheaterLibraryEntry|undefined{
  if(s.slot<3||!['custom','fanfic','group'].includes(s.kind))return;
  return {id,title:s.title.trim(),kind:s.kind as TheaterLibraryEntry['kind'],instruction:s.instruction,...(s.templateId?{templateId:s.templateId}: {})};
}

export function theaterSettingFromLibrary(entry:TheaterLibraryEntry,slot:number):TheaterSetting{
  return {slot,kind:entry.kind,enabled:false,title:entry.title,instruction:entry.instruction,...(entry.templateId?{templateId:entry.templateId}: {})};
}
