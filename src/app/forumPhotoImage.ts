/** Persist a bounded local raster, independent of provider URL expiry and the sticker LRU. */
export async function compactForumPhoto(url:string){
 if(!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url)||url.length>14*1024*1024)throw Error('图片接口没有返回有效图片。');
 const blob=await(await fetch(url)).blob(),bitmap=await createImageBitmap(blob);
 try{if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40_000_000)throw Error('生成图片尺寸过大。');const scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d');if(!ctx)throw Error('浏览器暂不支持保存图片。');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);for(const quality of [.84,.7,.55]){const data=canvas.toDataURL('image/webp',quality);if(data.length<=1_500_000)return data;}throw Error('图片过大，请重新生成。');}finally{bitmap.close();}
}
