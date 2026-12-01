const {createRequire}=require('node:module'),path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=process.env.PLAYWRIGHT_MODULE_ROOT?createRequire(path.join(process.env.PLAYWRIGHT_MODULE_ROOT,'package.json'))('playwright'):require('playwright');
const base=process.env.CHAT_TEST_URL||'http://127.0.0.1:5197',out=process.env.CHAT_TEST_OUTPUT||'.integration/terminal-chat';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const results=[];
 try{
  for(const [width,height]of [[320,568],[320,740],[390,844],[844,390],[900,900],[1440,900]]){
   const page=await browser.newPage({viewport:{width,height},isMobile:width<=390,hasTouch:width<=390}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4000);
   await page.goto(base+'/tests/browser/terminal-chat/index.html');
   await page.getByRole('button',{name:'打开个人终端',exact:true}).click();await page.waitForFunction(()=>window.fixture.find('PersonalTerminal'));await page.evaluate(()=>window.fixture.chat());
   const bubble=page.locator('.pt-bubble').first();
   await bubble.click({button:'right'});const reply=page.getByRole('menuitem',{name:'回复这条消息'});await reply.click();
   assert.match(await page.locator('.pt-reply-draft').innerText(),/晚上一起吃饭吧/);
   await page.getByRole('button',{name:'取消引用回复'}).click();
   await bubble.focus();await page.keyboard.press('Shift+F10');assert.equal(await reply.isVisible(),true);await page.keyboard.press('Escape');
   assert.equal(await page.getByRole('dialog',{name:'消息操作',exact:true}).count(),0);
   await bubble.dispatchEvent('contextmenu',{clientX:width-3,clientY:height-3});await page.waitForTimeout(30);
   assert.equal(await page.getByRole('dialog',{name:'消息操作',exact:true}).evaluate(el=>{const r=el.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;}),true);
   await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog',{name:'个人终端',exact:true}).isVisible(),true);
   const b=await bubble.boundingBox();await bubble.dispatchEvent('pointerdown',{pointerId:51,pointerType:'touch',isPrimary:true,button:0,clientX:b.x+10,clientY:b.y+10});await page.waitForTimeout(600);await bubble.dispatchEvent('pointerup',{pointerId:51,pointerType:'touch'});await reply.click();assert.match(await page.locator('.pt-reply-draft').innerText(),/晚上一起吃饭吧/);
   await page.getByRole('button',{name:'取消引用回复'}).click();
   await page.getByRole('button',{name:'表情包',exact:true}).click();
   assert.equal(await page.getByRole('button',{name:/^移除表情包/}).count(),0);
   for(const name of ['横图','竖图','动图']){
    const image=page.getByRole('button',{name:'选择表情包：'+name,exact:true}).locator('img');
    await image.evaluate(img=>img.decode());assert.equal(await image.evaluate(img=>getComputedStyle(img).objectFit),'contain');
   }
   // Hold and release must preview without selecting or sending a sticker.
   const tile=page.getByRole('button',{name:'选择表情包：横图',exact:true});let r=await tile.boundingBox();
   await page.mouse.move(r.x+r.width/2,r.y+r.height/2);await page.mouse.down();await page.waitForTimeout(650);await page.mouse.up();
   assert.equal(await page.getByRole('dialog',{name:'表情包大图预览'}).isVisible(),true);assert.equal(await page.locator('.pt-selected-sticker').count(),0);
   const large=page.getByRole('dialog',{name:'表情包大图预览'}).locator('img');await large.evaluate(img=>img.decode());assert.equal(await large.evaluate(img=>getComputedStyle(img).objectFit),'contain');
   if(width===390)await page.screenshot({path:path.join(out,'preview-390.png')});
   await page.getByRole('button',{name:'关闭表情包预览'}).click();
   // A drag cancels the hold, including the browser's subsequent click.
   r=await tile.boundingBox();await tile.dispatchEvent('pointerdown',{pointerId:52,pointerType:'touch',isPrimary:true,button:0,clientX:r.x+10,clientY:r.y+10});await tile.dispatchEvent('pointermove',{pointerId:52,pointerType:'touch',clientX:r.x+10,clientY:r.y+40});await page.waitForTimeout(600);await tile.dispatchEvent('pointerup',{pointerId:52,pointerType:'touch'});await tile.dispatchEvent('click');assert.equal(await page.locator('.pt-selected-sticker').count(),0);assert.equal(await page.getByRole('dialog',{name:'表情包大图预览'}).count(),0);
   await page.getByRole('button',{name:'GIF表情包',exact:true}).click();assert.equal(await page.getByRole('button',{name:/^选择表情包/}).count(),1);assert.equal(await page.getByRole('button',{name:'选择表情包：动图'}).count(),1);
   await page.getByRole('button',{name:'默认表情',exact:true}).click();await page.getByRole('button',{name:'输入表情😊',exact:true}).click();assert.equal(await page.getByRole('textbox',{name:'终端消息',exact:true}).inputValue(),'😊');
   await page.getByRole('textbox',{name:'终端消息',exact:true}).fill('');await page.getByRole('button',{name:'收藏表情包',exact:true}).click();
   // The category footer and send button remain hit-testable on narrow screens.
   for(const target of [page.getByRole('button',{name:'收藏表情包',exact:true}),page.getByRole('button',{name:'发送',exact:true})])assert.equal(await target.evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true);
   await page.screenshot({path:path.join(out,`picker-${width}.png`)});
   await page.getByRole('button',{name:'管理表情包',exact:true}).click();assert.equal(await page.getByRole('button',{name:/^移除表情包/}).count(),3);
   const remove=page.getByRole('button',{name:'移除表情包：横图',exact:true});assert.ok((await remove.boundingBox()).height<=28);
   if(width===390)await page.screenshot({path:path.join(out,'manager-390.png')});
   // A failed delete/import must retain saved data and entered text for retry.
   await page.evaluate(()=>window.fixture.failNextSave());await remove.click();await page.waitForFunction(()=>window.fixture.find('PersonalTerminal').setupState.u.error.includes('合成保存失败'));
   assert.equal(await page.evaluate(()=>window.fixture.w.active.terminal.stickers.length),3);await page.getByRole('button',{name:'收起终端提示'}).click();
   await remove.click();await page.waitForFunction(()=>window.fixture.w.active.terminal.stickers.length===2);
   const input=page.getByRole('textbox',{name:'表情包名字和URL',exact:true}),line='新收藏 + '+base+'/tests/browser/terminal-chat/wide.svg';await input.fill(line);
   await page.evaluate(()=>window.fixture.failNextSave());await page.getByRole('button',{name:'导入并保存',exact:true}).click();await page.waitForFunction(()=>window.fixture.find('PersonalTerminal').setupState.u.error.includes('合成保存失败'));assert.equal(await input.inputValue(),line);
   await page.getByRole('button',{name:'收起终端提示'}).click();await page.getByRole('button',{name:'导入并保存',exact:true}).click();await page.waitForFunction(()=>window.fixture.w.active.terminal.stickers.some(s=>s.name==='新收藏'));assert.equal(await input.inputValue(),'');
   await page.getByRole('button',{name:'完成',exact:true}).click();assert.equal(await page.getByRole('button',{name:/^移除表情包/}).count(),0);
   await page.getByRole('button',{name:'选择表情包：新收藏',exact:true}).click();assert.match(await page.locator('.pt-selected-sticker img').getAttribute('alt'),/新收藏/);await page.getByRole('button',{name:'发送',exact:true}).click();await page.waitForFunction(()=>window.fixture.calls.length===1);assert.equal(await page.evaluate(()=>window.fixture.w.active.terminal.conversations[0].messages.filter(m=>m.sender==='player'&&m.sticker?.name==='新收藏').length),1);
   await page.waitForFunction(()=>window.fixture.w.active.terminal.conversations[0].messages.some(m=>m.sender==='a'&&m.text==='收到啦'&&m.sticker?.name==='竖图'));
   assert.deepEqual(await page.evaluate(()=>window.fixture.calls[0].context.stickerNames),['竖图','动图','新收藏']);
   const actorSticker=page.locator('.pt-bubble').filter({hasText:'收到啦'}).getByRole('img',{name:'竖图',exact:true});
   await actorSticker.waitFor({state:'visible'});await actorSticker.scrollIntoViewIfNeeded();
   assert.equal(await actorSticker.evaluate(el=>el.complete&&el.naturalHeight>0&&getComputedStyle(el).objectFit==='contain'),true);
   if(width===390)await page.screenshot({path:path.join(out,'actor-sticker-390.png')});
   // Same reply path works in private chat and dismissal does not close the terminal.
   await page.evaluate(()=>window.fixture.chat(false));await page.locator('.pt-bubble').first().click({button:'right'});await reply.click();assert.match(await page.locator('.pt-reply-draft').innerText(),/晚上一起吃饭吧/);
   if(width===390)await page.screenshot({path:path.join(out,'private-reply-390.png')});
   if(width===390){
    await page.getByRole('button',{name:'取消引用回复'}).click();await page.getByRole('button',{name:'表情包',exact:true}).click();
    const target=page.getByRole('button',{name:'选择表情包：竖图',exact:true}),rect=await target.boundingBox(),cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2}]});await page.waitForTimeout(700);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await page.getByRole('dialog',{name:'表情包大图预览'}).isVisible(),true);assert.equal(await page.locator('.pt-selected-sticker').count(),0);await page.getByRole('button',{name:'关闭表情包预览'}).click();
    await page.evaluate(()=>{const originals=window.fixture.w.active.terminal.stickers;window.fixture.w.active.terminal.stickers=Array.from({length:200},(_,i)=>({...originals[i%3],name:'收藏'+i}));});
    await page.locator('.pt-sticker-scroll').evaluate(el=>el.scrollTop=el.scrollHeight);await page.getByRole('button',{name:'选择表情包：收藏199',exact:true}).click();assert.equal(await page.locator('.pt-selected-sticker img').getAttribute('alt'),'收藏199');
    await page.getByRole('button',{name:'取消表情包'}).click();await page.getByRole('button',{name:'表情包',exact:true}).click();await page.getByRole('textbox',{name:'搜索已收藏表情包'}).fill('收藏199');assert.equal(await page.getByRole('button',{name:/^选择表情包/}).count(),1);
    await cdp.detach();
   }
   assert.deepEqual(errors,[]);results.push({width,height,rightClick:true,keyboard:true,touchHold:true,preview:true,scrollCancel:true,categories:true,management:true,saveFailure:true,send:true,actorSticker:true,privateReply:true});console.log('PASS',width+'x'+height);await page.close();
  }
  fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(results,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
