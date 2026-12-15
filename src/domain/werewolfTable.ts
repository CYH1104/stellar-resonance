import type { WolfSeat } from './werewolf.ts';

type Ballot = readonly [actor: string, target: string | null];
type BallotOptions = { sheriff?: string | null; choiceName?: (target: string) => string };

export function seatLabel(seats: WolfSeat[], id: string) {
  const index = seats.findIndex(seat => seat.id === id);
  return index < 0 ? id : `${seats[index].name}（${index + 1}号）`;
}

export function tableSide<T>(seats: T[], side: number) {
  return seats.filter((_, index) => index % 2 === side);
}

export function tableSpeechOrder(seats: WolfSeat[], sheriff: string, direction: 'left' | 'right', alive: string[]) {
  // From a seated player's perspective, their left follows the clockwise perimeter.
  const ring = [...tableSide(seats, 0).reverse(), ...tableSide(seats, 1)].map(seat => seat.id);
  const start = ring.indexOf(sheriff);
  const step = direction === 'left' ? 1 : -1;
  const order: string[] = [];
  for (let i = 1; i <= ring.length; i++) {
    const player = ring[(start + step * i + ring.length) % ring.length];
    if (alive.includes(player)) order.push(player);
  }
  return order;
}

export function formatTableBallots(seats: WolfSeat[], ballots: ReadonlyArray<Ballot>, options: BallotOptions = {}) {
  const voters = new Map<string | null, string[]>();
  const counts = new Map<string, number>();
  const targetLabel = (target: string) => options.choiceName?.(target) ?? seatLabel(seats, target);
  for (const [actor, target] of ballots) {
    const group = voters.get(target) ?? [];
    group.push(seatLabel(seats, actor));
    voters.set(target, group);
    if (target !== null) counts.set(target, (counts.get(target) ?? 0) + (actor === options.sheriff ? 1.5 : 1));
  }
  const rows = [...voters].map(([target, names]) => `${names.join('、')} → ${target === null ? '弃票' : targetLabel(target)}`);
  const totals = [...counts].sort((a, b) => b[1] - a[1]).map(([target, n]) => `${targetLabel(target)}：${n}票`);
  return [...(rows.length ? rows : ['无可投票玩家']), '', '票数统计', ...(totals.length ? totals : ['无人得票'])].join('\n');
}
