import type {Preferences} from './contracts';
export interface OpeningWorldEntry {book:string;title:string;content:string}
export function openingWorldEntries(preferences:Preferences):OpeningWorldEntry[]{
 const ids=preferences.defaultWorldbookIds||[];
 const entries=(preferences.worldbooks||[]).filter(b=>ids.includes(b.id)).flatMap(b=>b.entries.filter(e=>e.enabled&&e.content.trim()).map(e=>({book:b.name,title:e.title,content:e.content})));
 if(entries.length>3000||JSON.stringify(entries).length>180000)throw Error('开场白参考资料过长，请减少新存档默认绑定的世界书条目。');
 return entries;
}
