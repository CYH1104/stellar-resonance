import type {UndercoverRound,UndercoverView} from './undercover';

/** Count only a complete, public ballot; never expose running vote totals. */
export function undercoverVoteTotals(round:UndercoverRound,runoff=false){
 const ballots=runoff?round.revotes:round.ballots;
 if(!round.order.length||ballots.length!==round.order.length)return [];
 const counts=new Map<string,number>();
 for(const vote of ballots)counts.set(vote.target,(counts.get(vote.target)||0)+1);
 return [...counts].map(([target,count])=>({target,count})).sort((a,b)=>b.count-a.count||round.order.indexOf(a.target)-round.order.indexOf(b.target));
}

export function undercoverRoundSummary(round:UndercoverView['rounds'][number],name:(id:string)=>string){
 if(!round.eliminated)return '';
 // Determine the outcome of this round, even while viewing a later finished round.
 const ended=round.role==='undercover'||round.order.length===4;
 return name(round.eliminated)+'淘汰，游戏'+(ended?'结束':'继续')+'。';
}
