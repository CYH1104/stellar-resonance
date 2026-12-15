import {it,expect,vi,afterEach} from 'vitest';
import {effectScope,reactive} from 'vue';
import {useWerewolf} from '../src/app/useWerewolf';
import {HttpGateway} from '../src/gateway/http';
import {newSession,defaults} from '../src/domain/story';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {terminalAnchor} from '../src/domain/terminalLedger';
import {actWerewolf,replayWerewolf,validateWerewolf,validateWolfRequest,type WerewolfGame} from '../src/domain/werewolf';
import {setupV4,gameV4,nightV4,whoV4} from './helpers/werewolfV4Scenario';
import type {ViewModel} from '../src/app/useWorkspace';
const scopes:ReturnType<typeof effectScope>[]=[];
afterEach(()=>{scopes.splice(0).forEach(s=>s.stop());vi.restoreAllMocks();});
function legacyBallots(game:WerewolfGame){
 const board=game.board;
 if(board?.version!==1)throw Error('Expected a legacy voting board');
 return board.ballots;
}
function setup(g:WerewolfGame=setupV4()){
 const s=newSession('测试',{name:'老师',appearance:'',personality:'',background:''},'开场');s.terminal=emptyTerminal();g.anchor=terminalAnchor(s);s.terminal.werewolfGames=[g];s.initial.characters=g.seats.filter(p=>p.id!=='player').map(p=>({...p,present:true,identity:'学生'}));
 const p=defaults();p.terminalEnabled=true;p.terminalProfile='main';p.profiles[0].model='test';p.profiles[0].apiBaseUrl='https://example.test/v1';
 const w=reactive({active:s,state:s.initial,preferences:p,credentials:{main:'test'},terminalEpoch:0,busy:false,terminalBusy:false,backupWorking:false,restoreInterrupted:false,storageStatus:'saved',saveTerminal:vi.fn(async()=>{}),save:vi.fn(async()=>{}),connectionReady:()=>true,connectProfile:async()=>true,indexTerminalNotes:vi.fn()}) as unknown as ViewModel;
 const scope=effectScope();scopes.push(scope);const u=scope.run(()=>useWerewolf(w))!;u.open(g.id);return {w,u,game:()=>w.active!.terminal!.werewolfGames![0]};
}
export function answerV4(input:any){const r=input.context.werewolf;validateWolfRequest(r);
 if(r.task==='werewolf-board')return {role:r.choices[0]};
 if(r.task==='werewolf-special')return ['magic','link'].includes(r.view.special.pending)?{targets:r.choices.slice(0,2)}:{target:r.choices[0]};
 if(r.task==='werewolf-hunt')return {target:r.choices.find((id:string)=>id!=='player')||r.choices[0],reason:'想听听老师明天怎么说。'};
 if(r.task==='werewolf-duel'||r.task==='werewolf-shoot'||r.task==='werewolf-vote')return {target:null};
 if(r.task==='werewolf-inspect')return {target:r.choices[0]};
 if(r.task==='werewolf-medicine')return {save:false,poison:null};
 if(r.task==='werewolf-guard')return {target:null};
 if(r.task==='werewolf-speak'||r.task==='werewolf-recap')return {text:'我当时没想明白。'};
 if(r.task==='werewolf-office')return r.view.phase==='nominate'?{join:false}:r.view.phase==='direction'?{direction:'left'}:{target:null};
 throw Error('unhandled '+r.task);
}
it('retries only missing setup votes and waits for the human at each round before dealing',async()=>{
 const {u,game}=setup();let broken=true;const call=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async(input:any)=>{if(broken&&input.actorIds[0]==='p2')throw Error('synthetic failure');return answerV4(input) as any;});
 await u.resume();expect(legacyBallots(game())).toHaveLength(10);expect(game().roles).toEqual([]);expect(u.error.value).toContain('成功的行动已保存');broken=false;call.mockClear();await u.resume();expect(call).toHaveBeenCalledTimes(1);expect(u.humanAction.value).toBe('board');
 u.target.value='hiddenWolf';await u.submit('choose');expect(legacyBallots(game())).toHaveLength(23);expect(game().roles).toEqual([]);expect(u.view.value!.board!.stage).toBe('god');
 u.target.value='magician';await u.submit('choose');expect(game().roles).toHaveLength(12);expect(u.view.value!.phase).not.toBe('setup');validateWerewolf(game());expect(u.error.value).toBe('');
});
it('write failure rolls back setup and successful retry never drops prior ballots',async()=>{const {u,w,game}=setup();const before=JSON.stringify(game());vi.spyOn(w,'saveTerminal').mockRejectedValueOnce(Error('disk full'));u.target.value='hiddenWolf';await u.submit('choose');expect(JSON.stringify(game())).toBe(before);expect(u.error.value).toBe('disk full');vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async d=>answerV4(d) as any);await u.submit('choose');expect(legacyBallots(game()).some(v=>v.actor==='player')).toBe(true);});
it.each(['cupid','magician'] as const)('human %s submits two targets before NPC night decisions',async role=>{const g=gameV4(role==='cupid'?16:14,role,'hiddenWolf','guard',role),{u,game}=setup(g),call=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async d=>answerV4(d) as any);expect(u.humanAction.value).toBe(role==='cupid'?'link':'magic');await u.resume();expect(call).not.toHaveBeenCalled();u.target.value='p1';u.secondTarget.value='p2';await u.submit('choose');expect(game().actions[0]).toEqual({type:role==='cupid'?'link':'magic',actor:'player',targets:['p1','p2']});expect(u.error.value).toBe('');expect(call.mock.calls.filter(([d])=>(d as any).task==='werewolf-hunt')).toHaveLength(g.roles.filter(r=>r==='wolf').length);validateWerewolf(game());});
it('player hidden wolf never gets knife controls or council payload',async()=>{const {u,game}=setup(gameV4(12,'gravedigger','hiddenWolf','guard','hiddenWolf'));vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async d=>answerV4(d) as any);expect(u.humanAction.value).toBe('');await u.resume();expect(u.error.value).toBe('');expect(u.view.value!.opinions).toBeUndefined();expect(game().actions.some(a=>a.type==='knife')).toBe(false);});

it('pausing keeps each already completed board vote, and resume requests only uncommitted voters',async()=>{
 const {u,game}=setup();let calls=0;const call=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async(input:any,_profile:any,_key:any,signal:any)=>{calls++;if(calls<=4)return answerV4(input) as any;return await new Promise<any>((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('paused')),{once:true}));});
 const running=u.resume();await vi.waitFor(()=>expect(calls).toBe(8));expect(legacyBallots(game())).toHaveLength(4);u.cancel();await running;expect(legacyBallots(game())).toHaveLength(4);const completed=legacyBallots(game()).map(v=>v.actor);call.mockClear();call.mockImplementation(async d=>answerV4(d) as any);await u.resume();expect(call.mock.calls.map(([d])=>(d as any).actorIds[0]).some(id=>completed.includes(id))).toBe(false);expect(legacyBallots(game())).toHaveLength(11);
});
