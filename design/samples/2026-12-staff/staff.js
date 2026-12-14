// Reuse the approved D14 navigation glyphs in this isolated sample.
(() => {
'use strict';
const paths = {
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  home:'M3 10l9-7 9 7v10H15v-6H9v6H3z',
  menu:'M3 5h18v14H3z M9 5v14 M6 9v.1 M6 12v.1',
  pin:'M8 3h8l-1 8 4 4H5l4-4z M12 15v6',
  search:'M17.5 10a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0 M16 16l5 5',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 2 4 0 M12 2v1',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2 M12 17v.15',
  users:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 21a8 7 0 0 1 16 0 M17 4q6 4 0 8 M19 15q3 2 3 6',
  school:'M3 21h18 M5 21V9l7-5 7 5v12 M2 11l10-7 10 7 M10 21v-6h4v6 M12 11v-1',
  settings:'M2 6h4m6 0h10M2 17h10m6 0h4 M12 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  file:'M15 3H5v18h14V7z M14 3v5h5 M9 12h6 M9 16h5',
  shield:'M12 2l8 4v6q0 6-8 10-8-4-8-10V6z M8 12l3 3 5-6',
  calendar:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
  check:'M4 12l5 5 11-11',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
  alert:'M12 3l10 17H2z M12 9v4 M12 16v.25',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  down:'M6 9l6 6 6-6',
  close:'M5 5l14 14M5 19L19 5',
  plus:'M3 12h18M12 3v18',
  dots:'M5 12h.5M12 12h.5M19 12h.5',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  filter:'M2 5h20M5 12h14M9 19h6',
  seats:'M5 11V6q0-3 3-3h8q3 0 3 3v5 M6 14h12v-2a2 2 0 1 1 4 0v6H2v-6a2 2 0 1 1 4 0zM5 18v3 M19 18v3',
  refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
  trend:'M3 19l6-7 4 3 8-10 M15 5h6v6',
  table:'M3 4h18v16H3z M3 10h18M3 15h18 M10 10v10',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  chart:'M4 20h16M5 16v-5m7 5V4m7 12V8',
  pulse:'M2 12h5l3-8 4 16 3-8h5',
  wallet:'M21 8H4V5l13-2v5 M4 8v12h17V8 M21 12h-6v4h6',
  ticket:'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4z M14 5v2m0 4v2m0 4v2',
  layers:'M2 8l10-5 10 5-10 5z M2 12l10 5 10-5M2 16l10 5 10-5',
  building:'M2 21h20 M4 21V3h10v18 M14 9h6v12 M8 7h2m-2 4h2m-2 4h2',
  review:'M8 5H5v16h14V5h-3 M9 3h6v4H9z M9 14l2 2 4-5'
};
function icon(name) {
  return '<svg aria-hidden="true" class="icon i-'+name+'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+(paths[name]||paths.grid)+'"/></svg>';
}

Object.assign(paths, {
  user:paths.users, note:paths.file,
  phone:'M4 3h4l2 5-3 2q2 5 7 7l2-3 5 2v4q-2 3-8-1T4 10Q1 5 4 3z',
  mail:'M3 5h18v14H3z M3 6l9 7 9-7',
  edit:'M4 20l5-1L21 7l-4-4L5 15z M14 6l4 4'
});

const q = new URLSearchParams(location.search);
const ar = q.get('lang') === 'ar';
const t = (en,arabic) => ar ? arabic : en;
const $ = s => document.querySelector(s);
document.documentElement.lang=t('en','ar');
document.documentElement.dir=t('ltr','rtl');
$('.skip').textContent=t('Skip to content','تخطّ إلى المحتوى');
const groups = [
 [t('Team views','مساحات الفرق'),{
    sales:['user','Sales','المبيعات','Lead record','سجل العميل المحتمل'],
    support:['help','Support','الدعم','Support case','حالة دعم'],
    marketing:['chart','Marketing','التسويق','Campaign','حملة'],
    approval:['wallet','Finance','المالية','Finance approvals','الموافقات المالية'],
    security:['shield','Security','الأمن','Security registers','سجلات الأمن'],
    incident:['pulse','DevOps','عمليات التطوير','Service incident','حادث في الخدمة'],
    activity:['clock','Super admin','المسؤول الأعلى','Activity log','سجل النشاط'],
    care:['users','Customer care','خدمة العملاء','Cases to follow up','حالات للمتابعة'],
    engineering:['layers','Engineering','الهندسة','Escalations','الحالات المُصعّدة']
 }],
 [t('Staff tasks','مهام الموظفين'),{
    content:['book','Content seat','مسؤول المحتوى','Content review','مراجعة المحتوى'],
    pipeline:['layers','Pipeline','مسار المبيعات','Leads and deals','العملاء المحتملون والصفقات'],
    tenant:['building','Organization','المؤسسة','Organization record','سجل المؤسسة'],
    pilot:['edit','Pilot','التجربة','Set up a pilot','إعداد تجربة'],
    deployment:['school','Deployment','النشر','School deployment','تفعيل المدرسة'],
    provision:['plus','Provision access','إعداد الوصول','Provision a pilot','تفعيل تجربة'],
    export:['file','Export','تصدير','Export records','تصدير السجلات'],
    denied:['lock','Permissions','الصلاحيات','Finance approvals','الموافقات المالية'],
    signin:['user','Sign in','تسجيل الدخول','Staff sign-in','دخول الموظفين'],
    mfa:['shield','Verification','التحقق','Verify your sign-in','تأكيد تسجيل الدخول']
 }],
 [t('Customer views','صفحات العملاء'),{
    contact:['help','Contact support','التواصل مع الدعم','Contact support','التواصل مع الدعم'],
    request:['file','Request status','حالة الطلب','Request status','حالة الطلب'],
    consent:['shield','Support view','وصول الدعم','Support access','وصول فريق الدعم'],
    plan:['ticket','Plan discount','خصم الخطة','Your plan','خطتك'],
    quote:['mail','Quote email','رسالة عرض السعر','Your school quote','عرض السعر لمدرستكم']
 }]
];
const views=Object.assign({},...groups.map(g=>g[1]));
const page=Object.hasOwn(views,q.get('page'))?q.get('page'):'sales';
const marketingReader=page==='content' && q.get('viewer')==='marketing';
const customer=Object.hasOwn(groups[2][1],page);
const account=['signin','mfa'].includes(page);
const simple=customer||account;
const name=k=>t(views[k][1],views[k][2]);
const title=t(views[page][3],views[page][4]);
document.title=title+' · '+t('Design review','مراجعة التصميم');
const stateNames={
 ready:t('Ready','جاهز'),loading:t('Loading','جارٍ التحميل'),empty:t('Empty','فارغ'),
 partial:t('Partial','بيانات جزئية'),failed:t('Failed','تعذّر التحميل'),denied:t('Denied','ممنوع'),
 readonly:t('Read only','للقراءة فقط')
};
const state=Object.hasOwn(stateNames,q.get('state'))?q.get('state'):(page==='denied'?'denied':'ready');
function go(p, more={}) {
  const params=new URLSearchParams({page:p,...(ar?{lang:'ar'}:{}),...more});
  return 'index.html?'+params;
}
const back=t('Back to sales','العودة إلى المبيعات');
const ib=(ic,label,kind)=>`<button type="button" class="ib" title="${label}" aria-label="${label}" data-ui="${kind}">${icon(ic)}</button>`;
const nav=()=>groups.map(([heading,items])=>`<h2>${heading}</h2>${Object.keys(items).map(k=>`<a class="navrow" href="${go(k)}" ${page===k?'aria-current="page"':''}>${icon(views[k][0])}${name(k)}</a>`).join('')}`).join('');
const options=(items,value)=>Object.entries(items).map(([v,label])=>`<option value="${v}" ${v===value?'selected':''}>${label}</option>`).join('');
const switchLang=new URL(location.href);
for(const legacy of ['method','band'])switchLang.searchParams.delete(legacy);
switchLang.searchParams.set('lang',t('ar','en'));
const logo=$('[data-aivo-logo]');
const logoLink=`<a href="${go('sales')}" class="logo" aria-label="${back}">${logo.outerHTML}</a>`;
logo.remove();
const tools=`<div class="tools"><a class="link" lang="${t('ar','en')}" href="${switchLang.href.replaceAll('&','&amp;').replaceAll('"','&quot;')}">${t('العربية','English')}</a>
<button class="btn" data-ui="options" aria-label="${t('Preview settings','إعدادات المعاينة')}">${icon('settings')}<span class="s-review">${t('Preview','المعاينة')}</span></button></div>`;
const role=marketingReader?name('marketing'):Object.hasOwn(groups[0][1],page)?name(page):name(({content:'activity',deployment:'incident',tenant:'support',export:'marketing',denied:'care'})[page]||'sales');
const preview=t('Fictional records · Local preview','سجلات افتراضية · معاينة محلية');
const top=`<header class="topbar s-top">
 ${ib('menu',t('Browse samples','تصفّح النماذج'),'pages')}
 <div class="s-logo"></div>
 ${simple?'':`<button type="button" data-ui="search" class="quick">${icon('search')}${t('Find a sample','ابحث عن نموذج')}<kbd>Ctrl K</kbd></button>
 <div class="identity"><span class="s-role">${role}</span></div>`}${tools}</header>`;
const limited=() => {
  const retry=`<a class="btn" href="${go(page==='denied'?'sales':page)}">${t('Try again','حاول مجددًا')}</a>`;
  const none=t('No changes were made.','لم يتم إجراء أي تغييرات.');
  const checked=new Intl.DateTimeFormat(t('en-US','ar-EG'),{
    month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortOffset'
  }).format(new Date('2026-12-14T15:12:00Z'));
  const summary=label=>`<div class="s-block"><strong>${title}</strong><p>${label} · <bdi>${checked}</bdi></p></div>`;
  const content={
    loading:['clock',t('Loading this view…','جارٍ تحميل الصفحة…'),t('Waiting for the latest information.','ننتظر أحدث المعلومات.'),'<div class="s-stubs" aria-hidden="true"><span></span><span></span><span></span></div>'],
    empty:['file',account?t('Staff access is not configured','لم يتم إعداد وصول الموظفين'):t('No records yet','لا توجد سجلات بعد'),account?t('Ask your administrator to set up staff access.','اطلب من المسؤول إعداد وصول الموظفين.'):t('There are no entries for this view. You can choose another sample.','لا توجد عناصر لهذه الصفحة. يمكنك اختيار نموذج آخر.'),`<button class="btn" data-ui="pages">${t('Browse samples','تصفّح النماذج')}</button>`],
    partial:['alert',t('Some information is unavailable','بعض المعلومات غير متاحة'),t('Only confirmed details are shown. Changes are paused until this view is up to date.','نعرض المعلومات المؤكدة فقط. تتوقف التغييرات حتى تكتمل البيانات.'),summary(t('Last checked','آخر تحقق'))+retry],
    failed:['alert',t('We couldn’t load this view','تعذّر تحميل الصفحة'),none,retry],
    denied:['lock',customer?t('This account cannot open this page','لا يمكن لهذا الحساب فتح هذه الصفحة'):t('Your role cannot open ','لا يتيح دورك فتح ')+title,
      customer?t('Check which account you used or contact support.','تحقّق من الحساب الذي استخدمته أو تواصل مع الدعم.'):t('Ask a platform super admin for access.','اطلب الوصول من المسؤول الأعلى للمنصة.'),
      `<a class="btn" href="${go(customer?'contact':'care')}">${customer?name('contact'):name('care')}</a>`],
    readonly:['lock',t('Read only','للقراءة فقط'),customer?t('You can review these details. Contact support if you need changes.','يمكنك مراجعة هذه التفاصيل. تواصل مع الدعم لطلب التغييرات.'):t('You can review this information. A platform super admin can grant editing access.','يمكنك الاطّلاع على هذه المعلومات. يمكن للمسؤول الأعلى للمنصة منح صلاحية التعديل.'),summary(t('Last reviewed','آخر مراجعة'))]
  }[state];
  return `<section data-state="${state}" class="card s-ops s-state" role="${state==='failed'?'alert':'status'}"><span class="s-symbol">${icon(content[0])}</span><h2>${content[1]}</h2><p>${content[2]}</p><div class="s-ops">${content[3]}</div></section>`;
};
const helpers={t,go,icon,q};
function body(){
 if(state!=='ready' && !['partial','readonly'].includes(state))return limited();
 if(page==='denied'&&state!=='readonly')return state==='partial'?limited():limitedForDenial();
 const render=customer?window.customerViews:['sales','support','tenant','pipeline'].includes(page)?window.records:
   ['marketing','pilot','deployment','provision','export','approval','denied'].includes(page)?window.commerce:window.staffViews;
 const html=render(page==='denied'?'approval':page,helpers);
 if(state==='ready')return html;
 const content=document.createElement('div');
 content.innerHTML=html;
 content.querySelectorAll('button,a,input,select,textarea,summary').forEach(el=>{
    if(el.matches('a,button'))el.remove();else if(el.matches('summary'))el.parentElement.open=true;else el.disabled=true;
 });
 if(state==='partial') {
   const parts=content.querySelectorAll('.card');
   if(parts.length<2||account)return limited();
   parts[parts.length-1].remove();
 }
 return limited()+content.innerHTML;
}
function limitedForDenial(){return `<div class="s-ops card"><h2>${t('Access required','يلزم الحصول على إذن')}</h2><p>${t('Your role cannot open Finance approvals. Ask a platform super admin for access.','لا يمكنك فتح الموافقات المالية. اطلب الوصول من المسؤول الأعلى للمنصة.')}</p><a class="btn" href="${go('denied',{state:'readonly'})}">${t('Preview read-only access','معاينة وضع القراءة فقط')}</a></div>`}
const navTitle=t('Browse samples','تصفّح النماذج');
const optionsTitle=t('Preview settings','إعدادات المعاينة');
const close=ib('close',t('Close','إغلاق'),'close');
const root=$('#app');
root.innerHTML=`<div class="${simple?'s-public':'layout'}">
${simple?'':`<aside class="sidenav staff-nav"><div class="s-home"></div><nav aria-label="${navTitle}">${nav()}</nav><div class="side-foot sub">${preview}</div></aside>`}
<div class="s-page">${top}
<main id="work" tabindex="-1" class="${simple?'s-frame':''} ${['signin','mfa','request','quote','consent','plan'].includes(page)?'narrow':''}">
  <div class="page-head between"><div class="s-title"><span class="s-meta s-topic">${preview}</span><h1>${title}</h1></div>${state!=='ready'?`<button class="btn" data-ui="options">${stateNames[state]}${icon('down')}</button>`:''}</div>
  <div id="sample">${body()}</div>
</main></div></div>`;
const mobile=matchMedia('(max-width:1111px)');
function placeBrand(){
 const host=simple||mobile.matches?$('.s-logo'):$('.s-home');
 if(!host.firstElementChild){
   $('.logo')?.remove();
   host.innerHTML=logoLink;
 }
}
placeBrand();mobile.addEventListener('change',placeBrand);
const pages=$('#pages'),opts=$('#options');
pages.innerHTML=`<div class="between"><h2 id="pages-title">${navTitle}</h2>${close}</div>
<input type="search" aria-label="${navTitle}" placeholder="${t('Search by page or team','البحث بالصفحة أو الفريق')}">
<nav aria-label="${navTitle}" class="results">${nav()}</nav><p id="no-match" hidden>${t('No matching samples','لا توجد نماذج مطابقة')}</p>`;
const query=pages.querySelector('input');
query.oninput=()=>{
 let count=0;
 for(const item of pages.querySelectorAll('a')){
    item.hidden=!item.textContent.toLowerCase().includes(query.value.trim().toLowerCase());
    if(!item.hidden)count++;
 }
 $('#no-match').hidden=!!count;
};
opts.innerHTML=`<div class="between"><h2 id="options-title">${optionsTitle}</h2>${close}</div>
<form class="stack" id="set-preview">
 <label>${t('Page state','حالة الصفحة')}<select name="state">${options(stateNames,state)}</select></label>
 <p class="sub">${t('Nothing is sent or saved outside this preview. Changing views resets the example.','لا يُرسل أو يُحفَظ أي شيء خارج المعاينة. يعاد ضبط المثال عند تغيير الصفحة.')}</p>
 <button class="btn primary">${t('Apply preview','تطبيق المعاينة')}</button>
 <a class="btn" href="${go('signin')}">${name('signin')}</a>
</form>`;
$('#set-preview').onsubmit=e=>{
 e.preventDefault();const opts=new FormData(e.currentTarget);
 const url=new URL(location.href);
 for(const legacy of ['method','band'])url.searchParams.delete(legacy);
 url.searchParams.set('state',opts.get('state'));
 location.href=url.href;
};
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-ui]');
 if(!btn)return;
 if(btn.dataset.ui==='close')btn.closest('dialog').close();
 else if(btn.dataset.ui==='options')opts.showModal();
 else {pages.showModal();query.focus();}
});
document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
   e.preventDefault();pages.showModal();query.focus();
 }
});
})();

