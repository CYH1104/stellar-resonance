<script setup lang="ts">
import {computed,ref,watch} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import TerminalActorAvatar from './TerminalActorAvatar.vue';
import TerminalIcon from './TerminalIcon.vue';
const props=defineProps<{w?:ViewModel;conversation:{id?:string;members?:string[];joined?:boolean;avatar?:string;avatarPosition?:{x:number;y:number}};large?:boolean;position?:{x:number;y:number}}>();
const failed=ref(false);
watch(()=>[props.conversation.avatar,props.conversation.id],()=>{failed.value=false;});
const url=computed(()=>props.conversation.avatar||'');
const members=computed(()=>[...new Set([...(props.conversation.joined!==false?['player']:[]),...(props.conversation.members||[])])].slice(0,9));
const style=computed(()=>{const p=props.position||props.conversation.avatarPosition;return {objectFit:'cover' as const,objectPosition:(p?.x??50)+'% '+(p?.y??50)+'%'};});
</script>
<template><img v-if="url&&!failed" :src="url" :style="style" alt="群头像" referrerpolicy="no-referrer" @error="failed=true"><span v-else-if="w&&members.length" class="group-mosaic" :class="members.length<=4?'small-grid':'nine-grid'" role="img" :aria-label="members.length+'位群成员的拼接头像'"><TerminalActorAvatar v-for="id in members" :key="id" :w="w" :id="id"/></span><TerminalIcon v-else name="friends"/></template>
<style scoped>
.group-mosaic{display:grid;width:100%;height:100%;box-sizing:border-box;gap:2px;padding:3px;background:color-mix(in srgb,var(--color-accent,#8eb8c5) 18%,#18303b);overflow:hidden;border-radius:inherit;align-content:center}.small-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.nine-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.group-mosaic :deep(.pt-avatar){width:100%!important;height:auto!important;aspect-ratio:1;margin:0!important;border:0!important;border-radius:2px!important;min-width:0;overflow:hidden;display:flex;align-items:center;justify-content:center}.group-mosaic :deep(img){width:100%;height:100%;object-fit:cover}.group-mosaic :deep(svg){width:80%;height:80%}
</style>
