import {rainnoteRequested} from './presets.mjs';
import {stateOutputPrompt} from './state-output-prompt.mjs';
import {internalPrompt} from './internal-prompts.mjs';
import {storyScenePrompt} from './story-scene-prompt.mjs';
export const rainnoteInstruction='本轮已启用文首杂谈。严格按预设填写一次 <rainnote>\n[Header|大标题|副标题]\n[Raindrop|作者杂谈]\n[Quote|中文短句|英文翻译]\n</rainnote>，作为可见正文的第一部分，放在叙事前，禁止代码围栏或直接输出 CSS。直接开始叙事的要求适用于卡片之后的正文。卡片是题外话，不计入剧情事实、终端、好感度或状态变更。其他状态和附加输出的格式、顺序保持不变。';
export function stateExample({state,stateEnabled=true}={}){
 const example={event:'A concrete change already enacted in the scene.'};
 if(stateEnabled){const actors=state?.characters?.filter(c=>c.present)||[];example.presentCharacterIds=actors.map(c=>c.id);example.characters=actors.map(actor=>({id:actor.id,name:actor.name,present:true,attitude:'neutral',strength:'small',innerThought:'A brief in-character reaction.',...(actor.relationship?{relationship:actor.relationship}:{}),...(actor.spiritAnimal?{spiritThought:'A private remark in the established spirit voice.'}:{})}));if(state?.player?.spiritAnimal)example.player={spiritThought:'My own reaction as the established player spirit.'};}
 return example;
}
export function stateProtocol(options={}){return (options.stateEnabled===false?internalPrompt('state-protocol.prose')+'\n'+internalPrompt('state-protocol.compatibility'):internalPrompt('state-protocol.1')+'\n'+stateOutputPrompt(options))+storyScenePrompt(options);}
export function applyStateProtocol(messages,input,featureContract='',options={}){
 const result=messages.map(m=>({...m})),action=result.findLastIndex(m=>m.role==='user'&&m.content===input);
 // Post-history preset rules must not follow and override the output contract.
 // Keep a deliberate trailing assistant prefill in its original final position.
 let at=action<0?result.length:action;
 if(action>=0&&action<result.length-1){at=result.length;while(at>action+1&&result[at-1].role==='assistant')at--;}
 result.splice(at,0,{role:'system',content:(featureContract?featureContract+'\n':'')+stateProtocol(options)});
 if(result.some(m=>m[rainnoteRequested]))result.splice(at+1,0,{role:'system',content:rainnoteInstruction});
 return result;
}
