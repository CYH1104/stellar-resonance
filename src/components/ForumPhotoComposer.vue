<script setup lang="ts">
import {ref} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {forumPhotoCategories,forumPhotoLimit,type ForumPhoto,type ForumPhotoCategory} from '../domain/forumPhotos';
const props=defineProps<{w:ViewModel;photos:ForumPhoto[];disabled?:boolean}>();
const open=ref(false),category=ref<ForumPhotoCategory>('scenery'),description=ref('');
async function generate(){await props.w.generateForumPhoto({category:category.value,description:description.value});}
</script>
<template><div class="forum-photo-composer"><button type="button" :aria-expanded="open" :disabled="disabled" @click="open=!open">▧ 日常配图</button><section v-if="open" aria-label="生成日常配图" class="forum-photo-generator"><label>照片主题<select v-model="category"><option v-for="c in forumPhotoCategories" :key="c.id" :value="c.id">{{c.name}}</option></select></label><label>想分享的画面<textarea v-model="description" maxlength="500" rows="2" placeholder="例如：夕阳下的湖面、刚出炉的草莓蛋糕、窗边打盹的橘猫" /></label><small>写实摄影，只生成日常景物。每次一张，最多9张。</small><p v-if="!w.forumImageReady">请先在 API 设置中配置终端图片接口。</p><div class="forum-photo-controls"><button type="button" :disabled="disabled||!!w.workingForumImage||!w.forumImageReady||!description.trim()||photos.length>=forumPhotoLimit" @click="generate">{{w.workingForumImage==='draft'?'正在生成…':'生成配图'}}</button><button v-if="w.workingForumImage==='draft'" type="button" @click="w.stopForumImage()">停止</button></div><p v-if="w.forumImagePost==='draft'&&w.forumImageError" role="alert">{{w.forumImageError}}</p></section></div></template>
<style scoped>.forum-photo-generator{display:grid;gap:12px;margin:12px 0;padding:14px;background:#0c1d2c55;border-radius:10px}.forum-photo-generator label{display:grid;gap:6px}.forum-photo-generator small{opacity:.7;font-size:11px}.forum-photo-controls{display:flex;gap:8px;flex-wrap:wrap}.forum-photo-generator p{font-size:12px;font-weight:400}.forum-photo-composer{margin:8px 0}</style>
