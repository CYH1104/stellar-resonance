import {it,expect} from 'vitest';
import {recapGame} from './helpers/werewolfRecapScenario';
import {scenario} from './helpers/werewolfScenario';
import {addWolfRecap,wolfRecapContext,wolfRequest,validateWolfRequest,wolfRecapFromResult,validateWerewolf,replayWerewolf,wolfView,wolfSpectatorView,wolfMemory} from '../src/domain/werewolf';
import {backup,parseBackup} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {newSession,defaults} from '../src/domain/story';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {terminalAnchor} from '../src/domain/terminalLedger';
import {terminalGameFacts} from '../src/domain/terminalStoryContext';
it.each([1,2,3] as const)('completed v%s admits every seat, including both dead wolves and the first-day exile, without changing the game',version=>{
 const g=recapGame(version),before=JSON.stringify(g),state=replayWerewolf(g);expect(state.phase).toBe('complete');
 for(const p of g.seats.filter(p=>p.id!=='player')){const r=wolfRequest(g,'werewolf-recap',p.id);expect(()=>validateWolfRequest(r)).not.toThrow();expect(r.view.revealedRoles).toHaveLength(6);expect(r.choices).toEqual([]);expect(wolfRecapFromResult(r,{text:'原来如此，我当时想错了。'})).toEqual({speaker:p.id,text:'原来如此，我当时想错了。'});}
 expect(wolfRecapContext(g,'p3').elimination).toEqual({day:1,cause:'vote'});expect(wolfRecapContext(g,'p1').elimination).toEqual({day:1,cause:'night'});
 expect(wolfRecapContext(g,'p1').personalLog.join('')).toContain('狼队讨论');expect(wolfRecapContext(g,'p3').personalLog.join('')).not.toContain('狼队讨论');
 let next=g;for(const p of g.seats)next=addWolfRecap(next,p.id,p.id==='p3'?'第一轮就出局了，我都没来得及解释。':'我当时的判断是这样。');
 expect(next.actions).toEqual(g.actions);expect(replayWerewolf(next)).toEqual(state);validateWerewolf(next);expect(wolfView(next,'player').publicLog.slice(-6)).toEqual(next.recap!.lines);expect(wolfSpectatorView(next).publicLog).toEqual(wolfView(next,'player').publicLog);expect(wolfMemory(next,'p1')).toContain('没来得及解释');expect(JSON.stringify(g)).toBe(before);
});
it('rejects unfinished games, duplicated/unknown speakers and malformed recap data before accepting any change',()=>{
 expect(()=>addWolfRecap(scenario(),'p1','现在还没结束')).toThrow();expect(()=>wolfRequest(scenario(),'werewolf-recap','p1')).toThrow();
 const g=recapGame(),next=addWolfRecap(g,'p3','我很委屈。');expect(()=>addWolfRecap(next,'p3','再来一遍')).toThrow();expect(()=>wolfRequest(next,'werewolf-recap','p3')).toThrow();expect(()=>addWolfRecap(g,'outsider','路过')).toThrow();
 for(const recap of [{version:2,lines:[]},{version:1,lines:[{speaker:'host',text:'主持'}]},{version:1,lines:[{speaker:'p1',text:'x'.repeat(1601)}]},{version:1,lines:[{speaker:'p1',text:'正常',extra:1}]}])expect(()=>validateWerewolf({...g,recap} as any)).toThrow();
 const r=wolfRequest(g,'werewolf-recap','p1');for(const change of [(x:any)=>x.view.phase='speech',(x:any)=>x.recap.elimination=null,(x:any)=>x.recap.actions=g.actions,(x:any)=>x.view.revealedRoles[0].role='wolf',(x:any)=>x.actorIds=['player']]){const x=structuredClone(r);change(x);expect(()=>validateWolfRequest(x)).toThrow();}
 expect(()=>wolfRecapFromResult(r,{text:'发言',target:'p2'})).toThrow();
});
it('preserves mixed legacy games and recap through local/cloud backups, refusing unknown extensions before writing',()=>{
 const s=newSession('复盘存档',{name:'老师',appearance:'',personality:'',background:''},'开场');s.terminal=emptyTerminal();s.terminal.werewolfGames=([1,2,3] as const).map(v=>({...addWolfRecap(recapGame(v),'p3','首轮被票，我很委屈。'),id:'recap-'+v,anchor:terminalAnchor(s)}));
 const snap={version:1 as const,sessions:[s],preferences:defaults()},before=JSON.stringify(snap);
 for(const x of [parseBackup(backup(snap)),parseCloudSave(createCloudSave(snap,snap.preferences)).snapshot])expect(x.sessions[0].terminal!.werewolfGames).toEqual(s.terminal.werewolfGames);
 const unknown=structuredClone(snap);(unknown.sessions[0].terminal!.werewolfGames![0].recap as any).version=2;expect(()=>parseBackup(JSON.stringify(unknown))).toThrow();
 expect(terminalGameFacts(s,0,['player','p1'])[0].text).toContain('首轮被票');expect(terminalGameFacts(s,0,['outsider'])).toEqual([]);expect(JSON.stringify(snap)).toBe(before);
});

