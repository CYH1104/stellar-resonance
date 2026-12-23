import {expect,it} from 'vitest';
import {createSSRApp} from 'vue';
import {renderToString} from 'vue/server-renderer';
import CustomStatusSection from '../src/components/CustomStatusSection.vue';
import {dataFromState} from '../src/domain/mvu';

const config={enabled:true,showSidebar:true,showFloors:true,skin:'archive' as const,fields:[{id:'details',path:'/custom/assistant/archive/details',label:'角色档案',kind:'list' as const}]};
const render=(details:string[])=>renderToString(createSSRApp(CustomStatusSection,{config,context:{variables:dataFromState({player:{id:'player',name:'玩家',present:true},characters:[],variables:{assistant:{archive:{details}}}})}}));
it('renders detailed list entries as separate multi-line paragraphs and escapes markup',async()=>{
 const first='角色甲\n身份：工程师\n'+('检修完成，设备情况稳定。\n'.repeat(30));
 const html=await render([first,'角色乙\n记录：<script>untrusted()</script>']);
 expect(html).toContain('<details');expect(html).toMatch(/<summary\b[^>]*><strong\b[^>]*>自定义状态<\/strong><\/summary>/);expect(html).not.toMatch(/<details[^>]*\bopen(?:=|\s|>)/);
 expect(html).toContain('custom-status-list');expect(html).toContain(first);expect(html).toContain('角色乙');
 expect(html).toContain('&lt;script&gt;');expect(html).not.toContain('<script>');expect(html).not.toContain('<i>');
});
it('shows a pending state instead of an empty box for lists without data',async()=>{
 expect(await render([])).toContain('尚未记录');
});
