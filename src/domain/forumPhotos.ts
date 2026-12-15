import {imageUrl} from './characterImages.ts';
export const forumPhotoCategories=[{id:'scenery',name:'美景'},{id:'food',name:'美食'},{id:'animals',name:'动物'},{id:'daily',name:'生活静物'}] as const;
export type ForumPhotoCategory=typeof forumPhotoCategories[number]['id'];
export interface ForumPhotoRequest {category:ForumPhotoCategory;description:string}
export interface ForumPhoto extends ForumPhotoRequest {id:string;url:string}
export const forumPhotoLimit=9;
const object=(v:unknown):v is Record<string,any>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function cleanForumPhotoRequest(value:unknown):ForumPhotoRequest{
 if(!object(value)||Object.keys(value).some(k=>!['category','description'].includes(k))||!forumPhotoCategories.some(c=>c.id===value.category)||typeof value.description!=='string'||!value.description.trim()||value.description.length>500||/[\u0000-\u001f<>]/u.test(value.description))throw Error('请描述500字以内的美景、美食、动物或生活静物。');
 const description=value.description.trim();
 if(/人物|人像|角色|自拍|合照|人脸|肖像|男生|女生|男人|女人|少年|少女|小孩|孩子|婴儿|士兵|军人|同学|老师|校长|人形|拟人|兽人|精神体|立绘|二次元|动漫|卡通|漫画|油画|水彩|\b(?:people|person|human|portrait|selfie|character|boy|girl|man|woman|child|baby|soldier|anime|cartoon|anthropomorphic)\b/iu.test(description))throw Error('终端配图仅支持写实日常景物，不生成人物、角色或拟人形象。');
 return {category:value.category,description};
}
export function cleanForumPhotos(value:unknown):ForumPhoto[]{
 if(!Array.isArray(value)||value.length>forumPhotoLimit)throw Error('一条动态最多9张配图。');
 const ids=new Set<string>();return value.map(v=>{if(!object(v)||Object.keys(v).some(k=>!['id','category','description','url'].includes(k))||typeof v.id!=='string'||!v.id||v.id.length>128||ids.has(v.id)||['__proto__','prototype','constructor'].includes(v.id)||typeof v.url!=='string')throw Error('论坛配图格式不正确');ids.add(v.id);return {id:v.id,...cleanForumPhotoRequest({category:v.category,description:v.description}),url:v.url?imageUrl(v.url):''};});
}
