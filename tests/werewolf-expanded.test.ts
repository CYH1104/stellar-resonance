import {describe,it,expect} from 'vitest';
import {createWerewolf,werewolfRoles,werewolfLineup,werewolfRulesFor,replayWerewolf,actWerewolf,validateWerewolf,wolfRequest,validateWolfRequest,wolfActionFromResult,wolfView,wolfSpectatorView,isWolf,type WerewolfGame,type WolfRole,type WolfAction} from '../src/domain/werewolf';
import {lobbyCapacity,lobbyReady,validateGameLobbies,type GameLobby} from '../src/domain/gameLobby';
import {backup,parseBackup,newSession,defaults} from '../src/domain/story';
import {createCloudSave,parseCloudSave} from '../src/domain/cloudBackup';
import {emptyTerminal} from '../src/domain/personalTerminal';
import {terminalAnchor} from '../src/domain/terminalLedger';
const persona={name:'我',appearance:'',personality:'',background:''};
export function expandedGame(n=12){
 const session=newSession('多人测试',persona,'开场');
 const game=createWerewolf(Array.from({length:n},(_,i)=>({id:i?'p'+i:'player',name:'座位'+i})),terminalAnchor(session),'星历578');
 // Keep fixed seats in rule scenarios; random seating is tested separately.
 const fixed=game;fixed.seats.sort((a,b)=>(a.id==='player'?-1:b.id==='player'?1:Number(a.id.slice(1))-Number(b.id.slice(1))));
 game.version=2;delete game.board;const roles=werewolfRoles(n,2);roles.splice(roles.indexOf('villager'),1);game.roles=['villager',...roles];return game;
}
const who=(g:WerewolfGame,r:WolfRole)=>g.seats[g.roles.indexOf(r)].id;
function night(g:WerewolfGame,target:string,guard:string|null=null,save=false,poison:string|null=null){
 const s=replayWerewolf(g),actions:WolfAction[]=[],wolves=s.alive.filter(id=>isWolf(g.roles[g.seats.findIndex(p=>p.id===id)]));
 actions.push({type:'council',opinions:wolves.filter(id=>id!=='player').map(id=>({id,target,reason:'公开信息推理'})),target});
 for(const role of ['seer','guard','witch'] as const){const actor=g.seats.find((p,i)=>g.roles[i]===role&&s.alive.includes(p.id))?.id;if(!actor)continue;
 if(role==='seer')actions.push({type:'inspect',actor,target:s.alive.find(id=>id!==actor)!});
 if(role==='guard')actions.push({type:'guard',actor,target:guard});
 if(role==='witch')actions.push({type:'medicine',actor,save,poison});}
 return actWerewolf(g,[...actions,{type:'dawn'}]);
}
function speeches(g:WerewolfGame){while(['speech','lastwords'].includes(replayWerewolf(g).phase)){const s=replayWerewolf(g);g=actWerewolf(g,[{type:'speak',actor:s.order[s.index],text:'我的判断'}]);}return g;}
function vote(g:WerewolfGame,target:string|null){g=speeches(g);const s=replayWerewolf(g);return actWerewolf(g,[...s.order.map(actor=>({type:'vote' as const,actor,target:actor===target?null:target})),{type:'tally'}]);}
function nextNight(g:WerewolfGame){return speeches(vote(g,null));}
describe('multiplayer werewolf',()=>{
 it.each([6,7,8,9,10,11,12,13,14,15,16])('creates and validates %i players with unique gods',n=>{
  const g=expandedGame(n);validateWerewolf(g);expect(g.version).toBe(2);expect(g.roles).toHaveLength(n);expect(g.roles.filter(isWolf)).toHaveLength(Math.floor(n/3));
  for(const role of ['seer','witch','guard','hunter','wolfKing'])expect(g.roles.filter(r=>r===role).length).toBeLessThanOrEqual(1);
  const wolf=g.seats.find((p,i)=>isWolf(g.roles[i]))!.id,r=wolfRequest(g,'werewolf-council',wolf);validateWolfRequest(r);expect(r.actorIds).toHaveLength(Math.floor(n/3));
  expect(werewolfLineup(n)).toContain('预言家');expect(werewolfRulesFor(2,n)).not.toContain('2狼2村民1预言家1女巫');
 });
 it('rejects fewer than six, duplicate seats, malformed counts and duplicate gods',()=>{
  expect(()=>werewolfRoles(5)).toThrow();expect(()=>werewolfRoles(Infinity)).toThrow();const g=expandedGame();g.roles[g.roles.indexOf('villager')]='guard';expect(()=>validateWerewolf(g)).toThrow();
  const h=expandedGame();h.seats[1].id='player';expect(()=>validateWerewolf(h)).toThrow();
 });
 it('preserves a historical over-cap lobby but cannot start it',()=>{
  const g={...expandedGame(16),seats:Array.from({length:36},(_,i)=>({id:i?'p'+i:'player',name:'座位'+i}))},members=g.seats.map(s=>s.id);const l:GameLobby={version:1,id:'room',kind:'werewolf',name:'狼人杀',style:'',at:g.at,anchor:g.anchor,initialMembers:['player'],requests:[{id:'request',helperId:'player',input:'一起玩',maxGuests:35,excludedIds:['player'],host:{accepted:true,reply:'邀请',friendEstimate:35,candidates:members.slice(1).map(id=>({id,basis:'memory',reason:'好友'})),selectedIds:members.slice(1)},guests:members.slice(1).map(id=>({id,accepted:true,reply:'参加'}))}]};
  validateGameLobbies([l]);expect(lobbyReady(l)).toBe(false);expect(lobbyCapacity('werewolf')).toBe(16);expect(lobbyCapacity('mahjong')).toBe(4);
 });
 it('guard blocks knife, cannot repeat, can reset with an empty guard',()=>{
  let g=expandedGame();const guard=who(g,'guard');g=nextNight(night(g,'player','player'));expect(replayWerewolf(g).alive).toContain('player');
  expect(()=>actWerewolf(g,[{type:'guard',actor:guard,target:'player'}])).toThrow();const r=wolfRequest(g,'werewolf-guard',guard);validateWolfRequest(r);expect(r.choices).not.toContain('player');
  g=nextNight(night(g,who(g,'wolf')));expect(()=>actWerewolf(g,[{type:'guard',actor:guard,target:'player'}])).not.toThrow();
 });
 it('guard cannot stop poison; guard plus antidote still kills the knife victim',()=>{
  let g=expandedGame();g=night(g,who(g,'wolf'),'player',false,'player');expect(replayWerewolf(g).alive).not.toContain('player');
  const h=night(expandedGame(),'player','player',true);expect(replayWerewolf(h).alive).not.toContain('player');
 });
 it('new witch cannot self-save, including first night; server rejects it too',()=>{
  const g=expandedGame(),witch=who(g,'witch');expect(()=>night(g,witch,null,true)).toThrow();const wolves=g.seats.filter((p,i)=>isWolf(g.roles[i])).map(p=>p.id);
  const h=actWerewolf(g,[{type:'council',opinions:wolves.map(id=>({id,target:witch,reason:'策略'})),target:witch}]);
  const r=wolfRequest(h,'werewolf-medicine',witch);expect(()=>wolfActionFromResult(r,{save:true,poison:null})).toThrow();
 });
 it('hunter and wolf king chain shots before victory, reject dead targets and repeat shots',()=>{
  let g=expandedGame();const hunter=who(g,'hunter'),king=who(g,'wolfKing');g=night(g,hunter);expect(replayWerewolf(g).phase).toBe('shot');
  let r=wolfRequest(g,'werewolf-shoot',hunter);validateWolfRequest(r);expect(()=>wolfActionFromResult(r,{target:hunter})).toThrow();
  g=actWerewolf(g,[wolfActionFromResult(r,{target:king})]);expect(replayWerewolf(g).shots).toEqual([king]);expect(replayWerewolf(g).winner).toBeUndefined();
  r=wolfRequest(g,'werewolf-shoot',king);validateWolfRequest(r);g=actWerewolf(g,[wolfActionFromResult(r,{target:'player'})]);expect(replayWerewolf(g).phase).toBe('lastwords');expect(replayWerewolf(g).order).toEqual([hunter,king,'player']);
  expect(()=>actWerewolf(g,[{type:'shoot',actor:hunter,target:null}])).toThrow();validateWerewolf(g);
 });
 it.each(['hunter','wolfKing'] as const)('poison suppresses %s shooting even when also knifed',role=>{
  let g=expandedGame();const actor=who(g,role);g=night(g,actor,null,false,actor);expect(replayWerewolf(g).phase).toBe('lastwords');expect(replayWerewolf(g).shots).toEqual([]);expect(()=>wolfRequest(g,'werewolf-shoot',actor)).toThrow();
 });
 it('public spectator and unrelated roles cannot see guard target, role map, potions, or private council',()=>{
  let g=expandedGame();g=actWerewolf(g,[{type:'guard',actor:who(g,'guard'),target:'player'}]);
  expect(wolfView(g,who(g,'guard')).guardLastTarget).toBe('player');expect(wolfView(g,'player').guardLastTarget).toBeUndefined();expect(wolfSpectatorView(g).guardLastTarget).toBeUndefined();
  const r=wolfRequest(g,'werewolf-inspect',who(g,'seer'));expect(()=>validateWolfRequest({...r,view:{...r.view,guardLastTarget:'player'}})).toThrow();expect(JSON.stringify(r)).not.toContain('"roles"');
 });
 it('large games use elimination of villagers or gods, six-person games require all good dead',()=>{
  let g=expandedGame(8);const villagers=g.seats.filter((p,i)=>g.roles[i]==='villager').map(p=>p.id);g=night(g,villagers[0],null,false,villagers[1]);g=speeches(vote(g,villagers[2]));expect(replayWerewolf(g).winner).toBe('wolf');
  let h=expandedGame(6);const villagers6=h.seats.filter((p,i)=>h.roles[i]==='villager').map(p=>p.id);h=speeches(vote(night(h,villagers6[0]),villagers6[1]));expect(replayWerewolf(h).winner).toBeUndefined();expect(replayWerewolf(h).phase).toBe('night');
 });
 it('round-trips a pending chain shot and guard history through local and cloud backups',()=>{
  const s=newSession('多人存档',persona,'开场');s.terminal=emptyTerminal();let g=expandedGame();g.anchor=terminalAnchor(s);g=night(g,who(g,'hunter'),'player');s.terminal.werewolfGames=[g];const snap={version:1 as const,sessions:[s],preferences:defaults()};
  for(const restored of [parseBackup(backup(snap)),parseCloudSave(createCloudSave(snap,snap.preferences)).snapshot]){const saved=restored.sessions[0].terminal!.werewolfGames![0];expect(saved).toEqual(g);expect(replayWerewolf(saved).shots).toEqual([who(g,'hunter')]);expect(replayWerewolf(saved).guardLastTarget).toBe('player');}
 });
});

it('last wolf king must finish shooting before the good-side victory is announced',()=>{
 let g=expandedGame();const ordinary=g.seats.filter((p,i)=>g.roles[i]==='wolf').map(p=>p.id),king=who(g,'wolfKing');
 g=night(g,ordinary[0],null,false,ordinary[1]);g=vote(g,ordinary[2]);g=speeches(g);g=night(g,king);expect(replayWerewolf(g).phase).toBe('shot');expect(replayWerewolf(g).winner).toBeUndefined();
 g=actWerewolf(g,[{type:'shoot',actor:king,target:'player'}]);expect(replayWerewolf(g).alive).not.toContain('player');expect(replayWerewolf(g).winner).toBe('good');expect(replayWerewolf(g).phase).toBe('lastwords');g=speeches(g);expect(replayWerewolf(g).phase).toBe('complete');validateWerewolf(g);
});
it('preserves historical rooms with over one hundred invitation requests',()=>{
 const g={...expandedGame(16),seats:Array.from({length:102},(_,i)=>({id:i?'p'+i:'player',name:'座位'+i}))},l:GameLobby={version:1,id:'large-room',kind:'werewolf',name:'大房间',style:'',at:g.at,anchor:g.anchor,initialMembers:['player'],requests:[]};
 const members=['player'];for(const seat of g.seats.slice(1)){l.requests.push({id:'invite-'+seat.id,helperId:'player',input:'一起玩',maxGuests:1,excludedIds:[...members],host:{accepted:true,reply:'邀请',friendEstimate:1,candidates:[{id:seat.id,basis:'memory',reason:'好友'}],selectedIds:[seat.id]},guests:[{id:seat.id,accepted:true,reply:'参加'}]});members.push(seat.id);}
 validateGameLobbies([l]);expect(lobbyReady(l)).toBe(false);
});
