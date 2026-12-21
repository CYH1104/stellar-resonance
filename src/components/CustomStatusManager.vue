<script setup lang="ts">
import {computed,ref} from 'vue';
import CustomStatusEditor from './CustomStatusEditor.vue';
import {cleanCustomStatusConfig,customStatusPanels,type CustomStatusConfig,type CustomStatusPanel} from '../domain/customStatus';
const props=defineProps<{config?:CustomStatusConfig}>();
const emit=defineEmits<{save:[config:CustomStatusConfig];close:[]} >();
const panels=ref<CustomStatusPanel[]>(JSON.parse(JSON.stringify(customStatusPanels(props.config))));
const selected=ref<string|null>(null);
const active=computed(()=>panels.value.find(panel=>panel.id===selected.value));
function add(){const id=crypto.randomUUID();panels.value.push({id,name:'新状态面板',config:{enabled:true,showSidebar:true,showFloors:true,fields:[],skin:'native'}});selected.value=id;}
function remove(id:string){panels.value=panels.value.filter(panel=>panel.id!==id);if(selected.value===id)selected.value=null;}
function savePanel(config:CustomStatusConfig){if(active.value)active.value.config=cleanCustomStatusConfig(config);selected.value=null;}
function saveAll(){try{const config=cleanCustomStatusConfig({enabled:true,showSidebar:false,showFloors:false,fields:[],skin:'native',panels:panels.value});emit('save',config);}catch(error){alert(error instanceof Error?error.message:'面板配置无效');}}
</script>
<template><section class="status-manager" role="dialog" aria-modal="true" aria-label="管理状态面板"><header><h3>管理状态面板</h3><button type="button" @click="emit('close')">关闭</button></header><p>原有玩家与在场角色状态保持不变。你可以额外建立多个状态面板，每个面板独立设置字段、样式和显示位置。</p><div class="panel-list"><article v-for="panel in panels" :key="panel.id"><input v-model="panel.name" maxlength="80" :aria-label="'面板名称 '+panel.name"><button type="button" @click="selected=panel.id">编辑字段与样式</button><button type="button" @click="remove(panel.id)">删除面板</button></article></div><button type="button" @click="add">新建状态面板</button><footer><button type="button" @click="emit('close')">取消</button><button type="button" class="primary" @click="saveAll">保存面板</button></footer><CustomStatusEditor v-if="active" :config="active.config" @close="selected=null" @save="savePanel" /></section></template>
<style scoped>.status-manager{position:fixed;z-index:999;inset:8vh max(12px,calc((100vw - 680px)/2));max-height:84vh;overflow:auto;padding:20px;background:var(--panel,#fffaf3);border:1px solid var(--line,#b8b1a6);border-radius:14px;box-shadow:0 12px 40px #0004}.status-manager header,.status-manager footer,.panel-list article{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap}.panel-list article{padding:10px;margin:10px 0;border:1px solid var(--line,#b8b1a6);border-radius:8px}.panel-list input{min-width:10em;flex:1}</style>
