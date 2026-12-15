import type {LoreContext} from './worldbooks.ts';

const object=(value:unknown):Record<string,any>=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,any>:{};
const rows=(value:unknown):Record<string,any>[]=>Array.isArray(value)?value.map(object):[];
const text=(value:unknown)=>typeof value==='string'?value:'';

/** Only already-visible dialogue may activate lore. Never stringify a save, hand, role or memory bundle. */
export function terminalLoreContext(raw:unknown,roster:{id:string;name:string}[]=[],userName=''):LoreContext{
 const data=object(raw),c=object(data.context),task=text(data.task),ids=new Set(Array.isArray(data.actorIds)?data.actorIds:[]);
 const view=object(c.werewolf?.view||c.undercover?.view||c.drawing?.view),party=object(c.party);
 const candidates=[...roster,...rows(c.state?.characters),...rows(view.players),...rows(party.participants)];
 const members=Array.isArray(c.conversation?.members)?new Set(c.conversation.members):undefined;
 const actors=[...new Map(candidates.filter(a=>ids.has(a.id)&&(!members||members.has(a.id))&&text(a.name)).map(a=>[a.id,{id:a.id,name:a.name}])).values()];
 const messages:string[]=[];
 const add=(value:unknown)=>{const s=text(value).trim();if(s)messages.push(s.slice(0,16000));};
 const lines=(value:unknown)=>rows(value).forEach(line=>add(line.text));
 if(task.startsWith('werewolf-'))lines(view.publicLog);
 else if(task.startsWith('undercover-'))for(const round of rows(view.rounds)){
  lines(round.speeches);
  if(Array.isArray(round.order)&&round.ballots?.length===round.order.length)lines(round.ballots);
  lines(round.defenses);
  if(Array.isArray(round.order)&&round.revotes?.length===round.order.length)lines(round.revotes);
 }
 else if(task.startsWith('drawing-'))lines(view.guesses);
 else if(task.startsWith('party-')){
  lines(party.publicLines);
  for(const move of rows(party.moves)){add(move.text);lines(move.replies);}
  add(party.summary);add(party.facts);add(party.card?.truth);add(party.card?.dare);add(party.playerInput);
 }else if(['react','game-interact'].includes(task)){
  for(const round of rows(c.recentRounds)){add(round.command);lines(round.replies);lines(round.dialogue);}
  add(c.command);lines(c.replies);lines(c.dialogue);
  for(const interaction of rows(c.interactions)){add(interaction.text);lines(interaction.replies);lines(interaction.dialogue);}
 }else if(['chat','group-tick','group-welcome','group-plan'].includes(task))lines(c.conversation?.messages);
 else if(task==='afterparty')for(const round of rows(c.afterparty?.rounds))add(round.summary);
 // Main-auto spans separate conversations: their private histories are deliberately not pooled here.
 add(data.input);
 if(!messages.length)messages.push('');
 messages[messages.length-1]=[actors.map(a=>a.name).join('\n'),messages.at(-1)].filter(Boolean).join('\n');
 let size=0;const bounded:string[]=[];
 for(const s of messages.slice(-1000).reverse()){if(size+s.length>100000)break;bounded.unshift(s);size+=s.length;}
 const npcOnly=task==='divination'&&c.divination?.kind==='npc'||Array.isArray(view.players)&&!view.players.some((p:any)=>p.id==='player')||Array.isArray(party.participants)&&!party.participants.some((p:any)=>p.id==='player');
 return {messages:bounded,actors,userName:npcOnly?'':text(data.persona?.name)||userName,charName:actors.map(a=>a.name).join('、'),seed:[text(data.sessionId),task,...bounded].join('\n'),generationType:'normal'};
}
