<script setup lang="ts">
import {computed,type UnwrapNestedRefs} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import type {usePersonalTerminal} from '../app/usePersonalTerminal';
import {useTerminalPersonaAvatar} from '../app/useTerminalPersonaAvatar';
import {forumProfile,forumPostsForActor} from '../domain/forumProfiles';
import ForumFeed from './ForumFeed.vue';
import CharacterAvatar from './CharacterAvatar.vue';
import TerminalIcon from './TerminalIcon.vue';
const props=defineProps<{w:ViewModel;u:UnwrapNestedRefs<ReturnType<typeof usePersonalTerminal>>;actorId:string}>();
const emit=defineEmits<{'edit-avatar':[];'open-post':[key:string]}>();
const self=computed(()=>props.actorId==='player');
const profile=computed(()=>props.w.active?forumProfile(props.w.active,props.actorId,props.w.state):{nickname:'',bio:''});
const postCount=computed(()=>props.w.active?forumPostsForActor(props.w.forum||[],props.w.active,props.actorId,props.w.state).length:0);
const personaAvatar=useTerminalPersonaAvatar(()=>props.w,()=>self.value),avatar=personaAvatar.src;
const displayAvatarStyle=computed(()=>props.u.t.avatar?props.u.avatarStyle:personaAvatar.style.value);
const code=computed(()=>props.u.boundCodes[props.actorId]||props.u.t.friends.find(f=>f.id===props.actorId)?.code||'剧情尚未提供');
</script>
<template><section class="pt-profile-page"><div class="pt-public-profile">
 <span v-if="self" class="pt-avatar pt-public-avatar"><img v-if="avatar" :src="avatar" :style="displayAvatarStyle" alt="我的头像"><TerminalIcon v-else name="user"/></span>
 <button v-else type="button" class="pt-avatar pt-public-avatar pt-edit-avatar" aria-label="修改好友头像" @click="emit('edit-avatar')"><CharacterAvatar :w="w" :id="actorId"/><span class="pt-avatar-pencil">✎</span></button>
 <h2>{{u.name(actorId)}}</h2><p class="pt-profile-nickname">论坛昵称 · {{profile.nickname||u.name(actorId)}}</p><p class="pt-profile-bio">{{profile.bio||'这个家伙很懒，还没有写个人简介喵~'}}</p><p class="pt-profile-code">终端码：{{code}}</p>
 <button v-if="!self" type="button" class="pt-primary pt-profile-message" :disabled="u.working||w.busy" @click="u.openChat(actorId)">发送消息</button>
 </div><div class="pt-profile-feed-heading"><h3>{{self?'我的论坛动态':'TA 的论坛动态'}}</h3><small>{{postCount}} 条</small></div><ForumFeed :w="w" :author-id="actorId" compact :title="self?'我的论坛动态':'TA 的论坛动态'" @open-post="emit('open-post',$event)"/></section></template>
