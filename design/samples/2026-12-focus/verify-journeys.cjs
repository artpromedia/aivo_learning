const {chromium}=require('playwright'),path=require('path'),{pathToFileURL}=require('url'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu']});
 try{
 for(const [i,filename] of ['index.html',...process.argv.slice(2)].entries()){
  const page=await browser.newPage();const base=pathToFileURL(path.resolve(__dirname,filename)).href;
  const errors=[];page.setDefaultTimeout(4500);
  page.on('pageerror',e=>{console.error(e.message?.slice(0,230));errors.push(e.message)});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,140));errors.push(m.text().slice(0,150))}});
  page.on('request',r=>{if(/^https?:/.test(r.url())||(i===1&&r.url().startsWith('file')&&!r.url().startsWith(base)))errors.push(r.url().slice(0,70))});
  const frame=page.frameLocator('iframe').first();
  const wait=async key=>frame.locator('[data-screen="'+key+'"]').waitFor();
  const click=async key=>{await frame.locator('[data-go="'+(key.startsWith('learner/')?key.split('/')[1]:key)+'"]').first().click();await wait(key)};
  const navigate=async key=>{await page.evaluate(key=>location.hash=key,key);await wait(key.split('?')[0])};
  for(const [width,height] of [[1440,960],[390,844],[834,1194],[1112,834]])for(const ar of [false,true]){
   const lang=ar?'?lang=ar':'';
   await page.setViewportSize({width,height});
   await page.goto('about:blank');await page.goto(base+'#review'+lang);
   await page.waitForSelector('.rv-art');
   assert(await page.evaluate(async()=>{await document.fonts.ready;return [...document.images].every(x=>!!x.naturalWidth)&&document.documentElement.scrollWidth<=innerWidth&&document.querySelectorAll('.rv-list a').length===166}));
   await page.locator('.rv-actions a').first().click();await wait('learner/strict');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await click('learner/calm');await frame.getByRole('button',{name:ar?/رجوع|عُد|العودة|أعود/:/Go back/}).click();await wait('learner/strict');
   await click('learner/asked');await page.locator('[data-compare]').click();
   await page.frameLocator('iframe').nth(1).locator('[data-screen="learner/send-failed"]').waitFor();
   await page.locator('[data-compare]').click();await wait('learner/asked');
   await navigate('learner/setup'+lang);await click('learner/degraded');
   assert.equal(await page.evaluate(()=>FocusKit.read().os),'ios');
   await navigate('family/ios-check'+lang);await click('family/ready');
   assert.equal(await page.evaluate(()=>FocusKit.read().os),'ios');
   await navigate('family/requests'+lang);await click('family/confirm');await click('family/approved');
   await navigate('family/policy'+lang);await frame.locator('[name="length"]').fill('30');
   await frame.locator('button[type="submit"]').click();await wait('family/saved');await click('family/policy');
   assert.equal(await frame.locator('[name="length"]').inputValue(),'30');
   await page.locator('[data-options]').click();await page.locator('[data-k="width"]').selectOption('834');
   await page.waitForSelector('iframe[width="834"]');
   await page.locator('[data-lang]').click();await page.waitForSelector('html[lang="'+(!ar?'ar':'en')+'"]');
   await page.locator('.rv-home').click();await page.waitForSelector('.rv-hero');
   await page.locator('[data-all]').click();await page.locator('input').fill(!ar?'الدرس':'lesson');assert(await page.locator('details[open]').count());
   console.log(filename,width,ar?'ar':'en','passed');
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.stack?.slice(0,1000)||e);process.exitCode=1});
