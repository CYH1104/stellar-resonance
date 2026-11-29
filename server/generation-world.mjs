// Editorial books are already flattened by cardWithEditor; omit disabled entries for creative generation.
export function generationWorld(world){
  if(!world||typeof world!=='object'||Array.isArray(world))return world;
  return {...world,...(Array.isArray(world.entries)?{entries:world.entries.filter(e=>e&&!e.disable&&e.enabled!==false&&typeof e.content==='string'&&e.content.trim())}:{})};
}
export function generationServerEntries(books){
  return books.flatMap(b=>b.entries.filter(e=>e.enabled&&e.content.trim()).map(e=>({book:b.name,title:e.title,content:e.content})));
}
