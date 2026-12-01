const {createRequire}=require('node:module'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=process.env.PLAYWRIGHT_MODULE_ROOT?createRequire(path.join(process.env.PLAYWRIGHT_MODULE_ROOT,'package.json'))('playwright'):require('playwright');
const base=process.env.CHAT_TEST_URL||'http://127.0.0.1:5198',out=process.env.CHAT_TEST_OUTPUT||'.integration/werewolf-browser';fs.mkdirSync(out,{recursive:true});
async function assertLineup(page,text){
 const label=page.getByLabel('开局阵容',{exact:true});
 assert.equal(await label.innerText(),text);
 assert.ok(await label.evaluate(el=>{const r=el.getBoundingClientRect(),header=el.closest('.wolf-status').getBoundingClientRect();return r.height>0&&r.top>=header.top&&r.bottom<=header.bottom&&el.scrollWidth<=el.clientWidth+1;}),'wolf count must remain visible');
}
(async()=>{const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});const results=[];
try{for(const [width,height] of [[390,844],[320,568],[320,740],[844,390],[900,900],[1440,900]]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
 await page.goto(base+'/tests/browser/werewolf/index.html');await page.getByRole('button',{name:'打开个人终端',exact:true}).click();await page.waitForFunction(()=>window.fixture.find('PersonalTerminal'));
 await page.evaluate(()=>window.fixture.wolf());const before=await page.locator('.wolf-controls').boundingBox();
 await page.evaluate(()=>window.fixture.wolf(8,true));await assertLineup(page,'8人局 · 开局2只狼');
 const geometry=await page.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();const screen=document.querySelector('.pt-screen'),feed=document.querySelector('.wolf-feed');return {screenHeight:screen.clientHeight,screenScroll:screen.scrollHeight,feedHeight:feed.clientHeight,feedScroll:feed.scrollHeight,controls:r('.wolf-controls').toJSON(),screen:r('.pt-screen').toJSON()};});
 await page.screenshot({path:path.join(out,`${width}x${height}.png`)});results.push({width,height,geometry});
 assert.ok(geometry.screenScroll<=geometry.screenHeight+1,'outer screen scrolls: '+JSON.stringify(geometry));assert.ok(geometry.feedScroll>geometry.feedHeight,'chat must scroll independently');assert.ok(Math.abs(geometry.controls.y-before.y)<2,'chat moves controls');assert.ok(geometry.controls.bottom<=geometry.screen.bottom+1,'controls hidden');assert.ok(geometry.feedHeight>=60,'chat collapsed');assert.deepEqual(errors,[]);
 assert.ok(!(await page.locator('.wolf-feed').innerText()).includes('player'),'legacy prose leaks ID');
 const fixed=await page.locator('.wolf-status').boundingBox(),seatsBefore=await page.locator('.wolf-left').boundingBox();
 await page.locator('.wolf-feed').evaluate(el=>el.scrollTop=el.scrollHeight);assert.ok(await page.locator('.wolf-feed').evaluate(el=>el.scrollTop>0));
 assert.deepEqual(await page.locator('.wolf-status').boundingBox(),fixed);assert.deepEqual(await page.locator('.wolf-left').boundingBox(),seatsBefore);
 const actionBox=await page.getByRole('button',{name:'发言结束 · 下一位',exact:true}).boundingBox();assert.ok(actionBox.y+actionBox.height<=geometry.controls.bottom+1);
 const saved=await page.evaluate(()=>JSON.stringify(window.fixture.w.active.terminal.werewolfGames));
 for(const [role,words] of [['villager','夜里没有特殊行动'],['witch','不能对自己'],['hunter','被毒出局不能开枪'],['guard','不能连续两晚'],['seer','每晚可查验'],['wolf','隐瞒身份'],['wolfKing','非中毒出局']]){
  await page.evaluate(role=>window.fixture.wolf(16,true,role,'night'),role);
  if(role==='villager')await assertLineup(page,'16人局 · 开局5只狼（含1狼王）');
  await page.getByRole('button',{name:'我的身份',exact:true}).click();const dialog=page.getByRole('dialog',{name:'身份与规则',exact:true});await dialog.waitFor();assert.match(await dialog.innerText(),new RegExp(words));
  assert.ok(await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}));
  await dialog.getByRole('button',{name:'关闭',exact:true}).click();assert.equal(await dialog.isVisible(),false);
  if(['witch','guard','seer','wolf'].includes(role)){const controls=page.locator('.wolf-controls');assert.ok(await controls.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=document.querySelector('.pt-screen').getBoundingClientRect().bottom+1;}));await page.locator('#wolf-target').selectOption({index:1});}
 }
 await page.evaluate(()=>window.fixture.wolf(16,true,'villager','vote'));await page.locator('#wolf-target').selectOption({index:1});assert.equal(await page.getByRole('button',{name:'确认投票',exact:true}).isEnabled(),true);
 await page.getByRole('button',{name:'查看规则',exact:true}).click();assert.ok(!(await page.getByRole('dialog',{name:'身份与规则',exact:true}).innerText()).includes('网易'));await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog',{name:'个人终端',exact:true}).isVisible(),true);assert.equal(await page.getByRole('dialog',{name:'身份与规则',exact:true}).isVisible(),false);
 await page.evaluate(()=>window.fixture.wolf(8,true));assert.equal(await page.evaluate(()=>JSON.stringify(window.fixture.w.active.terminal.werewolfGames)),saved);
 await page.screenshot({path:path.join(out,`${width}x${height}-final.png`)});assert.deepEqual(errors,[]);
 if(width===390){
  for(const [count,version,text] of [[6,1,'6人局 · 开局2只狼'],[6,2,'6人局 · 开局2只狼'],[12,2,'12人局 · 开局4只狼（含1狼王）']]){
   await page.evaluate(([count,version])=>window.fixture.wolf(count,false,'villager','night',version),[count,version]);await assertLineup(page,text);
  }
  await page.evaluate(()=>window.fixture.wolf(16,false,'seer','night'));await page.locator('#wolf-target').selectOption('npc-1');await page.getByRole('button',{name:'查验身份',exact:true}).click();const info=page.getByRole('dialog',{name:'身份与规则',exact:true});await info.waitFor();assert.match(await info.innerText(),/第1夜查验 同伴1/);await info.getByRole('button',{name:'关闭',exact:true}).click();
 }
 await page.close();}
}finally{fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
