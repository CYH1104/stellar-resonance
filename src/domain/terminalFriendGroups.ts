import type {PersonalTerminal} from './personalTerminal';
export function saveFriendGroup(t:PersonalTerminal,id:string,name:string){
 const value=name.trim();if(!value||value.length>30)throw Error('分组名称须为1～30字。');
 if((t.friendGroups||[]).some(g=>g.id!==id&&g.name===value))throw Error('已经有同名分组。');
 const existing=t.friendGroups?.find(g=>g.id===id);
 if(existing){existing.name=value;return;}
 if((t.friendGroups?.length||0)>=30)throw Error('最多创建30个好友分组。');
 (t.friendGroups||=[]).push({id,name:value});
}
export function removeFriendGroup(t:PersonalTerminal,id:string){t.friendGroups=(t.friendGroups||[]).filter(g=>g.id!==id);for(const f of t.friends)if(f.groupId===id)delete f.groupId;}
export function moveFriendGroup(t:PersonalTerminal,id:string,direction:-1|1){const groups=t.friendGroups||[],index=groups.findIndex(g=>g.id===id),target=index+direction;if(index<0||target<0||target>=groups.length)return;[groups[index],groups[target]]=[groups[target],groups[index]];}
export function moveFriendToGroup(t:PersonalTerminal,friendId:string,groupId:string){const friend=t.friends.find(f=>f.id===friendId&&f.status==='accepted');if(!friend)throw Error('好友状态已改变。');if(groupId&&!t.friendGroups?.some(g=>g.id===groupId))throw Error('分组已不存在。');if(groupId)friend.groupId=groupId;else delete friend.groupId;}
