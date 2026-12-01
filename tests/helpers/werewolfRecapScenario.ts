import {scenario,dawn,toVote,exile,speakAll} from './werewolfScenario.ts';
import type {WolfVersion} from '../../src/domain/werewolf.ts';
/** First-night wolf casualty, first-day villager exile, and the last wolf gone on night two. */
export function recapGame(version:WolfVersion=3){let g=toVote(dawn(scenario(6,'villager',version),'p1'));g=speakAll(exile(g,'p3'));return toVote(dawn(g,'p2'));}
