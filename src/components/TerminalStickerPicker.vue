<script setup lang="ts">
import {computed,ref,watch} from 'vue';
import {builtinStickers} from '../data/builtinStickers';
import type {TerminalSticker} from '../domain/terminalChat';
import TerminalStickerTile from './TerminalStickerTile.vue';
import StickerCacheStatus from './StickerCacheStatus.vue';
import TerminalIcon from './TerminalIcon.vue';
const props=defineProps<{stickers:TerminalSticker[];busy:boolean;importText:string;managing:boolean}>();
const emit=defineEmits<{'update:importText':[value:string];'update:managing':[value:boolean];select:[sticker:TerminalSticker];preview:[sticker:TerminalSticker];emoji:[value:string];import:[];remove:[name:string];'remove-many':[names:string[]]}>();
const category=ref<'emoji'|'builtin'|'saved'|'gif'>(props.stickers.length?'saved':'builtin'),query=ref('');
const library=computed(()=>!props.managing&&category.value==='builtin'?builtinStickers():props.stickers);
const filtered=computed(()=>library.value.filter(s=>(props.managing||category.value!=='gif'||/\.gif(?:$|[?#])/i.test(s.url))&&s.name.toLocaleLowerCase().includes(query.value.toLocaleLowerCase().trim())));
const selected=ref<string[]>([]),confirming=ref(false);
const allSelected=computed(()=>filtered.value.length>0&&filtered.value.every(s=>selected.value.includes(s.name)));
function toggle(name:string){confirming.value=false;selected.value=selected.value.includes(name)?selected.value.filter(n=>n!==name):[...selected.value,name];}
function selectAll(){confirming.value=false;const names=new Set(filtered.value.map(s=>s.name));selected.value=allSelected.value?selected.value.filter(n=>!names.has(n)):[...new Set([...selected.value,...names])];}
watch(()=>props.managing,()=>{selected.value=[];confirming.value=false;});
watch(()=>props.stickers.map(s=>s.name),names=>{selected.value=selected.value.filter(n=>names.includes(n));confirming.value=false;});
function removeSelected(){if(props.busy||!selected.value.length)return;emit('remove-many',[...selected.value]);confirming.value=false;}
const emojis=['😊','😂','🥰','😭','😡','👍','❤️','🎉','🥺','🤔','😎','😴','👏','🙏','✨','🌹','🙌','😅','🤣','🥳','💪','👀','🤝','💖'];
function changeCategory(value:'emoji'|'builtin'|'saved'|'gif'){category.value=value;query.value='';}
</script>
<template>
 <section class="pt-sticker-picker" :class="{'is-managing':managing}" aria-label="表情包面板">
  <header v-if="managing" class="pt-sticker-manager-heading"><strong>管理表情包 <small>{{stickers.length}} 个</small></strong><button type="button" @click="emit('update:managing',false)">完成</button></header>
  <small v-if="managing" class="pt-sticker-empty">收藏在本机同一账号的所有存档中共享。每次最多导入 200 个。</small>
  <div v-if="managing" class="pt-sticker-import"><textarea :value="importText" aria-label="表情包名字和URL" rows="2" placeholder="每行一个：名字 + 图片URL" @input="emit('update:importText',($event.target as HTMLTextAreaElement).value)"/><div><small>同名导入会更新图片</small><button type="button" :disabled="busy||!importText.trim()" @click="emit('import')">导入并保存</button></div></div>
  <input v-if="managing||category!=='emoji'" v-model="query" class="pt-sticker-search" aria-label="搜索表情包" placeholder="搜索表情包">
  <div v-if="managing" class="pt-sticker-bulk" role="group" aria-label="批量管理收藏表情">
   <button type="button" :disabled="busy||!filtered.length" @click="selectAll">{{allSelected?'取消全选':'全选当前结果'}}</button><span>已选 {{selected.length}} 个</span><button type="button" :disabled="busy||!selected.length" @click="confirming=true">删除所选</button>
   <div v-if="confirming" role="alert"><p>从所有存档移除所选 {{selected.length}} 个收藏表情？已发送的消息图片仍会保留。</p><button type="button" :disabled="busy" @click="removeSelected">确认删除</button><button type="button" :disabled="busy" @click="confirming=false">取消</button></div>
  </div>
  <div class="pt-sticker-scroll">
   <div v-if="category==='emoji'&&!managing" class="pt-emoji-grid"><button v-for="emoji in emojis" :key="emoji" type="button" :aria-label="'输入表情'+emoji" @click="emit('emoji',emoji)">{{emoji}}</button></div>
   <div v-else class="pt-sticker-tiles">
    <button v-if="!managing" type="button" class="pt-sticker-add" aria-label="管理表情包" title="添加和管理表情包" @click="emit('update:managing',true)"><TerminalIcon name="plus"/></button>
    <div v-for="sticker in filtered" :key="sticker.name" class="pt-sticker-cell">
     <label v-if="managing" class="pt-sticker-select"><input type="checkbox" :aria-label="'选择收藏：'+sticker.name" :checked="selected.includes(sticker.name)" :disabled="busy" @change="toggle(sticker.name)">选择</label>
     <TerminalStickerTile :sticker="sticker" :disabled="busy" :managing="managing" @select="emit('select',$event)" @preview="emit('preview',$event)"/>
     <template v-if="managing"><span class="pt-sticker-name" :title="sticker.name">{{sticker.name}}</span><button type="button" class="pt-sticker-remove" :aria-label="'移除表情包：'+sticker.name" :disabled="busy" @click="emit('remove',sticker.name)">×</button></template>
    </div>
   </div>
   <p v-if="(category!=='emoji'||managing)&&!filtered.length" class="pt-sticker-empty">{{query?'没有找到这个表情包':managing?'粘贴图片链接，添加喜欢的表情包':category==='gif'?'还没有 GIF，点＋添加':'点＋添加喜欢的表情包'}}</p>
  </div>
  <StickerCacheStatus :stickers="library"/>
  <nav v-if="!managing" class="pt-sticker-categories" aria-label="表情包分类">
   <button type="button" aria-label="默认表情" :aria-pressed="category==='emoji'" @click="changeCategory('emoji')"><TerminalIcon name="smile"/><span>表情</span></button>
   <button type="button" aria-label="内置表情包" :aria-pressed="category==='builtin'" @click="changeCategory('builtin')"><span aria-hidden="true">▧</span><span>内置</span></button>
   <button type="button" aria-label="收藏表情包" :aria-pressed="category==='saved'" @click="changeCategory('saved')"><span class="pt-sticker-heart" aria-hidden="true">♡</span><span>收藏</span></button>
   <button type="button" aria-label="GIF表情包" :aria-pressed="category==='gif'" @click="changeCategory('gif')"><span class="pt-sticker-gif" aria-hidden="true">GIF</span><span>动图</span></button>
   <small>长按查看大图</small>
  </nav>
 </section>
</template>
<style src="../styles/terminal-stickers.css"></style>

<style scoped>
#academy-workspace .pt .pt-sticker-picker.is-managing{height:auto;max-height:min(620px,68dvh);overflow:auto;flex-shrink:1;overscroll-behavior:contain}
#academy-workspace .pt .pt-sticker-picker.is-managing .pt-sticker-scroll{flex:none;overflow:visible;min-height:120px}
#academy-workspace .pt .pt-sticker-picker.is-managing>*{flex-shrink:0}
.pt-sticker-bulk{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:8px 9px}.pt-sticker-bulk [role=alert]{flex-basis:100%}.pt-sticker-select{display:flex;gap:4px;align-items:center;font-size:12px}.pt-sticker-select input{width:auto!important;margin:0}</style>
