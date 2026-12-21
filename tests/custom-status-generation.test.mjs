import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {createLocalServer} from '../server/app.mjs';

test('custom status assistant returns validated first values stated in the request',async()=>{
 const root=resolve(import.meta.dirname,'..'),privateDir=await mkdtemp(resolve(tmpdir(),'custom-status-generation-'));
 const config={enabled:true,showSidebar:true,showFloors:true,skin:'native',fields:[
  {id:'characters',path:'/custom/assistant/pregnancy/characters',label:'孕育角色',kind:'tags',initialValue:['卫锋','秦宸']},
  {id:'details',path:'/custom/assistant/pregnancy/details',label:'孕育详情',kind:'text',initialValue:'卫锋：9个月，胎儿1个；秦宸：2个月，胎儿1个。'}
 ]};
 let app,calls=0,request,returnInvalid=false;
 try{
  const card=JSON.parse(await readFile(resolve(root,'server/example/feature-demo.json'),'utf8'));
  app=await createLocalServer({projectRoot:root,privateDir,port:0,channel:'test',card,fetchImpl:async(_url,options)=>{calls++;request=JSON.parse(options.body);const resultConfig=returnInvalid?{...config,fields:[{id:'fuel',path:'/custom/assistant/ship/fuel',label:'燃料',kind:'progress',min:0,max:100,initialValue:101}]}:config;return Response.json({choices:[{message:{content:JSON.stringify({name:'孕育状态档案',message:'按需求生成字段和首屏值。',config:resultConfig})}}]});}});
  const base='http://127.0.0.1:'+await app.start(),boot=await fetch(base+'/api/bootstrap'),cookie=boot.headers.get('set-cookie').split(';')[0];
  const post=(path,body)=>fetch(base+path,{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});
  const profile={id:'persona',model:'synthetic',apiBaseUrl:'https://synthetic.example/v1',temperature:.7,maxTokens:12000};
  assert.equal((await post('/api/connection',{profileId:profile.id,apiBaseUrl:profile.apiBaseUrl})).status,200);
  const response=await post('/api/custom-status-draft',{description:'建立孕育状态档案。卫锋9个月、胎儿1个；秦宸2个月、胎儿1个。',profile,key:'synthetic'});
  assert.equal(response.status,200);const result=await response.json();
  assert.equal(calls,1);assert.equal(result.name,'孕育状态档案');assert.deepEqual(result.config.fields.map(field=>field.initialValue),[['卫锋','秦宸'],'卫锋：9个月，胎儿1个；秦宸：2个月，胎儿1个。']);
  const system=request.messages[0].content;assert.match(system,/initialValue/);assert.match(system,/omit initialValue when no value was supplied/);
  assert.match(request.messages.at(-1).content,/卫锋9个月、胎儿1个/);
  returnInvalid=true;const rejected=await post('/api/custom-status-draft',{description:'燃料状态。',profile,key:'synthetic'});
  assert.equal(rejected.status,502);assert.equal((await rejected.json()).code,'INVALID_CUSTOM_STATUS_DRAFT_RESULT');assert.equal(calls,2);
 }finally{if(app){app.server.closeAllConnections();await new Promise(resolve=>app.server.close(resolve));}}
});
