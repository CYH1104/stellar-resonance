<script setup lang="ts">
import {ref} from 'vue';
import {startImageShare} from '../app/imageShare';
import {showNotice} from '../app/notices';
const props=defineProps<{title:string;container:string;target?:string;disabled?:boolean}>();const button=ref<HTMLButtonElement>();
function share(){const container=button.value?.closest(props.container),target=props.target?container?.querySelector(props.target):container;if(!(target instanceof HTMLElement)){showNotice('内容尚未显示，请稍后重试。',true);return;}startImageShare(target,props.title);}
</script>
<template><button ref="button" data-preview-nav data-share-exclude class="share-image-button" type="button" :disabled="disabled" :aria-label="'分享为图片：'+title" @click="share">分享为图片</button></template>
<style scoped>.share-image-button{display:inline-flex;align-items:center;justify-content:center;padding:5px 10px;font:inherit;font-size:12px;line-height:1.6;border:1px solid #8aabba;border-radius:6px;background:transparent;color:inherit;cursor:pointer}.share-image-button:disabled{opacity:.45;cursor:default}</style>
