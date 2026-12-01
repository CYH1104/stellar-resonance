import {describe,it,expect} from 'vitest';
import {actWerewolf,createWerewolf,replayWerewolf,validateWerewolf,werewolfRoles,wolfSetup,werewolfOpening,wolfRoleNames,wolfCanSelfSave,wolfRole,wolfView,wolfSpectatorView,wolfRequest,validateWolfRequest,wolfActionFromResult,wolfRecapContext,type WolfRole,type WolfRequest} from '../src/domain/werewolf';
import {backup,parseBackup,newSession,defaults} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {scenario,seat,nightActions,dawn,speakAll,nominations,ballot,exile,toVote,elected} from './helpers/werewolfScenario';

const table:[number,number,number,number,string,boolean,WolfRole[]][]=[
 [6,2,2,2,'side',false,['seer','hunter']],
 [7,2,2,3,'side',false,['seer','witch']],
 [8,3,2,3,'city',true,['seer','witch']],
 [9,3,3,3,'side',true,['seer','witch','hunter']],
 [10,3,3,4,'side',false,['seer','witch','hunter']],
 [11,3,4,4,'side',true,['seer','witch','hunter','guard']],
 [12,4,4,4,'side',true,['seer','witch','hunter','idiot']],
 [13,4,4,5,'side',true,['seer','witch','hunter','idiot']],
 [14,4,5,5,'side',false,['seer','witch','hunter','idiot','guard']],
 [15,5,5,5,'side',true,['seer','witch','hunter','idiot','guard']],
 [16,5,5,6,'side',true,['seer','witch','hunter','idiot','guard']],
];
describe('reference-table configuration and host briefing',()=>{
 it.each(table)('%i players uses the confirmed deck and announces the actual win condition',(n,w,g,v,victory,selfSave,gods)=>{
  const c=wolfSetup(n),room=scenario(n),created=n<12?createWerewolf(room.seats,room.anchor,room.storyDate):room,opening=werewolfOpening(n);
  expect(created.version).toBe(3);validateWerewolf(created);expect(c.wolves).toBe(w);expect(c.gods).toEqual(gods);expect(c.gods).toHaveLength(g);expect(c.villagers).toBe(v);expect(c.victory).toBe(victory);expect(c.sheriff).toBe(n>=9);
  expect(opening).toContain(`${w}狼、${g}神、${v}民`);for(const god of gods)expect(opening).toContain(wolfRoleNames[god]);
  expect(opening).toContain('好人胜利：淘汰全部狼人');expect(opening).toContain(victory==='side'?'狼人胜利：屠边':'狼人胜利：屠城');expect(opening).toContain(n>=9?'本局有警长':'本局无警长');
  expect(replayWerewolf(created).log[0]).toEqual({speaker:'host',text:opening});expect(wolfSpectatorView(created).publicLog[0].text).toBe(opening);
  if(gods.includes('witch')){expect(wolfCanSelfSave(3,n,1)).toBe(selfSave);expect(wolfCanSelfSave(3,n,2)).toBe(false);}
 });
 it('assigns only the selected special wolf for the four boards',()=>{
  for(const [n,r] of [[11,'whiteWolfKing'],[13,'whiteWolfKing'],[14,'blackWolfKing'],[15,'wolfKing'],[16,'wolfKing']] as const){expect(werewolfRoles(n).filter(x=>['whiteWolfKing','blackWolfKing','wolfKing'].includes(x))).toEqual([r]);}
  expect(werewolfRoles(12)).not.toContain('wolfKing');expect(()=>werewolfRoles(17)).toThrow();
 });
 it.each(table.filter(row=>row[0]>6))('%i player witch self-save is enforced by the action and model boundary',(n,_w,_g,_v,_win,allowed)=>{
  const g=scenario(n),witch=seat(g,'witch'),before=actWerewolf(g,nightActions(g,witch).filter(a=>a.type!=='medicine'));
  const r=wolfRequest(before,'werewolf-medicine',witch);validateWolfRequest(r);
  const act=()=>actWerewolf(before,[{type:'medicine',actor:witch,save:true,poison:null}]);
  const result=()=>wolfActionFromResult(r,{save:true,poison:null});
  if(allowed){expect(act).not.toThrow();expect(result).not.toThrow();}else{expect(act).toThrow();expect(result).toThrow();}
  let second=speakAll(exile(dawn(g,seat(g,'wolf')),null));
  second=actWerewolf(second,nightActions(second,witch).filter(a=>a.type!=='medicine'));
  expect(()=>actWerewolf(second,[{type:'medicine',actor:witch,save:true,poison:null}])).toThrow();expect(()=>wolfActionFromResult(wolfRequest(second,'werewolf-medicine',witch),{save:true,poison:null})).toThrow();
 });
 it.each([6,8,16])('%i player victory follows the advertised side/city condition',n=>{
  let g=scenario(n);const villagers=g.seats.filter(p=>wolfRole(g,p.id)==='villager').map(p=>p.id);
  for(const target of villagers){g=toVote(dawn(g,target));if(replayWerewolf(g).phase==='vote')g=speakAll(exile(g,null));}
  expect(replayWerewolf(g).winner).toBe(n===8?undefined:'wolf');
  if(n===8){g=dawn(g,seat(g,'seer'));expect(replayWerewolf(g).winner).toBe('wolf');expect(replayWerewolf(g).phase).toBe('complete');}
 });
});
describe('sheriff election and badge',()=>{
 it('keeps nominations and individual ballots private until each tally',()=>{
  let g=speakAll(dawn(scenario(), 'p1'));expect(replayWerewolf(g).phase).toBe('nominate');
  const r=wolfRequest(g,'werewolf-office','p2');validateWolfRequest(r);g=actWerewolf(g,[wolfActionFromResult(r,{join:true})]);
  expect(wolfView(g,'p3').office?.candidates).toEqual([]);expect(JSON.stringify(wolfView(g,'p3'))).not.toContain('nominations');expect(wolfView(g,'p2').office?.pending).toBe(false);
  expect(()=>actWerewolf(g,[{type:'election-tally'}])).toThrow();expect(()=>wolfRequest(g,'werewolf-office','p2')).toThrow();
  for(const actor of replayWerewolf(g).order.filter(id=>id!=='p2'))g=actWerewolf(g,[{type:'nominate',actor,join:actor==='p3'}]);
  g=actWerewolf(g,[{type:'election-tally'}]);expect(replayWerewolf(g).phase).toBe('campaign');g=speakAll(g);expect(replayWerewolf(g).phase).toBe('election');
  const before=wolfView(g,'p4').publicLog;g=actWerewolf(g,[{type:'elect',actor:'player',target:'p2'}]);expect(wolfView(g,'p4').publicLog).toEqual(before);expect(JSON.stringify(wolfView(g,'p4'))).not.toContain('votes');expect(wolfSpectatorView(g).office?.pending).toBe(false);
  expect(()=>wolfRequest(g,'werewolf-office','p2')).toThrow();expect(()=>actWerewolf(g,[{type:'elect',actor:'p2',target:'p2'}])).toThrow();
  expect(()=>actWerewolf(g,[{type:'elect',actor:'p4',target:'p5'}])).toThrow();
 });
 it('resolves zero, one, all abstaining and all nominated candidates without deadlock',()=>{
  const initial=speakAll(dawn(scenario(),'p1'));
  expect(replayWerewolf(nominations(initial)).phase).toBe('speech');
  const one=replayWerewolf(nominations(initial,['p2']));expect(one.sheriff).toBe('p2');expect(one.phase).toBe('direction');
  const none=ballot(speakAll(nominations(initial,['p2','p3'])),{},true);expect(replayWerewolf(none).sheriff).toBeNull();expect(replayWerewolf(none).phase).toBe('speech');
  const all=speakAll(nominations(initial,replayWerewolf(initial).alive));expect(replayWerewolf(all).order).toEqual([]);expect(replayWerewolf(ballot(all,{},true)).phase).toBe('speech');
 });
 it('runs one tie campaign and revote, then ends without a sheriff on a repeated tie',()=>{
  const start=speakAll(nominations(speakAll(dawn(scenario(),'p1')),['p2','p3']));
  let g=ballot(start,{player:'p2',p4:'p3'},true);expect(replayWerewolf(g).phase).toBe('campaign');expect(replayWerewolf(g).electionRound).toBe(1);
  g=speakAll(g);const win=ballot(g,{player:'p3'},true);expect(replayWerewolf(win).sheriff).toBe('p3');
  g=ballot(g,{player:'p2',p4:'p3'},true);expect(replayWerewolf(g).sheriff).toBeNull();expect(replayWerewolf(g).phase).toBe('speech');
 });
 it.each(['left','right'] as const)('starts from the %s adjacent living seat and ends with sheriff',direction=>{
  const g=elected(),s=replayWerewolf(actWerewolf(g,[{type:'direction',actor:'player',direction}]));
  expect(s.order).toEqual(direction==='left'?['p2','p3','p4','p5','p6','p7','p8','player']:['p8','p7','p6','p5','p4','p3','p2','player']);
  expect(()=>actWerewolf(g,[{type:'direction',actor:'p2',direction}])).toThrow();
 });
 it('counts the sheriff exile ballot as 1.5 rather than an ordinary vote',()=>{
  let g=toVote(elected());g=ballot(g,{player:'p2',p4:'p3'});expect(replayWerewolf(g).alive).not.toContain('p2');expect(replayWerewolf(g).alive).toContain('p3');expect(replayWerewolf(g).pk).toEqual([]);
 });
 it('transfers or destroys a dead sheriff badge and resumes the pending last words',()=>{
  const dead=exile(elected(),'player');expect(replayWerewolf(dead).phase).toBe('badge');expect(wolfView(dead,'player').office?.pending).toBe(true);
  for(const target of ['p4',null]){let g=actWerewolf(dead,[{type:'badge',actor:'player',target}]);expect(replayWerewolf(g).sheriff).toBe(target);expect(replayWerewolf(g).phase).toBe('lastwords');g=speakAll(g);expect(replayWerewolf(g).phase).toBe('night');g=toVote(dawn(g,'p5'));expect(replayWerewolf(g).phase).toBe('vote');}
  expect(()=>actWerewolf(dead,[{type:'badge',actor:'player',target:'p1'}])).toThrow();expect(()=>actWerewolf(dead,[{type:'badge',actor:'p4',target:'p5'}])).toThrow();
 });
 it('finishes a chain of guns before badge transfer, excluding dead transfer targets',()=>{
  let g=elected(15,'hunter');const king=seat(g,'wolfKing');g=exile(g,'player');expect(replayWerewolf(g).phase).toBe('shot');
  g=actWerewolf(g,[{type:'shoot',actor:'player',target:king}]);expect(replayWerewolf(g).shots).toEqual([king]);
  const victim=replayWerewolf(g).alive.find(id=>wolfRole(g,id)==='villager')!;g=actWerewolf(g,[{type:'shoot',actor:king,target:victim}]);expect(replayWerewolf(g).phase).toBe('badge');
  expect(()=>actWerewolf(g,[{type:'badge',actor:'player',target:victim}])).toThrow();const next=replayWerewolf(g).alive.find(id=>wolfRole(g,id)==='villager')!;
  g=actWerewolf(g,[{type:'badge',actor:'player',target:next}]);expect(wolfView(g,next).office?.sheriff).toBe(next);expect(replayWerewolf(speakAll(g)).phase).toBe('night');
 });
});
describe('special roles in the selected boards',()=>{
 it('reveals an exiled idiot, removes vote and badge, but keeps speaking and god-side survival',()=>{
  let g=exile(elected(12,'idiot'),'player');expect(replayWerewolf(g).revealedIdiot).toBe('player');expect(replayWerewolf(g).alive).toContain('player');expect(replayWerewolf(g).sheriff).toBeNull();expect(replayWerewolf(g).phase).toBe('night');
  const otherGods=g.seats.filter(p=>['seer','witch','hunter'].includes(wolfRole(g,p.id))).map(p=>p.id);
  for(const id of otherGods){g=toVote(dawn(g,id));expect(replayWerewolf(g).winner).toBeUndefined();expect(replayWerewolf(g).order).not.toContain('player');expect(wolfView(g,'p2').voteTargets).not.toContain('player');expect(()=>actWerewolf(g,[{type:'vote',actor:'player',target:'p2'}])).toThrow();g=speakAll(exile(g,null));}
  g=toVote(dawn(g,'player'));expect(replayWerewolf(g).winner).toBe('wolf');
 });
 it('white wolf explosion ends day, suppresses hunter gun/last words and still handles sheriff transfer',()=>{
  let g=elected(11,'whiteWolfKing');g=actWerewolf(g,[{type:'direction',actor:'player',direction:'left'}]);const hunter=seat(g,'hunter');
  g=actWerewolf(g,[{type:'explode',actor:'player',target:hunter}]);expect(replayWerewolf(g).alive).not.toContain(hunter);expect(replayWerewolf(g).shots).toEqual([]);expect(replayWerewolf(g).deathWords).toEqual([]);expect(replayWerewolf(g).phase).toBe('badge');
  g=actWerewolf(g,[{type:'badge',actor:'player',target:null}]);expect(replayWerewolf(g).phase).toBe('night');expect(replayWerewolf(g).day).toBe(2);
 });
 it('allows an NPC white wolf explosion during its campaign and cancels that election',()=>{
  const initial=speakAll(dawn(scenario(11),'p1')),white=seat(initial,'whiteWolfKing'),hunter=seat(initial,'hunter');
  let g=nominations(initial,[white,'p4']);const r=wolfRequest(g,'werewolf-speak',white);validateWolfRequest(r);
  g=actWerewolf(g,[wolfActionFromResult(r,{explode:hunter})]);expect(replayWerewolf(g).phase).toBe('night');expect(replayWerewolf(g).electionDone).toBe(true);expect(replayWerewolf(g).sheriff).toBeNull();
  expect(()=>wolfActionFromResult(r,{explode:white})).toThrow();expect(()=>wolfActionFromResult(r,{explode:hunter,text:'extra'})).toThrow();
 });
 it('forbids explosions during night/vote/last words and a normal white-wolf death has no gun',()=>{
  let g=scenario(11,'whiteWolfKing');const hunter=seat(g,'hunter');expect(()=>actWerewolf(g,[{type:'explode',actor:'player',target:hunter}])).toThrow();
  g=toVote(dawn(g,'p1'));expect(()=>actWerewolf(g,[{type:'explode',actor:'player',target:hunter}])).toThrow();
  g=exile(g,'player');expect(replayWerewolf(g).phase).toBe('lastwords');expect(replayWerewolf(g).shots).toEqual([]);expect(()=>actWerewolf(g,[{type:'explode',actor:'player',target:hunter}])).toThrow();
 });
 it('black wolf king shoots on ordinary death but cannot shoot when poisoned',()=>{
  let g=scenario(14),black=seat(g,'blackWolfKing');g=dawn(g,black);expect(replayWerewolf(g).phase).toBe('shot');expect(wolfActionFromResult(wolfRequest(g,'werewolf-shoot',black),{target:'player'})).toEqual({type:'shoot',actor:black,target:'player'});
  const poisoned=dawn(scenario(14),'p1',{poison:black});expect(replayWerewolf(poisoned).shots).toEqual([]);expect(()=>wolfRequest(poisoned,'werewolf-shoot',black)).toThrow();
 });
});
describe('closed office wire and save compatibility',()=>{
 it('validates all office phases and rejects hidden fields, invalid targets and wrong actors',()=>{
  const begin=speakAll(dawn(scenario(),'p1')),candidate=nominations(begin,['p2','p3']),vote=speakAll(candidate),chosen=ballot(vote,{player:'p2'},true),dead=exile(chosen,'p2');
  const rs:[WolfRequest,unknown][]=[
   [wolfRequest(begin,'werewolf-office','p2'),{join:true}],
   [wolfRequest(vote,'werewolf-office','p4'),{target:'p2'}],
   [wolfRequest(chosen,'werewolf-office','p2'),{direction:'right'}],
   [wolfRequest(dead,'werewolf-office','p2'),{target:'p4'}],
  ];
  for(const [r,value] of rs){validateWolfRequest(r);expect(()=>wolfActionFromResult(r,value)).not.toThrow();
   for(const mutate of [(b:any)=>b.view.office.nominations={p3:true},(b:any)=>b.view.roles=['wolf'],(b:any)=>b.view.office.pending=false,(b:any)=>b.actorIds=['p8'],(b:any)=>b.view.gameVersion=4]){
    const bad=structuredClone(r);mutate(bad);expect(()=>validateWolfRequest(bad)).toThrow();
   }
   expect(()=>wolfActionFromResult(r,{...value as object,rawRoles:[]})).toThrow();
  }
  expect(()=>wolfActionFromResult(rs[1][0],{target:'p8'})).toThrow();expect(()=>wolfActionFromResult(rs[2][0],{direction:'up'})).toThrow();expect(()=>wolfActionFromResult(rs[3][0],{target:'p1'})).toThrow();
 });
 it('round-trips mixed legacy and v3 games through local and cloud backups, then continues pending badges',()=>{
  const s=newSession('保存兼容测试',{name:'老师',appearance:'',personality:'',background:''},'开场');s.terminal=emptyTerminal();
  const badge=exile(elected(),'player'),idiot=exile(elected(12,'idiot'),'player'),campaign=nominations(speakAll(dawn(scenario(11),'p1')),['p3','p4']);
  const games=[scenario(6,'villager',1),scenario(8,'villager',2),badge,idiot,campaign].map((g,i)=>({...g,id:'saved-'+i}));
  s.terminal.werewolfGames=games;const snap={version:1 as const,sessions:[s],preferences:defaults()};
  const before=JSON.stringify(snap);for(const loaded of [parseBackup(backup(snap)),parseCloudSave(createCloudSave(snap,snap.preferences)).snapshot]){
   const saved=loaded.sessions[0].terminal!.werewolfGames!;expect(saved).toEqual(games);saved.forEach(validateWerewolf);expect(replayWerewolf(actWerewolf(saved[2],[{type:'badge',actor:'player',target:'p4'}])).sheriff).toBe('p4');expect(replayWerewolf(saved[3]).revealedIdiot).toBe('player');expect(replayWerewolf(saved[4]).phase).toBe('campaign');
  }expect(JSON.stringify(snap)).toBe(before);
  const unknown=structuredClone(snap);(unknown.sessions[0].terminal!.werewolfGames![0] as any).version=4;expect(()=>parseBackup(JSON.stringify(unknown))).toThrow();
  const extra=structuredClone(snap);(extra.sessions[0].terminal!.werewolfGames![2] as any).secretExtra={};expect(()=>parseBackup(JSON.stringify(extra))).toThrow();expect(JSON.stringify(snap)).toBe(before);
 });
});

describe('resolved endgame without redundant ballots',()=>{
 it.each(['villager','seer','witch'] as const)('ends 2 wolves against a lone %s after death effects, with an explicit host result',remaining=>{
  let g=scenario(8),spare=seat(g,remaining);g=toVote(dawn(g,'p1'));g=speakAll(exile(g,null));
  for(const target of g.seats.filter(p=>!['wolf'].includes(wolfRole(g,p.id))&&p.id!==spare).map(p=>p.id)){
   g=toVote(dawn(g,target));if(replayWerewolf(g).phase==='vote')g=speakAll(exile(g,null));
  }
  const s=replayWerewolf(g);expect(s.alive).toHaveLength(3);expect(s.alive).toContain(spare);expect(s.winner).toBe('wolf');expect(s.phase).toBe('complete');expect(s.log.at(-1)?.text).toContain('狼人阵营获胜');expect(()=>actWerewolf(g,[{type:'vote',actor:spare,target:'p2'}])).toThrow();
 });
 it('does not use a blanket parity shortcut: 1 wolf vs witch can still resolve poison',()=>{
  let g=scenario(8),witch=seat(g,'witch');
  for(const target of ['p1','p2',...g.seats.filter(p=>!['wolf','witch'].includes(wolfRole(g,p.id))).map(p=>p.id)]){
   g=toVote(dawn(g,target));if(replayWerewolf(g).phase==='vote')g=speakAll(exile(g,null));
  }
  expect(replayWerewolf(g).alive).toHaveLength(2);expect(replayWerewolf(g).winner).toBeUndefined();
  g=dawn(g,witch,{poison:'p3'});expect(replayWerewolf(g).alive).toEqual([]);expect(replayWerewolf(g).winner).toBe('good');
 });
 it('preserves strict city endings for already-saved v2 rooms',()=>{
  let g=scenario(6,'villager',2),spare=seat(g,'seer');
  for(const target of g.seats.filter(p=>!['wolf'].includes(wolfRole(g,p.id))&&p.id!==spare).map(p=>p.id)){
   g=toVote(dawn(g,target));if(replayWerewolf(g).phase==='vote')g=speakAll(exile(g,null));
  }
  expect(replayWerewolf(g).alive).toHaveLength(3);expect(replayWerewolf(g).winner).toBeUndefined();validateWerewolf(g);
 });
});

describe('public final identities without a save migration',()=>{
 it.each([1,2,3] as const)('reveals all v%i seats to participants and spectators only after completion',version=>{
  let g=scenario(8,'villager',version);if(version===1)g=scenario(6,'villager',1);
  const wolves=g.seats.filter(p=>wolfRole(g,p.id)==='wolf').map(p=>p.id);
  for(const target of wolves){g=toVote(dawn(g,target));if(replayWerewolf(g).phase==='vote')g=speakAll(exile(g,null));}
  g=toVote(g);expect(replayWerewolf(g).phase).toBe('complete');const before=JSON.stringify(g),expected=g.seats.map((p,i)=>({id:p.id,role:g.roles[i]}));
  for(const v of [wolfView(g,'player'),wolfView(g,'p1'),wolfSpectatorView(g)]){
   expect(v.revealedRoles).toEqual(expected);expect(v.publicLog.at(-1)?.speaker).toBe('host');for(const p of g.seats)expect(v.publicLog.at(-1)?.text).toContain(p.name+'是'+wolfRoleNames[wolfRole(g,p.id)]);
   expect(v.publicLog.some(l=>l.text.includes('身份继续保密'))).toBe(false);expect(v.publicLog.some(l=>l.text.includes('本局结束'))).toBe(true);
  }
  validateWerewolf(g);expect(JSON.stringify(g)).toBe(before);
 });
 it('does not reveal identities while the last legacy dying words are pending',()=>{
  const g=scenario(6,'villager',1),pending=dawn(g,'p1',{poison:'p2'});expect(replayWerewolf(pending).winner).toBe('good');expect(replayWerewolf(pending).phase).toBe('lastwords');
  expect(wolfView(pending,'player').revealedRoles).toBeUndefined();expect(wolfSpectatorView(pending).revealedRoles).toBeUndefined();expect(wolfView(pending,'player').publicLog.some(l=>l.text.includes('本局身份公布'))).toBe(false);
  const r=wolfRequest(scenario(9),'werewolf-inspect',seat(scenario(9),'seer'));(r.view as any).revealedRoles=[{id:'player',role:'villager'}];expect(()=>validateWolfRequest(r)).toThrow();
 });
});

it.each(Array.from({length:11},(_,i)=>i+6))('plays four complete %i-seat v3 games with valid requests and no hangs',n=>{
 let seed=77261;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};const pick=<T,>(xs:T[]):T=>xs[Math.floor(random()*xs.length)];
 for(let run=0;run<4;run++){
  let g=scenario(n,pick(werewolfRoles(n))),steps=0;
  while(replayWerewolf(g).phase!=='complete'&&steps++<500){
   const s=replayWerewolf(g),before=JSON.stringify(g);let a:any;
   if(s.phase==='night'){
    const witch=s.alive.find(id=>wolfRole(g,id)==='witch'),target=pick(s.alive),guard=pick([null,...s.alive.filter(id=>id!==s.guardLastTarget)]);
    const save=!!witch&&s.antidote&&(target!==witch||wolfCanSelfSave(3,n,s.day))&&random()<.15,poison=witch&&!save&&s.poison&&random()<.25?pick(s.alive):null;
    for(const action of nightActions(g,target,{guard,save,poison})){
     const type=action.type,actor='actor' in action?action.actor:type==='council'?action.opinions[0].id:'player';
     if(actor!=='player'){
      const task=type==='council'?'werewolf-council':type==='inspect'?'werewolf-inspect':type==='guard'?'werewolf-guard':'werewolf-medicine',r=wolfRequest(g,task,actor);validateWolfRequest(r);
      const {type:_,actor:_actor,...result}=action as any;expect(wolfActionFromResult(r,result)).toEqual(action);
     }g=actWerewolf(g,[action]);
    }g=actWerewolf(g,[{type:'dawn'}]);continue;
   }
   if(s.phase==='nominate'){const actor=s.order.find(id=>!Object.hasOwn(s.nominations,id));a=actor?{type:'nominate',actor,join:random()<.35}:{type:'election-tally'};}
   else if(s.phase==='election'){const actor=s.order.find(id=>!Object.hasOwn(s.votes,id));a=actor?{type:'elect',actor,target:pick([null,...s.candidates])}:{type:'election-tally'};}
   else if(s.phase==='direction')a={type:'direction',actor:s.sheriff,direction:pick(['left','right'])};
   else if(s.phase==='badge')a={type:'badge',actor:s.sheriff,target:pick([null,...s.alive.filter(id=>id!==s.revealedIdiot)])};
   else if(s.phase==='shot')a={type:'shoot',actor:s.shots[0],target:pick([null,...s.alive])};
   else if(s.phase==='vote'){const actor=s.order.find(id=>!Object.hasOwn(s.votes,id));a=actor?{type:'vote',actor,target:pick([null,...wolfView(g,actor).voteTargets])}:{type:'tally'};}
   else {const actor=s.order[s.index];a=wolfRole(g,actor)==='whiteWolfKing'&&s.phase!=='lastwords'&&random()<.25?{type:'explode',actor,target:pick(s.alive.filter(id=>id!==actor))}:{type:'speak',actor,text:'老师，我再听一轮。'};}
   if(a.actor&&a.actor!=='player'){
    const task=['nominate','elect','badge','direction'].includes(a.type)?'werewolf-office':a.type==='shoot'?'werewolf-shoot':a.type==='vote'?'werewolf-vote':'werewolf-speak',r=wolfRequest(g,task,a.actor);validateWolfRequest(r);
    const {type,actor,...result}=a;expect(wolfActionFromResult(r,type==='explode'?{explode:a.target}:result)).toEqual(a);
   }
   const next=actWerewolf(g,[a]);expect(JSON.stringify(g)).toBe(before);g=next;
  }
  expect(steps).toBeLessThan(500);validateWerewolf(g);expect(wolfSpectatorView(g).revealedRoles).toHaveLength(n);
  for(const p of g.seats.filter(p=>p.id!=='player')){const r=wolfRequest(g,'werewolf-recap',p.id);expect(()=>validateWolfRequest(r)).not.toThrow();const c=wolfRecapContext(g,p.id);expect(c.elimination===null).toBe(replayWerewolf(g).alive.includes(p.id));if(wolfRole(g,p.id)!=='seer')expect(c.personalLog.some(l=>l.includes('我查验'))).toBe(false);if(wolfRole(g,p.id)!=='witch')expect(c.personalLog.some(l=>l.includes('我用解药')||l.includes('我用毒药'))).toBe(false);}
 }
});

it('shares the final v3 roster with participants in story recall, while keeping running games and outsiders private',async()=>{
 const {terminalGameFacts}=await import('../src/domain/terminalStoryContext'),{terminalAnchor}=await import('../src/domain/terminalLedger');
 const s=newSession('身份回顾',{name:'老师',appearance:'',personality:'',background:''},'开场');s.terminal=emptyTerminal();let g={...scenario(6),anchor:terminalAnchor(s)};s.terminal.werewolfGames=[g];
 expect(terminalGameFacts(s,0,['player','p1'])[0].text).not.toContain('本局身份公布');expect(terminalGameFacts(s,0,['outsider'])).toEqual([]);
 g=toVote(dawn(g,'p1'));g=speakAll(exile(g,null));g=toVote(dawn(g,'p2'));s.terminal.werewolfGames=[g];const before=JSON.stringify(s);
 expect(replayWerewolf(g).phase).toBe('complete');const facts=terminalGameFacts(s,0,['player','p1']);expect(facts).toHaveLength(1);for(const p of g.seats)expect(facts[0].text).toContain(p.name+'是'+wolfRoleNames[wolfRole(g,p.id)]);
 expect(terminalGameFacts(s,0,['player','outsider'])).toEqual([]);expect(JSON.stringify(s)).toBe(before);
});