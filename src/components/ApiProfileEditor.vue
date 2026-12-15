<script setup lang="ts">
import SaveStatus from './SaveStatus.vue';
import DismissibleNotice from './DismissibleNotice.vue';
import {computed,ref,watch,onBeforeUnmount} from 'vue';
import type {ViewModel} from '../app/useWorkspace';
import type {Profile} from '../domain/contracts';
import ModelPicker from './ModelPicker.vue';
import DialogShell from './DialogShell.vue';
const props=defineProps<{w:ViewModel;p:Profile;title:string;embedding?:boolean;help?:string;saveProfile?:(p:Profile)=>Promise<boolean>}>();
const emit=defineEmits<{saved:[]}>();
const streaming=computed({get:()=>props.p.stream!==false,set:(value:boolean)=>{props.p.stream=value;}});
const testing=ref(false),saving=ref(false),helpOpen=ref(false),result=ref(''),failed=ref(false),saveResult=ref(''),saveFailed=ref(false),elapsed=ref(0);
const disabled=computed(()=>props.w.busy||props.w.workingMemory||props.w.configuringApis);
let controller:AbortController|undefined,serial=0,timer:ReturnType<typeof setInterval>|undefined;
function cancel(){serial++;controller?.abort();testing.value=false;clearInterval(timer);}
watch(()=>[props.p.apiBaseUrl,props.p.model,props.p.stream,props.w.credentials[props.p.id]],()=>{cancel();result.value='';saveResult.value='';});
onBeforeUnmount(cancel);
async function test(){
  cancel();const id=serial;controller=new AbortController();testing.value=true;failed.value=false;result.value='';elapsed.value=0;const start=Date.now();timer=setInterval(()=>elapsed.value=Math.floor((Date.now()-start)/1000),1000);
  try{const value=await props.w.testProfile(props.p,!!props.embedding,controller.signal);if(id!==serial)return;result.value=(value.kind==='embedding'?'向量测试成功':'基础请求成功')+' · '+(value.durationMs/1000).toFixed(2)+' 秒'+(value.kind==='embedding'?' · '+value.dimensions+' 维向量':'');}
  catch(e){if(id!==serial)return;failed.value=true;result.value='连接失败 · '+(e instanceof Error?e.message:'请求失败');}
  finally{if(id===serial){testing.value=false;clearInterval(timer);}}
}
function stopTest(){cancel();result.value='已取消测试。';failed.value=false;}
async function save(){
  if(disabled.value||testing.value||saving.value)return;saving.value=true;saveResult.value='';saveFailed.value=false;
  try{const ok=await(props.saveProfile?props.saveProfile(props.p):props.w.connectProfile(props.p));if(ok){saveResult.value='当前接口配置已保存；功能接口选择请点击“保存全部设置并应用”。';emit('saved');}else{saveFailed.value=true;saveResult.value=props.w.problem||'保存失败，请重试。';}}
  catch{saveFailed.value=true;saveResult.value='保存失败，请重试。';}finally{saving.value=false;}
}
</script>
<template><article class="api-card compact-api-card">
  <header class="panel-heading"><div class="api-title"><h3>{{title}}</h3><button type="button" class="api-help" :aria-label="title+'说明'" @click="helpOpen=true">?</button></div><div class="actions"><button type="button" @click="save">保存当前接口</button><slot /></div></header>
  <form @submit.prevent="save">
    <div class="api-identity-fields"><label>名称<input v-model="p.name" maxlength="80" :disabled="disabled" /></label><label>URL<input v-model="p.apiBaseUrl" maxlength="2000" placeholder="https://你的服务地址/v1" :disabled="disabled" /></label><label>Key<input v-model="w.credentials[p.id]" type="password" autocomplete="off" :disabled="disabled" /></label></div>
    <ModelPicker :w="w" :p="p" :disabled="disabled" :embedding="embedding"><button type="button" :disabled="disabled||testing" @click="test">{{testing?'测试中…':'连接测试'}}</button><button v-if="testing" type="button" @click="stopTest">取消测试</button><template #save><button type="submit" :disabled="disabled||testing||saving">{{saving?'保存中…':'保存当前接口'}}</button></template></ModelPicker>
    <div v-if="!embedding" class="api-stream-mode"><label class="toggle"><input v-model="streaming" type="checkbox" :disabled="disabled||testing||saving" />流式输出</label><p class="rail-note">开启后逐步显示正文；关闭后等待完整回复再一次性显示，可减少输出期间的刷新。修改后请保存当前接口。</p></div>
    <p v-if="testing" class="api-test-progress" role="status">正在测试 · {{elapsed}} 秒／最多60秒…</p><DismissibleNotice v-else :message="result" :error="failed" />
<DismissibleNotice :message="saveResult" :error="saveFailed" />
  </form>
  <DialogShell v-if="helpOpen" :title="title+'说明'" @close="helpOpen=false"><p>{{help||(embedding?'向量模型用于长程记忆检索，开启向量检索时才必填。':'主 API 必须填写，默认负责剧情、摘要、建议和人设生成。')}}</p><p>填写名称、服务的基础 URL 和 Key，获取并选择模型后，点击保存 API；也可以先保存未填写模型的配置，补全后再生成。</p><p>测试连接会实际调用所选模型一次，可能计费，超时60秒；不加载预设、人设或存档，成功只表示这次小请求可用。</p><p>保存当前接口只保存本卡片的地址、模型、输出方式和 Key；功能接口选择请点击“保存全部设置并应用”。保存不发起生成请求。Key 按“本机保存”的选项保存在当前浏览器。</p></DialogShell>
</article></template>

<style scoped>
.api-stream-mode{display:flex;flex-direction:column;gap:4px;margin:6px 0;}
.api-stream-mode .toggle,.api-stream-mode .rail-note{margin:0;}
</style>
