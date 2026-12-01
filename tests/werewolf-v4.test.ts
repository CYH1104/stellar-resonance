import {describe,it,expect} from 'vitest';
import {actWerewolf,replayWerewolf,validateWerewolf,wolfView,wolfSpectatorView,wolfRequest,validateWolfRequest,wolfActionFromResult,wolfRecapContext,wolfIdentitySummary,wolfRole,canKnife,addWolfRecap,wolfPlayerWon,werewolfOpening} from '../src/domain/werewolf';
import {boardView,boardDeck,functionalWolves,advancedGods} from '../src/domain/werewolfBoard';
import {setupV4,gameV4,whoV4,rolesV4,nightV4,daytimeV4,exileV4,finishV4,checkedAct} from './helpers/werewolfV4Scenario';
import {backup,parseBackup,newSession,defaults} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {emptyTerminal} from '../src/domain/personalTerminal';

describe('v4 board ballots',()=>{
 it.each([12,13,14,15,16])('%i seats vote before dealing, preserve totals and persist partial votes',n=>{
  let g=setupV4(n),rounds=0;const before=JSON.stringify(g);
  expect(g.version).toBe(4);expect(g.roles).toEqual([]);expect(wolfView(g,'player').selfRole).toBeUndefined();expect(wolfSpectatorView(g).revealedRoles).toBeUndefined();
  while(boardView(g).stage){const b=boardView(g);rounds++;const actor=b.pending.find(id=>id!=='player')!,r=wolfRequest(g,'werewolf-board',actor);validateWolfRequest(r);
   const action=wolfActionFromResult(r,{role:b.choices[0]});g=actWerewolf(g,[action]);validateWerewolf(g);expect(g.roles).toEqual([]);expect(boardView(g).pending).not.toContain(actor);
   expect(()=>actWerewolf(g,[action])).toThrow();expect(wolfView(g,'player').board).not.toHaveProperty('ballots');
   g=actWerewolf(g,boardView(g).pending.map(actor=>({type:'board-vote',actor,role:b.choices[0]})));
  }
  validateWerewolf(g);expect(rounds).toBe(n===16?2:n>=14?3:2);expect(g.roles.filter(r=>['wolf','whiteWolfKing'].includes(r))).toHaveLength(n>=15?5:4);expect(g.roles.filter(r=>r==='villager')).toHaveLength(n===12?4:n===16?6:5);
  expect(g.roles.filter(r=>advancedGods.includes(r))).toHaveLength(1);if(n===16)expect(g.roles).toContain('cupid');expect(replayWerewolf(g).phase).toBe('night');expect(JSON.parse(before).roles).toEqual([]);
  expect(werewolfOpening(n,4,boardView(g).selected)).toContain('屠边');
 });
 it('rejects unknown versions, extra fields, vote order, outsiders and altered dealt roles',()=>{
  const base=setupV4();for(const mutate of [(g:any)=>g.board.future=true,(g:any)=>g.board.version=2,(g:any)=>g.version=5,(g:any)=>g.board.ballots=[{stage:'god',actor:'player',role:'knight'}],(g:any)=>g.board.ballots=[{stage:'wolf',actor:'outsider',role:'hiddenWolf'}]]){const g=structuredClone(base);mutate(g);expect(()=>validateWerewolf(g)).toThrow();}
  const full=gameV4();full.roles[0]='cupid';expect(()=>validateWerewolf(full)).toThrow();
 });
 it('ties draw only among top choices and replay identically',()=>{
  let g=setupV4();g=actWerewolf(g,g.seats.map((s,i)=>({type:'board-vote',actor:s.id,role:i%2?'hiddenWolf':'wolfBeauty'})));const selected=boardView(g).selected.wolf;
  expect(['hiddenWolf','wolfBeauty']).toContain(selected);expect(boardView(structuredClone(g)).selected.wolf).toBe(selected);expect(boardView(g).log[0]).toContain('抽签');
 });
});

describe('special night mechanics and private views',()=>{
 it('hidden wolf is unknown to wolf teammates, cannot knife, and seer sees good',()=>{
  let g=gameV4(12,'gravedigger','hiddenWolf'),hidden=whoV4(g,'hiddenWolf'),wolf=whoV4(g,'wolf'),seer=whoV4(g,'seer');expect(wolfView(g,wolf).wolfIds).not.toContain(hidden);expect(wolfView(g,hidden).wolfIds).toContain(wolf);expect(canKnife(g,hidden)).toBe(false);expect(()=>wolfRequest(g,'werewolf-hunt',hidden)).toThrow();
  g=nightV4(g,'player',{inspect:hidden,noDawn:true});expect(wolfView(g,seer).inspections![0]).toMatchObject({target:hidden,result:'good'});expect(wolfView(g,hidden).opinions).toBeUndefined();
 });
 it('dreamer prevents knife and poison, repeated dream kills without gun',()=>{
  let g=gameV4(12,'dreamer'),hunter=whoV4(g,'hunter');g=nightV4(g,hunter,{dream:hunter,poison:hunter});expect(replayWerewolf(g).alive).toContain(hunter);
  g=exileV4(g,null);g=nightV4(g,whoV4(g,'wolf'),{dream:hunter});expect(replayWerewolf(g).alive).not.toContain(hunter);expect(replayWerewolf(g).shots).not.toContain(hunter);
 });
 it('dreamer dying at night also kills their dream target',()=>{let g=gameV4(12,'dreamer'),dreamer=whoV4(g,'dreamer'),hunter=whoV4(g,'hunter');g=nightV4(g,dreamer,{dream:hunter});expect(replayWerewolf(g).alive).not.toContain(hunter);expect(replayWerewolf(g).shots).toEqual([]);});
 it('magician acts before night skills, redirects knife, poison, inspection and guard, then resets',()=>{
  let g=gameV4(14,'magician','hiddenWolf','guard'),hidden=whoV4(g,'hiddenWolf'),villager='player',seer=whoV4(g,'seer');expect(()=>actWerewolf(g,[{type:'inspect',actor:seer,target:hidden}])).toThrow();
  g=nightV4(g,villager,{magic:[villager,hidden],inspect:villager,poison:hidden,guard:villager});const s=replayWerewolf(g);expect(s.alive).toContain(hidden);expect(s.alive).not.toContain(villager);expect(wolfView(g,seer).inspections![0]).toMatchObject({target:villager,result:'good'});
  g=exileV4(g,null);expect(replayWerewolf(g).night.magic).toBeUndefined();expect(wolfSpectatorView(g)).not.toHaveProperty('special');
 });
 it('gravedigger gets only actual exiles on the following night, with true hidden alignment',()=>{
  let g=gameV4(12,'gravedigger','hiddenWolf'),grave=whoV4(g,'gravedigger'),hidden=whoV4(g,'hiddenWolf');g=nightV4(g,'player');expect(wolfView(g,grave).special!.graves).toEqual([]);g=exileV4(g,hidden);expect(wolfView(g,grave).special!.graves).toEqual([{day:1,target:hidden,result:'wolf'}]);validateWolfRequest(wolfRequest(g,'werewolf-hunt',whoV4(g,'wolf')));
 });
 it('beauty charm is mandatory, cannot repeat, chains death but a night dream protects',()=>{
  let g=gameV4(12,'dreamer','wolfBeauty'),beauty=whoV4(g,'wolfBeauty');g=nightV4(g,beauty,{charm:'player',dream:'player'});expect(replayWerewolf(g).alive).toContain('player');expect(replayWerewolf(g).alive).not.toContain(beauty);
  let other=gameV4(12,'knight','wolfBeauty');other=nightV4(other,whoV4(other,'wolf'),{charm:'player'});other=exileV4(other,null);expect(()=>actWerewolf(other,[{type:'charm',actor:whoV4(other,'wolfBeauty'),target:'player'}])).toThrow();
  other=nightV4(other,whoV4(other,'wolfBeauty'),{charm:whoV4(other,'hunter')});expect(replayWerewolf(other).alive).not.toContain(whoV4(other,'hunter'));expect(replayWerewolf(other).shots).toEqual([]);
 });
});

describe('knight and lovers',()=>{
 it('knight kills a wolf and immediately enters night without beauty charm',()=>{let g=gameV4(12,'knight','wolfBeauty');g=nightV4(g,whoV4(g,'wolf'),{charm:'player'});while(replayWerewolf(g).phase==='lastwords'){const s=replayWerewolf(g);g=actWerewolf(g,[{type:'speak',actor:s.order[s.index],text:'我听着。'}]);}g=checkedAct(g,{type:'duel',actor:whoV4(g,'knight'),target:whoV4(g,'wolfBeauty')});expect(replayWerewolf(g).phase).toBe('night');expect(replayWerewolf(g).alive).toContain('player');expect(replayWerewolf(g).day).toBe(2);});
 it('failed duel during nomination preserves a valid election and continues the day',()=>{let g=gameV4();g=nightV4(g,'player');while(replayWerewolf(g).phase==='lastwords'){const s=replayWerewolf(g);g=actWerewolf(g,[{type:'speak',actor:s.order[s.index],text:'先看票。'}]);}const knight=whoV4(g,'knight');g=checkedAct(g,{type:'duel',actor:knight,target:whoV4(g,'seer')});expect(replayWerewolf(g).phase).toBe('nominate');g=daytimeV4(g);expect(replayWerewolf(g).phase).toBe('vote');expect(replayWerewolf(g).alive).not.toContain(knight);expect(()=>actWerewolf(g,[{type:'duel',actor:knight,target:whoV4(g,'wolf')}])).toThrow();});
 it('mixed lovers and cupid form a private third party and retain victory through life chains',()=>{
  let g=gameV4(16),wolf=whoV4(g,'wolf'),cupid=whoV4(g,'cupid');g=actWerewolf(g,[{type:'link',actor:cupid,targets:[wolf,'player']}]);expect(wolfView(g,wolf).special!.third).toBe(true);expect(wolfView(g,cupid).special!.third).toBe(true);expect(wolfView(g,whoV4(g,'seer')).special!.lovers).toBeUndefined();
  const request=wolfRequest(g,'werewolf-hunt',wolf);expect(request.actorIds).toEqual([wolf]);expect(request.view.special!.lovers).toEqual([wolf,'player']);validateWolfRequest(request);
  g=finishV4(g);expect(wolfIdentitySummary(g)).toContain('第三方成员');for(const p of g.seats.filter(p=>p.id!=='player')){validateWolfRequest(wolfRequest(g,'werewolf-recap',p.id));expect(wolfRecapContext(g,p.id).personalLog.join()).not.toContain('undefined');}
 });
 it('same-team lovers do not create a third faction, and lover deaths suppress hunter shots',()=>{let g=gameV4(12,'cupid'),cupid=whoV4(g,'cupid'),hunter=whoV4(g,'hunter');g=nightV4(g,'player',{link:['player',hunter]});expect(replayWerewolf(g).special!.third).toEqual([]);expect(replayWerewolf(g).alive).not.toContain(hunter);expect(replayWerewolf(g).shots).toEqual([]);expect(wolfView(g,cupid).special!.third).toBe(false);});
 it.each(functionalWolves.flatMap(wolf=>advancedGods.map(god=>[wolf,god] as const)))('%s + %s finishes with valid private requests and serialized action histories',(wolf,god)=>{const g=finishV4(gameV4(14,god,wolf));validateWerewolf(g);expect(replayWerewolf(g).phase).toBe('complete');for(const p of g.seats.filter(p=>p.id!=='player'))validateWolfRequest(wolfRequest(g,'werewolf-recap',p.id));});
});

it('setup, active skills and completed recap round-trip local and cloud; unknown fields reject without mutating source',()=>{
 const pending=setupV4(16),active=nightV4(gameV4(14,'magician','wolfBeauty'),'player',{magic:['player','p1'],noDawn:true}),done=finishV4(gameV4(16));const recap=addWolfRecap(done,done.seats[1].id,'老师，我那时判断错了。');
 const s=newSession('兼容测试',{name:'老师',appearance:'',personality:'',background:''},'开场');s.terminal=emptyTerminal();s.terminal.werewolfGames=[pending,active,recap];const snap={version:1 as const,sessions:[s],preferences:defaults()},before=JSON.stringify(snap);
 for(const read of [parseBackup(backup(snap)),parseCloudSave(createCloudSave(snap,snap.preferences)).snapshot])expect(read.sessions[0].terminal!.werewolfGames).toEqual([pending,active,recap]);expect(JSON.stringify(snap)).toBe(before);
 const bad=JSON.parse(backup(snap));bad.sessions[0].terminal.werewolfGames[0].board.version=99;expect(()=>parseBackup(JSON.stringify(bad))).toThrow();expect(JSON.stringify(snap)).toBe(before);
});

it('mixed lovers win only after every outsider is eliminated and are distinct from their original teams',()=>{
 let g=gameV4(16),wolf=whoV4(g,'wolf'),cupid=whoV4(g,'cupid');g=actWerewolf(g,[{type:'link',actor:cupid,targets:[wolf,'player']}]);const third=[wolf,'player',cupid];
 for(let i=0;i<20&&replayWerewolf(g).phase!=='complete';i++){
  let s=replayWerewolf(g);const outsider=s.alive.find(id=>!third.includes(id))!;
  if(s.phase==='night')g=nightV4(g,outsider);g=daytimeV4(g);s=replayWerewolf(g);
  if(s.phase==='vote')g=exileV4(g,s.alive.find(id=>!third.includes(id)&&id!==s.revealedIdiot)||null);
 }
 expect(replayWerewolf(g).winner).toBe('lovers');expect(replayWerewolf(g).alive.every(id=>third.includes(id))).toBe(true);for(const id of third)expect(wolfPlayerWon(g,id,'lovers')).toBe(true);expect(wolfPlayerWon(g,whoV4(g,'seer'),'lovers')).toBe(false);
});

it('ordinary wolves all dead means hidden wolf cannot prolong the game',()=>{
 let g=gameV4(12,'gravedigger','hiddenWolf');const hidden=whoV4(g,'hiddenWolf');
 for(let i=0;i<5&&replayWerewolf(g).phase!=='complete';i++){
  let s=replayWerewolf(g);const wolf=s.alive.find(id=>canKnife(g,id))!;if(s.phase==='night')g=nightV4(g,wolf);g=daytimeV4(g);s=replayWerewolf(g);if(s.phase==='vote')g=exileV4(g,s.alive.find(id=>canKnife(g,id))||null);
 }
 expect(replayWerewolf(g).winner).toBe('good');expect(replayWerewolf(g).alive).toContain(hidden);
});

it('night chains announce all deaths together without disclosing cause or private identity',()=>{
 let g=gameV4(12,'dreamer'),dreamer=whoV4(g,'dreamer');g=nightV4(g,dreamer,{dream:'player'});const news=wolfSpectatorView(g).publicLog.filter(l=>l.text.includes('天天亮'));
 expect(news).toHaveLength(1);expect(news[0].text).toContain('老师');expect(news[0].text).toContain(g.seats.find(p=>p.id===dreamer)!.name);expect(wolfSpectatorView(g).publicLog.some(l=>/因摄梦人|因狼美人|因情侣/.test(l.text))).toBe(false);
});
it('knight cannot duel during exile tie speeches, but a directly killed black king shoots before night',()=>{
 // Use four noncandidate voters for an exact tie.
 let g=daytimeV4(nightV4(gameV4(12,'knight','blackWolfKing','guard','knight'),'player',{save:true})),s=replayWerewolf(g),targets=s.alive.filter(id=>id!=='player').slice(0,2);const voters=s.order.filter(id=>!targets.includes(id));
 for(const actor of s.order)g=actWerewolf(g,[{type:'vote',actor,target:actor===voters[0]||actor===voters[1]?targets[0]:actor===voters[2]||actor===voters[3]?targets[1]:null}]);g=actWerewolf(g,[{type:'tally'}]);expect(replayWerewolf(g).pk).toHaveLength(2);expect(wolfView(g,'player').special!.duelAvailable).toBe(false);expect(()=>actWerewolf(g,[{type:'duel',actor:'player',target:whoV4(g,'blackWolfKing')}])).toThrow();
 let duel=nightV4(gameV4(12,'knight','blackWolfKing'),'player');while(replayWerewolf(duel).phase==='lastwords'){const st=replayWerewolf(duel);duel=actWerewolf(duel,[{type:'speak',actor:st.order[st.index],text:'先听听。'}]);}const king=whoV4(duel,'blackWolfKing');duel=checkedAct(duel,{type:'duel',actor:whoV4(duel,'knight'),target:king});expect(replayWerewolf(duel).phase).toBe('shot');duel=checkedAct(duel,{type:'shoot',actor:king,target:whoV4(duel,'seer')});expect(replayWerewolf(duel).phase).toBe('night');expect(replayWerewolf(duel).day).toBe(2);
});
