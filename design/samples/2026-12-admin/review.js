'use strict';
const context = {
  district:[t('Lakeview District','منطقة ليكفيو'),t('District admin','مسؤول المنطقة'),t('District overview','نظرة عامة على المنطقة'),t('12 schools','12 مدرسة'),'LD'],
  school:[t('Cedar Grove','مدرسة سيدار غروف'),t('School admin','مسؤول المدرسة'),t('School overview','نظرة عامة على المدرسة'),t('24 classes','24 فصلًا'),'CG'],
  sponsor:[t('Juniper Foundation','مؤسسة جونيبر'),t('Sponsor admin','مسؤول الجهة الراعية'),t('Sponsor overview','نظرة عامة على الرعاية'),t('4 cohorts','4 مجموعات'),'JF'],
  platform:[t('Aivo Learning','أيفو للتعلم'),t('Super admin','المسؤول العام'),t('Platform overview','نظرة عامة على المنصة'),t('All tenants','كل المؤسسات'),'SA']
};
const [org,position,heading,scope,initials]=context[role];
const sample=`<span class="tag">${t('Sample data','بيانات تجريبية')}</span>`;
const homeUrl=role+'.html'+language;
const homeEntry=role==='platform'?destinations.platform[0][2][0]:[t('Home','الرئيسية'),t('Home','الرئيسية'),homeUrl];
const groups=destinations[role];
const allItems=groups.flatMap(g=>g[2]);
const pinNames={
  district:['Plans and deadlines','Schools','Usage and licences'],
  school:['Reviews due','Classes','School reports'],
  platform:['System health','Tenants & districts','Global audit'],
  sponsor:['Vouchers','Cohort impact']
}[role];
let pins=pinNames.map(n=>allItems.find(r=>r[0]===n)).filter(Boolean);
const local={'/admin/district/iep':'queue.html','/admin/district/settings':'settings.html','/platform':homeUrl};
const navGlyph=name=>{
  const byName={
    'Learning overview':'trend','First-assessment policies':'review','Measurement protocols':'chart',
    'Adaptive learning':'layers','System health':'pulse','Tenants & districts':'building',
    'Background jobs':'clock','Status page':'pulse','Command Center':'grid','School staff':'users',
    'Learners':'users','Learner continuity':'shield','Add a learner':'plus','Import learners':'file',
    'School reports':'chart','Classes':'book','Special education':'file'
  };
  if (Object.hasOwn(byName,name))return byName[name];
  const match=[
    [/^(Home|Overview|الرئيسية)$/, 'home'],[/lan|eview|ompliance/,'review'],[/class|chool|tenant|ustomer/i,'school'],
    [/earning|urriculum|ontent|esson/,'book'],[/setting|provision|integration|operation|set up/i,'settings'],[/eople|taff|acilitator|earner|amily|ccess/,'users'],
    [/sage|eat/,'seats'],[/afety|rust|security/i,'shield'],[/ealth/,'pulse'],[/pecial|eport|udit/,'file'],[/oucher|oupon/,'ticket'],
    [/mpact|ntelligence/,'chart'],[/ignal|otification/,'bell'],[/dmin/,'lock']
  ].find(([re])=>re.test(name));
  return match?match[1]:'layers';
};
const itemName=r=>r[ar?1:0];
function navItem(r){
  const [en,,url]=r,name=itemName(r), href=local[url]||(url===homeUrl?url:url.startsWith('#')?homeUrl+url:null);
  const current=href?.split('?')[0]===page+'.html'&&!url.startsWith('#');
  const body=icon(navGlyph(en))+'<span class="navtext">'+name+'</span>';
  return href?`<a class="navrow" aria-label="${name}" href="${href}" ${current?'aria-current="page"':''}>${body}</a>`:
    `<button class="navrow" aria-label="${name}" data-route="${url}">${body}</button>`;
}
function sidebar(){
  const section=(name,glyph,items,open,cls='')=>`<details class="${cls}" ${open?'open':''}>
      <summary aria-label="${name}">${icon(glyph)}<span class="navtext">${name}</span>${icon('down')}</summary>
      ${items.map(navItem).join('')}</details>`;
  const pinned=section(t('Pinned','المثبّتة'),'pin',pins,true,'pin-group');
  const other=groups.map(([en,arabic,items],i)=>{
    const filtered=items.filter(r=>r!==homeEntry&&!pins.includes(r));
    return filtered.length?section(t(en,arabic),navGlyph(en),filtered,
      role==='sponsor'||(role==='platform'&&i===0)||(role==='district'&&i===2&&page!=='settings')||(role==='school'&&i===1)||(page==='settings'&&i===0)):'';
  }).join('');
  return `<aside class="sidenav"><a href="index.html" class="logo">${brand}</a>
    <nav aria-label="${t('Main navigation','التنقل الرئيسي')}">${navItem(homeEntry)}${pinned}${other}</nav>
    <div class="side-foot">
    <button class="si" aria-label="${t('Edit pins','تعديل التثبيت')}" data-pins>${icon('pin')}<span class="navtext">${t('Edit pins','تعديل التثبيت')}</span></button>
    <a class="si" aria-label="${t('All samples','جميع النماذج')}" href="index.html">${icon('grid')}<span class="navtext">${t('All samples','جميع النماذج')}</span></a></div></aside>`;
}
const searchText=t('Search or jump to…','ابحث أو انتقل إلى…');
function topbar(){
  return `<header class="topbar">
    ${ib('menu',t('Toggle navigation','تبديل قائمة التنقل'),'data-nav')}
    <button class="quick" data-search>${icon('search')}${searchText}<kbd dir="ltr">Ctrl K</kbd></button>
    <div class="identity"><strong>${org}</strong><span class="sub">${position}</span></div>
    <div class="tools">
    <button class="ib notif" data-alerts aria-label="${t('2 notifications','إشعاران')}">${icon('bell')}<b>2</b></button>
    ${ib('help',t('Help','المساعدة'),'data-help')}
    <button class="ib profile" aria-label="${t('Profile','الملف الشخصي')}" data-profile>${initials}</button></div></header>`;
}
function openPalette(){
  popup(t('Jump to a page','انتقل إلى صفحة'),`<input type="search" placeholder="${searchText}" aria-label="${searchText}" autofocus><div class="results"></div>`);
  const input=$('input',modal);
  input.oninput=()=>{
    const items=[...new Set([homeEntry,...allItems])].filter(r=>itemName(r).toLowerCase().includes(input.value.trim().toLowerCase()));
    $('.results',modal).innerHTML=items.map(navItem).join('')||t('No matches','لا توجد نتائج');
  };
  input.oninput();
  input.onkeydown=e=>{if(e.key==='Enter')$('.results .navrow',modal)?.click()};
}
function drawer(){popup(t('Navigation','التنقل'),sidebar(),'drawer')}
function rail(force){
  const el=$('.layout');
  el.classList.toggle('rail',force??!el.classList.contains('rail'));
  $('[data-nav]').setAttribute('aria-expanded',String(!el.classList.contains('rail')));
}
function editPins(){
  popup(t('Pinned pages','الصفحات المثبّتة'),`<p>${t('Choose up to three pages for this preview.','اختر حتى ثلاث صفحات للمعاينة.')}</p><div class="results">${allItems.map((r,i)=>r===homeEntry?'':`<button class="navrow choice" data-pin="${i}" aria-pressed="${pins.includes(r)}">${icon(pins.includes(r)?'check':'plus')}${itemName(r)}</button>`).join('')}</div>`);
  $$('[data-pin]',modal).forEach(btn=>btn.onclick=()=>{
    const row=allItems[btn.dataset.pin];
    if(!pins.includes(row)&&pins.length>=3){
      $('p',modal).textContent=t('Unpin a page first.','ألغِ تثبيت إحدى الصفحات أولًا.');
      $('p',modal).setAttribute('role','alert');
      return;
    }
    pins=pins.includes(row)?pins.filter(p=>p!==row):[...pins,row];
    btn.innerHTML=icon(pins.includes(row)?'check':'plus')+itemName(row);
    btn.setAttribute('aria-pressed',pins.includes(row));
    $('.layout>.sidenav').outerHTML=sidebar();
  });
}
function wireShell(){
  const narrow=matchMedia('(max-width: 1111px)');
  // Keep keyboard order aligned with the wrapped top bar.
  const wrapped=matchMedia('(max-width: 800px)');
  function moveSearch() {
    const field=$('[data-search]');
    if(wrapped.matches)$('.topbar').append(field);
    else $('.topbar').insertBefore(field,$('.identity'));
  }
  moveSearch();
  wrapped.addEventListener('change',moveSearch);
  const nav=$('[data-nav]');
  function reflect() {
    if(narrow.matches)nav.setAttribute('aria-expanded',String(modal.open&&modal.classList.contains('drawer')));
    else nav.setAttribute('aria-expanded',String(!$('.layout').classList.contains('rail')));
  }
  nav.onclick=()=>{narrow.matches?drawer():rail();reflect()};
  modal.addEventListener('close',reflect);
  narrow.addEventListener('change',reflect);
  reflect();
  $('[data-search]').onclick=openPalette;
  $('[data-help]').onclick=()=>popup(t('Help','المساعدة'),t('<p>Press Ctrl or ⌘ and K to find a page. Use the arrow keys on a line chart to read each day. Select Table for every value.</p><p>Sample actions stay on this page. Reload to reset them.</p>','<p>اضغط على Ctrl أو ⌘ مع K للبحث عن صفحة. استخدم الأسهم على المخطط لقراءة قيم كل يوم، أو افتح الجدول لعرض كل القيم.</p><p>أعد تحميل الصفحة لإلغاء التغييرات التجريبية.</p>'));
  $('[data-alerts]').onclick=()=>popup(t('Notifications','الإشعارات'),`<p>${t('Your dashboard snapshot is ready.','لقطة لوحة المعلومات جاهزة.')}</p><p>${t('You can now pin your most used pages.','يمكنك الآن تثبيت الصفحات الأكثر استخدامًا.')}</p>${source(t('Notifications','الإشعارات'))}`);
  $('[data-profile]').onclick=()=>popup(org,`<p>${position}</p>${role==='platform'?navItem(['Settings','الإعدادات','/platform/settings']):''}${link(t('All samples','جميع النماذج'),'index.html')}`);
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
      e.preventDefault();openPalette();
    }
  });
  document.addEventListener('click',e=>{
    const route=e.target.closest('[data-route]');
    if(route)popup(route.textContent,`<p>${t('This destination is outside the sample.','هذه الوجهة خارج نطاق المعاينة.')}</p><p dir="ltr" class="sub">${route.dataset.route}</p>${link(t('Return home','العودة للرئيسية'),homeUrl)}`);
    if(e.target.closest('[data-pins]'))editPins();
    if(e.target.closest('[data-drawer]'))drawer();
    if(!narrow.matches&&e.target.closest('[data-rail]'))rail(true);
    if(!narrow.matches&&e.target.closest('[data-expanded]'))rail(false);
  });
  const tip=$('#tip');
  for(const type of ['focusin','pointerover'])document.addEventListener(type,e=>{
    const item=e.target.closest('.rail>.sidenav :is(.navrow,summary,.si)');
    if(!item||narrow.matches)return;
    tip.hidden=false;
    tip.textContent=item.textContent.trim();
    tip.style.top=Math.max(0,Math.min(innerHeight-52,item.getBoundingClientRect().top))+'px';
  });
  for(const type of ['focusout','pointerout','scroll','click'])document.addEventListener(type,()=>tip.hidden=true,true);
}
function header(){
  const names={queue:'Plan reviews',pipeline:'School rollout',settings:'District settings',shell:'Console navigation',parts:'Dashboard components',states:'Data states'};
  const details=isHome?scope:page==='pipeline'?'Lakeview District':null;
  const period=role==='sponsor'?30:Number(params.get('days'))===30?30:7;
  return `<div class="between page-head">
    <div class="flex"><h1>${isHome?heading:names[page]}</h1>${details?'<span class="scope">'+details+'</span>':''}${sample}</div>
    ${isHome?`<div class="flex">
      ${role==='sponsor'?`<button class="btn primary" data-issue>${icon('plus')}${t('Issue family vouchers','إصدار قسائم عائلية')}</button>`:''}
      <span class="asof">${t('Dec 11','11 ديسمبر')} · ${stamp}</span>
      <button class="btn" data-period>${icon('calendar')}${t('Last '+period+' days','آخر '+period+(period===30?' يومًا':' أيام'))}${icon('down')}</button>
      ${ib('refresh',t('Refresh','تحديث'),'data-refresh')}</div>`:''}</div>`;
}
function render(){
  if(page==='index'){
    $('#app').innerHTML=indexPage();
    const observer=new ResizeObserver(entries=>{
      for(const {target,contentRect} of entries){
        $('iframe',target).style.transform='scale('+(contentRect.width/1440)+')';
      }
    });
    $$('.thumbnail').forEach(node=>observer.observe(node));
    return;
  }
  const content=isHome?home():patterns[page]?patterns[page]():examples[page]();
  const footer=`<footer class="between">${link(t('All samples','جميع النماذج'),'index.html')}
    ${isHome?`<div class="flex">${link(t('العربية','English'),page+'.html'+t('?lang=ar',''))}
      ${link(params.has('first')?t('Standard view','العرض المعتاد'):t('First use','الاستخدام الأول'),page+'.html?'+(ar?'lang=ar&':'')+(params.has('first')?'':'first'))}</div>`:''}</footer>`;
  $('#app').innerHTML=`<a class="skip" href="#main">${t('Skip to content','تخطَّ إلى المحتوى')}</a>
    <div class="layout">${sidebar()}<div>${topbar()}<main id="main" tabindex="-1">${header()}${isHome&&params.has('first')?'<p class="first-note">'+t('First use · No earlier period is available for comparison.','الاستخدام الأول · لا توجد فترة سابقة للمقارنة.')+'</p>':''}${content}${footer}</main></div></div>
    <div id="tip" hidden aria-hidden="true"></div>`;
  if(ar)document.title=heading+' · '+org;
  wireShell();wireCharts();
  if(patterns[page])patterns.init(page);
  if(isHome)wireHome();else if(!patterns[page])wireExamples();
  if(location.hash)document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
render();
