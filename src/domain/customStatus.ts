import type {Json} from './mvu.ts';

export type CustomStatusValueKind='number'|'progress'|'text'|'boolean'|'enum'|'tags'|'list';
export type CustomStatusSkin='native'|'terminal'|'glass'|'archive'|'html';
export interface CustomStatusField {id:string;path:string;label:string;kind:CustomStatusValueKind;min?:number;max?:number;options?:string[];unit?:string;guidance?:string;initialValue?:Json;}
export interface CustomStatusConfig {enabled:boolean;showSidebar:boolean;showFloors:boolean;appendAllToStory?:boolean;appendToStory?:boolean;fields:CustomStatusField[];skin:CustomStatusSkin;html?:string;panels?:CustomStatusPanel[];}
export interface CustomStatusPanel {id:string;name:string;config:CustomStatusConfig}
export interface CustomStatusTemplate {id:string;name:string;config:CustomStatusConfig}
const allowed=new Set(['enabled','showSidebar','showFloors','appendAllToStory','appendToStory','fields','skin','html','panels']);
const fieldAllowed=new Set(['id','path','label','kind','min','max','options','unit','guidance','initialValue']);
const forbidden=new Set(['__proto__','prototype','constructor']);
const reserved=new Set(['时间地点','终端码']);
const kinds=new Set<CustomStatusValueKind>(['number','progress','text','boolean','enum','tags','list']);
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
function fail():never{throw Error('自定义状态配置格式不正确，请检查字段与模板。');}
function pointer(path:string):string[]{if(typeof path!=='string'||!path.startsWith('/')||path.length>2000||/~(?:[^01]|$)/.test(path))return fail();const segments=path.slice(1).split('/').map(part=>part.replace(/~1/g,'/').replace(/~0/g,'~'));if(segments.some(part=>!part||forbidden.has(part)))return fail();return segments;}
export function cleanCustomStatusConfig(value:unknown):CustomStatusConfig{
 if(!object(value)||Object.keys(value).some(key=>!allowed.has(key))||typeof value.enabled!=='boolean'||typeof value.showSidebar!=='boolean'||typeof value.showFloors!=='boolean'||value.appendAllToStory!==undefined&&typeof value.appendAllToStory!=='boolean'||value.appendToStory!==undefined&&typeof value.appendToStory!=='boolean'||!Array.isArray(value.fields)||value.fields.length>64||!['native','terminal','glass','archive','html'].includes(String(value.skin)))return fail();
 const ids=new Set<string>(),paths=new Set<string>();
 const fields=value.fields.map((raw):CustomStatusField=>{
  if(!object(raw)||Object.keys(raw).some(key=>!fieldAllowed.has(key))||typeof raw.id!=='string'||!raw.id.trim()||raw.id.length>128||ids.has(raw.id)||typeof raw.path!=='string'||!raw.path.startsWith('/custom/')||raw.path.length>500||paths.has(raw.path)||typeof raw.label!=='string'||!raw.label.trim()||raw.label.length>80||!kinds.has(raw.kind as CustomStatusValueKind))return fail();
  const pathSegments=pointer(raw.path);if(pathSegments.length<2||pathSegments[0]!=='custom'||reserved.has(pathSegments[1]||''))return fail();
  ids.add(raw.id);paths.add(raw.path);
  const field:CustomStatusField={id:raw.id,path:raw.path,label:raw.label.trim(),kind:raw.kind as CustomStatusValueKind};
  if(raw.min!==undefined){if(typeof raw.min!=='number'||!Number.isFinite(raw.min)||raw.min < -1e9||raw.min>1e9)return fail();field.min=raw.min;}
  if(raw.max!==undefined){if(typeof raw.max!=='number'||!Number.isFinite(raw.max)||raw.max < -1e9||raw.max>1e9||field.min!==undefined&&raw.max<field.min)return fail();field.max=raw.max;}
  if(raw.unit!==undefined){if(typeof raw.unit!=='string'||raw.unit.length>24)return fail();field.unit=raw.unit;}
  if(raw.guidance!==undefined){if(typeof raw.guidance!=='string'||raw.guidance.length>500)return fail();field.guidance=raw.guidance.trim();}
  if(raw.options!==undefined){if(!Array.isArray(raw.options)||raw.options.length>100||raw.options.some(option=>typeof option!=='string'||!option.trim()||option.length>100)||new Set(raw.options).size!==raw.options.length)return fail();field.options=[...raw.options];}
  if(field.kind==='enum'&&!field.options?.length)return fail();
  if(raw.initialValue!==undefined)field.initialValue=cleanCustomStatusValue(field,raw.initialValue) as Json;
  return field;
 });
 const html=value.html;
 if(value.skin==='html'&&(typeof html!=='string'||html.length>50000)||html!==undefined&&(typeof html!=='string'||html.length>50000||/data:image\/|blob:/i.test(html)))return fail();
 let panels:CustomStatusPanel[]|undefined;
 if(value.panels!==undefined){
  if(!Array.isArray(value.panels)||value.panels.length>20)return fail();
  const panelIds=new Set<string>();
  panels=value.panels.map(raw=>{
   if(!object(raw)||Object.keys(raw).some(key=>!['id','name','config'].includes(key))||typeof raw.id!=='string'||!raw.id.trim()||raw.id.length>128||panelIds.has(raw.id)||typeof raw.name!=='string'||!raw.name.trim()||raw.name.trim().length>80||!object(raw.config)||Object.hasOwn(raw.config,'panels'))return fail();
   panelIds.add(raw.id);return {id:raw.id,name:raw.name.trim(),config:cleanCustomStatusConfig(raw.config)};
  });
  const allFields=[...fields,...panels.flatMap(panel=>panel.config.fields)];
  if(allFields.length>256||new Set(allFields.map(field=>field.path)).size!==allFields.length)return fail();
  const paths=allFields.map(field=>field.path+'/');
  if(paths.some((path,index)=>paths.some((other,j)=>index!==j&&other.startsWith(path))))return fail();
  if(new TextEncoder().encode(JSON.stringify(value)).length>1_000_000)return fail();
 }
 return {...(panels?{panels}:{}),enabled:value.enabled,showSidebar:value.showSidebar,showFloors:value.showFloors,...(value.appendAllToStory===true?{appendAllToStory:true}:{}),...(value.appendToStory===true?{appendToStory:true}:{}),fields,skin:value.skin as CustomStatusSkin,...(typeof html==='string'?{html}:{})};
}
export function cleanCustomStatusTemplate(value:unknown):CustomStatusTemplate{
 if(!object(value)||Object.keys(value).some(key=>!['id','name','config'].includes(key))||typeof value.id!=='string'||!value.id.trim()||value.id.length>128||typeof value.name!=='string'||!value.name.trim()||value.name.length>100)return fail();
 return {id:value.id.trim(),name:value.name.trim(),config:cleanCustomStatusConfig(value.config)};
}
export function cleanCustomStatusTemplates(value:unknown):CustomStatusTemplate[]{
 if(!Array.isArray(value)||value.length>100)return fail();
 if(new TextEncoder().encode(JSON.stringify(value)).length>2_000_000)return fail();
 const ids=new Set<string>();return value.map(row=>{const item=cleanCustomStatusTemplate(row);if(ids.has(item.id))return fail();ids.add(item.id);return item;});
}
function parts(path:string){return pointer(path).slice(1);}
export function customStatusValue(state:unknown,path:string):unknown{
 let root:unknown=object(state)&&Object.hasOwn(state,'variables')&&object(state.variables)?state.variables:state;
 if(object(root)&&object(root.stat_data)&&object(root.stat_data.custom))root=root.stat_data.custom;
 let value:unknown=root;
 for(const key of parts(path))value=object(value)||Array.isArray(value)?(value as Record<string,unknown>)[key]:undefined;
 return value;
}
export function cleanCustomStatusValue(field:CustomStatusField,value:unknown):unknown{
 if(field.kind==='number'||field.kind==='progress'){
  if(typeof value!=='number'||!Number.isFinite(value)||field.min!==undefined&&value<field.min||field.max!==undefined&&value>field.max)throw Error(field.label+' 数值超出设定范围');
  return value;
 }
 if(field.kind==='boolean'){if(typeof value!=='boolean')throw Error(field.label+' 必须是开或关');return value;}
 if(field.kind==='enum'){if(typeof value!=='string'||!field.options?.includes(value))throw Error(field.label+' 不在可选值中');return value;}
 if(field.kind==='tags'||field.kind==='list'){
  const itemMax=field.kind==='list'?2000:200;
  if(!Array.isArray(value)||value.length>100||value.some(item=>typeof item!=='string'||item.length>itemMax))throw Error(field.label+' 列表格式不正确');return [...value];
 }
 if(typeof value!=='string'||value.length>2000)throw Error(field.label+' 内容格式不正确');return value;
}
export function initializeCustomStatusVariables(variables:Record<string,unknown>|undefined,fields:CustomStatusField[]):Record<string,Json>{
 const next=JSON.parse(JSON.stringify(variables||{})) as Record<string,unknown>;
 for(const field of fields){
  const path=parts(field.path);let node:Record<string,unknown>=next;
  for(const key of path.slice(0,-1)){if(node[key]===undefined)node[key]={};if(!object(node[key]))throw Error(field.label+' 的状态路径与已有变量冲突');node=node[key] as Record<string,unknown>;}
  const leaf=path.at(-1)!,defaultValue=field.kind==='number'||field.kind==='progress'?field.min??(field.max!==undefined&&field.max<0?field.max:0):field.kind==='boolean'?false:field.kind==='tags'||field.kind==='list'?[]:field.kind==='enum'?field.options?.[0]||'':'';
  if(node[leaf]===undefined||field.initialValue!==undefined&&JSON.stringify(node[leaf])===JSON.stringify(defaultValue))node[leaf]=field.initialValue!==undefined?cleanCustomStatusValue(field,field.initialValue):defaultValue;
  cleanCustomStatusValue(field,node[leaf]);
 }
 return next as Record<string,Json>;
}
export function customStatusDisplay(field:CustomStatusField,value:unknown):string{
 if(value===undefined||value===null)return '尚未记录';
 if(typeof value==='string'&&!value.trim())return '尚未记录';
 if(field.kind==='boolean')return value?'是':'否';
 if(Array.isArray(value))return value.join('、')||'暂无';
 return String(value)+(typeof value==='number'&&field.unit?' '+field.unit:'');
}
export function customStatusFields(config?:Pick<CustomStatusConfig,'fields'|'panels'>):CustomStatusField[]{
 return [...(config?.fields||[]),...(config?.panels||[]).flatMap(panel=>panel.config.fields)];
}
export function customStatusPanels(config?:CustomStatusConfig):CustomStatusPanel[]{
 if(!config)return [];
 const {panels,...legacy}=config;
 return [...(legacy.fields.length||legacy.html||!panels?.length?[{id:'legacy-status',name:'自定义状态',config:legacy}]:[]),...(panels||[])];
}
