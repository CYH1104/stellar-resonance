import {shallowRef} from 'vue';
export const forumNavigation=shallowRef<{sessionId:string;key:string;nonce:number}>();
export function navigateToForumPost(sessionId:string,key:string){forumNavigation.value={sessionId,key,nonce:(forumNavigation.value?.nonce||0)+1};}
