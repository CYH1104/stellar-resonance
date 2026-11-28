import {blankPersona} from '../../src/domain/persona.ts';
import {npcFormFields,npcOtherSections} from '../../src/domain/npcGeneration.ts';
export function completeNpcFixture(){
 const persona={...blankPersona(),other:'',spiritPersonality:'',pairingPreference:''};
 for(const key of Object.keys(npcFormFields) as (keyof typeof npcFormFields)[])persona[key]=npcFormFields[key]+'的具体设定';
 persona.name='林星';persona.pairingPreference='未指定';
 persona.other=Object.entries(npcOtherSections).map(([title,fields])=>'【'+title+'】\n'+(fields.length?fields.map(field=>field+'：'+(field==='年龄'?'26岁':field==='中年_35至今'?'尚未经历（当前26岁）':field+'具体的生活细节与缘由')).join('\n'):title+'具体的生活细节与缘由')).join('\n\n')+'\n信息素：雪松';
 return persona;
}
