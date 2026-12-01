import {it,expect,vi,afterEach} from 'vitest';
import {effectScope,reactive,nextTick} from 'vue';
import {useWerewolf} from '../src/app/useWerewolf';
import {HttpGateway} from '../src/gateway/http';
import {newSession,defaults} from '../src/domain/story';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {terminalAnchor} from '../src/domain/terminalLedger';
import {actWerewolf,replayWerewolf,type WerewolfGame,type WolfRole,werewolfRoles} from '../src/domain/werewolf';
import type {ViewModel} from '../src/app/useWorkspace';
const scopes:ReturnType<typeof effectScope>[]=[];
afterEach(()=>{scopes.splice(0).forEach(s=>s.stop());vi.restoreAllMocks();});
function setup(roles:WolfRole[]=['villager','wolf','wolf','seer','witch','villager'],version:1|2|3=1){
 const s=newSession('测试',{name:'玩家',appearance:'',personality:'',background:''},'开场');s.terminal=emptyTerminal();const ids=Array.from({length:roles.length-1},(_,i)=>String.fromCharCode(97+i));s.initial.characters=ids.map(id=>({id,name:id,present:true,identity:'学生'}));s.terminal.friends=s.initial.characters.map(a=>({id:a.id,status:'accepted',note:'',reply:''}));
 const g:WerewolfGame={version,id:'g',at:'2026-11-26T05:00:00Z',storyDate:'星历578',anchor:terminalAnchor(s),seats:['player',...ids].map(id=>({id,name:id})),roles,actions:[]};s.terminal.werewolfGames=[g];
 const p=defaults();p.terminalEnabled=true;p.terminalProfile='main';p.profiles[0].model='test-model';p.profiles[0].apiBaseUrl='https://example.test/v1';
 const w=reactive({active:s,state:s.initial,preferences:p,credentials:{main:'test-key'},terminalEpoch:0,busy:false,terminalBusy:false,backupWorking:false,restoreInterrupted:false,storageStatus:'saved',saveTerminal:vi.fn(async()=>{}),save:vi.fn(async()=>{}),connectionReady:()=>true,connectProfile:async()=>true,indexTerminalNotes:vi.fn()}) as unknown as ViewModel;
 const scope=effectScope();scopes.push(scope);const u=scope.run(()=>useWerewolf(w))!;u.open('g');return {w,u};
}
function answer(input:any){const r=input.context.werewolf;
 if(input.task==='werewolf-council')return {opinions:r.actorIds.map((id:string)=>({id,target:'e',reason:'根据发言判断。'})),...(!r.humanWolf?{target:'e'}:{})};
 if(input.task==='werewolf-inspect')return {target:'a'};
 if(input.task==='werewolf-medicine')return {save:true,poison:null};
 if(input.task==='werewolf-speak')return {text:input.actorIds[0]+'公开发言'};
 return {target:null};
}
it('only three night calls for villager; wolf+seer share snapshot then witch; never sends raw game state',async()=>{
 const {w,u}=setup(),calls:any[]=[];vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{calls.push(input);return answer(input);});await u.resume();expect(calls.map(x=>x.task)).toEqual(['werewolf-council','werewolf-inspect','werewolf-medicine']);expect(u.view.value?.phase).toBe('speech');expect(u.humanAction.value).toBe('speak');for(const c of calls){const j=JSON.stringify(c);expect(j).not.toContain('"roles"');expect(j).not.toContain('"actions"');expect(c.persona).toBeUndefined();expect(c.context.memories).toBeUndefined();}expect(w.terminalBusy).toBe(false);
});
it('human wolf has one council request, can choose self, and no second arbitration call',async()=>{
 const {u}=setup(['wolf','wolf','villager','seer','witch','villager']);const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>answer(input));await u.resume();expect(u.humanAction.value).toBe('knife');expect(spy.mock.calls.filter(c=>(c[0] as any).task==='werewolf-council')).toHaveLength(1);u.target.value='player';await u.submit('choose');expect(spy.mock.calls.filter(c=>(c[0] as any).task==='werewolf-council')).toHaveLength(1);expect(u.view.value?.players.find(p=>p.id==='player')?.alive).toBe(true);
});
it('human seer only uses two NPC night calls and retains the check result on reopening',async()=>{
 const {w,u}=setup(['seer','wolf','wolf','villager','witch','villager']);const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>answer(input));await u.resume();expect(u.humanAction.value).toBe('inspect');u.target.value='d';await u.submit('choose');expect(spy).toHaveBeenCalledTimes(2);u.back();u.open('g');expect(u.view.value?.inspections).toEqual([{day:1,target:'d',result:'good'}]);expect(w.active!.terminal!.werewolfGames![0].roles[0]).toBe('seer');
});
it('failed parallel call keeps success and retries only missing action',async()=>{
 const {u}=setup();let fail=true;const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{if((input as any).task==='werewolf-inspect'&&fail){fail=false;throw Error('network');}return answer(input);});await u.resume();expect(u.error.value).toContain('成功的行动已保存');await u.resume();expect(spy.mock.calls.filter(c=>(c[0] as any).task==='werewolf-council')).toHaveLength(1);expect(spy.mock.calls.filter(c=>(c[0] as any).task==='werewolf-inspect')).toHaveLength(2);expect(u.view.value?.phase).toBe('speech');
});
it('save failure rolls back action and memory, never announces uncommitted deaths',async()=>{
 const {w,u}=setup();const before=JSON.stringify(w.active!.terminal),notes=JSON.stringify(w.active!.memories);vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>answer(input));vi.mocked(w.saveTerminal).mockRejectedValue(Error('quota'));await u.resume();expect(JSON.stringify(w.active!.terminal)).toBe(before);expect(JSON.stringify(w.active!.memories)).toBe(notes);expect(u.error.value).toContain('quota');
});
it('API switch aborts inflight replies, and continue routes to the newly selected API',async()=>{
 const {w,u}=setup();let resolve!:()=>void;const gate=new Promise<void>(r=>resolve=r);const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{await gate;return answer(input);});const pending=u.resume();await vi.waitFor(()=>expect(spy).toHaveBeenCalledTimes(2));w.preferences.profiles[1].apiBaseUrl='https://new.test/v1';w.preferences.profiles[1].model='new-model';w.preferences.terminalProfile='aux';await nextTick();resolve();await pending;expect(w.active!.terminal!.werewolfGames![0].actions).toEqual([]);spy.mockImplementation(async input=>answer(input));await u.resume();expect(spy.mock.calls.at(-1)![1].id).toBe('aux');
});
it('navigation and a simultaneous game edit prevent late responses overwriting data',async()=>{
 const {w,u}=setup();let resolve!:()=>void;const gate=new Promise<void>(r=>resolve=r);const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{await gate;return answer(input);});const pending=u.resume();await vi.waitFor(()=>expect(spy).toHaveBeenCalledTimes(2));u.setActive(false);await nextTick();resolve();await pending;expect(w.active!.terminal!.werewolfGames![0].actions).toEqual([]);
});
it('sequential day speakers receive preceding speech; independent votes never see unannounced ballots',async()=>{
 const {w,u}=setup(),inputs:any[]=[];vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{inputs.push(input);return answer(input);});await u.resume();u.draft.value='玩家先发言';await u.submit('speak');const talk=inputs.filter(x=>x.task==='werewolf-speak');expect(talk.map(x=>x.actorIds[0])).toEqual(['a','b','c','d','e']);expect(JSON.stringify(talk[1])).toContain('a公开发言');expect(JSON.stringify(talk[0])).not.toContain('b公开发言');expect(u.humanAction.value).toBe('vote');await u.submit('abstain');const ballots=inputs.filter(x=>x.task==='werewolf-vote');expect(ballots).toHaveLength(5);for(const b of ballots){expect(JSON.stringify(b)).not.toContain('"votes"');expect(JSON.stringify(b)).not.toContain('投票结果：');}expect(replayWerewolf(w.active!.terminal!.werewolfGames![0]).day).toBe(2);
});
it('lone human wolf chooses without any council request',async()=>{
 const {w,u}=setup(['wolf','wolf','villager','seer','witch','villager']);let g=w.active!.terminal!.werewolfGames![0];g=actWerewolf(g,[{type:'council',opinions:[{id:'a',target:'e',reason:'建议'}]},{type:'knife',target:'a'},{type:'inspect',actor:'c',target:'e'},{type:'medicine',actor:'d',save:false,poison:null},{type:'dawn'}]);while(['speech','lastwords'].includes(replayWerewolf(g).phase)){const s=replayWerewolf(g);g=actWerewolf(g,[{type:'speak',actor:s.order[s.index],text:'发言'}]);}g=actWerewolf(g,[...replayWerewolf(g).order.map(actor=>({type:'vote' as const,actor,target:null})),{type:'tally'}]);w.active!.terminal!.werewolfGames![0]=g;const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>answer(input));expect(u.humanAction.value).toBe('knife');u.target.value='e';await u.submit('choose');expect(spy.mock.calls.some(c=>(c[0] as any).task==='werewolf-council')).toBe(false);
});

it.each([false,true])('spent witch potions skip the API and human prompt (human=%s)',async human=>{
 const {w,u}=setup(human?['witch','wolf','wolf','seer','villager','villager']:undefined),witch=human?'player':'d';
 let g=w.active!.terminal!.werewolfGames![0];
 for(let day=1;day<=2;day++){
  g=actWerewolf(g,[{type:'council',opinions:['a','b'].map(id=>({id,target:'e',reason:'推理'})),target:'e'},{type:'inspect',actor:'c',target:'a'},{type:'medicine',actor:witch,save:day===1,poison:day===2?'e':null},{type:'dawn'}]);
  const s=replayWerewolf(g);g=actWerewolf(g,[...s.order.map(actor=>({type:'speak' as const,actor,text:'发言'})),...s.alive.map(actor=>({type:'vote' as const,actor,target:null})),{type:'tally'}]);
 }
 w.active!.terminal!.werewolfGames=[g];
 const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async (input:any)=>{
  const a:any=answer(input);if(input.task==='werewolf-council'){a.target='a';a.opinions.forEach((o:any)=>o.target='a');}return a;
 });
 await u.resume();expect(u.error.value).toBe('');expect(spy.mock.calls.map(c=>(c[0] as any).task)).toEqual(['werewolf-council','werewolf-inspect']);expect(u.view.value?.phase).toBe('speech');
});

function modernRoles(role:WolfRole,n=12){const cards=werewolfRoles(n,2);cards.splice(cards.indexOf(role),1);return [role,...cards];}
function modernAnswer(input:any,victim='k'){
 const r=input.context.werewolf;
 if(input.task==='werewolf-council')return {opinions:r.actorIds.map((id:string)=>({id,target:victim,reason:'根据公开信息判断'})),...(!r.humanWolf?{target:victim}:{})};
 if(input.task==='werewolf-inspect')return {target:r.choices[0]};
 if(input.task==='werewolf-medicine')return {save:true,poison:null};
 if(input.task==='werewolf-speak')return {text:'我的公开发言'};
 return {target:null};
}
it('human guard can act and NPC night tasks never receive their protection target',async()=>{
 const {u,w}=setup(modernRoles('guard'),2),calls:any[]=[];vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{calls.push(input);return modernAnswer(input);});
 await u.resume();expect(u.error.value).toBe('');expect(u.humanAction.value).toBe('guard');expect(u.targets.value.some(p=>p.id==='player')).toBe(true);
 u.target.value='player';await u.submit('choose');expect(u.view.value?.phase).toBe('speech');expect(u.view.value?.guardLastTarget).toBe('player');expect(w.active!.terminal!.werewolfGames![0].actions.some(a=>a.type==='guard')).toBe(true);
 for(const c of calls)expect(c.context.werewolf.view.guardLastTarget).toBeUndefined();
});
it('dead human hunter may shoot, then give last words without another night request',async()=>{
 const {u,w}=setup(modernRoles('hunter',6),2);const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>modernAnswer(input,'player'));
 await u.resume();expect(u.error.value).toBe('');expect(u.humanAction.value).toBe('shoot');expect(u.view.value?.players[0].alive).toBe(false);expect(u.targets.value.some(p=>p.id==='player')).toBe(false);
 u.target.value='a';await u.submit('choose');expect(u.error.value).toBe('');expect(u.humanAction.value).toBe('speak');expect(u.view.value?.players.find(p=>p.id==='a')?.alive).toBe(false);expect(spy).toHaveBeenCalledTimes(2);expect(w.active!.terminal!.werewolfGames![0].actions.some(a=>a.type==='shoot')).toBe(true);
});
it('NPC guard and shot requests use dedicated tasks; large vote batches share a snapshot with at most four calls',async()=>{
 const {u}=setup(modernRoles('villager'),2);let concurrent=0,peak=0;const voteViews:string[]=[];const calls:any[]=[];
 vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{const c=input as any;calls.push(c);if(c.task==='werewolf-vote'){concurrent++;peak=Math.max(peak,concurrent);voteViews.push(JSON.stringify(c.context.werewolf.view.publicLog));await new Promise(resolve=>setTimeout(resolve,2));concurrent--;}return modernAnswer(c);});
 await u.resume();expect(u.error.value).toBe('');expect(calls.some(c=>c.task==='werewolf-guard')).toBe(true);expect(u.humanAction.value).toBe('speak');u.draft.value='我的判断';await u.submit('speak');expect(u.humanAction.value).toBe('vote');await u.submit('abstain');expect(u.error.value).toBe('');expect(voteViews).toHaveLength(11);expect(new Set(voteViews).size).toBe(1);expect(peak).toBe(4);
 const second=setup(modernRoles('villager'),2);vi.mocked(HttpGateway.prototype.terminal).mockImplementation(async input=>{const c=input as any;calls.push(c);return c.task==='werewolf-medicine'?{save:false,poison:null}:modernAnswer(c,'j');});
 await second.u.resume();expect(second.u.view.value?.phase).toBe('shot');await second.u.resume();expect(second.u.error.value).toBe('');expect(calls.some(c=>c.task==='werewolf-shoot')).toBe(true);
});
it('a later player seat pauses NPC speech at the correct turn and sends only the seated identity context',async()=>{
 const {w,u}=setup(),g=w.active!.terminal!.werewolfGames![0];g.seats=[...g.seats.slice(2),...g.seats.slice(0,2)];g.roles=[...g.roles.slice(2),...g.roles.slice(0,2)];
 w.active!.persona.identity='学院教官';w.active!.persona.background='PRIVATE_BACKGROUND';w.state!.characters[0].relationship='称呼用户为教官';
 const calls:any[]=[];vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{calls.push(input);return answer(input);});
 await u.resume();expect(u.view.value?.phase).toBe('speech');expect(u.humanAction.value).toBe('');await u.resume();expect(u.error.value).toBe('');expect(u.humanAction.value).toBe('speak');expect(u.view.value?.speaking).toBe('player');
 expect(calls.filter(c=>c.task==='werewolf-speak').map(c=>c.actorIds[0])).toEqual(['b','c','d','e']);
 for(const c of calls){expect(c.context.addressing.find((p:any)=>p.id==='player')).toEqual({id:'player',identity:'学院教官'});expect(JSON.stringify(c)).not.toContain('PRIVATE_BACKGROUND');}
 expect(calls[0].context.traits.find((t:any)=>t.id==='a').personality).toContain('教官');
});

// The same composable that persists real sessions drives all new office actions.
import {scenario,seat,dawn,speakAll,nominations,exile,elected} from './helpers/werewolfScenario';
function officeSetup(g:WerewolfGame){
 const result=setup(g.roles,3);g={...g,anchor:terminalAnchor(result.w.active!)};result.w.active!.terminal!.werewolfGames=[g];result.w.state!.characters=g.seats.filter(p=>p.id!=='player').map(p=>({...p,present:true}));result.u.open(g.id);return result;
}
function officeAnswer(input:any){const r=input.context.werewolf;
 if(input.task==='werewolf-office')return r.view.phase==='nominate'?{join:['p2','p3'].includes(r.view.selfId)}:r.view.phase==='direction'?{direction:'left'}:{target:r.choices[0]||null};
 if(input.task==='werewolf-speak')return {text:'我想听听老师刚才的理由。'};
 if(input.task==='werewolf-vote')return {target:null};
 return {target:null};
}
it('runs nomination, campaign, election and sheriff ordering through saved human/NPC actions',async()=>{
 const {w,u}=officeSetup(speakAll(dawn(scenario(),'p1'))),calls:any[]=[];vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{calls.push(input);return officeAnswer(input);});
 expect(u.humanAction.value).toBe('nominate');await u.submit('skip');expect(u.view.value?.phase).toBe('campaign');await u.resume();expect(u.humanAction.value).toBe('election');expect(u.targets.value.map(p=>p.id)).toEqual(['p2','p3']);
 u.target.value='p2';await u.submit('choose');expect(u.view.value?.phase).toBe('direction');expect(u.view.value?.office?.sheriff).toBe('p2');await u.resume();expect(u.view.value?.phase).toBe('speech');expect(u.view.value?.speaking).toBe('p3');
 expect(w.saveTerminal).toHaveBeenCalled();for(const c of calls){const data=JSON.stringify(c.context);expect(data).not.toMatch(/"(?:roles|actions|nominations|votes)":/);expect(c.context.werewolf.view.office).toBeDefined();}
 u.back();u.open(w.active!.terminal!.werewolfGames![0].id);expect(u.view.value?.office?.sheriff).toBe('p2');
});
it('retries only the failed sheriff nominee and preserves earlier successful responses',async()=>{
 const {w,u}=officeSetup(speakAll(dawn(scenario(),'p1')));let fail=true;const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>{if((input as any).actorIds[0]==='p3'&&fail){fail=false;throw Error('offline');}return officeAnswer(input);});
 await u.submit('skip');expect(u.error.value).toContain('成功的行动已保存');const before=w.active!.terminal!.werewolfGames![0];expect(replayWerewolf(before).nominations.p2).toBe(true);expect(replayWerewolf(before).nominations.p3).toBeUndefined();
 await u.resume();expect(u.view.value?.phase).toBe('campaign');expect(spy.mock.calls.filter(([r]:any)=>r.actorIds[0]==='p2')).toHaveLength(1);expect(spy.mock.calls.filter(([r]:any)=>r.actorIds[0]==='p3')).toHaveLength(2);
});
it('allows dead human sheriff to transfer; storage failure rolls back badge and memory updates',async()=>{
 const {w,u}=officeSetup(exile(elected(),'player'));vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>officeAnswer(input));
 expect(u.humanAction.value).toBe('badge');expect(u.targets.value.map(p=>p.id)).not.toContain('p1');expect(u.targets.value.map(p=>p.id)).not.toContain('player');const before=JSON.stringify(w.active);
 vi.mocked(w.saveTerminal!).mockRejectedValueOnce(Error('disk full'));u.target.value='p4';await u.submit('choose');expect(u.error.value).toBe('disk full');expect(JSON.stringify(w.active)).toBe(before);expect(u.view.value?.office?.sheriff).toBe('player');
 u.target.value='p4';await u.submit('choose');expect(u.error.value).toBe('');expect(u.view.value?.office?.sheriff).toBe('p4');expect(u.humanAction.value).toBe('speak');u.draft.value='请继续找狼。';await u.submit('speak');expect(u.view.value?.phase).toBe('night');
});
it('allows a living white wolf to explode between other speakers without needing its own turn',async()=>{
 let g=elected(11,'whiteWolfKing');g=actWerewolf(g,[{type:'direction',actor:'player',direction:'left'}]);const {u}=officeSetup(g);vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async input=>officeAnswer(input));
 expect(u.humanAction.value).toBe('');expect(u.canExplode.value).toBe(true);u.target.value=seat(g,'hunter');await u.submit('explode');expect(u.error.value).toBe('');expect(u.humanAction.value).toBe('badge');await u.submit('skip');expect(u.view.value?.phase).toBe('night');expect(u.canExplode.value).toBe(false);
});

import {recapGame} from './helpers/werewolfRecapScenario';
it('recap speaks for every NPC including dead players, saves each entry and resumes only missing speakers',async()=>{
 const g=recapGame(),{w,u}=officeSetup(g),calls:any[]=[];let fail=true;
 vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(async (input:any)=>{calls.push(input);if(input.actorIds[0]==='p3'&&fail){fail=false;throw Error('offline');}return {text:input.actorIds[0]==='p3'?'首轮就把我票出去，真的没给我解释机会。':'我当时是这么想的。'};});
 await u.recap();expect(w.active!.terminal!.werewolfGames![0].recap!.lines.map(l=>l.speaker)).toEqual(['p1','p2']);expect(u.error.value).toContain('offline');expect(u.recapSpeaker.value).toBe('');
 u.back();u.open(g.id);await u.recap();expect(u.recapPending.value).toHaveLength(0);expect(calls.map(c=>c.actorIds[0])).toEqual(['p1','p2','p3','p3','p4','p5']);
 expect(calls[1].context.werewolf.view.publicLog.at(-1).speaker).toBe('p1');expect(calls[2].context.werewolf.recap.elimination).toEqual({day:1,cause:'vote'});expect(calls.every(c=>c.task==='werewolf-recap'&&!c.actorIds.includes('player'))).toBe(true);
 u.recapDraft.value='我当时真没想到。';await u.submitRecap();expect(u.canRecapPlayer.value).toBe(false);expect(u.recapLines.value.at(-1)).toEqual({speaker:'player',text:'我当时真没想到。'});expect(w.active!.terminal!.werewolfGames![0].actions).toEqual(g.actions);await u.recap();expect(calls).toHaveLength(6);
});
it('failed recap persistence rolls back game and memory without discarding the completed match',async()=>{
 const {w,u}=officeSetup(recapGame()),before=JSON.stringify(w.active),spy=vi.spyOn(HttpGateway.prototype,'terminal').mockResolvedValue({text:'我当时判断错了。'});vi.mocked(w.saveTerminal).mockRejectedValue(Error('quota'));
 await u.recap();expect(u.error.value).toContain('quota');expect(JSON.stringify(w.active)).toBe(before);expect(u.recapLines.value).toEqual([]);expect(spy).toHaveBeenCalledTimes(1);expect(u.view.value?.winner).toBe('good');
});
it('switching sessions cancels a late recap response without writing into either session',async()=>{
 const {w,u}=officeSetup(recapGame()),first=w.active!,before=JSON.stringify(first);let resolve!:(v:any)=>void;
 const spy=vi.spyOn(HttpGateway.prototype,'terminal').mockImplementation(()=>new Promise(r=>{resolve=r;}));const pending=u.recap();await vi.waitFor(()=>expect(spy).toHaveBeenCalledTimes(1));
 const next=newSession('另一个存档',{name:'另一个我',appearance:'',personality:'',background:''},'开场');(w as any).active=next;await nextTick();resolve({text:'迟到的回复'});await pending;
 expect(JSON.stringify(first)).toBe(before);expect(w.active!.terminal?.werewolfGames).toBeUndefined();expect(u.working.value).toBe(false);expect(w.terminalBusy).toBe(false);
});
