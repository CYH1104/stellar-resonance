import {expect,it} from 'vitest';
import {wolfRoleDescription,wolfSpokenText,wolfAddressing} from '../src/domain/werewolfPresentation';
it('explains every ability and preserves legacy witch self-rescue rules',()=>{
 for(const role of ['wolf','wolfKing','villager','seer','witch','guard','hunter'] as const)expect(wolfRoleDescription(role)).toBeTruthy();
 expect(wolfRoleDescription('witch',1)).toContain('只有第一夜可以自救');expect(wolfRoleDescription('witch',2)).toContain('不能对自己');expect(wolfRoleDescription('hunter')).toContain('被毒出局不能开枪');expect(wolfRoleDescription('villager')).toContain('夜里没有特殊行动');
});
it('removes raw IDs in prose, leaves ordinary words intact and avoids duplicated display names',()=>{
 const players=[{id:'player',name:'裴砚'},{id:'npc-1',name:'秦凛'},{id:'a',name:'同伴'}];
 expect(wolfSpokenText('昨夜查验 player 裴砚，player 是好人。npc-1 呢？',players)).toBe('昨夜查验 裴砚，裴砚 是好人。秦凛 呢？');
 expect(wolfSpokenText('multiplayer player_one a plan',players)).toBe('multiplayer player_one a plan');
 expect(wolfSpokenText('PLAYER',players)).toBe('裴砚');expect(wolfSpokenText('player',[{id:'player',name:'player'}])).toBe('1号');
});
it('projects only seated identity labels, with current player identity taking precedence',()=>{
 const actors=[{id:'a',name:'甲',present:true,identity:'学生',innerThought:'SECRET'},{id:'b',name:'乙',present:true,identity:'不在场的秘密'}];
 expect(wolfAddressing([{id:'player',name:'裴砚'},{id:'a',name:'甲'}],{name:'裴砚',identity:'曾任学生',appearance:'SECRET',personality:'SECRET',background:'SECRET'},actors,{id:'player',name:'裴砚',present:true,identity:'学院教官'})).toEqual([{id:'player',identity:'学院教官'},{id:'a',identity:'学生'}]);
});
