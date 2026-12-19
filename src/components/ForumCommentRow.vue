<script setup lang="ts">
import ForumMedia from './ForumMedia.vue';
import ForumActorAvatar from './ForumActorAvatar.vue';
import {forumAuthorId,forumDisplayName} from '../domain/forumProfiles';
import type {ForumCommentRow} from '../domain/forumThreads';
import type {ViewModel} from '../app/useWorkspace';
const props=defineProps<{w:ViewModel;row:ForumCommentRow;target?:ForumCommentRow;disabled:boolean;retry?:boolean;nested?:boolean}>();
defineEmits<{reply:[];retry:[]}>();
const name=(row:ForumCommentRow)=>props.w.active?forumDisplayName(props.w.active,row,props.w.state):row.authorName;
const identity=()=>props.w.active?forumAuthorId(props.w.active,props.row,props.w.state):props.row.authorId;
</script>
<template><div class="forum-comment" :class="{'forum-nested-comment':nested}" :data-comment-id="row.id">
 <ForumActorAvatar v-if="!nested" :w="w" :id="identity()||row.authorId" :name="row.authorName"/>
 <div class="forum-comment-main"><div class="forum-comment-by"><ForumActorAvatar v-if="nested" class="forum-reply-avatar" :w="w" :id="identity()||row.authorId" :name="row.authorName"/><strong>{{name(row)}}</strong><span v-if="nested&&target"> 回复 <strong>{{name(target)}}</strong></span></div>
  <ForumMedia :text="row.text" :stickers="w.savedStickers" :sticker="row.sticker" comment/>
  <div class="forum-comment-tools"><button type="button" :disabled="disabled" :aria-label="'回复 '+name(row)" @click="$emit('reply')">回复</button><button v-if="retry" type="button" :disabled="disabled" @click="$emit('retry')">获取 AI 回复</button></div>
  <slot/>
 </div>
</div></template>
<style scoped>
.forum-reply-avatar{display:inline-flex;vertical-align:middle;width:20px!important;height:20px!important;min-width:20px;overflow:hidden;border-radius:50%;margin-right:6px;background:#23455c;align-items:center;justify-content:center;font-size:10px}.forum-reply-avatar :deep(img),.forum-reply-avatar :deep(svg){width:100%;height:100%;object-fit:cover}.forum-comment{padding:12px 0}.forum-comment-main{min-width:0;flex:1}.forum-comment-by{font-size:.9em;overflow-wrap:anywhere}.forum-comment-by>span{opacity:.85}.forum-comment-tools{display:flex;gap:12px;margin-top:2px}.forum-comment-tools button{border:0;background:transparent;padding:4px 0;font-size:12px;color:inherit;opacity:.7}.forum-comment-tools button:hover{opacity:1}.forum-nested-comment{padding:8px 0;border:0!important}.forum-nested-comment :deep(.forum-media){margin-top:3px}
#academy-workspace .pt .forum-comment-tools button{border:0!important;border-radius:0!important;background:transparent!important;padding:4px 0!important;min-height:30px;font-size:12px!important}
#academy-workspace .pt .pt-forum-app .forum-nested-comment{padding:6px 0;border-bottom:0}
#academy-workspace .pt .pt-forum-app .forum-comment-by{font-size:12px;color:#9dc7de;line-height:1.6}
#academy-workspace .pt .pt-forum-app .forum-comment-by strong{font-weight:500}
</style>
