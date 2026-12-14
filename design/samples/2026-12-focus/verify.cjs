/** Offline browser checks. Optional --capture writes paired viewport evidence. */
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const capture=process.argv.includes('--capture');
const sharp=capture?require('sharp'):null;
const sizes=[[390,844],[834,1194],[1112,834],[1440,960]];
const base=pathToFileURL(path.join(__dirname,'screen.html')).href;
const dir=path.join(__dirname,'shots');
if(capture)fs.mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu']});
 const errors=[];
 const offline=async()=>{
   const page=await browser.newPage({deviceScaleFactor:1,reducedMotion:'reduce'});
   const bad=message=>errors.push([page.url().split('#').pop().slice(-100),message.slice(0,180)]);
   page.on('pageerror',e=>bad(e.message));
   page.on('console',m=>{if(m.type()==='error')bad(m.text())});
   await page.route(/^https?:/,req=>{bad('External traffic');return req.abort()});
   return page;
 };
 try{
  const index=await offline();
  await index.goto(base+'#learner/start');
  const keys=await index.evaluate(()=>FocusKit.states.map(x=>x.key));
  assert.equal(keys.length,166);assert.equal(new Set(keys).size,keys.length);
  await index.close();
  const queue=[...keys];
  let done=0,layouts=0;
  async function worker(){
   const page=await offline();
   while(queue.length){
    const key=queue.shift(), name=key.replace('/','-');
    const images=[];
    let y=0;
    for(const [width,height] of sizes){
     await page.setViewportSize({width,height});
     for(const ar of [false,true]){
      const hash='#'+key+(ar?'?lang=ar':'');
      // Exercise the same hash routing as the standalone screen viewer.
      await page.goto(base+hash);
      const status=await page.evaluate(async({key,ar})=>{
       if(document.querySelector('#view')?.dataset.screen!==key||document.documentElement.lang!==(ar?'ar':'en')){
         await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
       }
       await document.fonts.ready;
       const images=[...document.images];
       await Promise.allSettled(images.map(im=>im.decode()));
       const issues=[];
       if(document.documentElement.dir!==(ar?'rtl':'ltr'))issues.push('direction');
       if(document.querySelector('#view')?.dataset.screen!==key||!document.body.innerText.trim())issues.push('empty or wrong screen');
       if(document.documentElement.scrollWidth>innerWidth)issues.push('overflow');
       if(images.some(im=>!im.naturalWidth))issues.push('image unavailable');
       for(const link of document.querySelectorAll('[data-go]')){
         const go=link.dataset.go;
         if(!FocusKit.byKey.has(go.includes('/')?go:key.split('/')[0]+'/'+go))issues.push('link '+go);
       }
       return issues;
      },{key,ar});
      if(status.length)errors.push([key,width,ar,status]);
      layouts++;
      if(capture){
       const data=await page.screenshot({type:'png',animations:'disabled'});
       images.push({input:data,top:y,left:ar?1452:1440-width});
       if(width===1112&&key==='learner/strict'||width===390&&key==='family/requests'){
         const asset=(width===390?'request':'lesson')+(ar?'-ar':'')+'.webp';
         await sharp(data).webp({quality:89}).toFile(path.join(__dirname,'assets',asset));
       }
      }
     }
     y+=height+12;
    }
    if(capture){
     await sharp({create:{width:2892,height:y-12,channels:3,background:'#e4e0ec'}})
       .composite(images).webp({quality:84,effort:1}).toFile(path.join(dir,name+'.webp'));
    }
    if(++done%20===0)console.log(done,'states checked');
   }
   await page.close();
  }
  await Promise.all(Array.from({length:4},worker));
  console.log(JSON.stringify({done,layouts,errors:errors.length}));
  if(errors.length){console.error(JSON.stringify(errors.slice(0,15)));process.exitCode=1}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
