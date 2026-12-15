<script setup lang="ts">
import markLicense from '../assets/wolf-marks/LICENSE.txt?url';
import {tableSide} from '../domain/werewolfTable';
import type {WolfRole} from '../domain/werewolf';
import GameRoomLobby from './GameRoomLobby.vue';
import {visibleGameLobbies} from '../domain/gameLobby';
import {computed,reactive,ref,watch,nextTick} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {useWerewolf} from '../app/useWerewolf';
import {wolfWinnerName,wolfRoleNames,werewolfRulesFor,werewolfRoles,isWolf,wolfCanSelfSave} from '../domain/werewolf';
import {wolfRoleDescription,wolfSpokenText} from '../domain/werewolfPresentation';
import TerminalActorAvatar from './TerminalActorAvatar.vue';
const props=withDefaults(defineProps<{w:ViewModel;active?:boolean}>(),{active:true});
const u=reactive(useWerewolf(props.w));
const waiting=ref(false),waitingId=ref('');
const waitingRooms=computed(()=>props.w.active?visibleGameLobbies(props.w.active).filter(l=>l.kind==='werewolf'&&!l.targetId):[]);
function readyGame(id:string){waiting.value=false;u.open(id);}
function back(){if(waiting.value){waiting.value=false;return true;}return u.back();}
const showRecapDraft=ref(false);
const feed=ref<HTMLElement>(),showRole=ref(false),showRules=ref(false),info=ref<HTMLDialogElement>();
function closeInfo(){showRole.value=false;showRules.value=false;}
watch([showRole,showRules],async()=>{await nextTick();if(props.active&&(showRole.value||showRules.value)){if(!info.value?.open)info.value?.showModal();}else info.value?.close();});
watch(()=>props.active,v=>{if(!v)closeInfo();});
const spoken=(text:string)=>wolfSpokenText(text,u.view?.players||[]);
watch(()=>props.active,v=>u.setActive(v),{immediate:true});
watch(()=>u.gameId,()=>{closeInfo();showRecapDraft.value=false;});
watch(showRecapDraft,async open=>{if(open){await nextTick();if(feed.value)feed.value.scrollTop=feed.value.scrollHeight;}});
watch([()=>u.gameId,()=>u.view?.inspections?.length],([id,n],[oldId,old])=>{if(props.active&&id===oldId&&n!==undefined&&old!==undefined&&n>old){showRules.value=false;showRole.value=true;}});
watch(()=>u.view?.publicLog.length,async()=>{await nextTick();if(feed.value)feed.value.scrollTop=feed.value.scrollHeight;});
const phase=computed(()=>({setup:'开场选板子',night:'夜间行动',speech:'依次发言',lastwords:'遗言',vote:'独立投票',shot:'开枪结算',complete:'本局结束',nominate:'上警报名',campaign:'竞选发言',election:'警长投票',badge:'移交警徽',direction:'警长定序'}[u.view?.phase||'night']));
// Public starting composition stays visible without exposing surviving wolves.
const wolfLineup=computed(()=>{
 if(!u.view)return '';
 if(u.view.phase==='setup')return u.view.players.length+'人局 · '+(u.view.players.length>=15?5:4)+'狼 · '+(u.view.players.length>=14?5:4)+'神 · 手动选板';
 const roles=u.view.lineup||werewolfRoles(u.view.players.length,u.view.gameVersion||1);
 const wolves=roles.filter(isWolf).length,kings=roles.filter(role=>isWolf(role)&&role!=='wolf');
 return u.view.players.length+'人局 · 开局'+wolves+'只狼'+(kings.length?'（含'+kings.map(r=>'1'+wolfRoleNames[r]).join('、')+'）':'');
});
const revealedRole=(id:string)=>{const role=u.view?.revealedRoles?.find(p=>p.id===id)?.role;return role?wolfRoleNames[role]:u.view?.office?.revealedIdiot===id?'白痴':u.view?.special?.revealed?.includes(id)?'骑士':'';};
const name=(id:string)=>u.view?.players.find(p=>p.id===id)?.name||id;
const markPlayer=ref(''),markDialog=ref<HTMLDialogElement>();
const markImages=import.meta.glob<string>('../assets/wolf-marks/*.png',{eager:true,query:'?url',import:'default'});
const markImage=(role:WolfRole)=>markImages['../assets/wolf-marks/'+role+'.png'];
function editMark(id:string){markPlayer.value=id;markDialog.value?.showModal();}
function chooseMark(role:WolfRole|null){u.setMark(markPlayer.value,role);markDialog.value?.close();}
watch([()=>u.gameId,()=>props.active],()=>markDialog.value?.close());
const composeSpeech=computed(()=>u.humanAction==='speak'||(!u.spectating&&u.view?.phase==='speech'&&u.view.players.some(p=>p.id==='player'&&p.alive)));
const seatNumber=(id:string)=>(u.view?.players.findIndex(p=>p.id===id)??-1)+1;
const canSave=computed(()=>u.view?.medicine?.antidote&&u.view.victim&&(wolfCanSelfSave(u.view.gameVersion||1,u.view.players.length,u.view.day)||u.view.victim!=='player'));
const targetHint=computed(()=>({board:'请选择要加入身份板的角色',link:'选择两名不同玩家连结情侣',magic:'选择两名不同玩家交换号码，也可空过',dream:'选择梦游者，连续两晚同一实际目标会死亡',charm:'选择魅惑的其他玩家，不可连续两晚同一人',election:'选择警长候选人',badge:'选择新的警长，也可撕毁警徽',nominate:'',campaign:'',direction:'',knife:'选择今晚的最终刀口（可自刀或刀队友）',inspect:'选择一位存活玩家查验',vote:'选择投票对象',guard:'选择今晚保护的人（不可连续守同一人），也可空守',shoot:'选择开枪带走的人，也可放弃开枪',medicine:'如需用毒，选择一位存活玩家',speak:'', '':''}[u.humanAction]||''));
const boardTitle=computed(()=>u.view?.board?.stage==='wolf'?'选择功能狼':u.view?.board?.stage==='god'?'选择特别神职':'选择补充神职');
 const confirmText=computed(()=>({link:'连结情侣',magic:'交换号码',dream:'确认摄梦',charm:'确认魅惑'} as Record<string,string>)[u.humanAction]);
 function open(id:string){waiting.value=false;u.open(id);}
 function openWaiting(id:string){if(u.working)return;u.gameId='';waitingId.value=id;waiting.value=true;}
 defineExpose({handleBack:back,open,openWaiting});
</script>
<template>
<section class="wolf-room" :class="{'wolf-playing':u.view}" aria-label="多人狼人杀">
 <div v-if="!u.view" class="wolf-lobby">
  <span class="wolf-kicker">MOONLIGHT · 6+</span><h2>狼人杀</h2><p>六人起玩，好友可继续加入。按入座人数配牌，12人起由你选择本局的特殊身份。</p>
  <div class="wolf-rule-chips"><span>6人起</span><span>按人数配牌</span><span>神职各一名</span></div>
  <p class="wolf-muted">6～16人 · 按人数匹配阵容 · 9人起设警长</p>
  <GameRoomLobby v-if="waiting" :key="waitingId||'new'" :w="w" kind="werewolf" :lobby-id="waitingId" @created="waitingId=$event" @ready="readyGame" @back="waiting=false"/>
  <template v-else><button data-preview-nav type="button" class="wolf-primary" :disabled="u.blocked" @click="waitingId='';waiting=true">创建狼人杀房间</button><button data-preview-nav v-for="l in waitingRooms" :key="l.id" type="button" class="wolf-history" @click="waitingId=l.id;waiting=true">{{l.name}} · 等候入座</button></template>
  <h3 v-if="u.games.length">对局记录</h3><button data-preview-nav v-for="g in [...u.games].reverse()" :key="g.id" type="button" class="wolf-history" :disabled="u.working" @click="u.open(g.id)">{{new Date(g.at).toLocaleString('zh-CN')}} · 继续 / 回看 ›</button>
 </div>
 <template v-else>
  <header class="wolf-status"><div><span class="wolf-lineup" aria-label="开局阵容">{{wolfLineup}}</span><strong v-if="u.view.phase==='setup'">{{boardTitle}}</strong><strong v-else>第 {{u.view.day}} {{u.view.phase==='night'?'夜':'天'}} · {{phase}}</strong></div><span v-if="u.spectating" class="wolf-muted">观战位 · {{u.view.winner?'全员身份公开':'身份保密'}}</span><button data-preview-nav v-else-if="u.view.selfRole" type="button" :aria-expanded="showRole" @click="showRole=!showRole">{{showRole?'收起身份':'我的身份'}}</button></header>

  <div class="wolf-table">
   <aside v-for="side in [0,1]" :key="side" class="wolf-seats" :class="side?'wolf-right':'wolf-left'" :aria-label="side?'右侧座位':'左侧座位'">
    <div v-for="p in tableSide(u.view.players,side)" :key="p.id" class="wolf-seat" :class="{'wolf-dead':!p.alive,'wolf-speaking':u.view.speaking===p.id||u.recapSpeaker===p.id}">
     <span class="wolf-seat-number">{{u.view.players.findIndex(x=>x.id===p.id)+1}}号</span><button type="button" class="wolf-portrait wolf-mark-button" :disabled="!u.canMark" :class="{'wolf-sheriff':u.view.office?.sheriff===p.id,'wolf-candidate':u.runningForSheriff.includes(p.id)}" :aria-label="p.name+'，标记身份'+(u.marks?.[p.id]?'，已标记'+wolfRoleNames[u.marks[p.id]]:'')" @click="editMark(p.id)"><img v-if="u.marks?.[p.id]" class="wolf-mark-icon" :src="markImage(u.marks[p.id])" :alt="wolfRoleNames[u.marks[p.id]]"/><span v-if="u.view.office?.sheriff===p.id" :aria-label="'警长 · '+p.name"><span class="wolf-badge" aria-label="警徽">★</span></span><TerminalActorAvatar :w="w" :id="p.id"/><b v-if="!p.alive" class="wolf-death">死亡</b></button><strong :title="p.name">{{p.name}}</strong><small v-if="u.recapSpeaker===p.id">复盘中…</small><small v-if="revealedRole(p.id)" class="wolf-revealed-role">{{revealedRole(p.id)}}</small><small v-else-if="u.view.speaking===p.id">{{u.view.phase==='lastwords'?'遗言中':'发言中'}}</small><small v-else-if="p.id==='player'">我</small>
    </div>
   </aside>
   <div ref="feed" class="wolf-feed" role="log" aria-label="公开聊天区" aria-live="polite" aria-relevant="additions text">
    <article v-for="(line,i) in u.view.publicLog" :key="i" class="wolf-message" :class="{'wolf-host':line.speaker==='host','wolf-mine':line.speaker==='player'}"><small>{{line.speaker==='host'?'主持':name(line.speaker)}}</small><p>{{line.speaker==='player'||line.speaker==='host'?line.text:spoken(line.text)}}</p></article>
    <section v-if="u.view.phase==='setup'" class="wolf-board" aria-label="开场选择身份板">
     <h3>{{boardTitle}}</h3><p>选定的身份会加入本局牌组，全部选完后随机发牌。</p>
     <p v-if="u.view.players.length===16">16人局固定丘比特，预言家、女巫、猎人固定；补充位选白痴或守卫。</p>
     <p v-else>预言家、女巫、猎人固定；特别神职只选一个，村民数量不变。{{u.view.players.length>=14?'另一神职位选白痴或守卫。':''}}</p>
     <button v-for="role in u.boardChoices" :key="role" type="button" :aria-pressed="u.target===role" :disabled="u.blocked||u.humanAction!=='board'" @click="u.target=role"><strong>{{wolfRoleNames[role]}}</strong><span>{{wolfRoleDescription(role,4,u.view.players.length)}}</span></button>
    </section>
    <form v-if="showRecapDraft&&u.canRecapPlayer" class="wolf-recap-compose" @submit.prevent="u.submitRecap">
     <label for="wolf-recap-draft">我的本局复盘</label><textarea id="wolf-recap-draft" v-model="u.recapDraft" rows="2" maxlength="1600" :disabled="u.blocked" placeholder="说说你当时怎么想的，或者出局时的感受…"/>
     <button type="submit" :disabled="u.blocked||!u.recapDraft.trim()">发表感想</button><button data-preview-nav type="button" @click="showRecapDraft=false">收起</button>
    </form>
   </div>
  </div>
  <section class="wolf-controls" aria-label="本人的行动">
   <p v-if="u.working" role="status">{{u.recapSpeaker?name(u.recapSpeaker)+'正在复盘…':'正在等待角色回应…'}}<button type="button" @click="u.cancel">暂停</button></p>
   <template v-if="u.view.winner"><p class="wolf-result">{{wolfWinnerName(u.view.winner)+'阵营获胜'}}<small>全员身份已公开 · 已复盘 {{u.recapLines.length}}/{{u.view.players.length}} 人</small></p>
    <div class="wolf-actions wolf-recap-actions"><button type="button" class="wolf-primary" :disabled="u.blocked||!u.recapPending.length" @click="u.recap">{{!u.recapPending.length?'角色复盘已完成':u.recapLines.length?'继续本局复盘':'本局复盘'}}</button><button data-preview-nav v-if="u.canRecapPlayer" type="button" :disabled="u.blocked" @click="showRecapDraft=!showRecapDraft">{{showRecapDraft?'收起我的感想':'我也说两句'}}</button></div>
   </template>
   <template v-else-if="u.humanAction==='board'"><p>{{u.target?'已选：'+wolfRoleNames[u.target as keyof typeof wolfRoleNames]:'请从上方选择要加入牌组的身份'}}</p><button type="button" class="wolf-primary" :disabled="u.blocked||!u.boardChoices.includes(u.target as keyof typeof wolfRoleNames)" @click="u.submit('choose')">确认选择</button></template>
   <template v-else-if="u.humanAction==='nominate'"><p>是否上警竞选警长？</p><div class="wolf-actions"><button :disabled="u.blocked" @click="u.submit('join')">上警竞选</button><button :disabled="u.blocked" @click="u.submit('skip')">不上警</button></div></template><template v-else-if="u.humanAction==='direction'"><p>选择本轮发言方向，你将最后归票。</p><div class="wolf-actions"><button :disabled="u.blocked" @click="u.submit('left')">从警左开始</button><button :disabled="u.blocked" @click="u.submit('right')">从警右开始</button></div></template>
   <template v-else-if="composeSpeech"><label for="wolf-speech">{{u.humanAction==='speak'?(u.view.phase==='lastwords'?'留下你的遗言':'轮到你发言'):'发言草稿'}}</label><textarea id="wolf-speech" v-model="u.draft" rows="2" maxlength="1600" placeholder="说说你的判断…"/><button type="button" class="wolf-primary" :disabled="u.humanAction!=='speak'||u.blocked||!u.draft.trim()" @click="u.submit('speak')">{{u.humanAction==='speak'?'发言结束 · 下一位':'等待轮到你'}}</button><button v-if="!u.working&&!u.humanAction" :disabled="u.blocked" @click="u.resume">继续{{phase}}</button></template>
   <template v-else-if="u.humanAction">
    <div v-if="u.humanAction==='knife'&&u.view.opinions?.length" class="wolf-council"><small>狼队私下讨论 · 只有你可见</small><p v-for="o in u.view.opinions" :key="o.id"><b>{{name(o.id)}}</b>：建议刀 {{name(o.target)}}。{{spoken(o.reason)}}</p></div>
    <p v-if="u.humanAction==='medicine'">{{u.view.victim?'今晚刀口：'+name(u.view.victim):'解药已用完，今晚刀口不可见。'}}</p>
    <label for="wolf-target">{{targetHint}}</label><select id="wolf-target" v-model="u.target" :disabled="u.blocked"><option value="">请选择</option><option v-for="p in u.targets" :key="p.id" :value="p.id">{{u.view.players.findIndex(x=>x.id===p.id)+1}}号 · {{p.name}}</option></select>
    <select v-if="['link','magic'].includes(u.humanAction)" v-model="u.secondTarget" aria-label="第二名玩家" :disabled="u.blocked"><option value="">请选择第二名玩家</option><option v-for="p in u.targets.filter(p=>p.id!==u.target)" :key="p.id" :value="p.id">{{u.view.players.findIndex(x=>x.id===p.id)+1}}号 · {{p.name}}</option></select>
    <div class="wolf-actions"><template v-if="u.humanAction==='medicine'"><button type="button" :disabled="u.blocked||!canSave" @click="u.submit('save')">使用解药</button><button type="button" :disabled="u.blocked||!u.view.medicine?.poison||!u.target" @click="u.submit('poison')">使用毒药</button><button type="button" :disabled="u.blocked" @click="u.submit('skip')">不用药</button></template><template v-else><button type="button" class="wolf-primary" :disabled="u.blocked||!u.target||['link','magic'].includes(u.humanAction)&&(!u.secondTarget||u.target===u.secondTarget)" @click="u.submit('choose')">{{confirmText|| (u.humanAction==='badge'?'移交警徽':u.humanAction==='election'?'投票选警长':u.humanAction==='knife'?'确认刀口':u.humanAction==='inspect'?'查验身份':u.humanAction==='guard'?'确认守护':u.humanAction==='shoot'?'确认开枪':'确认投票')}}</button><button v-if="['guard','shoot','badge','magic'].includes(u.humanAction)" type="button" :disabled="u.blocked" @click="u.submit('skip')">{{u.humanAction==='magic'?'不交换':u.humanAction==='badge'?'撕毁警徽':u.humanAction==='guard'?'空守':'放弃开枪'}}</button><button v-if="u.humanAction==='vote'||u.humanAction==='election'" type="button" :disabled="u.blocked" @click="u.submit('abstain')">弃票</button></template></div>
   </template>
   <button v-else-if="!u.working" type="button" class="wolf-primary" :disabled="u.blocked" @click="u.resume">继续{{phase}}</button>
   <div v-if="u.canDuel" class="wolf-actions"><select v-model="u.target" aria-label="骑士决斗目标" :disabled="u.blocked"><option value="">选择决斗对象</option><option v-for="p in u.view.players.filter(p=>p.alive&&p.id!=='player')" :key="p.id" :value="p.id">{{p.name}}</option></select><button type="button" :disabled="u.blocked||!u.target" @click="u.submit('duel')">翻牌决斗 · 整局一次</button></div>
   <div v-if="u.canExplode" class="wolf-actions"><select v-model="u.target" aria-label="自爆带走的目标" :disabled="u.blocked"><option value="">选择带走的人</option><option v-for="p in u.view.players.filter(p=>p.alive&&p.id!=='player')" :value="p.id" :key="p.id">{{p.name}}</option></select><button :disabled="u.blocked||!u.target" @click="u.submit('explode')">自爆并带走</button></div>
  </section>
 </template>
 <p v-if="u.error" class="wolf-error" role="alert">{{u.error}}</p>
 <footer class="wolf-footer"><button data-preview-nav type="button" :aria-expanded="showRules" @click="showRules=!showRules">{{showRules?'收起规则':'查看规则'}}</button><button data-preview-nav v-if="u.view" type="button" @click="u.back">返回对局列表</button></footer>
 <dialog ref="markDialog" class="wolf-info wolf-mark-dialog" aria-label="标记身份" @keydown.stop><header><strong>{{name(markPlayer)}} · 我的标记</strong><button type="button" @click="markDialog?.close()">关闭</button></header><div class="wolf-mark-grid"><button v-for="(label,role) in wolfRoleNames" :key="role" type="button" :aria-pressed="u.marks?.[markPlayer]===role" @click="chooseMark(role)"><img :src="markImage(role)" alt=""/>{{label}}</button></div><button type="button" @click="chooseMark(null)">清除标记</button> <a :href="markLicense" download="Fluent-Emoji-LICENSE.txt">图标许可</a></dialog>
 <dialog ref="info" class="wolf-info" aria-label="身份与规则" @keydown.stop @cancel="closeInfo" @close="closeInfo"><header><strong>{{showRole?'我的身份':'本局规则'}}</strong><button data-preview-nav type="button" autofocus @click="closeInfo">关闭</button></header>
  <div v-if="showRole&&u.view&&!u.spectating" class="wolf-private" aria-label="仅自己可见的身份"><strong>{{u.view.selfRole?wolfRoleNames[u.view.selfRole]:'观战'}}</strong><p v-if="u.view.selfRole" class="wolf-role-help">{{wolfRoleDescription(u.view.selfRole,u.view.gameVersion||1,u.view.players.length)}}</p><p v-if="u.view.wolfIds">狼队：{{u.view.wolfIds.map(name).join('、')}}</p><p v-for="i in u.view.inspections" :key="i.day">第{{i.day}}夜查验 <b class="wolf-inspect-number">{{seatNumber(i.target)}}号</b> {{name(i.target)}}：{{i.result==='wolf'?'狼人':'好人'}}</p><p v-if="u.view.medicine">解药{{u.view.medicine.antidote?'剩余1瓶':'已用完'}} · 毒药{{u.view.medicine.poison?'剩余1瓶':'已用完'}}</p><p v-if="u.view.special?.lovers?.length">情侣：{{u.view.special.lovers.map(name).join('、')}}。{{u.view.special.third?'你属于情侣与丘比特第三方，淘汰其他所有人获胜。':'情侣保持原阵营。'}}</p><p v-if="u.view.special?.dreamLast">上一晚梦游者：{{name(u.view.special.dreamLast)}}</p><p v-if="u.view.special?.charmLast">上一晚魅惑选择：{{name(u.view.special.charmLast)}}</p><p v-for="i in u.view.special?.graves" :key="i.day">第{{i.day}}天被放逐的 {{name(i.target)}} 是{{i.result==='wolf'?'狼人':'好人'}}。</p><small>只在你的视角展示</small></div>
 <p v-if="showRules" class="wolf-rules">{{u.view?.phase==='setup'?'选完功能狼和可变神职后，主持人将公布完整阵容和胜利条件，再发放身份。':werewolfRulesFor((u.view ? u.view.gameVersion || 1 : 3),u.view?.players.length||12,u.view?.board?.selected)}}</p>
 </dialog>
</section>
</template>
<style>
#academy-workspace .wolf-board{padding:10px;background:#211a2f;border:1px solid #776089;border-radius:10px}
#academy-workspace .wolf-board h3{margin:0;font-size:15px}
#academy-workspace .wolf-board p{font-size:12px}
#academy-workspace .wolf-board button{display:block;width:100%;margin:8px 0;text-align:left;white-space:normal;padding:10px;border:1px solid #5e506d;border-radius:8px}
#academy-workspace .wolf-board button[aria-pressed=true]{border-color:#e6bf61;background:#4c3b24}
#academy-workspace .wolf-board button span{display:block;margin-top:4px;font-size:12px;line-height:1.5}

#academy-workspace .wolf-recap-compose{padding:10px;border:1px solid #776089;border-radius:10px;background:#211a2f;color:#e5eaf4;min-width:0}
#academy-workspace .wolf-recap-compose textarea{display:block;box-sizing:border-box;width:100%;resize:vertical;margin:6px 0;color:inherit;background:#171520;border:1px solid #61506f;border-radius:6px;padding:8px}
#academy-workspace .wolf-recap-actions{gap:6px}

#academy-workspace .wolf-room{display:flex;flex-direction:column;gap:10px;min-width:0;min-height:0;overflow-y:auto;flex:1;color:#e5eaf4;line-height:1.55}
#academy-workspace .pt-screen.pt-werewolf-screen{display:flex;flex-direction:column;padding:10px 8px;overflow:hidden}
#academy-workspace .wolf-kicker{font-size:10px;letter-spacing:3px;color:#cbb6ef;display:block}
#academy-workspace .wolf-portrait.wolf-sheriff{border-radius:50%;outline:2px solid #e6bf61;outline-offset:1px;box-shadow:0 0 0 5px #8e662c66,0 0 12px #e6bf6144}
#academy-workspace .wolf-room .wolf-seat .wolf-revealed-role{color:#f1d398;font-size:10px;margin-top:2px}
#academy-workspace .wolf-badge{position:absolute;right:-4px;top:-7px;z-index:2;display:grid;place-items:center;width:20px;height:23px;background:#e6bf61;color:#422d10;clip-path:polygon(50% 0,100% 18%,90% 72%,50% 100%,10% 72%,0 18%);font-size:14px}
#academy-workspace .wolf-lineup{display:block;font-size:11px;line-height:1.4;color:#d5c1ef}
#academy-workspace .wolf-lobby h2{margin:6px 0;font-size:30px}#academy-workspace .wolf-muted{color:#9aaac5;font-size:12px}
#academy-workspace .wolf-rule-chips{display:flex;gap:6px;flex-wrap:wrap}#academy-workspace .wolf-rule-chips span{padding:5px 8px;border:1px solid #544a6a;border-radius:7px;background:#21223b;font-size:12px}
#academy-workspace .wolf-friends{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:14px}#academy-workspace .wolf-friends button{display:flex;align-items:center;gap:6px;min-width:0;padding:6px!important}#academy-workspace .wolf-friends button[aria-pressed=true]{border-color:#cbb6ef!important;background:#3d3456!important}#academy-workspace .wolf-friends .pt-avatar{width:32px;height:32px;flex:none}#academy-workspace .wolf-friends button>span:not(.pt-avatar){white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#academy-workspace .wolf-friends b{margin-left:auto}
#academy-workspace .wolf-room .wolf-status{display:flex;gap:5px;justify-content:space-between;align-items:center;flex:none}#academy-workspace .wolf-room .wolf-status strong{font-size:14px;display:block}#academy-workspace .wolf-room .wolf-status button{font-size:11px!important;padding:6px 9px!important}
#academy-workspace .wolf-private,#academy-workspace .wolf-council{background:#28213b;border:1px solid #77628f;border-radius:10px;padding:9px 12px;font-size:12px}#academy-workspace .wolf-private strong{color:#e2ccff}#academy-workspace .wolf-private p{margin:4px 0}
#academy-workspace .wolf-table{display:grid;grid-template-columns:54px minmax(0,1fr) 54px;gap:7px;min-height:0;flex:1 1 0;grid-template-rows:minmax(0,1fr);overflow:hidden}
#academy-workspace .wolf-left{grid-column:1;grid-row:1}#academy-workspace .wolf-right{grid-column:3;grid-row:1}#academy-workspace .wolf-seats{display:flex;flex-direction:column;justify-content:flex-start;gap:clamp(2px,.8dvh,8px);padding:4px 0;overflow-y:auto;min-height:0;overscroll-behavior:contain}
#academy-workspace .wolf-seat{line-height:1.2;text-align:center;min-width:0;padding:3px 1px;border-radius:10px;border:1px solid transparent}#academy-workspace .wolf-seat-number{font-size:10px;color:#a4b3ca}#academy-workspace .wolf-seat strong{font-size:11px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:4px}#academy-workspace .wolf-room .wolf-seat small{display:block;font-size:9px;color:#c6a6ec}
#academy-workspace .wolf-portrait{position:relative;width:44px;height:44px;margin:3px auto}#academy-workspace .wolf-portrait .pt-avatar{display:block;width:44px;height:44px;border-radius:50%;overflow:hidden}#academy-workspace .wolf-dead .pt-avatar{filter:grayscale(1);opacity:.4}#academy-workspace .wolf-dead strong{color:#8492a7}#academy-workspace .wolf-death{position:absolute;bottom:-2px;left:1px;right:1px;border-radius:4px;background:#292d38e8;color:#d3d7df;font-size:11px;line-height:19px;letter-spacing:2px}#academy-workspace .wolf-speaking{border-color:#c4a3e8;background:#44345366}
#academy-workspace .wolf-feed{grid-column:2;grid-row:1;min-width:0;min-height:0;overflow-y:auto;overscroll-behavior:contain;border:1px solid #43506b70;border-radius:12px;background:#07101ed9;padding:9px;scrollbar-width:thin}
#academy-workspace .wolf-message{margin:0 0 15px;min-width:0}#academy-workspace .wolf-message small{font-size:10px;color:#c7b4de}#academy-workspace .wolf-message p{font-size:12px;line-height:1.65;background:#1c2a3d;border-radius:2px 10px 10px 10px;padding:8px;margin:4px 0;overflow-wrap:anywhere}#academy-workspace .wolf-mine p{background:#34314e}#academy-workspace .wolf-host{text-align:center}#academy-workspace .wolf-host p{background:transparent;padding:4px 0;color:#acbdd0;font-size:11px}
#academy-workspace .wolf-room .wolf-controls{flex:none;max-height:48%;overflow-y:auto;overscroll-behavior:contain;border-top:1px solid #3e455a;padding-top:8px}#academy-workspace .wolf-room .wolf-controls label{margin:3px 0;font-size:12px}#academy-workspace .wolf-room .wolf-controls textarea{height:65px;min-height:50px;max-height:90px;resize:none;margin:5px 0!important}#academy-workspace .wolf-actions{display:flex;gap:6px;flex-wrap:wrap}#academy-workspace .wolf-actions button{flex:1;padding:7px!important;font-size:12px!important}#academy-workspace .wolf-room button.wolf-primary{background:linear-gradient(130deg,#675180,#3b466a)!important;border-color:#aa94bd!important}#academy-workspace .wolf-room .wolf-controls>.wolf-primary,#academy-workspace .wolf-lobby>.wolf-primary{width:100%}
#academy-workspace .wolf-error{background:#61384799;padding:10px;border:1px solid #ad7e8a;border-radius:9px;font-size:12px}#academy-workspace .wolf-result{text-align:center;color:#e4d3a3;font-size:18px}#academy-workspace .wolf-result small{display:block;font-size:11px}
#academy-workspace .wolf-room .wolf-footer{flex:none;display:flex;justify-content:space-between;gap:8px}#academy-workspace .wolf-room .wolf-footer button{font-size:11px!important;padding:5px 9px!important;background:transparent!important}#academy-workspace .wolf-history{width:100%;font-size:11px!important;margin:4px 0}#academy-workspace .wolf-rules{font-size:12px;color:#bcc7d9}
@media(max-width:360px){#academy-workspace .wolf-table{grid-template-columns:46px minmax(0,1fr) 46px;gap:4px}#academy-workspace .wolf-feed{padding:6px}}
#academy-workspace .wolf-playing{overflow:hidden}
#academy-workspace .wolf-info{width:min(360px,calc(100vw - 28px));max-height:75dvh;overflow-y:auto;padding:14px;border:1px solid #77628f;border-radius:14px;background:#111c2b;color:#e5eaf4;line-height:1.65;overscroll-behavior:contain}
#academy-workspace .wolf-info::backdrop{background:#030813aa}
#academy-workspace .wolf-info>header{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px}
#academy-workspace .wolf-info .wolf-role-help{margin:8px 0}
#academy-workspace .wolf-council{max-height:90px;overflow-y:auto}
#academy-workspace .wolf-error{flex:none;max-height:70px;overflow-y:auto;margin:0}
@media(max-height:650px){
 #academy-workspace .wolf-playing{gap:4px}
 #academy-workspace .pt-screen.pt-werewolf-screen{padding:4px 6px}
 #academy-workspace .wolf-room .wolf-controls{padding-top:3px}
 #academy-workspace .wolf-room .wolf-controls textarea{height:46px;min-height:46px;margin:2px 0!important;padding:4px 7px!important}
 #academy-workspace .wolf-room .wolf-controls select{margin:2px 0!important;padding:4px 7px!important}
 #academy-workspace .wolf-room .wolf-controls label,#academy-workspace .wolf-room .wolf-controls p{margin:2px 0;font-size:11px}
 #academy-workspace .wolf-room .wolf-footer button{min-height:28px;padding:2px 6px!important}
 #academy-workspace .wolf-room .wolf-status button,#academy-workspace .wolf-room .wolf-controls button{min-height:32px;padding:3px 7px!important}
 #academy-workspace .wolf-room .wolf-status strong{font-size:12px}
}
@media(max-height:500px){
 #academy-workspace .wolf-room .wolf-controls{max-height:90px}
 #academy-workspace .wolf-room .wolf-controls>.wolf-actions{grid-column:1/-1;flex-wrap:nowrap;align-items:center}
 #academy-workspace .wolf-room .wolf-controls>.wolf-actions select{min-width:0;flex:1;width:0}
 #academy-workspace .wolf-room .wolf-controls>.wolf-actions button{flex:1}
 #academy-workspace .wolf-room .wolf-controls:has(#wolf-speech){display:grid;grid-template-columns:minmax(0,1fr) 112px;gap:2px 6px}
 #academy-workspace .wolf-room .wolf-controls:has(#wolf-speech)>label{grid-column:1/-1}
 #academy-workspace .wolf-room .wolf-controls:has(#wolf-speech)>.wolf-actions select{margin:0!important;min-height:28px;padding:2px 7px!important}
 #academy-workspace .wolf-room .wolf-controls:has(#wolf-speech)>.wolf-actions button{min-height:28px;padding:2px 7px!important}
 #academy-workspace .wolf-room .wolf-controls:has(#wolf-speech)>.wolf-primary{grid-column:2;grid-row:2;align-self:stretch;font-size:11px!important}
 #academy-workspace .wolf-room .wolf-controls textarea{grid-column:1;grid-row:2;height:32px;min-height:32px;margin:0!important}
}
#academy-workspace .wolf-room .wolf-mark-button{display:block;min-height:0;min-width:0;border:0!important;padding:0!important;background:transparent!important;border-radius:50%}
#academy-workspace .wolf-portrait.wolf-candidate .pt-avatar{outline:3px solid #f1c65c;outline-offset:1px}
#academy-workspace .wolf-mark-icon{position:absolute;z-index:2;left:-3px;top:-8px;width:21px;height:21px;object-fit:contain;filter:drop-shadow(0 1px 2px #151321)}
#academy-workspace .wolf-inspect-number{border-radius:4px;background:#463951;color:#ffe291;padding:1px 4px}
#academy-workspace .wolf-host p{white-space:pre-line}
#academy-workspace .wolf-mark-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;margin:8px 0}
#academy-workspace .wolf-mark-grid img{width:25px;height:25px;display:block;margin:auto}
#academy-workspace .wolf-mark-grid button[aria-pressed=true]{outline:2px solid #f1c65c}
</style>
