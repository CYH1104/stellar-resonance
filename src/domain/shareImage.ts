// A fixed 375px phone layout rendered at 2x, independent of viewport and devicePixelRatio.
export const shareImageLayout={width:750,padding:44,fontSize:20,lineHeight:58,top:174,bottom:96,minHeight:900,stripHeight:1024} as const;
export function* shareTextLines(text:string,measure:(text:string)=>number,maxWidth:number):Generator<string>{
 if(!Number.isFinite(maxWidth)||maxWidth<=0)throw Error('图片宽度无效');
 const segmenter=new Intl.Segmenter('zh-CN',{granularity:'grapheme'});
 for(const paragraph of text.replace(/\r\n?/g,'\n').split('\n')){
  let line='',width=0;
  for(const {segment}of segmenter.segment(paragraph)){
   const size=measure(segment);
   if(line&&width+size>maxWidth){yield line;line='';width=0;}
   line+=segment;width+=size;
  }
  yield line;
 }
}
export function wrapShareText(text:string,measure:(text:string)=>number,maxWidth:number):string[]{return [...shareTextLines(text,measure,maxWidth)];}
