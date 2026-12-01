import {wolfCanSelfSave,type WolfVersion,type WolfRole,type WolfSeat} from './werewolf.ts';
import type {ActorState,Persona} from './contracts';

export function wolfRoleDescription(role:WolfRole,version:WolfVersion=2,count=12):string{
 const descriptions:Record<WolfRole,string>={
  idiot:'你是好人神职。第一次被投票放逐时翻牌免死，之后仍可发言，但不能投票或被放逐；翻牌时失去警徽。狼刀、毒药和枪击仍能令你出局。',
  whiteWolfKing:'你是狼人阵营。夜里参与狼队行动；白天普通发言或竞选发言时可自爆并带走一人，立即结束白天，双方无遗言，被带走者不发动技能。投票、遗言阶段及非自爆出局不能发动。',
  blackWolfKing:'你是狼人阵营。夜里参与狼队行动；非中毒出局可开枪带走一名存活玩家，也可放弃。',
  villager:'你是好人阵营。夜里没有特殊行动，白天通过发言、观察票型和投票找出狼人。',
  wolf:'你是狼人阵营。夜里和狼队商量，选择一人出局；白天可以隐瞒身份、发言和投票。',
  seer:'你是好人阵营。每晚可查验一名存活的其他玩家，只得知对方属于好人还是狼人，无法得知具体身份。',
  witch:'你是好人阵营。整局有一瓶解药和一瓶毒药，每晚最多使用一瓶。'+(wolfCanSelfSave(version,count,1)?'只有第一夜可以自救。':'不能对自己使用解药。')+'解药用完后不再得知当晚刀口。',
  guard:'你是好人阵营。每晚可保护一人免受狼刀，可自守或空守，但不能连续两晚守同一人。防不住毒药；同一人同时被守护和解药救治仍会出局。',
  hunter:'你是好人阵营。非中毒出局时，可以开枪带走一名存活玩家，也可以放弃；被毒出局不能开枪。',
  wolfKing:'你是狼人阵营。夜里参与狼队行动；非中毒出局时，可以开枪带走一名存活玩家，也可以放弃。',
 };return descriptions[role];
}

/** Only the seated participants' identity labels travel with a game request. */
export function wolfAddressing(seats:WolfSeat[],persona:Persona,actors:ActorState[],player?:ActorState){
 return seats.map(p=>({id:p.id,identity:(p.id==='player'?player?.identity||persona.identity:actors.find(a=>a.id===p.id)?.identity)?.slice(0,1000)||''}));
}

/** Presentation only: keep saved actions and target IDs intact, including old games. */
export function wolfSpokenText(text:string,players:WolfSeat[]):string{
 const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const names=new Map(players.map((p,i)=>[p.id.toLowerCase(),p.name&&p.name.toLowerCase()!==p.id.toLowerCase()?p.name:`${i+1}号`]));
 // Single-letter identifiers can be ordinary words; only replace unmistakable internal IDs.
 const ids=players.map(p=>p.id).filter(id=>id==='player'||id.length>=3&&id!==names.get(id.toLowerCase())).sort((a,b)=>b.length-a.length);
 if(!ids.length)return text;
 const token=new RegExp(`(?<![\\w-])(?:${ids.map(escape).join('|')})(?![\\w-])`,'gi');
 return text.replace(token,(id,offset:number,full:string)=>{
  const name=names.get(id.toLowerCase())!;
  // Models sometimes emit both the ID and its name ("player 裴砚").
  return new RegExp(`^\\s*${escape(name)}`).test(full.slice(offset+id.length))?'':name;
 }).replace(/ {2,}/g,' ').trim();
}
