<script setup lang="ts">
import {ref,watch} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import CharacterAvatar from './CharacterAvatar.vue';
import TerminalIcon from './TerminalIcon.vue';
import {useTerminalPersonaAvatar} from '../app/useTerminalPersonaAvatar';
const props=defineProps<{w:ViewModel;id:string}>();
const personaAvatar=useTerminalPersonaAvatar(()=>props.w,()=>props.id==='player'),avatarDisplay=personaAvatar.src;
const failed=ref(false);watch(avatarDisplay,()=>failed.value=false);
const style=personaAvatar.style;
</script>
<template><span class="pt-avatar"><template v-if="id==='player'"><img v-if="avatarDisplay&&!failed" :src="avatarDisplay" :style="style" alt="我的头像" @error="failed=true"><TerminalIcon v-else name="user"/></template><CharacterAvatar v-else :w="w" :id="id"/></span></template>
