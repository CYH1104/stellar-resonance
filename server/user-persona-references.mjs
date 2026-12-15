import {generationWorld,generationServerEntries} from './generation-world.mjs';
const fail=code=>Object.assign(Error(code),{status:400,code});
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
export function cleanUserPersonaGenerationContext(value){
  if(value===undefined)return {kind:'user',worldbooks:true,preset:false,worldbookEntries:[],presetEntries:[]};
  if(!object(value)||value.kind!=='user'||typeof value.worldbooks!=='boolean'||typeof value.preset!=='boolean'||Object.keys(value).some(k=>!['kind','worldbooks','preset','maxNewChars','worldbookEntries','presetEntries'].includes(k)))throw fail('INVALID_USER_REFERENCES');
  if(value.maxNewChars!==undefined&&(!Number.isSafeInteger(value.maxNewChars)||value.maxNewChars<1))throw fail('INVALID_USER_REFERENCES');
  if(JSON.stringify(value).length>180000)throw fail('USER_REFERENCES_TOO_LARGE');
  const rows=(list,keys)=>{
    if(!Array.isArray(list)||list.length>3000||list.some(row=>!object(row)||Object.keys(row).some(k=>!keys.includes(k))||keys.some(k=>typeof row[k]!=='string')))throw fail('INVALID_USER_REFERENCES');
    return list.map(row=>Object.fromEntries(keys.map(k=>[k,row[k]])));
  };
  const worldbookEntries=rows(value.worldbookEntries,['book','title','content']),presetEntries=rows(value.presetEntries,['name','content']);
  return {kind:'user',worldbooks:value.worldbooks,preset:value.preset,worldbookEntries:value.worldbooks?worldbookEntries:[],presetEntries:value.preset?presetEntries:[]};
}
export function userPersonaReferenceData(card,options,privateBooks=[]){
  const context=cleanUserPersonaGenerationContext(options);
  return {worldbooks:context.worldbooks,preset:context.preset,
    ...(context.worldbooks?{world:generationWorld(card.world),worldbookEntries:context.worldbookEntries,serverWorldbookEntries:generationServerEntries(privateBooks)}:{}),
    ...(context.preset?{presetEntries:context.presetEntries}:{})};
}
