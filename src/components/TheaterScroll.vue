<script setup lang="ts">
import ShareImageButton from './ShareImageButton.vue';
defineProps<{shareTitle:string;shareDisabled?:boolean}>();
</script>
<template><div class="theater-scroll"><div class="theater-scroll-tools"><ShareImageButton :title="shareTitle" container=".theater-scroll" target=".resizable-panel-body" :disabled="shareDisabled" /><slot name="tools" /></div><div class="theater-scroll-body"><slot /></div></div></template>
