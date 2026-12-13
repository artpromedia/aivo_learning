"""Offline Chromium verification. Run python verify.py with Playwright and CHROMIUM_PATH."""
from pathlib import Path
import os, base64, hashlib, json, sys
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
html = here / 'Aivo-Activity-Sheets.html'
assert '<script id="contract" type="application/json">' in html.read_text(), 'CX1-4 presentation contract missing'
logo_hash = '3b7eb36dc8e24deee1d8587ba08ca77f33d1480cb56b0b0f0a32b97f350f1ed5'
screens = [(390,844),(834,1112),(1112,834),(1440,900),(320,686)]
issues, counts = [], {}
def record(k,n=1): counts[k]=counts.get(k,0)+n

# Test actual box sizes, all visible control names, text and backgrounds, including
# disabled and selected controls. Ignore decorative art, hidden copy and the reviewer panel.
instrument = r"""()=>{
 window.probe={layouts:0,targets:0,smallest:999,texts:0,font:999,pairs:{},failures:[]};
 window.measure=(note,root=main)=>{
 const m=probe, w=innerWidth, info=[note,w,cfg.type,cfg.grade,cfg.route,cfg.locale,cfg.minimum].join('/');
 const fail=msg=>{if(m.failures.length<15)m.failures.push(info+' '+msg)};
 const shown=e=>!e.closest('[hidden],.sr')&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
 const num=c=>c.match(/[0-9.]+/g).map(Number);
 const hex=c=>'#'+num(c).slice(0,3).map(x=>x.toString(16).padStart(2,'0')).join('');
 const lum=c=>num(c).slice(0,3).map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
 const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 m.layouts++;
 if(document.documentElement.scrollWidth>w+1||root.scrollWidth>root.clientWidth+1)fail('horizontal overflow '+root.scrollWidth+' / '+root.clientWidth);
 if(main.lang!==cfg.locale||main.dir!==(cfg.locale==='ar'?'rtl':'ltr'))fail('language');
 const minimum=Math.max(64,D.floor,cfg.minimum);
 const targets=[...root.querySelectorAll('button,textarea,.drawbox .ink')].filter(shown);
 for(const e of targets){
  const r=e.getBoundingClientRect();
  m.smallest=Math.min(m.smallest,r.width,r.height);m.targets++;
  if(!e.textContent.trim()&&!e.getAttribute('aria-label'))fail('no label '+e.className);
  if(r.width<minimum-.01||r.height<minimum-.01||r.x<-.5||r.right>w+.5)fail('target '+e.className+' '+[r.width,r.height,r.x].join(','));
  if(e.tagName==='BUTTON'&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1))fail('clipped '+e.className+' '+e.innerText);
  const mark=e.querySelector('.mark'), label=e.querySelector('.label');
  if(mark&&label&&shown(mark)&&shown(label)){
   const a=mark.getBoundingClientRect(),b=label.getBoundingClientRect();
   if(a.bottom>b.top&&b.bottom>a.top&&a.left<b.right&&b.left<a.right)fail('selected mark covers '+label.innerText)
  }
 }
 const boxes=targets.map(e=>e.getBoundingClientRect());
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
  const a=boxes[i],b=boxes[j];
  if(a.x<b.right-.5&&a.right>b.x+.5&&a.y<b.bottom-.5&&a.bottom>b.y+.5)fail('overlap '+targets[i].className+' '+targets[j].className)
 }
 for(const e of root.querySelectorAll('*')){
  if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||!shown(e))continue;
  const css=getComputedStyle(e),size=parseFloat(css.fontSize);m.font=Math.min(size,m.font);m.texts++;
  if(size<18)fail('text '+e.className+' '+size);
  if(e.scrollWidth>e.clientWidth+1&&e.clientWidth>0)fail('overflow '+e.className+' '+e.scrollWidth+'/'+e.clientWidth);
  const f=css.color;let n=e;
  while(n&&num(getComputedStyle(n).backgroundColor)[3]===0)n=n.parentElement;
  const b=n?getComputedStyle(n).backgroundColor:'rgb(255, 255, 255)', r=ratio(f,b);
  m.pairs[hex(f)+' / '+hex(b)]=+r.toFixed(2);
  if(r<4.5)fail('contrast '+f+' '+b+' '+e.className);
 }
 if(root.getAnimations().length)fail('motion');
 if(root===main){
  const brand=$('#logo'),r=brand.getBoundingClientRect();
  if(r.width<65||r.left<0||r.right>w||Math.abs(r.width/r.height-640/258)>.015||brand.alt!=='Aivo Learning')fail('logo');
  if(D.hold&&(main.querySelector('.tile,.finish,textarea,.ink')||!main.querySelector('.tool')))fail('unsafe hold');
  if(!D.hold&&main.querySelectorAll('.tile').length>D.limit)fail('choice load');
  if(D.stepBack&&main.querySelector('.coach img'))fail('coach should step back')
 }
 };
}"""
layouts = r"""()=>{
 for(const locale of Object.keys(locales)){
  for(const type of types){
   for(const [grade,load,minimum,hand,route] of [['1',2,72,'left','touch'],['4',3,64,'both','switch'],['7',4,88,'right','eye_gaze'],['11',6,44,'both','touch']]){
    apply({...defaults,type,locale,grade,load,minimum,hand,route,total:load,large:load===4});
    measure('open');
    pick(0);measure('picked');
    if(!state.ids.includes(0))throw Error('selection');
    finish();measure('review',modal);closeDialog()
   }
  }
  apply({...defaults,locale,grade:'11',content:'text',load:6});measure('passage');
  if($('.passage').dir!=='ltr'||$('.passage').lang!=='en'||$('.passage p').textContent!==passage.sentences.join(' '))throw Error('passage');
  for(const media of ['missing','audio','empty','loading','offline','error']){
   apply({...defaults,type:'guided',locale,media,audio:media==='audio'});measure('media-'+media)
  }
 }
 for(const [,preset] of presets){apply({...defaults,...preset});measure('preset')}
 for(const grade of grades)for(const minimum of [1,44,48,64,72,96,120,240]){
  apply({...defaults,grade,minimum,load:6});measure('minimum');
  if(D.target!==Math.max(C.registers[D.band],minimum))throw Error('minimum policy')
 }
 for(const type of types)for(const route of modes){
  apply({...defaults,type,route,cvi:true,calm:true,minimum:88,captions:true,large:true,locale:'ar'});measure('cvi');
  openSupport('help');measure('cvi-help',modal);closeDialog()
 }
 return probe
}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
    p=browser.new_page(offline=True,service_workers='block',reduced_motion='reduce')
    p.on('pageerror',lambda ex:issues.append(str(ex)))
    p.on('request',lambda r:None if r.url==html.as_uri() or r.url.startswith('data:') else issues.append('outbound request'))
    p.goto(html.as_uri())
    def evaluate(expression): return p.evaluate(expression)
    def check(condition, group='interactions'):
        assert evaluate('Boolean('+condition+')'),condition
        record(group)
    def preview(**settings):
        p.evaluate("o=>{if(modal.open)closeDialog();apply({...defaults,...o});scrollTo(0,0)}",settings)
    def click(selector):p.locator(selector).first.click(timeout=3000)
    def box(w,h):p.set_viewport_size(dict(width=w,height=h))
    logo=base64.b64decode(p.locator('#logo').get_attribute('src').split(',')[1])
    assert hashlib.sha256(logo).hexdigest()==logo_hash
    assert base64.b64decode(evaluate("art.cvi.split(',')[1]"))==(here.parent/'cloud-coach/cvi.svg').read_bytes()
    assert evaluate('passage')==json.loads((here/'passage.json').read_text())
    check("Object.keys(locales).sort().join(',')==='ar,de,en,es,fr,hi,ja,ko,pt,zh'&&Object.keys(copy).length===10",'catalog')
    check("Object.values(copy).every(l=>Object.keys(copy.en).every(k=>l[k].length===copy.en[k].length&&l[k].every(s=>s.trim())))",'catalog')
    evaluate("async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))}")
    geometry={}; pairs={}
    if '--interactions' not in sys.argv:
        for w,h in screens:
            box(w,h); evaluate(instrument)
            results=evaluate(layouts)
            failures=results.pop('failures');pairs.update(results.pop('pairs'))
            geometry[str(w)]=results
            if failures: print(*failures,sep='\n',flush=True)
            assert not failures,w
            print(w,results,file=sys.stderr,flush=True)
        if '--layouts' in sys.argv:sys.exit(0)
    box(390,844)
    # Lossless navigation, choice edits and confirmations in each activity.
    for kind in evaluate('types'):
        for route in evaluate('modes'):
            preview(type=kind,route=route,load=2)
            check("!D.hold&&$('.finish').disabled&&!$('.coach img')")
            check("main.querySelectorAll('.tile').length===2")
            if route=='typing':
                p.locator('textarea').fill('A new observation')
                check("outcome()==='A new observation'")
            click('.tile')
            if route=='eye_gaze':
                check("gaze===0&&state.ids.length===0&&$('.finish').disabled")
                click('.commitGaze')
            if route=='typing':check("$('textarea').value===''")
            check("state.ids[0]===0&&!state.finished")
            click('.next');click('.next')
            check("state.page===2&&state.ids[0]===0&&$('.next').disabled&&$('.tile').dataset.i==='4'")
            click('.prev');click('.prev')
            check("$('.tile').getAttribute('aria-pressed')==='true'")
            if kind in ('order','manipulate','draw'):
                click('.tile[data-i="1"]')
                if route=='eye_gaze':click('.commitGaze')
                check("state.ids.join()==='0,1'")
                if kind=='order':check("$('.answer').textContent.includes('→')")
                if kind=='manipulate':check("$('.tray').children.length===2")
                if kind=='draw':check("$('.ink').querySelectorAll('circle').length===2")
                click('.undo');check("state.ids.join()==='0'")
                click('.clear');check("!outcome()&&$('.finish').disabled")
                click('.undo');check("state.ids.join()==='0'")
            click('.finish')
            check("modal.open&&!state.finished&&!!$('.confirm')")
            if route=='partner_assisted':check("modal.innerText.includes(N[19])")
            click('#modal .change')
            check("!modal.open&&!state.finished&&state.ids.join()==='0'")
            click('.finish');click('#modal .confirm')
            check("!modal.open&&state.finished&&!$('.finish')&&!state.skipped")
            if kind=='draw':check("!!$('.ink circle')")
            click('#lesson .change')
            check("!state.finished&&state.ids.join()==='0'")
            if kind in ('check-in','reflect'):
                click('.skip');click('.confirm');check("state.skipped&&!outcome()")
    for kind in evaluate('types'):
        preview(type=kind,route='typing',reading='none',load=2,grade='10')
        check("!D.hold&&!$('textarea')&&$('.digit').innerText==='1'",'spokenKeys')
        p.keyboard.press('2');check("state.ids.join()==='1'&&voice&&!state.finished",'spokenKeys')
        click('.next');p.keyboard.press('4')
        check("state.ids.includes(3)&&!state.finished&&voice&&$('.tile[data-i=\"3\"]').hasAttribute('data-spoken')",'spokenKeys')
        click('.finish');click('.replay');check('voice&&modal.open&&!state.finished','spokenKeys')
        click('#modal .change')
    preview(type='guided')
    click('.tile')
    check("$('.tideNote').innerText===L.tide[0]&&$('.tide').getAttribute('transform').includes('0.38')")
    click('.tile[data-i="1"]')
    check("$('.tideNote').innerText===L.tide[1]&&$('.tide').getAttribute('transform').includes('1.08')")
    preview(type='guided',cvi=True);click('.tile')
    check("$('.cviWater .tide')&&!$('.seascape')&&$('.tideNote').innerText===L.tide[0]")
    preview(type='draw',hand='left',load=2,minimum=72)
    r=p.locator('.ink').bounding_box()
    p.mouse.move(r['x']+20,r['y']+20);p.mouse.down()
    p.mouse.move(r['x']+150,r['y']+65,steps=8);p.mouse.up()
    check("state.ink[0].length>5&&$('.ink polyline')")
    click('.clear');click('.undo');check("state.ink[0].length>5")
    click('.finish');check("$('#modal .ink polyline')");click('#modal .change')
    preview(type='speak',route='aac',locale='en')
    click('#lesson > .row button');check("$('#phrase').innerText===A[30]&&!outcome()")
    preview(route='switch',scan=0);check("scanNode.classList.contains('listen')")
    p.keyboard.press('ArrowRight');check("scanNode.classList.contains('tile')")
    p.keyboard.press('Space');check("state.ids.join()==='0'&&!state.finished")
    p.keyboard.press('Escape');check("paused&&!scanNode")
    p.keyboard.press('Escape');check("!paused&&scanNode")
    preview(route='switch',scan=3000);check("!!scanTimer&&!!scanNode")
    click('#lesson .scanTool:last-child');check("paused&&scanNode===null")
    preview(route='eye_gaze',dwell=1000,confirm=False)
    p.locator('.tile').first.hover();p.locator('.tile.current').wait_for(timeout=2200)
    check("D.confirm&&!outcome()&&$('.finish').disabled")
    click('.commitGaze');check("outcome()&&!state.finished")
    preview(route='partner_assisted',confirm=False);check('D.confirm')
    preview(confirm=False);click('.tile');check('!state.finished');click('.finish');check('state.finished&&!modal.open')
    preview(cvi=True,calm=True,minimum=88)
    click('.tile');click('.tool')
    check("modal.open&&$('.cviCoach')&&!$('.coach img')&&getComputedStyle(modal,'::backdrop').backgroundColor==='rgb(20, 17, 29)'")
    p.keyboard.press('Escape');check("!modal.open&&state.ids[0]===0&&document.activeElement===$('.tool')")
    for t in (2,3):
        click('.tool:nth-child('+str(t)+')');check('modal.open&&!$(".cviCoach")')
        click('#modal .primary');check('state.ids[0]===0')
    for route in ('aac','partner_assisted','switch'):
        preview(route=route,reading='symbols',load=2)
        check("D.hold==='symbols'&&!$('.finish')&&document.querySelectorAll('.symbolSlot').length===2")
        click('.tool');check('modal.open&&modal.innerText.includes(N[12])');click('#modal .primary')
    preview(type='speak',vocal=True);check("D.hold==='voice'&&!$('.finish')")
    preview(type='guided');click('.tile')
    evaluate("apply({...cfg,media:'missing'},true)")
    check("D.hold==='picture'&&!$('.finish')")
    click('.repeat');check("!D.hold&&state.ids[0]===0")
    preview(media='missing');check("!D.hold&&!$('.specimen')&&$('.tile')")
    preview(media='offline',pacing='extended');check("main.innerText.includes(T[3])&&main.innerText.includes(N[29])")
    for locale in evaluate("Object.keys(locales)"):
        preview(locale=locale,grade='12',content='text',load=6)
        check("main.querySelectorAll('.tile').length===6&&$('.passage').lang==='en'&&$('.passage p').textContent.length===468",'passages')
        preview(locale=locale,grade='12',content='text',load=6,independent=True,confirm=False)
        check("D.confirm&&!$('.listen')&&!$('.coach img')&&$('.passage h2').textContent!==passage.title&&!state.ids.length",'independent')
        click('.tool');check("modal.innerText.includes(N[3])&&!$('.cviCoach')",'independent');click('#modal .primary')
        preview(locale=locale,audio=True)
        check("cfg.locale==='en'?!D.hold:D.hold==='audio'",'localAudio')
    preview(independent=True,content='text',audio=True);check("D.hold==='access'")
    preview(type='choose',load=6,total=6,grade='PRE_K')
    check("D.limit===4&&$('.next')");click('.next')
    check("document.querySelectorAll('.tile').length===2&&$('.tile').dataset.i==='4'")
    preview(locale='ar',hand='right',minimum=72)
    check("main.dir==='rtl'&&$('#mast').dir==='rtl'&&getComputedStyle($('.counter')).direction==='ltr'")
    check("$('.tile').getBoundingClientRect().left>$('.tile[data-i=\"1\"]').getBoundingClientRect().left")
    for hand in ('left','right'):
        preview(hand=hand,load=2,total=2,minimum=72,grade='1')
        check("document.querySelectorAll('.tile').length===2&&!$('.paging')&&$('.tile').getBoundingClientRect().height>=72")
        check("cfg.hand==='left'?$('.finish').getBoundingClientRect().left<innerWidth/2:$('.finish').getBoundingClientRect().left>innerWidth/2")
    preview(type='choose',reading='none',total=2,load=2,captions=True)
    click('.listen');assert evaluate("""new Promise(resolve=>{const clip=voice;if(!clip)return resolve(false);if(clip.currentTime>0)return resolve(true);clip.addEventListener('timeupdate',()=>resolve(clip.currentTime>0),{once:true});setTimeout(()=>resolve(false),2500)})""")
    check("$('#caption').innerText===title()&&!$('#caption').hidden&&voice.src.startsWith('data:audio/')",'audio')
    click('.listen');check("!voice&&$('#caption').hidden",'audio')
    click('.tile');check("$('#caption').innerText===choices[0]",'audio')
    click('.finish');click('.replay');check("$('#dialogCaption').innerText===choices[0]",'audio');click('#modal .change')
    # Decode every sample, including every passage sentence, without network access.
    clips=evaluate("""async()=>{
      stop();const ctx=new OfflineAudioContext(1,1000,16000);
      for(const line of [...L.full,...L.short,...L.tide,...passage.sentences,...L.draw,...L.talk,...L.steps,...L.feel,...L.reflect,...L.finds])if(!media[line])throw Error(line);
      for(const uri of Object.values(media)){
       const b=Uint8Array.from(atob(uri.split(',')[1]),c=>c.charCodeAt(0));
       if((await ctx.decodeAudioData(b.buffer)).duration<=0)throw Error('bad audio')
      }
      return Object.keys(media).length
    }""")
    assert clips==140
    preview(type='choose',grade='11',content='text',load=6,locale='ar',large=True)
    evaluate("""()=>{passage.sentences=Array.from({length:20},(_,i)=>('A tide pool changes. '.repeat(13))+'Listen.');render()}""")
    check("$('.passage p').innerText.length===5619&&$('.passage').dir==='ltr'&&$('.passage').scrollHeight>innerHeight*3&&document.documentElement.scrollWidth===390",'passages')
    click('.tile[data-i="5"]');check("state.ids[0]===5&&$('.finish').getBoundingClientRect().top>0",'passages')
    box(1440,900)
    preview(type='manipulate',total=3,load=3)
    click('[data-find="1"] rect:last-child');check("state.ids[0]===1&&$('.tray .specimen')")
    preview(type='choose',total=3,load=3)
    p.locator('.tile').first.focus();p.keyboard.press('Enter');check("state.ids[0]===0")
    p.emulate_media(forced_colors='active')
    for kind in evaluate('types'):
        preview(type=kind,minimum=72)
        p.locator('.tile').first.focus();p.keyboard.press('Space')
        check("$('.tile').getAttribute('aria-pressed')==='true'&&getComputedStyle($('.tile')).borderWidth==='2px'&&$('.tile .mark').offsetWidth>0",'forcedColors')
    p.emulate_media(forced_colors='none')
    box(390,844)
    click('#settings');p.select_option('[name="test"]','2');click('#form [type="submit"]')
    check("cfg.grade==='1'&&cfg.total===2&&cfg.minimum===72&&D.limit===2&&!panel.open")
    click('#settings');p.select_option('[name="grade"]','12');p.select_option('[name="locale"]','ar')
    click('#form [type="submit"]');check("D.band==='g912'&&cfg.locale==='ar'&&cfg.minimum===72&&cfg.total===2")
    check("localStorage.length===0&&sessionStorage.length===0")
    assert not issues,issues[:5]
    print(json.dumps(dict(browser=browser.version,viewports=geometry,checks=counts,decodedClips=clips,
        contrast=pairs,errors=0,externalRequests=0),indent=2))
    browser.close()
