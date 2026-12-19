<script setup lang="ts">
import {computed,ref,watch} from 'vue';
import ForumDraftInput from './ForumDraftInput.vue';
import type {ForumPhoto} from '../domain/forumPhotos';
import ForumPhotoComposer from './ForumPhotoComposer.vue';
import type {ViewModel} from '../app/useWorkspace';
import TerminalStickerTile from './TerminalStickerTile.vue';
import TerminalChatOverlay from './TerminalChatOverlay.vue';
import StickerCacheStatus from './StickerCacheStatus.vue';
import TerminalStickerImage from './TerminalStickerImage.vue';
import type {ForumDraft} from '../domain/forumData';
import {availableStickers,type TerminalSticker} from '../domain/terminalChat';
const props=withDefaults(defineProps<{w?:ViewModel;allowPhotos?:boolean;modelValue:ForumDraft;stickers:TerminalSticker[];label:string;submitLabel:string;max?:number;disabled?:boolean}>(),{max:1000});
const emit=defineEmits<{'update:modelValue':[value:ForumDraft];submit:[];'manage-stickers':[]}>();
const library=computed(()=>availableStickers(props.stickers));
const category=ref<'builtin'|'saved'>(props.stickers.length?'saved':'builtin');
const shown=computed(()=>category.value==='saved'?props.stickers:library.value.filter(s=>!props.stickers.includes(s)));
const picker=ref(false),preview=ref<TerminalSticker>();
watch(picker,()=>preview.value=undefined);
const input=ref<InstanceType<typeof ForumDraftInput>>(),photoPreview=ref<ForumPhoto>();
function select(sticker:TerminalSticker){input.value?.insert(sticker);picker.value=false;}
</script>
<template><form class="forum-composer" @submit.prevent="emit('submit')"><div class="composer-label">{{label}}</div><ForumDraftInput ref="input" :model-value="modelValue" :library="library" :label="label" :max="max" :disabled="disabled" @update:model-value="emit('update:modelValue',$event)" @preview="'id' in $event?photoPreview=$event:preview=$event"/><div class="forum-compose-tools"><button type="button" :aria-expanded="picker" :disabled="disabled" @click="picker=!picker">☺ 表情</button><button type="submit" :disabled="disabled||!modelValue.text.trim()&&!modelValue.sticker&&!modelValue.photos?.length">{{submitLabel}}</button></div><TerminalChatOverlay v-if="photoPreview" label="论坛配图大图" @close="photoPreview=undefined"><button type="button" aria-label="关闭配图大图" @click="photoPreview=undefined">×</button><img :src="photoPreview.url" :alt="photoPreview.description" style="width:100%;max-height:75dvh;object-fit:contain" referrerpolicy="no-referrer"/></TerminalChatOverlay><ForumPhotoComposer v-if="allowPhotos&&w" :w="w" :photos="modelValue.photos||[]" :disabled="disabled"/><div v-if="picker" class="forum-compose-tools" aria-label="表情包分类"><button type="button" :aria-pressed="category==='builtin'" @click="category='builtin'">内置</button><button type="button" :aria-pressed="category==='saved'" @click="category='saved'">收藏</button></div><section v-if="picker" class="forum-sticker-grid" aria-label="选择表情包"><TerminalStickerTile v-for="sticker in shown" :key="sticker.name" :sticker="sticker" :disabled="disabled" caption @select="select" @preview="preview=$event"/><button type="button" :disabled="disabled" @click="emit('manage-stickers')">＋<small>管理表情包</small></button></section><StickerCacheStatus v-if="picker" :stickers="shown"/><TerminalChatOverlay v-if="preview" label="表情包大图预览" @close="preview=undefined"><header class="pt-sticker-preview-header"><strong>{{preview.name}}</strong><button type="button" class="pt-popup-action pt-sticker-preview-close" aria-label="关闭表情包预览" @click="preview=undefined">×</button></header><div class="pt-sticker-preview-image"><TerminalStickerImage :sticker="preview"/></div></TerminalChatOverlay></form></template>
<style scoped>.composer-label{margin-bottom:5px}.forum-compose-tools{display:flex;justify-content:space-between;gap:8px;margin-top:6px}.forum-compose-tools select{max-width:50%}.forum-sticker-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(70px,1fr));gap:8px;max-height:240px;overflow:auto;padding:12px 0}.forum-sticker-grid :deep(button){box-sizing:border-box;width:100%;min-width:0;touch-action:pan-y;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border-radius:8px;min-height:78px;font-size:22px}.forum-sticker-grid :deep(small){display:block;white-space:nowrap;line-height:1.5;font-size:11px;max-width:100%;overflow:hidden;text-overflow:ellipsis}.forum-sticker-grid :deep(img){pointer-events:none;height:55px;width:55px;object-fit:contain}</style>
