import type {Persona,Preferences} from './contracts';
import {normalizePersona,mergePersonaDraft} from './persona.ts';
import {personaNotes,readPersonaExtra,writePersonaExtra} from './personaExtras.ts';
import {activePromptEntries,setId} from './presets.ts';

export interface NpcReferences {userPersonaId:string;worldbooks:boolean;preset:boolean}
export interface NpcGenerationContext {
  kind:'npc';worldbooks:boolean;preset:boolean;userPersona?:Persona;
  worldbookEntries:{book:string;title:string;content:string}[];
  presetEntries:{name:string;content:string}[];
}
export const defaultNpcReferences=():NpcReferences=>({userPersonaId:'',worldbooks:true,preset:false});
export function cleanNpcReferences(value:unknown):NpcReferences {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('NPC 参考选项格式无法识别');
  const v=value as Record<string,unknown>;
  if(Object.keys(v).some(k=>!['userPersonaId','worldbooks','preset'].includes(k))||typeof v.userPersonaId!=='string'||v.userPersonaId.length>200||['__proto__','constructor','prototype'].includes(v.userPersonaId)||typeof v.worldbooks!=='boolean'||typeof v.preset!=='boolean')throw Error('NPC 参考选项格式无法识别');
  return {userPersonaId:v.userPersonaId,worldbooks:v.worldbooks,preset:v.preset};
}
export function npcGenerationContext(references:NpcReferences,personas:{id:string;persona:Persona}[],preferences:Preferences,worldbookIds:string[],presetId:string):NpcGenerationContext {
  const ref=cleanNpcReferences(references),user=personas.find(p=>p.id===ref.userPersonaId);
  if(ref.userPersonaId&&!user)throw Error('所选 user 人设已不存在，请重新选择或选择不参考。');
  const context:NpcGenerationContext={kind:'npc',worldbooks:ref.worldbooks,preset:ref.preset,
    ...(user?{userPersona:normalizePersona(user.persona)}:{}),
    worldbookEntries:ref.worldbooks?(preferences.worldbooks||[]).filter(b=>worldbookIds.includes(b.id)).flatMap(b=>b.entries.filter(e=>e.enabled&&e.content.trim()).map(e=>({book:b.name,title:e.title,content:e.content}))):[],
    presetEntries:ref.preset?activePromptEntries(preferences.presets.filter(p=>setId(p)===presetId)).map(p=>({name:p.name,content:p.content})):[]};
  if(JSON.stringify(context).length>180000)throw Error('所选参考资料超过 18 万字，请减少当前绑定的世界书或启用的预设条目。');
  return context;
}
export const npcFormFields={name:'姓名',primaryGender:'第一性别',secondaryGender:'第二性别',mentalPowerLevel:'精神力等级',ability:'异能',spiritAnimal:'精神体',spiritName:'精神体姓名',spiritAppearance:'精神体外貌',spiritPersonality:'精神体性格',spiritAbility:'精神体能力',identity:'院系／职业',appearance:'外貌',personality:'性格',background:'背景',pairingPreference:'配对偏好'} as const;
export const npcOtherSections={
  '基本信息':['年龄','身高'],
  '背景故事':['童年_0_12岁','少年_13_18岁','青年_19_35岁','中年_35至今','现状'],
  '家庭背景':['父亲','母亲','其他成员'],
  '社交关系':[], '社会地位':[],
  '衣着风格':['商务正装','商务休闲','休闲装','居家服'],
  '生活习惯':[], '工作行为':[],
  '情绪表现':['愤怒时','高兴时'],
  '人生目标':[], '缺点弱点':[],
  '喜好厌恶':['喜欢','讨厌'],
  '能力技能':['工作相关','生活相关','爱好特长'],
  '关系发展与边界':[],
} as const;
function sections(text:string){
  const result=new Map<string,string>();
  const matches=[...text.matchAll(/^【([^】\n]+)】[ \t]*$/gm)];
  for(let i=0;i<matches.length;i++)result.set(matches[i][1],text.slice(matches[i].index!+matches[i][0].length,matches[i+1]?.index??text.length).trim());
  return result;
}
const fieldPattern=(label:string)=>new RegExp('^'+label+'[ \t]*[:：][ \t]*(.*)$','m');
/** Keep handwritten values; extend the notes even when only pheromone or a short note was filled. */
export function mergeNpcPersonaDraft(current:Persona,generated:Persona):Persona {
  const result=mergePersonaDraft(current,generated),oldNotes=personaNotes(current.other).trim(),newNotes=personaNotes(generated.other).trim();
  let notes=oldNotes;
  const existing=sections(oldNotes),suggested=sections(newNotes);
  if(!oldNotes)notes=newNotes;
  else if(newNotes.startsWith(oldNotes))notes=newNotes;
  else {
    for(const [title,body] of suggested){
      if(!body)continue;
      if(!existing.has(title)){notes+='\n\n【'+title+'】\n'+body;continue;}
      const oldBody=existing.get(title)!;
      let merged=oldBody;
      for(const label of npcOtherSections[title as keyof typeof npcOtherSections]||[]){
        const incoming=body.match(fieldPattern(label)),old=merged.match(fieldPattern(label));
        if(!incoming?.[1].trim()||old?.[1].trim())continue;
        merged=old?merged.replace(fieldPattern(label),()=>incoming[0]):[merged,incoming[0]].filter(Boolean).join('\n');
      }
      if(!merged)merged=body;
      if(merged!==oldBody){const heading='【'+title+'】';const start=notes.indexOf(heading)+heading.length;const end=notes.indexOf('\n【',start);const next=notes.indexOf('\n\n【',start);const boundary=Math.min(...[end,next,notes.length].filter(n=>n>=0));notes=notes.slice(0,start)+'\n'+merged+'\n'+notes.slice(boundary);}
    }
    if(!suggested.size&&newNotes&&!oldNotes.includes(newNotes))notes+='\n\n'+newNotes;
  }
  result.other=notes.trim();
  for(const label of ['信息素','精神力等级'] as const){const value=readPersonaExtra(current.other,label).trim()||readPersonaExtra(generated.other,label).trim();if(value)result.other=writePersonaExtra(result.other,label,value);}
  return result;
}
export function missingNpcFields(persona:Persona):string[]{
  const missing:string[]=Object.entries(npcFormFields).filter(([key])=>!persona[key as keyof typeof npcFormFields]?.trim()).map(([,label])=>label);
  if(!readPersonaExtra(persona.other,'信息素').trim())missing.push('信息素');
  const parts=sections(personaNotes(persona.other));
  for(const [title,fields] of Object.entries(npcOtherSections)){
    const body=parts.get(title);
    if(!body?.trim()){missing.push('其他／'+title);continue;}
    for(const field of fields)if(!body.match(fieldPattern(field))?.[1].trim())missing.push('其他／'+title+'／'+field);
  }
  return missing;
}
