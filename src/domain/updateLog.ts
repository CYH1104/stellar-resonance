export type UpdateChannel='test'|'stable';
export interface UpdateEntry {id:string;date:string;title:string;items:string[];channels:readonly UpdateChannel[]}
/** Calendar days follow the viewer's local timezone, never a rolling 24-hour timeout. */
export function updateLogDay(now=new Date()):string{return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');}
export function validUpdateLogDay(value:unknown):value is string{
 if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value))return false;
 const [year,month,day]=value.split('-').map(Number),date=new Date(Date.UTC(year!,month!-1,day!));
 return date.getUTCFullYear()===year&&date.getUTCMonth()===month!-1&&date.getUTCDate()===day;
}
export function updateLogChannel(channel?:string,port=''):UpdateChannel|undefined{
 if(port==='9000')return 'test';if(port==='8807')return 'stable';
 return channel==='test'||channel==='stable'?channel:undefined;
}
export function visibleUpdates(entries:readonly UpdateEntry[],channel?:UpdateChannel):UpdateEntry[]{
 return entries.filter(e=>channel?e.channels.includes(channel):e.channels.includes('test')&&e.channels.includes('stable')).sort((a,b)=>b.date.localeCompare(a.date));
}
