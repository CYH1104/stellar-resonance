import {shallowRef} from 'vue';
export const terminalNavigation=shallowRef<{sessionId:string;page:'stickers';nonce:number}>();
export function openTerminalStickers(sessionId:string){terminalNavigation.value={sessionId,page:'stickers',nonce:(terminalNavigation.value?.nonce||0)+1};}
