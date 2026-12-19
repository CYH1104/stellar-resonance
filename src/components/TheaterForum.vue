<script setup lang="ts">
import {openTerminalStickers} from '../app/terminalNavigation';
import {computed,ref,watch} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import ForumComposer from './ForumComposer.vue';
import DismissibleNotice from './DismissibleNotice.vue';
import {visibleForumReplies} from '../domain/terminalForum';
import type {ForumDraft} from '../domain/forumData';
import ForumMedia from './ForumMedia.vue';
import {forumBaseLikes} from '../domain/forumLikes';
const props=defineProps<{w:ViewModel;title:string}>();
const page=ref(0),expanded=ref<Record<string,boolean>>({});
const replies=(key:string)=>props.w.active?visibleForumReplies(props.w.active,key):[];
const draft=(key:string):ForumDraft=>props.w.active?.forumDrafts?.[key]||{text:''};
const disabled=computed(()=>props.w.busy||props.w.workingMemory||props.w.backupWorking||props.w.workingForumAction||props.w.workingForumActivity||!!props.w.workingForumReply);
async function submit(key:string){const value={...draft(key)};await props.w.replyToForum(key,value.text,value.sticker);}
const posts=computed(()=>props.w.theaterForum.slice(page.value*10,page.value*10+10));
watch(()=>props.w.active?.id,()=>{page.value=0;expanded.value={};});
</script>
<template><section class="forum-panel theater-only-forum" aria-label="小剧场论坛">
 <header class="rail-heading"><div><p class="eyebrow">IN-WORLD / 小剧场</p><h2>{{title}}</h2></div><span>{{w.theaterForum.length}} 条</span></header>
 <button v-if="page" type="button" @click="page--">查看更新 10 条</button>
 <article v-for="post in posts" :key="post.key" :data-post-key="post.key" class="forum-post">
  <header class="forum-author"><div><strong>{{post.authorName}}</strong><small>{{[post.type,post.time].filter(Boolean).join(' · ')}}</small></div></header>
  <span v-if="post.topic" class="topic-link">#{{post.topic}}#</span><ForumMedia :text="post.content" :sticker="post.sticker"/>
  <div class="forum-actions"><span>♡ 点赞 {{w.active?forumBaseLikes(w.active,post,post.key):0}}</span><button type="button" :aria-expanded="!!expanded[post.key]" @click="expanded[post.key]=!expanded[post.key]">评论 {{(post.comments?.length||0)+replies(post.key).length}}</button></div>
  <section v-if="expanded[post.key]" class="forum-comments"><div v-for="comment in post.comments" :key="comment.id" class="forum-comment"><strong>{{comment.authorName}}</strong><ForumMedia :text="comment.content" :sticker="comment.sticker" comment/></div><div v-for="comment in replies(post.key)" :key="comment.id" class="forum-comment"><strong>{{comment.authorName||(w.active?.persona.name||'我')}}</strong><ForumMedia :text="comment.text" :stickers="w.savedStickers" :sticker="comment.sticker" comment/><button v-if="comment.kind!=='ai'&&w.preferences.forumReplyEnabled&&!replies(post.key).some(r=>r.kind==='ai'&&r.replyTo===comment.id)" type="button" :disabled="disabled" @click="w.retryForumReply(post.key,comment.id)">获取 AI 回复</button></div><p v-if="w.workingForumReply===post.key" role="status">角色／NPC 正在回复… <button type="button" @click="w.stopForumReply()">停止回复</button></p><DismissibleNotice v-if="w.forumReplyPost===post.key" :message="w.forumReplyError" error/><p v-if="!w.preferences.forumReplyEnabled" class="rail-note">自动回复已关闭，可在 API 设置中开启小剧场论坛回复。</p><ForumComposer :model-value="draft(post.key)" :stickers="w.savedStickers" label="小剧场论坛评论" submit-label="发表评论" :disabled="disabled" @update:model-value="w.saveForumDraft(post.key,$event,w.active?.id)" @submit="submit(post.key)" @manage-stickers="w.active&&openTerminalStickers(w.active.id)"/></section>
 </article><button v-if="(page+1)*10<w.theaterForum.length" type="button" @click="page++">查看更早 10 条</button><p v-if="!w.theaterForum.length">剧情推进后，这里会出现新的小剧场。</p>
</section></template>
