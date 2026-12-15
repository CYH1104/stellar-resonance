import {maxAvailableStickerNames} from '../src/data/builtinStickers.ts';
import {randomInt} from 'node:crypto';
import {replaceTerminalStickerTags,hasTerminalStickerTag} from '../src/domain/terminalStickerTags.ts';
const tasks=new Set(['chat','group-tick','group-welcome','main-auto','main-followup']);
export const stickerRates=Object.freeze({never:0,rare:0.08,occasional:0.22,frequent:0.55});
/** The model classifies each character using the same authoritative persona references
 * as dialogue. Sampling is per actor, never per message, so extra bubbles cannot reroll. */
export function withCharacterStickers(plan,data,sample=()=>randomInt(10000)/10000){
 if(!tasks.has(plan.task))return plan;
 const raw=data.context?.stickerNames;
 if(raw===undefined)return plan;
 if(!Array.isArray(raw)||raw.length>maxAvailableStickerNames||raw.some(n=>typeof n!=='string'||!n.trim()||n.length>60||/[\[\]\r\n]/.test(n))||new Set(raw).size!==raw.length)throw Error('INVALID_TERMINAL_STICKERS');
 if(!raw.length)return plan;
 const rolls=Object.fromEntries(plan.ids.map(id=>[id,sample()]));
 const context=plan.repairContext||data.context?.mainContext||{},last=new Map();
 const remember=(channel,messages,speaker)=>{for(const m of messages||[]){const id=speaker(m);if(plan.ids.includes(id))last.set(channel+'\0'+id,typeof m.text==='string'&&hasTerminalStickerTag(m.text));}};
 remember('chat',data.context?.conversation?.messages,m=>m.sender||m.id);
 for(const g of context.groups||[])remember(g.id,g.history,m=>plan.roster?.find(a=>a.name===m.speaker)?.id||m.speaker);
 for(const p of context.privateChats||[])remember('private:'+p.participantId,p.messages,m=>m.sender);
 const prompt='可选角色表情包：只从 stickerNames 选贴合当下情绪的名称，不返回或编造图片URL。按每位角色完整人设判断使用习惯，在使用表情包的那条消息增加临时字段 stickerStyle：never（明确不用）、rare（寡言、严谨、克制、疏离）、occasional（普通使用）、frequent（爱玩梗、活泼、经常斗图）。身份/性别不决定习惯，具体人设优先。同一角色习惯保持一致；严肃、危急或不适合场景只发文字。每位角色本次最多一张，上一条自己消息已用表情时这次不连发。只有该角色 rolls 小于相应 rates 时才有机会使用；有机会也不必使用，不能为了发图修改等级。将图片标记放在 text 中：[表情包：收藏名称]；text 必须包含一句可独立成立的自然文字，不能只有图片标记；不用图代替必要答复、承诺或群管理动作。空图库只发文字。stickerStyle 仅供本次判断，不写进存档。\n'+JSON.stringify({stickerNames:raw,rolls,rates:stickerRates});
 const messages=[...plan.messages];messages.splice(1,0,{role:'system',content:prompt});
 return {...plan,messages,stickerPolicy:{names:new Set(raw),rolls,last}};
}
export function filterCharacterStickers(result,plan){
 if(!tasks.has(plan.task))return result;
 const p=plan.stickerPolicy,used=new Set();
 const clean=(m,channel)=>{
  if(!m||typeof m.text!=='string')return;
  const style=Object.hasOwn(stickerRates,m.stickerStyle)?m.stickerStyle:'never';delete m.stickerStyle;
  m.text=replaceTerminalStickerTags(m.text,(tag,name)=>{
   if(!p||!p.names.has(name)||!Object.hasOwn(p.rolls,m.id)||p.rolls[m.id]>=stickerRates[style]||p.last.get(channel+'\0'+m.id)||used.has(m.id))return '';
   used.add(m.id);return '[表情包：'+name+']';
  }).trim();
 };
 const list=value=>Array.isArray(value)?value:[];
 for(const m of list(result.messages))clean(m,'chat');
 for(const g of list(result.groups))for(const m of list(g?.messages))clean(m,g.id);
 for(const m of list(result.privateMessages))clean(m,'private:'+m?.id);
 return result;
}
