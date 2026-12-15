<script setup lang="ts">
import {computed} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import {forumAnimalAvatar} from '../domain/forumAnimalAvatar';
import CharacterAvatar from './CharacterAvatar.vue';
import TerminalActorAvatar from './TerminalActorAvatar.vue';
const props=defineProps<{w:ViewModel;id?:string;name:string}>();
const animal=computed(()=>forumAnimalAvatar(props.id,props.name));
</script>
<template><TerminalActorAvatar v-if="id==='player'" :w="w" id="player"/><span v-else class="pt-avatar forum-actor-avatar"><CharacterAvatar :w="w" :id="id||''" :nickname="id?undefined:name" :fallback="animal"/></span></template>
