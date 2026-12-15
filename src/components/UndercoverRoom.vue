<script setup lang="ts">
import {computed,reactive,ref,watch,nextTick} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {useUndercoverGame} from '../app/useUndercoverGame';
import {visibleGameLobbies} from '../domain/gameLobby';
import {replayUndercover} from '../domain/undercover';
import {undercoverVoteTotals,undercoverRoundSummary} from '../domain/undercoverResults';
import GameRoomLobby from './GameRoomLobby.vue';
import TerminalActorAvatar from './TerminalActorAvatar.vue';
const props=withDefaults(defineProps<{w:ViewModel;active?:boolean}>(),{active:true});
const u=reactive(useUndercoverGame(props.w)),waiting=ref(false),waitingId=ref(''),showWord=ref(false),feed=ref<HTMLElement>();
const waitingRooms=computed(()=>props.w.active?visibleGameLobbies(props.w.active).filter(l=>l.kind==='undercover'&&!l.targetId):[]);
const humanSpeech=computed(()=>u.pending==='player'&&['describe','defend'].includes(u.state?.phase||''));
const humanVote=computed(()=>u.pending==='player'&&['vote','revote'].includes(u.state?.phase||''));
const phaseLabel=computed(()=>({describe:'轮流描述',vote:'独立投票',defend:'平票补充描述',revote:'平票重投',result:'本轮结果',complete:'本局结束'}[u.state?.phase||'describe']));
watch(()=>props.active,v=>{u.active=v;if(!v)showWord.value=false;},{immediate:true});
watch(()=>u.gameId,()=>{showWord.value=false;});
watch(()=>props.w.active?.id,()=>{waiting.value=false;waitingId.value='';});
watch(()=>u.game?.events.length,async()=>{await nextTick();feed.value?.scrollTo({top:feed.value.scrollHeight,behavior:'auto'});});
function open(id:string){u.cancel();waiting.value=false;u.gameId=id;u.error='';}
function openWaiting(id:string){u.cancel();u.gameId='';waitingId.value=id;waiting.value=true;}
function back(){u.cancel();if(waiting.value){waiting.value=false;return true;}if(u.gameId){u.gameId='';return true;}return false;}
defineExpose({open,openWaiting,handleBack:back});
const role=(id:string)=>u.complete||u.view?.rounds.some(r=>r.eliminated===id)?id===u.game?.spyId?'卧底':'平民':'';
</script>
<template>
<section class="undercover-room" :class="{'undercover-playing':!!u.game&&!waiting}" aria-label="谁是卧底游戏">
 <GameRoomLobby v-if="waiting" :w="w" kind="undercover" :lobby-id="waitingId" @created="waitingId=$event" @ready="open" @back="waiting=false" />
 <div v-else-if="!u.game" class="uc-home">
  <span class="uc-eyebrow">观察措辞 · 找到不同的人</span><h2>谁是卧底</h2>
  <p>8个座位，两个相近的词。你能从每个人的一句话里，找出那位卧底吗？</p>
  <div class="uc-rule-grid"><div><strong>8人</strong><small>固定人数</small></div><div><strong>7＋1</strong><small>平民与卧底</small></div><div><strong>剩3人</strong><small>卧底存活则胜</small></div></div>
  <button class="uc-primary" type="button" @click="openWaiting('')">创建谁是卧底房间</button>
  <details class="uc-rules"><summary>玩法说明</summary><p>每人只看自己的词，不直接告知阵营。按顺序各描述一句，不得报词、谐音或拆字泄词，也不要照搬别人的话。</p><p>全员独立投票，不能投自己；全部提交后公开票型。最高票出局并公布阵营。平票者补充描述后，全体存活者对候选人重投；再平票本轮无人出局。</p><p>投出卧底，平民胜；剩3人时卧底仍在，卧底胜。出局后可旁观，结束后公开双方词语和完整记录。</p></details>
  <h3 v-if="waitingRooms.length">等待入座</h3><button v-for="l in waitingRooms" :key="l.id" class="uc-history" type="button" @click="openWaiting(l.id)">{{l.name}}<small>继续邀请朋友 ›</small></button>
  <h3 v-if="u.games.length">我的对局</h3><button v-for="g in [...u.games].reverse()" :key="g.id" class="uc-history" type="button" @click="open(g.id)">{{g.name}}<small>{{replayUndercover(g).phase==='complete'?'查看结算与记录':'继续未完成的对局'}} ›</small></button>
 </div>
 <template v-else-if="u.state&&u.round&&u.view">
  <header class="uc-header"><div><span class="uc-eyebrow">WHO IS THE SPY</span><strong>{{u.game.name}}</strong></div><div class="uc-round">第{{u.round.number}}轮<small>{{phaseLabel}} · {{u.state.alive.length}}人存活</small></div></header>
  <div class="uc-secret" v-if="u.word&&!u.complete"><span>我的词</span><strong>{{showWord?u.word:'••••'}}</strong><button type="button" :aria-pressed="showWord" @click="showWord=!showWord">{{showWord?'收起词语':'查看词语'}}</button><small>只知道自己的词，阵营需要自行判断</small></div>
  <div class="uc-seats" aria-label="八人座位"><div v-for="(p,i) in u.game.seats" :key="p.id" class="uc-seat" :class="{'uc-out':!u.state.alive.includes(p.id),'uc-current':p.id===u.pending}"><TerminalActorAvatar :w="w" :id="p.id"/><strong>{{i+1}} · {{p.name}}</strong><small>{{role(p.id)||(!u.state.alive.includes(p.id)?'已出局':p.id===u.pending?'轮到此人':'在场')}}{{role(p.id)&&!u.state.alive.includes(p.id)?' · 出局':''}}</small></div></div>
  <div ref="feed" class="uc-feed" aria-label="公开发言和投票记录">
   <section v-if="u.complete" class="uc-result" role="status"><span>本局揭晓</span><h2>{{u.state.winner==='civilian'?'平民阵营获胜':'卧底获胜'}}</h2><p>卧底：{{u.name(u.game.spyId)}}</p><div><span>平民词 <strong>{{u.game.words.civilian}}</strong></span><span>卧底词 <strong>{{u.game.words.undercover}}</strong></span></div></section>
   <section v-for="r in u.view.rounds" :key="r.number" class="uc-round-log"><h3>第{{r.number}}轮</h3><p class="uc-order">发言顺序：{{r.order.map(u.name).join(' → ')}}</p>
    <article v-for="(line,i) in r.speeches" :key="'speech'+i"><strong>{{u.name(line.actor)}}</strong><p>{{line.text}}</p></article>
    <div v-if="r.ballots.length" class="uc-ballots"><h4>公开票型</h4><p v-for="v in r.ballots" :key="v.actor"><strong>{{u.name(v.actor)}} → {{u.name(v.target)}}</strong><span v-if="v.text">{{v.text}}</span></p></div>
    <div v-if="r.ballots.length" class="uc-tally" aria-label="本轮得票统计"><h4>本轮得票</h4><p v-for="v in undercoverVoteTotals(r)" :key="v.target">{{u.name(v.target)}}：{{v.count}}票</p></div>
    <p v-if="r.tied.length" class="uc-notice">最高票相同：{{r.tied.map(u.name).join('、')}}。补充描述后重投。</p>
    <article v-for="(line,i) in r.defenses" :key="'defense'+i"><strong>{{u.name(line.actor)}} <small>补充描述</small></strong><p>{{line.text}}</p></article>
    <div v-if="r.revotes.length" class="uc-ballots"><h4>重投票型</h4><p v-for="v in r.revotes" :key="v.actor"><strong>{{u.name(v.actor)}} → {{u.name(v.target)}}</strong><span v-if="v.text">{{v.text}}</span></p></div>
    <div v-if="r.revotes.length" class="uc-tally" aria-label="重投得票统计"><h4>重投得票</h4><p v-for="v in undercoverVoteTotals(r,true)" :key="v.target">{{u.name(v.target)}}：{{v.count}}票</p></div>
    <p v-if="r.eliminated" class="uc-notice uc-outcome" role="status">{{undercoverRoundSummary(r,u.name)}}</p><p v-else-if="r.revotes.length" class="uc-notice">再次平票，本轮无人出局。</p>
   </section>
  </div>
  <footer class="uc-controls">
   <p v-if="u.working" role="status">{{u.progress||'正在保存…'}} <button type="button" @click="u.cancel">暂停</button></p>
   <p v-if="u.error" class="uc-error" role="alert">{{u.error}}</p>
   <p v-if="!u.complete&&!u.state.alive.includes('player')" class="uc-notice">{{u.game.seats.some(p=>p.id==='player')?'你已出局，正在旁观。':'你正在旁观。'}}词语将在本局结束后揭晓。</p>
   <p v-if="['vote','revote'].includes(u.state.phase)" class="uc-vote-status">已收 {{(u.state.phase==='revote'?u.round.revotes:u.round.ballots).length}} / {{u.state.alive.length}} 票，全部提交后公开。</p>
   <form v-if="humanSpeech" @submit.prevent="u.speak"><label>{{u.state.phase==='defend'?'你的补充描述':'轮到你描述'}}<textarea v-model="u.draft" aria-label="我的描述" maxlength="180" rows="2" placeholder="说一个特点，别直接说出你的词" :disabled="u.blocked"/></label><button class="uc-primary" type="submit" :disabled="u.blocked||!u.draft.trim()">提交描述</button></form>
   <form v-else-if="humanVote" @submit.prevent="u.vote"><label>你认为谁是卧底？<select v-model="u.voteTarget" aria-label="投票对象" :disabled="u.blocked"><option value="" disabled>选择一位候选人</option><option v-for="id in u.targets" :key="id" :value="id">{{u.name(id)}}</option></select></label><input v-model="u.draft" aria-label="投票理由" placeholder="投票理由（可选，随票型公开）" maxlength="180" :disabled="u.blocked"><button class="uc-primary" type="submit" :disabled="u.blocked||!u.voteTarget">确认投票</button></form>
   <button v-else-if="u.pending" type="button" class="uc-primary" :disabled="u.blocked" @click="u.advance">{{u.error?'重试并继续':'继续本轮'}}</button>
   <button v-if="u.state.phase==='result'" type="button" class="uc-primary" :disabled="u.blocked" @click="u.next">开始下一轮 ›</button>
   <button v-if="u.complete" type="button" @click="back">返回对局列表</button>
  </footer>
 </template>
</section>
</template>
<style scoped>
.undercover-room{width:100%;min-width:0;color:#e9f0f0}.uc-home{padding:15px 5px}.uc-home h2{font-size:28px;margin:9px 0}.uc-home p{color:#b7cbd0;font-size:13px;line-height:1.8}.uc-eyebrow{font-size:10px;letter-spacing:2px;color:#a9d5cd}.uc-rule-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:22px 0}.uc-rule-grid>div{border:1px solid #71a49a55;background:#233c4144;padding:16px 4px;text-align:center;border-radius:13px}.uc-rule-grid strong{display:block;font-size:21px;color:#edcf99}.uc-rule-grid small{font-size:11px;display:block;margin-top:5px;color:#b9c9cf}.uc-rules{margin:18px 0}.uc-rules summary{cursor:pointer;font-size:13px;color:#b9d8cf}.uc-history{display:block!important;text-align:left;width:100%;margin:8px 0}.uc-history small{display:block;margin-top:5px;color:#9eb8bf}.undercover-playing{height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden}.uc-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0 9px;border-bottom:1px solid #6b999744}.uc-header strong{display:block;font-size:15px;margin-top:3px}.uc-round{text-align:right;font-size:12px;flex-shrink:0}.uc-round small{display:block;color:#a9c0c5;font-size:10px;margin-top:4px}.uc-secret{display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:8px;padding:8px;font-size:12px}.uc-secret strong{font-size:19px;color:#f1d3a1;min-width:65px;text-align:center}.uc-secret small{width:100%;text-align:center;font-size:10px;color:#9bb5ba}.uc-seats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;flex-shrink:0;padding:4px 0 8px}.uc-seat{display:grid;justify-items:center;gap:2px;padding:5px 2px;border:1px solid transparent;border-radius:9px;min-width:0}.uc-seat :deep(.pt-avatar){width:30px;height:30px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#29414d;border:1px solid #7fa69d66}.uc-seat :deep(img){width:100%;height:100%;object-fit:cover}.uc-seat strong{font-size:10px;max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}.uc-seat small{font-size:9px;color:#abc1c3}.uc-current{border-color:#b5d9be88;background:#3a6b5733}.uc-out{opacity:.5}.uc-feed{min-height:70px;flex:1;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:0 4px 10px}.uc-round-log h3{font-size:12px;color:#d7c3a1;border-top:1px solid #526d7744;padding-top:10px}.uc-order{font-size:10px;color:#8daab4;line-height:1.6}.uc-round-log article{padding:8px 10px;background:#354d5726;border-radius:9px;margin-bottom:6px;font-size:12px;overflow-wrap:anywhere}.uc-round-log article>strong{font-size:11px;color:#b1d3c8}.uc-round-log article p{margin:5px 0 0;line-height:1.65}.uc-ballots{padding:5px 10px;border-left:2px solid #a7c8b7;font-size:11px;background:#324b4333}.uc-ballots h4{margin:4px 0}.uc-ballots p{margin:8px 0}.uc-ballots span{display:block;margin-top:3px;color:#adc2c7;overflow-wrap:anywhere}.uc-tally{margin:10px 0;padding:10px 12px;border:1px solid #a7c8b744;border-radius:8px;background:#233f3e66;font-size:12px;overflow-wrap:anywhere}.uc-tally h4{margin:0 0 8px;color:#b1d3c8;font-size:11px}.uc-tally p{margin:5px 0;font-weight:600;color:#e9f0f0}.uc-outcome{font-weight:600}.uc-notice{font-size:11px;color:#d4c29d;line-height:1.5}.uc-controls{border-top:1px solid #526d7766;padding:8px 0 0;flex-shrink:0;max-height:45%;overflow:auto}.uc-controls form{display:flex;flex-direction:column;gap:5px}.uc-controls label{font-size:12px;color:#bed2d0}.uc-controls>p{font-size:11px;line-height:1.5;margin:4px 0 7px}.uc-error{color:#ffbdb5}.uc-vote-status{color:#a9c6d1}.uc-result{text-align:center;padding:16px 10px;background:linear-gradient(130deg,#3a625955,#89704b33);border:1px solid #cab48b55;border-radius:12px;margin:8px 0}.uc-result>span{font-size:11px;letter-spacing:3px;color:#dcbd90}.uc-result h2{font-size:22px;margin:9px 0;color:#f5dfa9}.uc-result p{font-size:13px}.uc-result>div{display:flex;justify-content:center;gap:18px;font-size:11px}.uc-result strong{display:block;font-size:17px;margin-top:5px}
#academy-workspace .pt .uc-primary{background:#285c52!important;color:#f4eee0!important;border-color:#8cbaaa!important}#academy-workspace .pt .uc-controls button,#academy-workspace .pt .uc-secret button{font-size:12px!important;padding:5px 10px!important;min-height:30px}#academy-workspace .pt .uc-controls textarea,#academy-workspace .pt .uc-controls select,#academy-workspace .pt .uc-controls input{margin:5px 0 0!important;font-size:12px!important;padding:7px!important;min-height:30px;width:100%;box-sizing:border-box}#academy-workspace .pt .uc-controls textarea{resize:vertical;max-height:90px}@media(max-height:650px){.uc-seat :deep(.pt-avatar){width:23px;height:23px}.uc-seat{padding:1px}.uc-secret{padding:4px;gap:4px}.uc-header{padding-bottom:4px}.uc-secret small{display:none}}
#academy-workspace .pt .uc-seat .pt-avatar{width:34px!important;height:34px!important;min-width:34px!important;min-height:34px!important;flex:none!important;margin:0!important}#academy-workspace .pt .uc-seat strong{font-size:11px!important}#academy-workspace .pt .uc-seat small{font-size:10px!important}#academy-workspace .pt .uc-controls .uc-primary{margin-top:4px!important}#academy-workspace .pt .uc-controls label{margin:0!important}
</style>
