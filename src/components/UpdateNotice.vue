<script setup lang="ts">
import {onMounted, onBeforeUnmount} from 'vue';
import {createUpdateNotice} from '../app/updateNotice.js';
import '../app/updateNotice.css';

const props = defineProps<{exportBackup:()=>Promise<boolean>}>();
let ui: ReturnType<typeof createUpdateNotice> | undefined;
let request: AbortController | undefined;
let interval: number | undefined;
async function poll(){
  if (request || document.hidden || !ui) return;
  request = new AbortController();
  const timer = window.setTimeout(() => request?.abort(), 4500);
  try {
    const response = await fetch('/update-notice.json',{cache:'no-store',signal:request.signal});
    if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
      ui?.update(await response.json());
    }
  } catch { /* A restart may briefly interrupt polling. Keep the existing countdown. */ }
  finally { window.clearTimeout(timer); request = undefined; }
}
onMounted(()=>{
  ui = createUpdateNotice(()=>props.exportBackup());
  void poll();
  interval = window.setInterval(poll, 5000);
  document.addEventListener('visibilitychange',poll);
  window.addEventListener('focus',poll);
});
onBeforeUnmount(()=>{
  document.removeEventListener('visibilitychange',poll);
  window.removeEventListener('focus',poll);
  window.clearInterval(interval);
  request?.abort();
  ui?.destroy();
  ui = undefined;
});
</script>
<template></template>
