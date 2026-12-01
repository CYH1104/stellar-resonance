'use strict';
// The IP-address deployment serves this shell over HTTP.
if (!crypto.randomUUID) {
  crypto.randomUUID = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  };
}
window.__ACADEMY_PREVIEW__=true;
// This script runs before the academy shell and its first storage read.
const previewValues=new Map();window.academyPreviewStorage={getItem:k=>previewValues.get(k)??null,setItem:(k,v)=>previewValues.set(k,String(v)),removeItem:k=>previewValues.delete(k),get length(){return previewValues.size;},key:i=>[...previewValues.keys()][i]??null};
window.academyPreviewIndexedDB={open:(name,version)=>indexedDB.open('academy-preview:shell:'+name,version)};
const previewText='没有注册不能玩啦！[○･｀Д´･ ○]';
const block=e=>{e.preventDefault();e.stopImmediatePropagation();window.dispatchEvent(new Event('academy:preview-blocked'));};
// Fail closed for actions; navigation controls opt in explicitly.
const shellIds=new Set(['enterRegistration','regBack','gateTheme','hostBack','officeButton','accountButton','chatEntry','apiSetupBtn','presetImportBtn','academySettings','academyCloudBackup','charPrev','charNext','foldCards']);
const shellActions=new Set(['new','continue','chat','personas','memory','stu','full','export','settings','presets','worldbooks','theaters','relations','saves','map','map-back']);
window.addEventListener('click',e=>{const el=e.target instanceof Element?e.target.closest('button,a,[role="button"],input[type="submit"],input[type="button"],input[type="file"]'):null;if(!el)return;if(el.matches('input[type="file"]'))return block(e);if(el.closest('[data-preview-nav]')||el.getAttribute('role')==='tab'||shellIds.has(el.id)||shellActions.has(el.getAttribute('data-module'))||shellActions.has(el.getAttribute('data-sact')))return;if(el.tagName==='A'&&el.getAttribute('href')==='/login')return;block(e);},true);
window.addEventListener('change',e=>{if(e.target instanceof Element&&e.target.matches('input[type="file"]'))block(e);},true);
window.addEventListener('drop',e=>{if(e.dataTransfer?.types.includes('Files'))block(e);},true);
window.addEventListener('submit',block,true);
window.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target instanceof Element&&e.target.matches('input,textarea'))block(e);},true);
window.addEventListener('pointerdown',e=>{if(e.target instanceof Element&&e.target.matches('canvas[aria-label="作画画布"]'))block(e);},true);
const originalFetch=window.fetch.bind(window);
window.fetch=(input,options={})=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href),method=options.method||(input instanceof Request?input.method:'GET');if(url.pathname.startsWith('/api/')||!['GET','HEAD'].includes(method.toUpperCase()))return Promise.resolve(new Response(JSON.stringify({code:'PREVIEW_ONLY',message:previewText}),{status:403,headers:{'Content-Type':'application/json'}}));return originalFetch(input,{...options,credentials:'omit'});};
