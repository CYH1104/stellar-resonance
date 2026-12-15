<script setup lang="ts">
import {computed,reactive,ref,watch,nextTick} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {useGameLobby} from '../app/useGameLobby';
import {storyGameNames,type StoryGameKind} from '../domain/storyGameInvites';
import {gameSeatCount} from '../domain/gameRecruitment';
import {lobbyReady,lobbyCapacity} from '../domain/gameLobby';
import {werewolfLineup,wolfSetup} from '../domain/werewolf';
import TerminalActorAvatar from './TerminalActorAvatar.vue';
const props=defineProps<{w:ViewModel;kind:StoryGameKind;lobbyId?:string;existingRoomId?:string;initialTitle?:string;initialStyle?:string}>();
const emit=defineEmits<{ready:[id:string];created:[id:string];back:[]}>();
const u=reactive(useGameLobby(props.w)),title=ref(props.initialTitle||''),style=ref(props.initialStyle||''),picked=ref<string[]>([]),helper=ref(''),wanted=ref(''),message=ref('房间还缺人，可以帮忙邀请你认识的朋友吗？');
const randomCount=ref(5),reinviteTarget=ref<{requestId:string;actorId:string;helperId:string}>(),reinviteNote=ref(''),reinviteInput=ref<HTMLTextAreaElement>();
const roomBusy=computed(()=>u.blocked||!!u.pending),space=computed(()=>u.lobby?lobbyCapacity(u.lobby.kind)-u.members.length:0);
watch(space,n=>{randomCount.value=Math.max(1,Math.min(randomCount.value,n));});
watch(()=>props.lobbyId,id=>{u.lobbyId=id||'';cancelReinvite();},{immediate:true});
watch(()=>props.existingRoomId,async id=>{if(id&&!props.lobbyId){const created=await u.create(props.kind,'','',id);if(created)emit('created',created);}},{immediate:true});
async function create(){const id=await u.create(props.kind,title.value,style.value);if(id)emit('created',id);}
async function direct(){await u.direct(picked.value);picked.value=[];}
function cancelReinvite(){reinviteTarget.value=undefined;reinviteNote.value='';}
async function beginReinvite(requestId:string,actorId:string,helperId:string){if(roomBusy.value||space.value<1||!u.canReinvite(requestId,actorId))return;reinviteTarget.value={requestId,actorId,helperId};reinviteNote.value='';await nextTick();reinviteInput.value?.focus();}
async function sendReinvite(){const target=reinviteTarget.value;if(!target)return;if(await u.reinvite(target.requestId,target.actorId,reinviteNote.value))cancelReinvite();}
async function start(){const id=await u.start();if(id)emit('ready',id);}
</script>
<template>
<section class="game-lobby" aria-label="游戏等候房间">
 <template v-if="!u.lobby">
  <h3>创建{{storyGameNames[kind]}}房间</h3>
  <p>先建房，再邀请朋友。好友不够时，可以在房间里拜托好友帮忙联系他认识的人。</p>
  <form @submit.prevent="create"><label>房间名称（可选）<input v-model="title" maxlength="60" :disabled="u.blocked"></label><p>仅用于区分已保存的房间，留空使用游戏名称。</p><label>聚会氛围（可选）<textarea v-model="style" maxlength="40" rows="3" :disabled="u.blocked"/></label><div class="presets" role="group" aria-label="聚会氛围预设"><button data-preview-nav v-for="preset in ['搞笑','休闲','欢乐','暧昧']" :key="preset" type="button" :disabled="u.blocked" @click="style=preset">{{preset}}</button></div><p>影响角色邀请和互动的语气，不改变游戏规则。</p><button type="submit" :disabled="u.blocked">创建等候房间</button></form>
 </template>
 <template v-else>
  <header><h3>{{u.lobby.name}}</h3><span v-if="kind==='werewolf'">已入座 {{u.members.length}} / 16 人 · 6人起</span><span v-else-if="kind==='drawing'">已入座 {{u.members.length}} / 4 人 · 2人起</span><span v-else>等候入座 · {{u.members.length}} / {{gameSeatCount(kind)}} 人{{lobbyCapacity(kind)>gameSeatCount(kind)?'起':''}}</span></header>
  <p v-if="kind==='undercover'">固定8人（你和7位角色），全部入座后才能开局。7名平民、1名卧底；剩3人时卧底仍在则卧底胜。</p>
  <p v-if="kind==='drawing'">每房最多4人，随机顺序轮流画一轮，其余人按1、2、3号座位依次猜。画手得知题目，猜题者只看当前画面。</p>
  <p v-if="kind==='werewolf'">6～16人即可开局，满16人后停止邀请。按最终入座人数自动配牌。</p>
  <p v-if="kind==='werewolf'&&u.members.length>=6&&u.members.length<=16" aria-label="本局配牌">{{werewolfLineup(u.members.length)}}<br>{{wolfSetup(u.members.length).sheriff?'有警长':'无警长'}} · {{wolfSetup(u.members.length).victory==='city'?'屠城':'屠边'}} · 出局不自动翻牌。</p>
  <div class="seats"><div v-for="id in u.members" :key="id"><TerminalActorAvatar :w="w" :id="id"/><strong>{{u.name(id)}}</strong><small>已入座</small></div><div v-for="n in Math.max(0,gameSeatCount(kind)-u.members.length)" :key="'empty'+n" class="empty-seat"><span>＋</span><small>等候朋友</small></div></div>
  <template v-if="!u.lobby.targetId">
   <details v-if="space>0" open><summary>邀请我的好友</summary><p v-if="!u.available.length">暂时没有可直接邀请的好友，可以在下面拜托好友代邀。</p><form v-else @submit.prevent="direct"><label v-for="f in u.available" :key="f.id" class="friend"><input v-model="picked" type="checkbox" :value="f.id" :disabled="roomBusy||!picked.includes(f.id)&&picked.length>=space">{{f.name}}</label><button type="submit" :disabled="roomBusy||!picked.length">发送入房邀请</button></form></details>
   <details v-if="space>0" class="ask-friend"><summary>拜托好友邀请</summary><p>缺人，或想请一位不在你好友列表中的人时，问问好友是否愿意帮忙联系。</p><form @submit.prevent="u.help(helper,message,wanted||undefined)">
    <label>拜托谁<select v-model="helper" aria-label="拜托谁" :disabled="roomBusy" required><option value="" disabled>选择你的好友</option><option v-for="f in u.friends" :key="f.id" :value="f.id">{{f.name}}</option></select></label>
    <label>想邀请的人<select v-model="wanted" aria-label="想邀请的人" :disabled="roomBusy"><option value="">请他推荐认识的朋友</option><option v-for="a in u.outsiders.filter(a=>a.id!==helper)" :key="a.id" :value="a.id">{{a.name}}</option></select></label>
    <label>对好友说<textarea v-model="message" aria-label="代邀留言" maxlength="500" rows="3" :disabled="roomBusy" required/></label>
    <small>好友可以拒绝帮忙；他推荐的人也会独立决定是否参加。不会把所有角色都当作他的好友。</small><button type="submit" :disabled="roomBusy||!helper||!message.trim()">拜托好友代邀</button>
   </form></details>
   <p v-if="u.pending&&!u.working">邀请尚未完成，已答复的人不会重复询问。<button type="button" :disabled="u.blocked" @click="u.resume">继续等待回应</button></p>
   <details v-if="kind==='werewolf'&&space>0" class="random-guests"><summary>邀请随机NPC补位</summary><p>随机生成符合学院世界观的姓名、身份和性格。会随本存档记住他们，不占NPC世界书。</p><form @submit.prevent="u.randomGuests(Number(randomCount))"><label>补充人数<select v-model="randomCount" aria-label="随机NPC人数" :disabled="roomBusy"><option v-for="n in space" :key="n" :value="n">{{n}}人</option></select></label><button type="submit" :disabled="roomBusy||randomCount<1||randomCount>space">邀请随机NPC</button></form></details>
   <button type="button" class="start" :disabled="u.blocked||!lobbyReady(u.lobby)" @click="start">{{kind==='werewolf'?'人数到齐 · 随机入座发身份':'人数到齐 · 进入游戏'}}</button>
  </template>
  <button data-preview-nav v-else type="button" @click="emit('ready',u.lobby.targetId)">返回游戏</button>
  <form v-if="reinviteTarget&&!u.lobby.targetId" class="reinvite" aria-label="游戏邀请留言" @submit.prevent="sendReinvite">
   <h4>重新邀请{{u.name(reinviteTarget.actorId)}}</h4>
   <p v-if="reinviteTarget.helperId!=='player'">这位角色由{{u.name(reinviteTarget.helperId)}}代邀，留言会先交给这位好友，再由好友决定是否重新联系对方。</p>
   <label>邀请留言（可选）<textarea ref="reinviteInput" v-model="reinviteNote" aria-label="邀请留言" maxlength="500" placeholder="留空发送默认邀请" rows="3" :disabled="roomBusy"/></label>
   <small>最多500字。{{reinviteTarget.helperId==='player'?'角色会结合留言重新决定是否参加，也可以再次拒绝。':'好友和受邀角色仍会各自决定是否同意。'}}</small>
   <div class="presets"><button type="submit" :disabled="roomBusy||space<1||!u.canReinvite(reinviteTarget.requestId,reinviteTarget.actorId)">发送邀请</button><button data-preview-nav type="button" :disabled="u.working" @click="cancelReinvite">取消</button></div>
  </form>
  <section v-if="u.lobby.requests.length" class="replies" aria-label="房间邀请记录"><h4>邀请记录</h4><article v-for="r in u.lobby.requests" :key="r.id"><strong>{{r.helperId==='player'?'我的邀请':'拜托'+u.name(r.helperId)+'代邀'}}</strong><p>你：{{r.input}}<template v-if="r.wantedId">（希望邀请{{u.name(r.wantedId)}}）</template></p><p>{{r.host?r.host.reply:'等待好友回应…'}}</p><small v-if="r.host&&!r.host.accepted">好友这次婉拒了，没有向其他人发出邀请。</small><small v-else-if="r.host&&!r.host.selectedIds.length">暂时没有合适的人选。</small><div v-for="id in r.host?.selectedIds||[]" :key="id" class="reply"><b>{{u.name(id)}}</b><span>{{r.guests.find(g=>g.id===id)?(r.guests.find(g=>g.id===id)!.accepted?'接受 · 已入座':'婉拒'):'等待回应'}}</span><p>{{r.guests.find(g=>g.id===id)?.reply}}</p><button v-if="u.canReinvite(r.id,id)" type="button" :aria-label="'重新邀请'+u.name(id)" :disabled="roomBusy||space<1" @click="beginReinvite(r.id,id,r.helperId)">重新邀请</button></div></article></section>
 </template>
 <p v-if="u.error" role="alert">{{u.error}}</p><p v-if="u.working" role="status">{{u.progress||'正在保存房间…'}} <button type="button" @click="u.cancel">停止请求</button></p>
 <button data-preview-nav type="button" @click="emit('back')">返回房间列表</button>
</section>
</template>
<style scoped>
.game-lobby{color:#dfedf5;min-width:0;display:grid;gap:14px}.game-lobby h3,.game-lobby h4,.game-lobby p{margin:0;line-height:1.7}.game-lobby p,.game-lobby small{font-size:12px;color:#b3c8d7}.game-lobby header span{font-size:12px;color:#a2bed1}.game-lobby form{display:grid;gap:12px;margin-top:12px}.game-lobby label{display:grid;gap:6px;font-size:13px}.game-lobby input,.game-lobby select,.game-lobby textarea{font:inherit;color:inherit;background:#0c2231;border:1px solid #547489;border-radius:8px;padding:10px;min-width:0;width:100%;box-sizing:border-box}.game-lobby .friend{display:flex;align-items:center;gap:8px}.game-lobby .friend input[type=checkbox]{width:auto;flex:0 0 auto!important;margin:0!important}.game-lobby .presets{display:flex;gap:8px;flex-wrap:wrap}.game-lobby button{border:1px solid #587d91;border-radius:9px;background:#16384d;color:inherit;padding:11px;font:inherit;white-space:normal;cursor:pointer}.game-lobby button:disabled{opacity:.45;cursor:default}.game-lobby .start{background:#305b6d}.game-lobby details,.replies article{border:1px solid #456274;border-radius:12px;padding:12px;background:#102c3bc4}.game-lobby .reinvite{border:1px solid #587d91;border-radius:12px;padding:14px;background:#102c3bc4}.game-lobby .reinvite h4{margin:0}.game-lobby summary{cursor:pointer;font-size:14px}.game-lobby details p{margin-top:8px}.seats{display:flex;gap:9px;flex-wrap:wrap}.seats>div{width:70px;display:grid;justify-items:center;gap:5px;font-size:12px}.seats>div>:first-child{width:38px;height:38px}.empty-seat span{border:1px dashed #557587;border-radius:50%;display:grid;place-items:center}.empty-seat{opacity:.65}.replies{display:grid;gap:10px}.reply{padding:9px 0;border-top:1px solid #45627466;font-size:12px}.reply span{float:right}.reply p{clear:both}.game-lobby [role=alert]{color:#ffb1ba}
</style>
