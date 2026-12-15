import {readShareText} from '../domain/shareText';
const readers=new WeakMap<HTMLIFrameElement,()=>Promise<string>>();
export function registerShareFrame(frame:HTMLIFrameElement,read:()=>Promise<string>){readers.set(frame,read);return()=>readers.delete(frame);}
/** Snapshot visible ordinary text before awaiting sandbox responses. */
export async function captureShareText(root:HTMLElement):Promise<string>{
 const frames=[...root.querySelectorAll<HTMLIFrameElement>('iframe')],replacements=new Map<Element,string>();
 for(const [index,frame] of frames.entries())replacements.set(frame,'SHARE_FRAME_'+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('-')+'_'+index);
 let text=readShareText(root,replacements);
 const values=await Promise.all(frames.filter(frame=>text.includes(replacements.get(frame)!)).map(async frame=>{
  const read=readers.get(frame);if(!read)throw Error('这段美化内容尚未就绪，请稍后再分享。');
  return {token:replacements.get(frame)!,value:await read()};
 }));
 for(const {token,value} of values)text=text.replace(token,()=>value);
 if(!text.trim())throw Error('这段内容还没有可分享的文字。');return text;
}
