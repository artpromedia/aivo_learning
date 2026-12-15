// Standalone, local browser regression checks. No real accounts or services.
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require(require.resolve('playwright',{paths:[__dirname,path.resolve(__dirname,'../../../e2e')]}));
const base = path.resolve(process.argv[2] || __dirname);
const failures = [];
const sizes = [[390,844],[834,1194],[1112,834],[1440,960]];
let views = 0, completed = 0;
async function check(browser, ar, width, height) {
  const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  page.setDefaultTimeout(3000);
  page.on('pageerror',err=>failures.push(err.message));
  await page.route(/^https?:/,route=>{ failures.push('Network request');return route.abort(); });
  const suffix = ar ? '-ar.html' : '.html';
  const open = async(slug,hash='')=>page.goto(pathToFileURL(path.join(base,slug+suffix)).href+hash);
  const el = s => page.locator(s);
  const view = async (stage, hidden=false) => {
    await el('#flow[data-view] h1').waitFor({state:'visible'});
    const actual = await el('#flow').getAttribute('data-view');
    assert.equal(actual,stage,stage+' at '+width+(ar?' ar':' en'));
    const result=await page.evaluate(async()=>{
      await document.fonts.ready;
      return [document.documentElement.scrollWidth<=innerWidth,
        document.querySelectorAll('h1').length,document.documentElement.dir,
        document.querySelector('main').innerText];
    });
    assert.deepEqual(result.slice(0,3),[true,1,ar?'rtl':'ltr'],stage);
    if(hidden)assert.doesNotMatch(result[3],/Sam R\.|Mia P\.|Cedar (School|District)|سام ر\.|ميا ب\.|مدرسة الأرز|منطقة الأرز/);
    views++;
  };
  const click=async action=>el('[data-go="'+action+'"]').first().click();
  const submit=()=>el('[type=submit]').click();
  const action=k=>el('[data-link="'+k+'"]').click();
  const extra=async key=>{
    await el('main summary').first().click();
    await click(key);
  };
  const verify=async signup=>{
    await view('receive',true); await click('verify'); await view('verify',true);
    if(signup){
      await click('register'); await view('register',true); await click('new-code');
    }else await click('existing');
    await view('code',true);await click('verified');
    if(signup){
      await view('agreements',true);
      assert(await el('[data-go=offer]').isDisabled());
      await el('#setup-check').check(); await click('offer');
    }
  };
  const send=async(admin=false)=>{
    await view('review');
    if(admin){await click('step-up');await view('step-up');}
    await click('send');await view('receipt');await click('delivered');
  };
  const welcome=async()=>{
    await view('onboard');await click('home');await view('home');
    await click('manage');await view('manage');
    assert.equal(await el('article').first().locator('[data-go^="withdraw:"]').count(),0);
    await click('see:0');await view('accepted',true);completed++;
  };
  try{
    await open('invitations');
    for(const slug of ['family-invitations','district-invitations','school-link']){
      for(const hash of ['','#manage','#receive']){
        await el('a[href="'+slug+suffix+hash+'"]').click();
        await view(hash.slice(1)||'new',hash==='#receive');
        await open('invitations');
      }
    }
    for(const role of ['parent-second','parent-teacher','parent-caregiver','parent-therapist']){
      await open('family-invitations');
      await el('input[value="'+role+'"]').check();await submit();await view('access');
      const selected = el('[name=scope]:checked');
      assert(await selected.count()>=3);
      await el('[name=duration]').selectOption('30-days');await submit();
      await send();await verify(role==='parent-second');await view('offer');
      assert.match(await el('main').innerText(),ar?/٣٠ يومًا/:/30 days/);
      await click('agree');await welcome();
    }
    for(const role of ['SCHOOL_ADMIN','TEACHER','DISTRICT_ADMIN','THERAPIST','SPED_LEAD','CAREGIVER']){
      await open('district-invitations');
      await el('[name=role]').selectOption(role);
      if(role!=='DISTRICT_ADMIN')await el('select[name=school]').selectOption('lake');
      else assert.equal(await el('[name=school]').count(),0);
      await submit();await send(role.endsWith('_ADMIN'));await verify(role==='SCHOOL_ADMIN');
      await view('offer');
      assert.match(await el('main').innerText(),role==='DISTRICT_ADMIN'?/Cedar District|منطقة الأرز/:/Lake School|مدرسة البحيرة/);
      await click('agree');await welcome();
    }
    await open('school-link');await submit();await send();await verify(true);
    await view('roster-check',true);await extra('roster-unmatched');await view('roster-unmatched',true);
    await click('roster-correction');await view('roster-correction',true);
    await click('roster-match');await view('roster-match');await click('roster-confirm');await welcome();
    await open('school-link','#receive');await verify(false);
    await extra('roster-wait');await view('roster-wait',true);await click('roster-approved');
    await view('roster-approved');await click('roster-decline');await click('roster-declined');await view('declined',true);
    await open('school-link','#link-start');await view('link-start');
    assert(await el('[data-link=preview]').isDisabled()); await el('#link-destination').check();
    await action('preview');await view('link-preview');await click('link-parent');
    assert(await el('[data-link=approve]').isDisabled());await el('#link-review').check();
    await action('approve');await view('link-wait');
    await click('link-school');await action('approve');await view('link-receipt');
    await click('link-final');await action('confirm');await view('link-done');completed++;
    for(const slug of ['family-invitations','district-invitations','school-link']){
      await open(slug,'#manage');await click('withdraw:0');await click('manage');
      await click('withdraw:0');await click('remove');await view('manage');
      await click('see:0');await view('withdrawn',true);
      await click('manage');await click('see:1');await view('expired',true);
      await click('manage');await click('resend:1');await click('replace');await view('receipt');
      await click('manage');await click('replaced');await view('replaced',true);
      await click('manage');await click('resend:2');await click('replace');await click('delivered');
      await extra('wrong');await view('wrong',true);await click('verify');await click('existing');
      await click('code-error');await view('code-error',true);
    }
    await open('family-invitations');
    await el('input[name=email]').fill('rae@example.test');await submit();await view('new');
    assert(await el('#problem').isVisible());await el('[name=email]').fill('case@example.test');
    await submit();await view('access');
    for(const box of await el('[name=scope]').all())await box.uncheck();
    await submit();await view('access');assert(await el('#problem').isVisible());
    await el('[name=scope]').first().check();await submit();
    await extra('save-failed');await view('save-failed');await click('review');await extra('send-failed');
    await view('receipt');assert.equal(await el('[data-go=delivered]').count(),0);
    await click('manage');await extra('unavailable');await view('unavailable');
    await open('family-invitations','#receive');await verify(false);await click('decline');await click('refuse');await view('declined',true);
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  try{
    for(const size of sizes)await Promise.all([false,true].map(ar=>check(browser,ar,...size)));
    assert.deepEqual(failures,[]);
    console.log({views,completed,errors:failures.length});
  } finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
