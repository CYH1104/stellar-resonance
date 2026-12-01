import {wolfCanSelfSave,type WolfVersion,type WolfRole,type WolfSeat} from './werewolf.ts';
import type {ActorState,Persona} from './contracts';

export function wolfRoleDescription(role:WolfRole,version:WolfVersion=2,count=12):string{
 const descriptions:Record<WolfRole,string>={
  wolfBeauty:'狼人阵营，每晚参与狼刀并魅惑一名其他玩家，不能连续两晚魅惑同一人。自己出局会连带当前魅惑目标；被骑士决斗击杀不触发魅惑。',
  hiddenWolf:'狼人阵营。知道其他狼人，但其他狼人不知道你。不能参与夜间狼刀，被预言家查验为好人。可刀狼人全灭且第三方清除后好人获胜。',
  knight:'白天放逐投票前可翻牌决斗一名其他玩家，整局一次。目标是狼人则狼人出局并进入黑夜；目标是好人则自己出局，继续白天。',
  dreamer:'每晚选一名梦游者，免疫当晚狼刀、毒药等伤害。连续两晚摄梦同一人会令其死亡；自己当晚出局也会连带梦游者。情侣殉情不受保护。',
  gravedigger:'每晚得知上一个白天被实际投票放逐者是好人还是狼人。无人放逐或白痴翻牌免死时没有查验结果。',
  magician:'每晚先交换两名玩家的号码牌，也可空过。所有针对这两人的夜间技能互换实际目标，白天恢复。只有你知道交换了谁。',
  cupid:'首夜连结任意两人为情侣，一人出局另一人立刻殉情。若为人狼恋，情侣与你组成第三方，淘汰所有其他人获胜；人人恋或狼狼恋仍按原阵营结算。',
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
 };return descriptions[role]+(version===4&&role==='seer'?'本局若有隐狼，查验隐狼显示为好人。':version===4&&['hunter','blackWolfKing'].includes(role)?'情侣殉情、魅惑或摄梦连带出局不能开枪。':'');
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
