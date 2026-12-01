import {afterEach,expect,it,vi} from 'vitest';
import {createWerewolf,validateWerewolf,replayWerewolf,wolfView,werewolfRoles,type WerewolfGame} from '../src/domain/werewolf';
import {newSession,defaults,backup,parseBackup} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {terminalAnchor} from '../src/domain/terminalLedger';
afterEach(()=>vi.restoreAllMocks());
const session=()=>newSession('合成座位兼容测试',{name:'裴砚',appearance:'',personality:'',background:''},'开场');
const seats=()=>Array.from({length:8},(_,i)=>({id:i?'npc-'+i:'player',name:i?'角色'+i:'裴砚'}));
it('shuffles seats independently of role assignment without changing the invitation list',()=>{
 vi.spyOn(crypto,'getRandomValues').mockImplementation((a:any)=>{a.fill(0);return a;});
 const input=seats(),before=JSON.stringify(input),g=createWerewolf(input,terminalAnchor(session()),'今天');
 expect(g.seats.map(p=>p.id)).not.toEqual(input.map(p=>p.id));expect(g.seats.findIndex(p=>p.id==='player')).toBe(7);expect(JSON.stringify(input)).toBe(before);
 expect(g.roles.slice().sort()).toEqual(werewolfRoles(8).sort());validateWerewolf(g);expect(wolfView(g,'player').players).toHaveLength(8);
});
it('accepts the player at any input seat and keeps NPC-hosted games valid',()=>{
 const input=seats().reverse();expect(()=>createWerewolf(input,terminalAnchor(session()),'今天')).not.toThrow();
 const npc=input.filter(p=>p.id!=='player'),g=createWerewolf(npc,terminalAnchor(session()),'今天',{hostId:'npc-1',invitationId:'invite'});validateWerewolf(g);expect(g.seats.some(p=>p.id==='player')).toBe(false);
});
it('keeps legacy seat/role mappings unchanged and round-trips shuffled games with all records',()=>{
 const s=session(),input=seats(),g=createWerewolf(input,terminalAnchor(s),'今天');
 const legacy:WerewolfGame={...g,id:'legacy',version:1,seats:input.slice(0,6),roles:['villager','wolf','wolf','seer','witch','villager'],actions:[]};
 s.terminal=emptyTerminal();s.terminal.werewolfGames=[legacy,g];const snapshot={version:1 as const,sessions:[s],preferences:defaults()},before=JSON.stringify(snapshot);
 for(const saved of [parseBackup(backup(snapshot)),parseCloudSave(createCloudSave(snapshot,snapshot.preferences)).snapshot]){
  expect(saved.sessions[0].terminal!.werewolfGames).toEqual([legacy,g]);for(const game of saved.sessions[0].terminal!.werewolfGames!){const copy=JSON.stringify(game);validateWerewolf(game);replayWerewolf(game);expect(JSON.stringify(game)).toBe(copy);}
 }
 expect(JSON.stringify(snapshot)).toBe(before);
});
