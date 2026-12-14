(() => {
  'use strict';
  const {states,byKey,read,href,lang,icon:i,logo}=window.FocusKit;
  const root=document.querySelector('#view');
  const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  const opt=(v,n,sel)=>'<option value="'+esc(v)+'" '+(v===sel?'selected':'')+'>'+esc(n)+'</option>';
  const title=(s,c)=>c.ar?s.ar:s.en;
  const group=(s,c)=>c.ar?s.groupAr||s.ar:s.group;
  const otherLang=c=>'<span lang="'+(c.ar?'en':'ar')+'">'+c.t('العربية','English')+'</span>';
  const pairList=[
    ['learner/asked','learner/send-failed'],['learner/waiting','learner/no-adult'],['learner/yes','learner/not-yet'],
    ['learner/pad-locked','learner/pad-failed'],['learner/pad-pinned','learner/pad-failed'],['learner/lesson','learner/unknown'],
    ['learner/strict','learner/leave'],['learner/emergency','learner/emergency-off'],['learner/adult','learner/adult-failed'],
    ['learner/setup','learner/unsupported'],['learner/details','learner/degraded'],['learner/start','learner/unsupported'],
    ['family/live','family/stale'],['family/approved','family/timed-out'],['family/requests','family/empty'],
    ['family/home','family/unavailable'],['family/released','family/failed'],['family/alerts','family/undelivered'],
    ['family/push','family/undelivered'],['family/pending','family/no-reply'],['family/saved','family/save-failed'],
    ['family/history','family/history-error'],['family/recovery','family/recovery-failed'],['family/settings','family/paused'],
    ['more/available','more/unavailable'],['more/active','more/failure'],['more/billing','more/billing-unavailable'],
    ['more/ops','more/ops-unavailable'],['more/browsers','more/ops-unavailable'],['more/step-up','more/ops-refused'],
    ['more/email-alert','family/undelivered'],['more/caregiver-session','more/caregiver']
  ];
  let expanded=false,ro;
  const sets=[...new Set(states.map(s=>s.area+'|'+s.group))].map(key=>states.filter(s=>s.area+'|'+s.group===key));
  const num=(x,c)=>Number(x).toLocaleString(c.ar?'ar':'en');
  function home(c){
    const {ar,t}=c;
    document.title=t('Aivo Focus · Design review','تركيز أيفو · مراجعة التصميم');
    const arr=i(ar?'ArrowLeft':'ArrowRight',20);
    const route=(key,patch={})=>href(c,{key,width:'fit',compare:false,mode:'standard',grade:'primary',os:byKey.get(key)?.os||'web',...patch});
    const cards=[
      ['learner/strict','BookOpen',t('Leaving a lesson','مغادرة الدرس'),t('Ask to leave, wait for an answer or open the talk board.','اطلب المغادرة أو انتظر الرد أو افتح لوحة التواصل.')],
      ['family/home','Users',t('A parent’s decision','قرار وليّ الأمر'),t('Review a request, check the device and confirm a release.','راجع الطلب وتحقق من الجهاز وأكّد رفع القفل.')],
      ['family/pair','TabletSmartphone',t('Device setup','إعداد الجهاز'),t('Pair a device and see what happens if protection is unavailable.','اربط جهازًا وتعرّف على ما يحدث عند تعذّر الحماية.')],
      ['more/class','School',t('School and care','المدرسة والرعاية'),t('Compare what a teacher and a caregiver could see.','قارن بين ما قد يراه المعلّم ومقدّم الرعاية.')],
      ['more/fleet','Building2',t('District and platform','المنطقة التعليمية والمنصة'),t('Inspect a fleet, browser sessions and a support request.','راجع الأجهزة وجلسات المتصفح وطلبات الدعم.')],
      ['more/available','CreditCard',t('Plans and support','الخطط والدعم'),t('Explore availability, purchases, email and help.','استكشف توفر الخدمة والشراء والبريد الإلكتروني والمساعدة.')]
    ];
    root.innerHTML=`<main class="rv">
      <header>${logo}<div class="rv-nav"><span class="rv-tag">${t('Design review · Sample data','مراجعة التصميم · بيانات تجريبية')}</span>
      <button data-lang>${i('Globe',19)}${otherLang(c)}</button></div></header>
      <div class="rv-hero">
        <div><div class="rv-label">${t('Lesson support','دعم الدرس')}</div>
        <h1>${t('Aivo Focus','تركيز أيفو')}</h1>
        <p>${t('Follow a learner’s request to leave a lesson. See what the family can do, even when a device stops responding.','تابع طلب المتعلّم لمغادرة الدرس. استكشف ما يمكن للأسرة فعله حتى إذا توقّف الجهاز عن الاستجابة.')}</p>
        <div class="rv-actions"><a class="primary" href="${route('learner/strict')}">${t('Try the lesson','جرّب الدرس')}${arr}</a><a class="secondary" href="${route('family/requests')}">${t('View as a parent','من منظور وليّ الأمر')}</a></div>
        <small>${t('Offline preview. No messages are sent or devices locked.','معاينة محلية. لن نرسل رسائل أو نقفل أجهزة.')}</small></div>
        <div class="rv-art" aria-hidden="true"><div class="rv-device"><img alt="" src="assets/lesson${ar?'-ar':''}.webp"></div><div class="rv-device rv-phone"><img alt="" src="assets/request${ar?'-ar':''}.webp"></div></div>
      </div>
      <section class="rv-section"><div class="rv-line"><h2>${t('Choose a starting point','اختر نقطة البداية')}</h2>
        <button data-all>${i('LayoutGrid',19)}${t('All screens','جميع الشاشات')} · ${num(states.length,c)}</button></div>
        <div class="rv-cards">${cards.map(([key,symbol,head,body])=>`<a class="rv-card" href="${route(key)}"><div class="rv-row"><span class="rv-symbol">${i(symbol,26)}</span>${arr}</div><h3>${head}</h3><p>${body}</p></a>`).join('')}</div>
      </section>
      <section class="rv-section" id="all"><div class="rv-line"><h2>${t('All screens','جميع الشاشات')}</h2><label class="rv-search">${i('Search',20)}<input type="search" aria-label="${t('Find a screen','ابحث عن شاشة')}" placeholder="${t('Search screens','ابحث عن شاشة')}"></label></div>
      <p role="status" class="rv-hint" id="count"></p><div class="rv-group">${sets.map(g=>`<details><summary>${esc(group(g[0],c))}<span>${num(g.length,c)}</span>${i('ChevronDown',19)}</summary><div class="rv-list">${g.map((s,j)=>`<a href="${route(s.key)}"><span>${num(j+1,c)}</span>${esc(title(s,c))}</a>`).join('')}</div></details>`).join('')}</div></section>
      <p class="rv-hint">${t('The native lock, emergency exit, alerts and additional release roles are design proposals. This preview cannot verify a device or grant access.','القفل على الجهاز والخروج الطارئ والتنبيهات والأدوار الإضافية لرفع القفل مقترحات تصميم. لا يمكن لهذه المعاينة التحقق من جهاز أو منح صلاحية.')}</p>
      </main>`;
    const search=root.querySelector('input');
    root.querySelector('[data-all]').onclick=()=>{root.querySelector('#all').scrollIntoView();search.focus({preventScroll:true})};
    search.oninput=()=>{
      const q=search.value.trim().toLocaleLowerCase();
      let n=0;
      root.querySelectorAll('details').forEach(d=>{
        const any=d.querySelector('summary').textContent.toLowerCase().includes(q);
        let hits=0;
        d.querySelectorAll('a').forEach(a=>{a.hidden=!(any||a.textContent.toLowerCase().includes(q));if(!a.hidden)hits++});
        n+=hits; d.hidden=hits===0;d.open=!!q&&hits>0;
      });
      root.querySelector('#count').textContent=q?t(n+' screens',num(n,c)+' شاشة'):'';
    };
  }
  const frames=new Map();
  const system={ios:'iOS',android:'Android',pad:'Aivo Pad',web:'Web'};
  function screen(c){
    const {ar,t,state:s}=c;
    const right=i(ar?'ChevronLeft':'ChevronRight',18),left=i(ar?'ChevronRight':'ChevronLeft',18);
    const pos=states.indexOf(s);
    const comp=pairList.find(p=>p.includes(c.key))?.find(p=>p!==c.key);
    const alt=byKey.get(comp);
    const targets=c.compare&&alt?[s,alt]:[s];
    const step=(dir)=>href(c,{key:states[(pos+dir+states.length)%states.length].key,compare:false});
    const select=(field,name,names)=>`<label>${name}<select data-k="${field}">${Object.entries(names).map(([v,label])=>opt(v,label,c[field])).join('')}</select></label>`;
    const go=(key,en,ar)=>byKey.has(key)?`<a href="${href(c,{key,compare:false})}">${t(en,ar)} ${right}</a>`:'';
    const preview=title(s,c);
    document.title=preview+' · Aivo Focus';
    const pageMarkup=`<div class="rv-toolbar"><nav class="rv-header" aria-label="${t('Design review','مراجعة التصميم')}">
      <a class="rv-home" href="${href(c,{key:''})}" aria-label="${t('All screens','جميع الشاشات')}">${i('LayoutGrid',19)}<span>${t('All screens','جميع الشاشات')}</span></a>
      <div class="rv-pager"><a href="${step(-1)}" aria-label="${t('Previous screen','الشاشة السابقة')}">${left}</a>
      <select data-k="key" aria-label="${t('Screen','الشاشة')}">${sets.map(g=>`<optgroup label="${esc(group(g[0],c))}">${g.map(x=>opt(x.key,title(x,c),c.key)).join('')}</optgroup>`).join('')}</select>
      <a href="${step(1)}" aria-label="${t('Next screen','الشاشة التالية')}">${right}</a></div>
      <div class="rv-opts">
      ${alt?`<button data-compare aria-label="${t('Compare states','مقارنة الحالات')}" aria-pressed="${c.compare}">${i('SplitSquareHorizontal',19)}<span>${t('Compare','قارن')}</span></button>`:''}
      <button data-options aria-controls="settings" aria-expanded="${expanded}" aria-label="${t('Display options','خيارات العرض')}">${i('SlidersHorizontal',18)}<span>${t('Display','العرض')}</span></button>
      <button data-lang aria-label="${ar?'English':'العربية'}">${i('Languages',19)}${otherLang(c)}</button></div></nav>
      <div id="settings" class="rv-tools" ${expanded?'':'hidden'}>
        ${select('width',t('Width','العرض'),{fit:t('Fit to window','حسب النافذة'),390:t('390 · Phone','٣٩٠ · هاتف'),834:t('834 · Tablet','٨٣٤ · لوحي'),1112:t('1112 · Landscape','١١١٢ · أفقي'),1440:t('1440 · Desktop','١٤٤٠ · حاسوب')})}
        ${select('os',t('Platform','المنصة'),{...system,web:t('Web','المتصفح')})}
        ${s.area==='learner'?select('grade',t('Grade','الصف'),{early:t('Pre-K to 2','الروضة حتى الثاني'),primary:t('Grades 3 to 5','الثالث إلى الخامس'),middle:t('Grades 6 to 8','السادس إلى الثامن'),teen:t('Grades 9 to 12','التاسع إلى الثاني عشر')})+select('mode',t('Presentation','طريقة العرض'),{standard:t('Standard','عادي'),symbol:t('Symbols and AAC','الرموز والتواصل البديل'),pre:t('Pre-symbolic','قبل الرموز'),low:t('Low stimulation','تحفيز منخفض'),switch:t('Switch scanning','المسح بالمفتاح')}):''}
        <p class="rv-hint">${t('Sample data · Design only.','بيانات تجريبية · نموذج تصميم.')} <b>${esc(s.fd||'FD-06')}</b> · ${t('Open decisions','قرارات معلّقة')} ${esc(s.choice||'—')}</p>
      </div></div>
      <div class="rv-canvas ${targets.length>1?'pair':''}">${targets.map((x,j)=>`<div class="rv-inset"><div class="rv-screen-head"><strong>${esc(title(x,c))}</strong><small>${t('Sample data','بيانات تجريبية')} · <bdi class="dims"></bdi></small></div><div class="rv-framebox"><iframe title="${esc(title(x,c))}" data-f="${j}"></iframe></div></div>`).join('')}</div>
      <div class="rv-caption">${s.area==='learner'?go('family/requests','See the parent’s request','عرض طلب وليّ الأمر'):go('learner/strict','See the lesson','عرض الدرس')}${go('family/live','View sessions','عرض الجلسات')}${t('Design preview only. No live actions.','معاينة للتصميم فقط. لا توجد إجراءات فعلية.')}</div>`;
    // Keep the scenario's in-memory state while moving between its steps.
    const retained=targets.length===1&&root.dataset.area===c.area&&root.querySelectorAll('iframe').length===1&&root.querySelector('iframe').dataset.ready;
    if(retained){
      const next=document.createElement('template');
      next.innerHTML=pageMarkup;
      for(const selector of ['.rv-toolbar','.rv-screen-head','.rv-caption']){
        root.querySelector(selector).replaceWith(next.content.querySelector(selector));
      }
    }else root.innerHTML=pageMarkup;
    const button=root.querySelector('[data-options]');
    button.onclick=()=>{expanded=!expanded;button.setAttribute('aria-expanded',String(expanded));root.querySelector('#settings').hidden=!expanded;resize()};
    const compare=root.querySelector('[data-compare]');
    if(compare)compare.onclick=()=>location.hash=href(c,{compare:!c.compare});
    root.querySelectorAll('select').forEach(el=>el.onchange=()=>{
      const change={[el.dataset.k]:el.value};
      if(change.key)change.compare=false;
      if(change.os&&change.os!=='web'&&c.width==='fit')change.width=change.os==='pad'?'834':'390';
      location.hash=href(c,change);
    });
    const list=[];
    root.querySelectorAll('iframe').forEach((f,j)=>{
      const x=targets[j], route=j?href(c,{key:x.key,compare:false}):href(c,{compare:false});
      const os=read(route).os,dev=os!=='web'||['390','834','1112'].includes(c.width);
      const box=f.parentNode, inset=box.parentNode;
      const nativeWidth=os==='pad'?834:390;
      const w=c.width==='fit'?dev?nativeWidth:0:+c.width;
      inset.classList.toggle('is-device',dev);
      inset.style.setProperty('--max',w?w+(dev?12:0)+'px':'100%');
      list.push({f,box,inset,w,os});
      frames.set(f.contentWindow,{route,f});
      if(retained){
        f.title=title(x,c);
        f.contentWindow.postMessage({action:'focusRoute',route},'*');
      }else if(window.previewSource)f.srcdoc=window.previewSource.replace('<!--route-->','<script>window.focusInitial='+JSON.stringify(route)+';<\/script>');
      else f.src='screen.html'+route;
    });
    function resize(){
      for(const {f,box,inset,w,os} of list){
        const width=box.clientWidth, full=w||width;
        const h=w?({390:844,834:1194,1112:834,1440:960}[w]):Math.max(605,innerHeight-box.getBoundingClientRect().top-window.scrollY-22);
        const scale=Math.min(1,width/full);
        f.width=full;f.height=h;f.style.transform='scale('+scale+')';
        box.style.height=(Math.ceil(h*scale)+box.offsetHeight-box.clientHeight)+'px';
        inset.querySelector('.dims').textContent=system[os]+' · '+full+' px';
      }
    }
    resize();
    ro=new ResizeObserver(resize);ro.observe(root.querySelector('.rv-canvas'));
  }
  function render(){
    const focus=document.activeElement;
    const oldSelect=focus?.dataset?.k;
    const c=read();
    ro?.disconnect();frames.clear();
    lang(c);
    if(c.key)screen(c);else home(c);
    root.dataset.area=c.area||'';
    root.querySelector('[data-lang]').onclick=()=>location.hash=href(c,{ar:!c.ar});
    if(oldSelect)root.querySelector('[data-k="'+oldSelect+'"]')?.focus({preventScroll:true});
    window.scrollTo(0,0);
  }
  addEventListener('message',e=>{
    const frame=frames.get(e.source);
    if(frame&&e.data?.action==='focusReady'){frame.f.dataset.ready='true';return}
    if(!frame||e.data?.action!=='focusView'||typeof e.data.route!=='string')return;
    const next=read(e.data.route);if(!next.state)return;
    const route=href(next,{compare:false});
    if(location.hash!==route)location.hash=route;else render();
  });
  addEventListener('hashchange',render);render();
})();
