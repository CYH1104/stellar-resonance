import {effectiveWorldbooks} from './sessionSettings';
import type {Session} from './contracts';
import {npcProfileFromExtra} from './npcProfile';
import {terminalLoreContext} from './terminalLore';
import {runWorldbooks} from './worldbookRunner';
import type {Worldbook,LoreInsertion} from './worldbooks';
export interface TerminalLoreSource {books:Worldbook[];session:Pick<Session,'id'|'worldbookIds'|'worldbookEntryStates'>&{persona:Pick<Session['persona'],'name'>};narratorName?:string}
export async function terminalWorldInfo(input:unknown,source:TerminalLoreSource,signal:AbortSignal):Promise<LoreInsertion[]>{
 signal.throwIfAborted();
 const data=input as {task?:string;sessionId?:string};
 if(data.sessionId!==source.session.id)throw Error('世界书所属存档已改变，请重试。');
 // King commands are issued before identities behind the target numbers are revealed.
 if(data.task==='command')return [];
 const context=terminalLoreContext(input,[],source.session.persona.name),ids=new Set(context.actors?.map(a=>a.id));
 context.charName=source.narratorName||'星穹学院';
 const books=JSON.parse(JSON.stringify(effectiveWorldbooks(source.books,source.session))) as Worldbook[];
 for(const book of books)book.entries=book.entries.filter(e=>{
  // Managed NPC profiles already use their own participant-only channel. Do not turn them into global lore.
  if(npcProfileFromExtra(e.extra))return false;
  const scope=e.scope??book.scope;
  return !scope||scope.mode!=='characters'||scope.characterIds.every(id=>ids.has(id));
 });
 const result=await runWorldbooks(books,context,signal);signal.throwIfAborted();return result.entries;
}
