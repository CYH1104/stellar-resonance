import {describe,it,expect} from 'vitest';
import {terminalMentionParts,shouldSendTerminalKey} from '../src/app/terminalChatPresentation';
describe('terminal chat presentation',()=>{
 it('marks full member names with punctuation while preserving all user text',()=>{
  const text='@白昊然 你好，@白 也来；@白昊然同学不是完整提及 <img onerror=bad> @不存在';const parts=terminalMentionParts(text,['白','白昊然','白昊然']);expect(parts.filter(p=>p.mention).map(p=>p.text)).toEqual(['@白昊然','@白']);expect(parts.map(p=>p.text).join('')).toBe(text);
 });
 it('does not turn ordinary text or private chat into member links',()=>{expect(terminalMentionParts('@白昊然 你好',[])).toEqual([{text:'@白昊然 你好',mention:false}]);expect(terminalMentionParts('',[])).toEqual([]);});
 it('preserves IME confirmation and line breaks while supporting the chosen send shortcut',()=>{
  const event={key:'Enter',isComposing:false,keyCode:13,shiftKey:false,ctrlKey:false,metaKey:false,altKey:false};
  expect(shouldSendTerminalKey(event,false)).toBe(false);expect(shouldSendTerminalKey(event,true)).toBe(true);expect(shouldSendTerminalKey({...event,ctrlKey:true},false)).toBe(true);expect(shouldSendTerminalKey({...event,metaKey:true},false)).toBe(true);
  for(const mod of [{isComposing:true},{keyCode:229},{shiftKey:true},{altKey:true}])expect(shouldSendTerminalKey({...event,...mod},true)).toBe(false);
 });
});
