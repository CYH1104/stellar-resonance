export const PREVIEW_REPLY='没有注册不能玩啦！[○･｀Д´･ ○]';
export const isPreview=()=>typeof globalThis!=='undefined'&&(globalThis as typeof globalThis&{__ACADEMY_PREVIEW__?:boolean}).__ACADEMY_PREVIEW__===true;
const values=new Map<string,string>();
export const previewStorage={getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>{values.set(key,String(value));},removeItem:(key:string)=>{values.delete(key);}};
export function previewReply(){if(typeof window!=='undefined')window.dispatchEvent(new Event('academy:preview-blocked'));return PREVIEW_REPLY;}
