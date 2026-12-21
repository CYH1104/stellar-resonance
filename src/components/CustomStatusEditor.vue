<script setup lang="ts">
import {onMounted,reactive,ref} from 'vue';
import {cleanCustomStatusConfig,type CustomStatusConfig,type CustomStatusField,type CustomStatusValueKind} from '../domain/customStatus';
import {CustomStatusLibrary,cleanCustomStatusTemplate} from '../storage/customStatusLibrary';
const props=defineProps<{config?:CustomStatusConfig}>();
const emit=defineEmits<{save:[config:CustomStatusConfig];close:[]}>();
const empty:CustomStatusConfig={enabled:true,showSidebar:true,showFloors:true,fields:[],skin:'native'};
const draft=reactive<CustomStatusConfig>(JSON.parse(JSON.stringify(props.config||empty)));
const kinds:CustomStatusValueKind[]=['number','progress','text','boolean','enum','tags','list'];
const templates=ref<ReturnType<CustomStatusLibrary['list']> extends Promise<infer T>?T:never>([]);
const selectedTemplate=ref('');
onMounted(()=>{void new CustomStatusLibrary().list().then(rows=>{templates.value=rows;}).catch(()=>{});});
function add(){draft.fields.push({id:crypto.randomUUID(),path:'/custom/状态/新字段',label:'新字段',kind:'text'});}
function remove(id:string){draft.fields=draft.fields.filter(field=>field.id!==id);}
function save(){try{emit('save',cleanCustomStatusConfig(draft));}catch(error){alert(error instanceof Error?error.message:'状态栏配置无效');}}
async function saveTemplate(){try{const name=prompt('模板名称');if(!name?.trim())return;const library=new CustomStatusLibrary();await library.merge([cleanCustomStatusTemplate({id:crypto.randomUUID(),name,config:draft})]);templates.value=await library.list();alert('已保存到本浏览器模板库。');}catch(error){alert(error instanceof Error?error.message:'模板保存失败');}}
function applyTemplate(){const template=templates.value.find(row=>row.id===selectedTemplate.value);if(template)Object.assign(draft,JSON.parse(JSON.stringify(template.config)));}
async function importTemplates(event:Event){const input=event.target as HTMLInputElement,file=input.files?.[0];if(!file)return;try{const result=await new CustomStatusLibrary().import(await file.text());alert('导入完成：新增 '+result.added+' 项，跳过 '+result.skipped+' 项。');}catch(error){alert(error instanceof Error?error.message:'模板导入失败');}finally{input.value='';}}
async function exportTemplates(){try{const text=await new CustomStatusLibrary().export(),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),anchor=document.createElement('a');anchor.href=url;anchor.download='stellar-status-templates.json';anchor.click();URL.revokeObjectURL(url);}catch(error){alert(error instanceof Error?error.message:'模板导出失败');}}
</script>
<template><section class="custom-status-editor" role="dialog" aria-modal="true" aria-label="自定义状态栏设置"><header><h3>自定义状态栏</h3><button type="button" @click="emit('close')">关闭</button></header>
 <label><input v-model="draft.enabled" type="checkbox"> 启用自定义状态</label>
 <label><input v-model="draft.showSidebar" type="checkbox"> 显示在左侧状态栏</label>
 <label><input v-model="draft.showFloors" type="checkbox"> 显示在每轮回复</label>
 <label><input v-model="draft.appendToStory" type="checkbox"> 输出到本轮正文末尾</label><p class="rail-note">勾选后按本轮已保存的状态渲染在正文下方，替代侧栏和逐轮状态面板显示；取消勾选则使用上方显示位置。</p>
 <label>显示方式<select v-model="draft.skin"><option value="native">标准卡片</option><option value="terminal">星穹终端</option><option value="glass">毛玻璃</option><option value="archive">档案风格</option><option value="html">自定义 HTML 沙箱皮肤</option></select></label>
 <label v-if="templates.length">本地模板库<select v-model="selectedTemplate"><option value="">选择状态栏模板</option><option v-for="template in templates" :key="template.id" :value="template.id">{{template.name}}</option></select><button type="button" :disabled="!selectedTemplate" @click="applyTemplate">套用模板</button></label>
 <div class="custom-status-editor-fields"><div v-for="(field,index) in draft.fields" :key="field.id" class="custom-status-edit-row">
  <strong>字段 {{index+1}}</strong><button type="button" @click="remove(field.id)">删除</button>
  <label>名称<input v-model="field.label" maxlength="80"></label><label>MVU 路径<input v-model="field.path" placeholder="/custom/状态/体力"></label>
  <label>类型<select v-model="field.kind"><option v-for="kind in kinds" :key="kind" :value="kind">{{kind}}</option></select></label>
  <label>单位<input v-model="field.unit" maxlength="24" placeholder="例如：点"></label>
  <label>最小值<input v-model.number="field.min" type="number"></label><label>最大值<input v-model.number="field.max" type="number"></label>
  <label v-if="field.kind==='enum'">选项（逗号分隔）<input :value="field.options?.join(',')||''" @input="field.options=($event.target as HTMLInputElement).value.split(',').map(value=>value.trim()).filter(Boolean)"></label>
  <label>更新提示<textarea v-model="field.guidance" rows="2" maxlength="500" placeholder="例如：只有行动明确改变体力时才更新"></textarea></label>
 </div><button type="button" @click="add">添加状态字段</button></div>
 <label v-if="draft.skin==='html'">HTML 皮肤<textarea v-model="draft.html" rows="12" maxlength="50000" spellcheck="false" placeholder="可以使用脚本读取 getVariables()；内容运行在隔离沙箱中，无法访问站点存储或外网。"></textarea></label>
 <footer><button type="button" @click="saveTemplate">保存模板</button><label class="library-import">导入模板<input type="file" accept="application/json,.json" @change="importTemplates"></label><button type="button" @click="exportTemplates">导出模板库</button><button type="button" @click="emit('close')">取消</button><button class="primary" type="button" @click="save">保存到本存档</button></footer>
</section></template>
<style scoped>.custom-status-editor{position:fixed;z-index:1000;inset:6vh max(12px,calc((100vw - 760px)/2));max-height:88vh;overflow:auto;padding:20px;background:var(--panel,#fffaf3);border:1px solid var(--line,#b8b1a6);border-radius:14px;box-shadow:0 12px 40px #0004}.custom-status-editor header,.custom-status-editor footer,.custom-status-edit-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.custom-status-editor header,.custom-status-editor footer{justify-content:space-between}.custom-status-editor label{display:grid;gap:4px;margin:10px 0}.custom-status-editor input:not([type=checkbox]),.custom-status-editor select,.custom-status-editor textarea{width:100%;box-sizing:border-box}.custom-status-edit-row{padding:12px;margin:10px 0;border:1px solid var(--line,#b8b1a6);border-radius:10px}.custom-status-edit-row label{flex:1 1 180px}.custom-status-editor textarea{font:13px/1.5 monospace}</style>
