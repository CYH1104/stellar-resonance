import type {Persona} from './contracts';
import {normalizePersona} from './persona.ts';

export const personaPortraitStyles=['二次元插画','2.5D 厚涂','写实真人','水彩插画','国风插画','3D 角色渲染'] as const;
export interface PersonaPortraitPrompt {appearance:string;prompt:string}
export function portraitStyle(value:unknown):string {
  if(typeof value!=='string'||!value.trim()||value.trim().length>300)throw Error('请选择绘图风格，或填写300字以内的自定义风格。');
  return value.trim();
}
export function portraitPersona(value:unknown):Persona {
  const persona=normalizePersona(value,false);
  if(![persona.appearance,persona.rawText,persona.other,persona.identity].some(v=>v?.trim()))throw Error('请先填写人设外貌或自定义人设，再生成人设图。');
  if(JSON.stringify(persona).length>260000)throw Error('人设内容过长，请精简到26万字符以内后生图。');
  return persona;
}
export function cleanPortraitPrompt(value:unknown):PersonaPortraitPrompt {
  const v=value as Record<string,unknown>;
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['appearance','prompt'].includes(k))||typeof v.appearance!=='string'||!v.appearance.trim()||v.appearance.length>1800||typeof v.prompt!=='string'||!v.prompt.trim()||v.prompt.length>6000)throw Error('AI 未返回有效的外貌总结与图片提示词，请重试。');
  return {appearance:v.appearance.trim(),prompt:v.prompt.trim()};
}
