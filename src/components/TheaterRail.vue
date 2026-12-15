<script setup lang="ts">
import {provideTheaterRegex} from '../app/theaterRegex';
import TheaterContent from './TheaterContent.vue';
import {sessionTheaters} from '../domain/sessionSettings';
import {computed,ref,watch} from 'vue';
import TheaterScroll from './TheaterScroll.vue';
import type {ViewModel} from '../app/useWorkspace';
import ResizablePanel from './ResizablePanel.vue';
import GroupChatPhone from './GroupChatPhone.vue';
import SpiritDiaryView from './SpiritDiaryView.vue';
import {isSpiritDiary} from '../domain/spiritDiary';
import {fanficBody,fanficEnding,theaterRequirementError} from '../domain/theaterRequirements';
import TheaterForum from './TheaterForum.vue';
const props=defineProps<{w:ViewModel}>();
provideTheaterRegex(()=>props.w);
const settings=computed(()=>sessionTheaters(props.w.active,props.w.preferences));
const readingSettings=computed(()=>settings.value.filter(t=>t.slot!==2&&t.enabled));
const selectedRounds=ref<Record<number,string>>({});
const histories=computed(()=>{
 const slots=new Map<number,Array<{key:string;round:number;scene:ViewModel['theaters'][number]}>>();
 props.w.active?.turns.forEach((turn,index)=>{
  const variant=turn.variants[turn.selected];
  if(variant?.status!=='complete')return;
  for(const scene of variant.outcome?.theaters||[]){
   const entries=slots.get(scene.slot)||[];
   entries.unshift({key:turn.id+'/'+variant.id,round:index+1,scene:{...scene,round:index+1}});
   slots.set(scene.slot,entries);
  }
 });
 return slots;
});
function history(s:{slot:number;kind:string}){return (histories.value.get(s.slot)||[]).filter(entry=>entry.scene.kind===s.kind);}
function scenes(s:{slot:number;kind:string}){
 const entries=history(s),entry=entries.find(e=>e.key===selectedRounds.value[s.slot])||entries[0];
 return entry?[entry.scene]:props.w.theaters.filter(t=>t.slot===s.slot&&t.kind===s.kind);
}
function selectedRound(s:{slot:number;kind:string}){return history(s).some(e=>e.key===selectedRounds.value[s.slot])?selectedRounds.value[s.slot]:'';}
function selectRound(slot:number,event:Event){selectedRounds.value[slot]=(event.target as HTMLSelectElement).value;}
const opened=ref<number|null>(settings.value.find(t=>t.enabled&&t.slot!==2)?.slot??null);
watch(()=>props.w.active?.id,()=>{selectedRounds.value={};opened.value=settings.value.find(t=>t.enabled&&t.slot!==2)?.slot??null;});
</script>
<template><section class="theater-rail-content" aria-label="右侧小剧场">

  <div class="theater-windows">
    <section v-for="s in readingSettings" :key="JSON.stringify([w.active?.id,s.slot])" class="theater-window" :class="{expanded:opened===s.slot}"><button type="button" class="theater-collapse-toggle" :aria-expanded="opened===s.slot" @click="opened=opened===s.slot?null:s.slot"><span>{{s.title}}</span><span aria-hidden="true">{{opened===s.slot?'−':'+'}}</span></button><div v-show="opened===s.slot" class="theater-pane"><TheaterScroll :share-title="s.title+(s.kind==='forum'?' · 当前页':'')" :share-disabled="s.kind==='forum'?!w.theaterForum.length:!scenes(s).some(t=>t.content?.trim()||t.messages?.length||t.diary?.content?.trim())"><template v-if="s.kind!=='forum'&&history(s).length" #tools><select class="theater-history" :aria-label="s.title+'轮次'" :value="selectedRound(s)" @change="selectRound(s.slot,$event)"><option value="">最新 · 第{{history(s)[0]!.round}}轮</option><option v-for="entry in history(s)" :key="entry.key" :value="entry.key">第{{entry.round}}轮</option></select></template><ResizablePanel :key="scenes(s)[0]?.round" :preferences="w.preferences" :panel-key="'theater-'+s.slot" :label="s.title" :default-height="380">
      <TheaterForum v-if="s.kind==='forum'" :w="w" :title="s.title" />
      <GroupChatPhone v-else-if="s.kind==='group'" :scene="scenes(s)[0]" :title="s.title" :player-name="w.state?.player.name||w.active?.persona.name||''" />
      <SpiritDiaryView v-else-if="isSpiritDiary(s)" :scene="scenes(s)[0]" :title="s.title" />
      <template v-else>
        <template v-if="scenes(s)[0]">
          <template v-for="scene in scenes(s)" :key="scene.slot">
            <div v-if="scene.messages?.length" class="group-chat"><div v-for="(message,i) in scene.messages" :key="i"><strong>{{message.speaker}}</strong><TheaterContent :slot="scene.slot" :text="message.content" /></div></div>
            <TheaterContent :slot="scene.slot" v-if="scene.content" class="theater-prose" :text="scene.kind==='fanfic'?fanficBody(scene.content):scene.content" />
            <p v-if="scene.kind==='fanfic'&&fanficEnding(scene.content)" class="fanfic-end">END</p>
            <p v-if="scene.kind==='fanfic'&&theaterRequirementError(scene)" class="companion-incomplete" role="status">{{fanficEnding(scene.content)?'篇幅或完成标记不满足要求，尚未确认完篇。':'未收到结尾 END，尚未确认完篇，可能截断。'}}</p>
          </template>
        </template><p v-else class="empty">等待下一轮剧情完成后生成。</p>
      </template>
    </ResizablePanel></TheaterScroll></div></section>
  </div>
  <p v-if="!readingSettings.length" class="empty">小剧场已全部关闭，可以到设置中开启。</p>

</section></template>

<style scoped>.theater-history{width:auto;max-width:100%;min-width:130px;margin-left:auto;padding:4px 8px;font:inherit;color:inherit;background:transparent;border:1px solid var(--line,#b8b1a6);border-radius:6px}</style>
