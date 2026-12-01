import {validateDrawingStrokes,type DrawingStroke} from './drawingGame.ts';
export interface DrawingView {players:{id:string;name:string}[];drawer:string;round:number;wave:number;category:string;letters:number;guesses:{actor:string;text:string;guess?:string}[]}
export interface DrawingRequest {version:1;task:'drawing-paint'|'drawing-guess';actor:string;view:DrawingView;word?:string;image?:string}
function fail():never{throw Error('你画我猜请求格式不正确。');}
function keys(v:any,allowed:string[]){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!allowed.includes(k)))fail();}
const text=(v:any,max:number)=>typeof v==='string'&&!!v.trim()&&v.length<=max;
export function validDrawingImage(v:unknown):v is string{
  if(typeof v!=='string'||v.length>1200000||!/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(v))return false;
  try{const header=atob(v.slice(22,66));const bytes=Uint8Array.from(header,c=>c.charCodeAt(0));return bytes.length>=24&&[137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)&&new DataView(bytes.buffer).getUint32(16)===1000&&new DataView(bytes.buffer).getUint32(20)===750;}catch{return false;}
}
export function validateDrawingRequest(r:unknown):asserts r is DrawingRequest{
  keys(r,['version','task','actor','view','word','image']);const v=r as DrawingRequest;
  if(v.version!==1||!['drawing-paint','drawing-guess'].includes(v.task)||!text(v.actor,128)||v.actor==='player')fail();
  keys(v.view,['players','drawer','round','wave','category','letters','guesses']);const p=v.view;
  if(!Array.isArray(p.players)||p.players.length<2||p.players.length>4||new Set(p.players.map(a=>a?.id)).size!==p.players.length||!p.players.some(a=>a.id===v.actor)||!p.players.some(a=>a.id===p.drawer)||!Number.isInteger(p.round)||p.round<1||p.round>p.players.length||!Number.isInteger(p.wave)||p.wave<0||p.wave>3||!text(p.category,20)||!Number.isInteger(p.letters)||p.letters<1||p.letters>30||!Array.isArray(p.guesses)||p.guesses.length>9)fail();
  for(const a of p.players){keys(a,['id','name']);if(!text(a.id,128)||/[\s\u0000-\u001f]/u.test(a.id)||['__proto__','constructor','prototype'].includes(a.id)||!text(a.name,80))fail();}
  for(const q of p.guesses){keys(q,['actor','text','guess']);if(!p.players.some(a=>a.id===q.actor)||!text(q.text,240)||q.guess!==undefined&&!text(q.guess,80))fail();}
  if(v.task==='drawing-paint'){if(v.actor!==p.drawer||p.wave!==0||!text(v.word,30)||v.image!==undefined)fail();}
  else if(v.actor===p.drawer||p.wave<1||v.word!==undefined||!validDrawingImage(v.image))fail();
}
export function cleanDrawingResult(task:DrawingRequest['task'],raw:unknown):{strokes:DrawingStroke[]}|{guess:string;text:string}{
  if(task==='drawing-paint'){keys(raw,['strokes']);const r=raw as {strokes:DrawingStroke[]};validateDrawingStrokes(r.strokes);if(!r.strokes.length||r.strokes.length>60||r.strokes.reduce((n,s)=>n+s.points.length,0)>1500)fail();return {strokes:r.strokes};}
  keys(raw,['guess','text']);const r=raw as {guess:string;text:string};if(!text(r.guess,80)||!text(r.text,240))fail();return {guess:r.guess.trim(),text:r.text.trim()};
}
