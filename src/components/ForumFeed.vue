<script setup lang="ts">
import {hasForumAIResponse} from '../domain/forumReplyRouting';
import {provideTheaterRegex} from '../app/theaterRegex';
import DismissibleNotice from './DismissibleNotice.vue';
import ForumMedia from './ForumMedia.vue';
import ForumPhotoGallery from './ForumPhotoGallery.vue';
import ForumActorAvatar from './ForumActorAvatar.vue';
import ForumComposer from './ForumComposer.vue';
import ForumCommentRow from './ForumCommentRow.vue';
import {forumCommentRows,forumCommentThreads,forumReplyDraftKey,type ForumCommentThread,type ForumCommentRow as CommentRow} from '../domain/forumThreads';
import {visibleForumReplies} from '../domain/terminalForum';
import {forumLikeCount} from '../domain/forumLikes';
import {forumPostsForActor,forumDisplayName,forumAuthorId} from '../domain/forumProfiles';
import type {ForumDraft} from '../domain/forumData';
import type {ForumPost} from '../domain/contracts';
import {computed,ref,watch,nextTick,onMounted,onBeforeUnmount} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
const props=defineProps<{w:ViewModel;standalone?:boolean;title?:string;authorId?:string;compact?:boolean;openPostKey?:string}>();
const emit=defineEmits<{'open-post':[key:string];'manage-stickers':[]}>();
provideTheaterRegex(()=>props.w);
const pageLoading=ref(false),pageError=ref(''),loadingHeight=ref(0);let loadSequence=0;
const commentPage=ref<Record<string,number>>({}),newUpdates=ref(false),firstKey=ref('');
const root=ref<HTMLElement>(),pageStart=ref(0),expanded=ref<Record<string,boolean>>({}),composing=ref(false);
const feed=computed(()=>props.authorId&&props.w.active?forumPostsForActor(props.w.forum,props.w.active,props.authorId,props.w.state):props.w.forum);
const posts=computed(()=>{const index=firstKey.value?feed.value.findIndex(p=>p.key===firstKey.value):-1;const start=index>=0?index:pageStart.value;return feed.value.slice(start,start+10);});
const targets=ref<Record<string,string|undefined>>({}),childLimits=ref<Record<string,number>>({});
const threadViews=computed(()=>Object.fromEntries(posts.value.map(post=>{
 const rows=forumCommentRows(post.comments||[],replies(post.key)),all=forumCommentThreads(rows,post.id),start=(commentPage.value[post.key]||0)*10;
 return [post.key,{rows,all,page:all.slice(start,start+10)}];
})));
const childKey=(key:string,id:string)=>JSON.stringify([key,id]);
const children=(key:string,thread:ForumCommentThread)=>thread.replies.slice(0,childLimits.value[childKey(key,thread.root.id)]||2);
const targetRow=(key:string,id?:string)=>threadViews.value[key]?.rows.find(r=>r.id===id);
const replyDraftKey=(key:string)=>forumReplyDraftKey(key,targets.value[key]);
const replyLabel=(key:string)=>{const target=targetRow(key,targets.value[key]);return target?'回复 '+author(target):'我的评论';};
const canRetry=(key:string,row:CommentRow)=>row.user&&props.w.terminalForumAIEnabled&&!hasForumAIResponse(replies(key),key,row.id);
function moreReplies(key:string,id:string){const k=childKey(key,id);childLimits.value[k]=(childLimits.value[k]||2)+10;}
let focusPost='';
async function focusComposer(){const key=focusPost;if(!key||pageLoading.value)return;focusPost='';await nextTick();root.value?.querySelector<HTMLElement>('[data-post-key="'+CSS.escape(key)+'"] .forum-inline-reply .forum-draft-input textarea')?.focus({preventScroll:true});}
function chooseReply(key:string,row:CommentRow){focusPost=key;targets.value[key]=row.id;void focusComposer();}
function cancelReply(key:string){focusPost='';targets.value[key]=undefined;}
watch(pageLoading,value=>{if(!value)void focusComposer();});
function commentMove(key:string,direction:number){commentPage.value[key]=Math.max(0,(commentPage.value[key]||0)+direction);}
function latest(){firstKey.value='';newUpdates.value=false;void jump('latest');}
const stickers=computed(()=>props.w.savedStickers);
const disabled=computed(()=>pageLoading.value||!!pageError.value||props.w.busy||props.w.workingMemory||props.w.backupWorking||props.w.workingForumAction||props.w.workingForumActivity||!!props.w.workingForumImage||!!props.w.workingForumReply);
const replies=(key:string)=>props.w.active?visibleForumReplies(props.w.active,key):[];
const draft=(key:string):ForumDraft=>props.w.active?.forumDrafts?.[key]||{text:''};
const saveDraft=(key:string,value:ForumDraft)=>void props.w.saveForumDraft(key,value,props.w.active?.id);
const author=(post:Pick<ForumPost,'authorId'|'authorName'>)=>props.w.active?forumDisplayName(props.w.active,post,props.w.state):post.authorName;
const identity=(post:Pick<ForumPost,'authorId'|'authorName'>)=>props.w.active?forumAuthorId(props.w.active,post,props.w.state):post.authorId;
let container:HTMLElement|undefined,busy=false;
function scrollContainers(){const panel=root.value;return [panel?.closest<HTMLElement>('.pt-screen'),panel?.closest<HTMLElement>('.theater-scroll-body'),panel?.closest<HTMLElement>('.resizable-panel-body'),panel].filter((e):e is HTMLElement=>!!e);}
async function page(direction:-1|1){void props.w.flushForumDrafts?.().catch(()=>{});if(firstKey.value){const i=feed.value.findIndex(p=>p.key===firstKey.value);if(i>=0)pageStart.value=i;firstKey.value='';}if(busy||direction<0&&pageStart.value===0||direction>0&&pageStart.value+10>=feed.value.length)return;busy=true;pageStart.value=Math.max(0,Math.min(Math.max(0,Math.floor((feed.value.length-1)/10)*10),pageStart.value+direction*10));await nextTick();for(const e of scrollContainers())e.scrollTop=direction>0?2:Math.max(1,e.scrollHeight-e.clientHeight-2);setTimeout(()=>busy=false,160);}
function wheel(e:WheelEvent){if(props.compact||pageLoading.value)return;const el=scrollContainers().find(e=>e.scrollHeight>e.clientHeight+2)||container;if(!el)return;if(e.deltaY>0&&el.scrollHeight-el.scrollTop-el.clientHeight<35)void page(1);else if(e.deltaY<0&&el.scrollTop<35)void page(-1);}
async function jump(kind:string){firstKey.value='';newUpdates.value=false;pageStart.value=kind==='earliest'?Math.max(0,Math.floor((feed.value.length-1)/10)*10):0;await nextTick();for(const e of scrollContainers())e.scrollTop=kind==='earliest'?e.scrollHeight:0;}
async function openPost(key?:string){firstKey.value='';newUpdates.value=false;if(!key)return;const index=feed.value.findIndex(p=>p.key===key);if(index<0)return;pageStart.value=Math.floor(index/10)*10;expanded.value[key]=true;await nextTick();root.value?.querySelector<HTMLElement>('[data-post-key="'+CSS.escape(key)+'"]')?.scrollIntoView({block:'nearest'});}
function comments(key:string){if(props.compact)emit('open-post',key);else expanded.value[key]=!expanded.value[key];}
async function publish(){const key=await props.w.publishForumPost({...draft('new-post')});if(key){composing.value=false;await openPost(key);}}
async function reply(key:string){
 const target=targets.value[key],value={...draft(replyDraftKey(key))};
 if(await props.w.replyToForum(key,value.text,value.sticker,target)){
  const view=threadViews.value[key],thread=view?.all.find(t=>t.root.id===target||t.replies.some(r=>r.id===target));
  if(thread)childLimits.value[childKey(key,thread.root.id)]=thread.replies.length;
  targets.value[key]=undefined;
 }
}
let touchY=0;const touchStart=(e:TouchEvent)=>{touchY=e.touches[0]?.clientY||0;};const touchEnd=(e:TouchEvent)=>wheel({deltaY:touchY-(e.changedTouches[0]?.clientY||touchY)} as WheelEvent);
onMounted(()=>{container=root.value?.closest<HTMLElement>('.pt-screen')||root.value?.closest<HTMLElement>('.theater-scroll-body')||root.value;container?.addEventListener('wheel',wheel,{passive:true});container?.addEventListener('touchstart',touchStart,{passive:true});container?.addEventListener('touchend',touchEnd,{passive:true});void openPost(props.openPostKey);});
onBeforeUnmount(()=>{void props.w.flushForumDrafts?.().catch(()=>{});container?.removeEventListener('wheel',wheel);container?.removeEventListener('touchstart',touchStart);container?.removeEventListener('touchend',touchEnd);});
watch(()=>[props.w.active?.id,props.authorId],()=>{pageStart.value=0;expanded.value={};composing.value=false;targets.value={};childLimits.value={};});
watch(()=>feed.value[0]?.key,(key,old)=>{if(!old||!key)return;if(!firstKey.value)firstKey.value=old;newUpdates.value=true;});
watch(()=>props.openPostKey,key=>void openPost(key));
watch(pageStart,()=>{expanded.value={};commentPage.value={};},{flush:'sync'});
const loadPlan=computed(()=>{
 const keys=posts.value.map(p=>p.key),commentIds:Record<string,string[]>={},draftKeys:string[]=[];
 for(const key of keys)if(expanded.value[key]){
  commentIds[key]=(threadViews.value[key]?.page||[]).flatMap(t=>[t.root.id,...children(key,t).map(c=>c.id)]);
  draftKeys.push(replyDraftKey(key));
 }
 return {keys,commentIds,draftKeys};
});
watch(()=>[props.w.active?.id,JSON.stringify(loadPlan.value)],async()=>{
  if(!props.w.loadForumPage)return;
  const sequence=++loadSequence,positions=scrollContainers().map(el=>({el,top:el.scrollTop}));loadingHeight.value=Math.max(loadingHeight.value,root.value?.getBoundingClientRect().height||0);pageLoading.value=true;pageError.value='';
  try{await props.w.loadForumPage(loadPlan.value.keys,{},loadPlan.value);}
  catch(e){if(sequence===loadSequence)pageError.value=e instanceof Error?e.message:'论坛读取失败';}
  finally{if(sequence===loadSequence){pageLoading.value=false;await nextTick();if(sequence===loadSequence){loadingHeight.value=0;await nextTick();for(const {el,top} of positions)el.scrollTop=top;}}}
},{immediate:true,flush:'sync'});

</script>
<template><section ref="root" :style="loadingHeight?{minHeight:loadingHeight+'px'}:undefined" class="forum-panel" :class="{'standalone-forum':standalone,'compact-forum':compact}" aria-label="论坛动态" @forum-page="jump(($event as CustomEvent).detail)">
  <header v-if="!compact" class="rail-heading"><div><p class="eyebrow">IN-WORLD / 论坛</p><h2>{{title||'星际论坛'}}</h2></div><span class="tag">{{feed.length}} 条</span></header>
  <p v-if="w.storageStatus==='failed'" role="alert">论坛内容保存失败，草稿仍在。<button type="button" @click="w.flushForumDrafts().catch(()=>{})">重试保存</button></p><div v-if="!compact" class="forum-publish"><button type="button" :aria-expanded="composing" @click="composing=!composing">发布动态</button><ForumComposer v-if="composing&&!pageLoading&&!pageError" :w="w" allow-photos :model-value="draft('new-post')" :stickers="stickers" label="新的动态" submit-label="发布动态" :max="3000" :disabled="disabled" @update:model-value="saveDraft('new-post',$event)" @submit="publish" @manage-stickers="emit('manage-stickers')" /></div>
  <button v-if="newUpdates" type="button" @click="latest">有新动态，点击查看</button><div class="forum-feed"><button v-if="pageStart>0" class="history-page-link" @click="page(-1)">查看更新 10 条</button>
    <p v-if="pageLoading" role="status">正在读取动态…</p><p v-if="pageError" role="alert">{{pageError}}</p><article v-for="post in (pageLoading||pageError?[]:posts)" :key="post.key" :data-post-key="post.key" class="forum-post">
      <header class="forum-author"><ForumActorAvatar :w="w" :id="identity(post)||post.authorId" :name="post.authorName"/><div><strong>{{author(post)}}</strong><small class="forum-post-meta">{{post.time|| (post.createdAt?new Date(post.createdAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'校园动态')}}</small></div><span v-if="w.preferences.mode==='demo'" class="tag">演示</span></header>
      <span v-if="post.topic" class="topic-link">#{{post.topic}}#</span><ForumMedia :stickers="stickers" class="forum-body" :text="post.content" :sticker="post.sticker" />
      <ForumPhotoGallery v-if="post.photos?.length" :photos="post.photos" :busy="w.workingForumImage===post.key" :can-retry="w.forumImageReady&&!disabled" @retry="w.retryForumPhoto(post.key,$event)"/><p v-if="w.forumImagePost===post.key&&w.forumImageError" class="forum-photo-error" role="alert">{{w.forumImageError}}</p><div class="forum-actions"><button v-if="compact" type="button" @click="emit('open-post',post.key)">查看原帖</button><button :class="{liked:w.active?.forumActivity?.[post.key]?.liked}" :aria-pressed="!!w.active?.forumActivity?.[post.key]?.liked" :disabled="disabled" @click="w.toggleForumLike(post.key)">{{w.active?.forumActivity?.[post.key]?.liked?'♥ 已赞':'♡ 点赞'}} {{w.active?forumLikeCount(w.active,post):0}}</button><button :aria-expanded="!compact&&!!expanded[post.key]" @click="comments(post.key)">评论 {{(post.comments?.length||0)+(replies(post.key).length||0)}}</button></div>
      <section v-if="!compact&&expanded[post.key]" class="forum-comments" :aria-label="author(post)+'动态的评论'">
        <ForumComposer v-if="!targets[post.key]" :model-value="draft(replyDraftKey(post.key))" :stickers="stickers" :label="replyLabel(post.key)" :submit-label="targets[post.key]?'发表回复':'发表评论'" :disabled="disabled" @update:model-value="saveDraft(replyDraftKey(post.key),$event)" @submit="reply(post.key)" @manage-stickers="emit('manage-stickers')" />
        <div class="forum-comments-heading">全部评论</div>
        <div v-for="thread in threadViews[post.key].page" :key="thread.root.id" class="forum-comment-thread">
          <ForumCommentRow :w="w" :row="thread.root" :disabled="disabled" :retry="canRetry(post.key,thread.root)" @reply="chooseReply(post.key,thread.root)" @retry="w.retryForumReply(post.key,thread.root.id)"><div v-if="targets[post.key]===thread.root.id" class="forum-inline-reply"><div class="forum-reply-target"><span>{{replyLabel(post.key)}}</span><button type="button" :disabled="disabled" @click="cancelReply(post.key)">取消回复</button></div><ForumComposer :model-value="draft(replyDraftKey(post.key))" :stickers="stickers" :label="replyLabel(post.key)" :submit-label="targets[post.key]?'发表回复':'发表评论'" :disabled="disabled" @update:model-value="saveDraft(replyDraftKey(post.key),$event)" @submit="reply(post.key)" @manage-stickers="emit('manage-stickers')" /></div></ForumCommentRow>
          <div v-if="thread.replies.length" class="forum-child-replies">
            <ForumCommentRow v-for="comment in children(post.key,thread)" :key="comment.id" :w="w" :row="comment" :target="targetRow(post.key,comment.replyTo)" nested :disabled="disabled" :retry="canRetry(post.key,comment)" @reply="chooseReply(post.key,comment)" @retry="w.retryForumReply(post.key,comment.id)"><div v-if="targets[post.key]===comment.id" class="forum-inline-reply"><div class="forum-reply-target"><span>{{replyLabel(post.key)}}</span><button type="button" :disabled="disabled" @click="cancelReply(post.key)">取消回复</button></div><ForumComposer :model-value="draft(replyDraftKey(post.key))" :stickers="stickers" :label="replyLabel(post.key)" :submit-label="targets[post.key]?'发表回复':'发表评论'" :disabled="disabled" @update:model-value="saveDraft(replyDraftKey(post.key),$event)" @submit="reply(post.key)" @manage-stickers="emit('manage-stickers')" /></div></ForumCommentRow>
            <div class="forum-thread-controls"><button v-if="children(post.key,thread).length<thread.replies.length" type="button" @click="moreReplies(post.key,thread.root.id)">共 {{thread.replies.length}} 条回复，{{children(post.key,thread).length>2?'继续展开':'展开查看'}}</button><button v-if="children(post.key,thread).length>2" type="button" @click="childLimits[childKey(post.key,thread.root.id)]=2">收起回复</button></div>
          </div>
        </div>
        <div class="forum-comment-pages"><button v-if="commentPage[post.key]" type="button" @click="commentMove(post.key,-1)">上一页评论</button><button v-if="((commentPage[post.key]||0)+1)*10<threadViews[post.key].all.length" type="button" @click="commentMove(post.key,1)">查看后10条评论</button></div><p v-if="w.workingForumReply===post.key" role="status">角色／NPC 正在回复… <button type="button" @click="w.stopForumReply()">停止回复</button></p><DismissibleNotice v-if="w.forumReplyPost===post.key" :message="w.forumReplyError" error />
        <button v-if="post.authorId==='player'&&post.key==='forum/player/'+post.id&&w.terminalForumAIEnabled&&!hasForumAIResponse(replies(post.key),post.key,post.id)&&w.workingForumReply!==post.key" type="button" :disabled="disabled" @click="w.retryForumReply(post.key,post.id)">获取帖子回复</button>
        <p v-if="post.authorId==='player'&&!w.terminalForumAIEnabled" class="forum-reply-hint">开启手机终端并配置终端 API 后，发帖和评论会自动收到回复。</p>
        
      </section>
    </article>
    <button v-if="pageStart+10<feed.length" class="history-page-link" @click="page(1)">查看更早 10 条</button><div v-if="!feed.length" class="forum-empty"><span aria-hidden="true">✦</span><h3>{{authorId?'还没有发布动态':'这里也有故事。'}}</h3><p v-if="!authorId">完成剧情或发布第一条动态后，内容会显示在这里。</p></div>
  </div>
<small class="forum-avatar-credits"><a href="/assets/forum-animal-v1-credits.html" target="_blank" rel="noopener">小动物头像 · OpenMoji / reganjiang</a></small></section></template>
<style scoped>.forum-panel{overflow-anchor:none}.forum-publish{margin-bottom:12px}.forum-publish>button{margin-bottom:8px}.forum-comment{padding:8px 0;border-bottom:1px solid var(--line,#ddd)}.forum-comment>strong{font-size:.9em}.forum-comment>small{margin-left:6px;opacity:.65}.compact-forum .forum-post{padding:14px 0}.compact-forum .forum-body{font-size:13px}.forum-comment-thread{border-bottom:1px solid var(--line,#ddd);padding-bottom:8px}.forum-child-replies{margin:0 0 8px 38px;padding:4px 12px;background:color-mix(in srgb,currentColor 5%,transparent);border-radius:6px;min-width:0}.forum-thread-controls{display:flex;gap:14px;flex-wrap:wrap}.forum-thread-controls button,.forum-reply-target button{background:transparent;border:0;color:inherit;font-size:12px;padding:6px 0;opacity:.8}.forum-reply-target{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:6px;font-size:13px;overflow-wrap:anywhere}@media(max-width:480px){.forum-child-replies{margin-left:30px;padding:4px 10px}}</style>
