import {Zlib} from '../vendor/fflate.js';

/** PNG scanlines are compressed as one zlib stream; IDAT chunks may split anywhere.
 * Only one short canvas strip is resident. No full-height canvas or raw bitmap is allocated. */
const crcTable=Uint32Array.from({length:256},(_,value)=>{for(let bit=0;bit<8;bit++)value=value&1?0xedb88320^(value>>>1):value>>>1;return value>>>0;});
function chunk(type:string,data:Uint8Array){
 const bytes=new Uint8Array(12+data.length),view=new DataView(bytes.buffer);view.setUint32(0,data.length);
 for(let i=0;i<4;i++)bytes[4+i]=type.charCodeAt(i);bytes.set(data,8);
 let crc=0xffffffff;for(let i=4;i<bytes.length-4;i++)crc=crcTable[(crc^bytes[i]!)&255]!^(crc>>>8);
 view.setUint32(bytes.length-4,(crc^0xffffffff)>>>0);return bytes;
}
export async function encodeLongPng(width:number,height:number,rows:AsyncIterable<Uint8Array<ArrayBuffer>>,signal:AbortSignal):Promise<Blob>{
 if(!Number.isSafeInteger(width)||width<1||!Number.isSafeInteger(height)||height<1||height>0x7fffffff)throw Error('图片尺寸超出PNG支持范围，没有截断内容。');
 signal.throwIfAborted();
 const header=new Uint8Array(13),view=new DataView(header.buffer);view.setUint32(0,width);view.setUint32(4,height);header[8]=8;header[9]=2;
 const pieces:BlobPart[]=[new Uint8Array([137,80,78,71,13,10,26,10]),chunk('IHDR',header)];
 // Text-heavy strips compress better with a deeper match search and no row filter.
 const compressor=new Zlib({level:8,mem:10},bytes=>{if(bytes.length)pieces.push(chunk('IDAT',bytes));});
 let size=0;
 for await(const bytes of rows){signal.throwIfAborted();size+=bytes.length;compressor.push(bytes);}
 if(size!==height*(width*3+1))throw Error('长图数据不完整，请重新生成。');
 signal.throwIfAborted();compressor.push(new Uint8Array(),true);pieces.push(chunk('IEND',new Uint8Array()));
 return new Blob(pieces,{type:'image/png'});
}
