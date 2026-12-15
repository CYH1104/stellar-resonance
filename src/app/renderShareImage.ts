import {shareImageLayout as layout,shareTextLines,wrapShareText} from '../domain/shareImage';
import {encodeLongPng} from './longPng';
export interface ShareImage {blob:Blob;url:string;width:number;height:number;preview?:{url:string;height:number}}
const yieldFrame=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
export async function renderShareImages(text:string,title:string,signal:AbortSignal):Promise<ShareImage[]>{
 signal.throwIfAborted();
 const canvas=document.createElement('canvas'),preview=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
 if(!ctx)throw Error('浏览器无法生成图片，请换一个浏览器重试。');
 const font=layout.fontSize+'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
 const titleFont='600 32px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
 const availableWidth=layout.width-layout.padding*2;
 ctx.font=titleFont;const titles=wrapShareText(title,s=>ctx.measureText(s).width,availableWidth),top=layout.top+(titles.length-1)*44;
 ctx.font=font;
 const widths=new Map<string,number>(),lines:string[]=[];
 const measure=(s:string)=>{let n=widths.get(s);if(n===undefined){n=ctx!.measureText(s).width;widths.set(s,n);}return n;};
 try{
  for(const line of shareTextLines(text,measure,availableWidth)){
   lines.push(line);if(lines.length%128===0){await yieldFrame();signal.throwIfAborted();}
  }
  const height=Math.max(layout.minHeight,top+lines.length*layout.lineHeight+layout.bottom),width=layout.width;
  const usePreview=height>32767;preview.width=usePreview?width:1;preview.height=usePreview?2048:1;const previewContext=usePreview?preview.getContext('2d'):null;
  async function* strips(){
   for(let offset=0;offset<height;offset+=layout.stripHeight){
    await yieldFrame();signal.throwIfAborted();
    canvas.width=width;canvas.height=Math.min(layout.stripHeight,height-offset);
    const c=ctx!;c.fillStyle='#f7f4ee';c.fillRect(0,0,width,canvas.height);c.translate(0,-offset);
    if(offset<top){
     c.fillStyle='#244e5e';c.fillRect(layout.padding,50,48,5);
     c.font='21px system-ui, sans-serif';c.fillText('INTERSTELLAR ACADEMY',layout.padding,91);
     c.font=titleFont;for(const [i,line] of titles.entries())if(133+i*44>=offset-44&&133+i*44<offset+canvas.height+44)c.fillText(line,layout.padding,133+i*44);
    }
    c.font=font;c.fillStyle='#263a44';c.textBaseline='top';
    const first=Math.max(0,Math.floor((offset-top-layout.lineHeight)/layout.lineHeight)),end=Math.min(lines.length,Math.ceil((offset+canvas.height-top)/layout.lineHeight));
    for(let i=first;i<end;i++)c.fillText(lines[i]!,layout.padding,top+i*layout.lineHeight);
    const bottom=height-65;
    if(offset+canvas.height>bottom-20){c.strokeStyle='#d9dfdc';c.beginPath();c.moveTo(layout.padding,bottom-12);c.lineTo(width-layout.padding,bottom-12);c.stroke();c.font='22px system-ui, sans-serif';c.fillStyle='#70808a';c.fillText('星穹学院 · 故事片段',layout.padding,bottom);}
    if(previewContext&&offset<preview.height)previewContext.drawImage(canvas,0,offset);
    const rgba=c.getImageData(0,0,width,canvas.height).data,stride=width*3+1,bytes=new Uint8Array(stride*canvas.height);
    for(let y=0;y<canvas.height;y++)for(let x=0;x<width;x++){const src=(y*width+x)*4,dst=y*stride+1+x*3;bytes[dst]=rgba[src]!;bytes[dst+1]=rgba[src+1]!;bytes[dst+2]=rgba[src+2]!;}
    yield bytes;
   }
  }
  const blob=await encodeLongPng(width,height,strips(),signal);signal.throwIfAborted();
  const thumbnail=usePreview?await new Promise<Blob>((resolve,reject)=>preview.toBlob(b=>b?resolve(b):reject(Error('长图预览生成失败，请重试。')),'image/png')):undefined;signal.throwIfAborted();
  const url=URL.createObjectURL(blob);try{return [{blob,url,width,height,...(thumbnail?{preview:{url:URL.createObjectURL(thumbnail),height:preview.height}}:{})}];}catch(error){URL.revokeObjectURL(url);throw error;}
 }finally{canvas.width=canvas.height=preview.width=preview.height=1;}
}
