<script setup lang="ts">
import {nicknameImage} from '../app/localNicknameImages';
import {localCharacterImage} from '../app/localCharacterImages';
import {computed,ref,watch} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {majorCharacter} from '../domain/characterImages';
import {avatarFrameStyle} from '../app/avatarFraming';
import {contactCharacterId} from '../app/contactCharacter';
import TerminalIcon from './TerminalIcon.vue';
const props=defineProps<{w:ViewModel;id:string;group?:boolean;nickname?:string;fallback?:{url:string;background:string}}>();
const emit=defineEmits<{(e:'image-error'):void}>();
const failed=ref(false);
const original=computed(()=>(props.w.localService?.majorCharacters||props.w.localService?.characters)?.find(a=>a.id===props.id));
const card=computed(()=>original.value&&majorCharacter(original.value.name));
const image=computed(()=>card.value?localCharacterImage(props.id)||props.w.preferences.characterImages?.[props.id]:undefined);
const nickname=computed(()=>props.nickname||props.w.state?.characters.find(a=>a.id===props.id)?.name||props.w.active?.terminal?.contacts?.find(a=>a.id===props.id)?.name||original.value?.name||'');
const customUrl=computed(()=>nicknameImage(nickname.value));
const contactMajor=computed(()=>{if(!props.id.startsWith('contact-')||customUrl.value)return undefined;const rows=props.w.localService?.majorCharacters||[];const id=contactCharacterId(rows,props.id,nickname.value);const actor=rows.find(a=>a.id===id);if(!actor)return undefined;const image=localCharacterImage(actor.id)||props.w.preferences.characterImages?.[actor.id];return {url:image?.url||actor.img||majorCharacter(actor.name)?.url||'',image};});
const url=computed(()=>customUrl.value||image.value?.url||(original.value as {img?:string})?.img||(props.id.startsWith('contact-')?contactMajor.value?.url:card.value?.url)||'');
watch(url,()=>failed.value=false);
const style=computed(()=>{const view=props.id.startsWith('contact-')&&!customUrl.value?contactMajor.value?.image:image.value;return avatarFrameStyle(customUrl.value?undefined:view);});
</script>
<template><img v-if="url&&!failed&&!group" :src="url" loading="lazy" decoding="async" referrerpolicy="no-referrer" :style="style" :alt="original?.name||'角色头像'" @error="failed=true;emit('image-error')"><img v-else-if="fallback&&!group" class="forum-animal-avatar" :src="fallback.url" loading="lazy" decoding="async" :style="{backgroundColor:fallback.background}" alt="默认小动物头像"><TerminalIcon v-else :name="group?'friends':'user'"/></template>
<style scoped>
img.forum-animal-avatar{display:block;width:100%;height:100%;box-sizing:border-box;object-fit:contain!important;padding:3%;transform:none!important;border-radius:inherit}
</style>
