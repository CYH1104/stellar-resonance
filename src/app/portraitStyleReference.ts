/** Transient request input; never enters a persona draft, save or backup. */
export async function portraitStyleReference(file:File){
 if(!file.size||file.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('请选择5MB以内的 PNG、JPEG 或 WebP 风格参考图。');
 const bitmap=await createImageBitmap(file);
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>24_000_000)throw Error('参考图像素过大，请使用2400万像素以内的图片。');
  const scale=Math.min(1,768/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.86,.72,.58]){const data=canvas.toDataURL('image/jpeg',quality);if(data.length<=1_000_000)return data;}
  throw Error('风格参考图过大，请压缩后重试。');
 }finally{bitmap.close();}
}
