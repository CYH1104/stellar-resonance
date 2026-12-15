/** Display-only defaults. Never persist an assignment or change an imported save.
 * Keep this v1 pool and order fixed: expanding it would reassign existing NPCs.
 * Artwork credits and original licenses: /assets/forum-animal-v1-credits.html. */
export const forumAnimalAvatars=[
 'openmoji-fox','cute-fox','openmoji-cat','cute-rabbit',
 'openmoji-rabbit','cute-bear','openmoji-dog','cute-raccoon',
 'openmoji-bear','cute-penguin','openmoji-panda','cute-squirrel',
 'openmoji-koala','cute-polar-bear','openmoji-hamster','cute-dinosaur',
 'openmoji-mouse','cute-crab','openmoji-lion','cute-elk',
 'openmoji-tiger','cute-jellyfish','openmoji-raccoon','cute-the-cow',
 'openmoji-frog','cute-turtle','openmoji-penguin','cute-shrimp',
 'openmoji-owl','cute-lion','openmoji-unicorn','cute-wild-boar',
 'cute-crocodile','cute-hedgehog','cute-cute-animals','cute-whale',
] as const;
const backgrounds=['#f5e5d7','#e3edf3','#e7ecd8','#eee4f5','#fae8e6','#e2f0e9'];
export function forumAnimalAvatar(actorId:string|undefined,name:string){
 const key=actorId?.trim()?'id:'+actorId.trim():'name:'+name.trim().normalize('NFC');
 let hash=2166136261;for(const char of key)hash=Math.imul(hash^char.codePointAt(0)!,16777619);
 const value=hash>>>0,id=forumAnimalAvatars[value%forumAnimalAvatars.length];
 return {id,url:'/assets/forum-animal-v1-'+id+'.svg',background:backgrounds[(value>>>16)%backgrounds.length]};
}
