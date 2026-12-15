import type {Preferences} from './contracts';
type Shortcuts=Pick<Preferences,'shortcuts'|'shortcutLabels'>;
// Keep the existing plain text array readable by older clients. Labels follow positions, including duplicates.
export function shortcutFields(p:Shortcuts):Shortcuts{
 const {shortcuts,shortcutLabels}=p;
 if(!Array.isArray(shortcuts)||shortcuts.some(text=>typeof text!=='string'))throw Error('快捷按钮文本格式不正确');
 if(shortcutLabels!==undefined&&(!Array.isArray(shortcutLabels)||shortcutLabels.length!==shortcuts.length||shortcutLabels.some(label=>typeof label!=='string')))throw Error('快捷按钮备注与文本不匹配');
 if(!shortcutLabels&&shortcuts.length===2&&shortcuts[0]==='观察周围的情况。'&&shortcuts[1]==='询问眼前的人发生了什么。')return {shortcuts:[]};
 return {shortcuts:[...shortcuts],...(shortcutLabels?{shortcutLabels:[...shortcutLabels]}:{})};
}
export function mergeShortcuts(current:Shortcuts,incoming:Shortcuts){
 const known=new Set(current.shortcuts.map((text,i)=>JSON.stringify([text,current.shortcutLabels?.[i]||''])));
 incoming.shortcuts.forEach((text,i)=>{
  const label=incoming.shortcutLabels?.[i]||'',key=JSON.stringify([text,label]);
  if(known.has(key))return;
  known.add(key);current.shortcuts.push(text);setShortcutLabel(current,current.shortcuts.length-1,label);
 });
}
export function shortcutName(p:Shortcuts,i:number){
 const label=p.shortcutLabels?.[i]?.trim();if(label)return label;
 const text=p.shortcuts[i].trim().replace(/\s+/g,' '),chars=Array.from(text);
 return chars.length>12?`${i+1} · ${chars.slice(0,10).join('')}…`:text||`快捷按钮 ${i+1}`;
}
export function setShortcutLabel(p:Shortcuts,i:number,label:string){
 (p.shortcutLabels??=p.shortcuts.map(()=>''))[i]=label;
}
export function removeShortcut(p:Shortcuts,i:number){p.shortcuts.splice(i,1);p.shortcutLabels?.splice(i,1);}
