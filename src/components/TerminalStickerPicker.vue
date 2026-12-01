<script setup lang="ts">
import {computed,ref} from 'vue';
import type {TerminalSticker} from '../domain/terminalChat';
import TerminalStickerTile from './TerminalStickerTile.vue';
import TerminalIcon from './TerminalIcon.vue';
const props=defineProps<{stickers:TerminalSticker[];busy:boolean;importText:string;managing:boolean}>();
const emit=defineEmits<{'update:importText':[value:string];'update:managing':[value:boolean];select:[sticker:TerminalSticker];preview:[sticker:TerminalSticker];emoji:[value:string];import:[];remove:[name:string]}>();
const category=ref<'emoji'|'saved'|'gif'>('saved'),query=ref('');
const filtered=computed(()=>props.stickers.filter(s=>(props.managing||category.value!=='gif'||/\.gif(?:$|[?#])/i.test(s.url))&&s.name.toLocaleLowerCase().includes(query.value.toLocaleLowerCase().trim())));
const emojis=['😊','😂','🥰','😭','😡','👍','❤️','🎉','🥺','🤔','😎','😴','👏','🙏','✨','🌹','🙌','😅','🤣','🥳','💪','👀','🤝','💖'];
function changeCategory(value:'emoji'|'saved'|'gif'){category.value=value;query.value='';}
</script>
<template>
 <section class="pt-sticker-picker" aria-label="表情包面板">
  <header v-if="managing" class="pt-sticker-manager-heading"><strong>管理表情包 <small>{{stickers.length}} / 200</small></strong><button type="button" @click="emit('update:managing',false)">完成</button></header>
  <div v-if="managing" class="pt-sticker-import"><textarea :value="importText" aria-label="表情包名字和URL" rows="2" placeholder="每行一个：名字 + 图片URL" @input="emit('update:importText',($event.target as HTMLTextAreaElement).value)"/><div><small>同名导入会更新图片</small><button type="button" :disabled="busy||!importText.trim()" @click="emit('import')">导入并保存</button></div></div>
  <input v-if="managing||category!=='emoji'" v-model="query" class="pt-sticker-search" aria-label="搜索已收藏表情包" placeholder="搜索表情包">
  <div class="pt-sticker-scroll">
   <div v-if="category==='emoji'&&!managing" class="pt-emoji-grid"><button v-for="emoji in emojis" :key="emoji" type="button" :aria-label="'输入表情'+emoji" @click="emit('emoji',emoji)">{{emoji}}</button></div>
   <div v-else class="pt-sticker-tiles">
    <button v-if="!managing" type="button" class="pt-sticker-add" aria-label="管理表情包" title="添加和管理表情包" @click="emit('update:managing',true)"><TerminalIcon name="plus"/></button>
    <div v-for="sticker in filtered" :key="sticker.name" class="pt-sticker-cell">
     <TerminalStickerTile :sticker="sticker" :managing="managing" @select="emit('select',$event)" @preview="emit('preview',$event)"/>
     <template v-if="managing"><span class="pt-sticker-name" :title="sticker.name">{{sticker.name}}</span><button type="button" class="pt-sticker-remove" :aria-label="'移除表情包：'+sticker.name" :disabled="busy" @click="emit('remove',sticker.name)">×</button></template>
    </div>
   </div>
   <p v-if="(category!=='emoji'||managing)&&!filtered.length" class="pt-sticker-empty">{{query?'没有找到这个表情包':managing?'粘贴图片链接，添加喜欢的表情包':category==='gif'?'还没有 GIF，点＋添加':'点＋添加喜欢的表情包'}}</p>
  </div>
  <nav v-if="!managing" class="pt-sticker-categories" aria-label="表情包分类">
   <button type="button" aria-label="默认表情" :aria-pressed="category==='emoji'" @click="changeCategory('emoji')"><TerminalIcon name="smile"/><span>表情</span></button>
   <button type="button" aria-label="收藏表情包" :aria-pressed="category==='saved'" @click="changeCategory('saved')"><span class="pt-sticker-heart" aria-hidden="true">♡</span><span>收藏</span></button>
   <button type="button" aria-label="GIF表情包" :aria-pressed="category==='gif'" @click="changeCategory('gif')"><span class="pt-sticker-gif" aria-hidden="true">GIF</span><span>动图</span></button>
   <small>长按查看大图</small>
  </nav>
 </section>
</template>
<style src="../styles/terminal-stickers.css"></style>
