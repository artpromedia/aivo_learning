/* Focus family review. Offline examples only. No learner, code, permission or release is persisted. */
(() => {
  'use strict';
  const states = [];
  const localizedGroups = { Family:'الأسرة', Requests:'الطلبات', Sessions:'الجلسات', 'Device release':'رفع القفل', Rules:'القواعد', Devices:'الأجهزة', 'Protection test':'اختبار الحماية', 'Setup issues':'مشكلات الإعداد' };
  const add = (group,fd,choice,items,os='web') => {
    for (const [id,en,ar,platform] of items) states.push({id,en,ar,group,groupAr:localizedGroups[group],os:platform||os,fd:fd.replaceAll(" ",", "),choice});
  };
  add('Family','FD-01 FD-15 FD-16','15',[
    ['home','Family home','الرئيسية للأسرة'],
    ['progress','Progress','التقدّم'],['plan','Learning plan','خطة التعلّم'],
    ['account','Account menu','قائمة الحساب'],['settings','Focus Center','مركز التركيز']
  ]);
  add('Requests','FD-01 FD-02 FD-15','4, 7, 11, 15',[
    ['requests','Open request','طلب مفتوح'],['confirm','Confirm browser unlock','تأكيد فتح الدرس'],
    ['approved','Browser released','تم فتح الدرس'],['later','Not yet','ليس الآن'],
    ['timed-out','Request timed out','انتهت مهلة الطلب'],['messages','Messages and alerts','الرسائل والتنبيهات'],
    ['push','Push preview','معاينة الإشعار','ios'],['alerts','Delivery status','حالة التسليم'],
    ['undelivered','Alert delivery failed','تعذّر تسليم التنبيه']
  ]);
  add('Sessions','FD-01 FD-14 FD-16 FD-17 FD-28','4, 6, 12, 15',[
    ['live','Current sessions','الجلسات الحالية'],['loading','Checking sessions','جارٍ التحقق من الجلسات'],
    ['stale','Last seen','آخر ظهور'],['unavailable','Status unavailable','الحالة غير متاحة'],
    ['empty','No active sessions','لا توجد جلسات نشطة'],['paused','Focus paused','توقّف التركيز مؤقتًا'],
    ['history','Session history','سجل الجلسات'],['history-error','History unavailable','السجل غير متاح']
  ]);
  add('Device release','FD-14 FD-17','4, 9, 10',[
    ['release','Confirm device release','تأكيد رفع القفل عن الجهاز'],['pending','Waiting for device','بانتظار الجهاز'],
    ['failed','Release failed','تعذّر رفع القفل'],['no-reply','Release timed out','انتهت مهلة رفع القفل'],
    ['released','Verified release','تأكيد رفع القفل'],['recovery','Recovery code','رمز الاسترداد'],
    ['recovery-failed','Recovery unavailable','الاسترداد غير متاح']
  ]);
  add('Rules','FD-04 FD-05 FD-17 FD-19','4, 6, 8, 9, 15',[
    ['platforms','Protection by platform','الحماية حسب المنصة'],['privacy','Privacy','الخصوصية'],
    ['policy','Schedule and limits','الجدول والحدود'],['saved','Rules saved','تم حفظ القواعد'],
    ['save-failed','Rules not saved','تعذّر حفظ القواعد']
  ]);
  add('Devices','FD-14 FD-16 FD-17','6, 15',[
    ['devices','Linked devices','الأجهزة المرتبطة'],['remove','Confirm removal','تأكيد إزالة الجهاز'],
    ['removed','Device removed','تمت إزالة الجهاز'],['pair','Link a device','ربط جهاز'],
    ['code','One-time pairing code','رمز ربط لمرة واحدة'],['enter','Enter code on learner device','إدخال الرمز على جهاز المتعلّم','ios'],
    ['waiting','Awaiting approval','بانتظار الموافقة','ios'],['connect','Parent confirmation','تأكيد ولي الأمر'],
    ['reassign','Confirm reassignment','تأكيد نقل الجهاز'],['linked','Link confirmed','تم تأكيد الربط'],
    ['setup','Choose protection','اختيار الحماية','ios'],['pad','Enrolled Pad','جهاز مسجّل','pad']
  ]);
  add('Protection test','FD-16 FD-17','6, 14',[
    ['ios','Screen Time permission','إذن مدة استخدام الجهاز','ios'],
    ['ios-select','Choose shields','اختيار ما سيُحجب','ios'],
    ['ios-check','Check shields','اختبار الحجب','ios'],
    ['android','Check pinning','اختبار تثبيت الشاشة','android'],
    ['managed','Check managed mode','اختبار الجهاز المُدار','android'],
    ['ready','Setup complete','اكتمل الإعداد','ios'],
    ['guard','Guard only','حماية داخل التطبيق فقط','android']
  ]);

  // Each negative result has its own route, explanation and recovery path.
  const failures = {
    'remove-failed':['Couldn’t remove device','تعذّرت إزالة الجهاز','The link may still be active. Check the list before trying again.','قد يظل الربط قائمًا. تحقّق من القائمة قبل إعادة المحاولة.','devices'],
    'pair-failed':['Couldn’t create a code','تعذّر إنشاء رمز','Check your connection, then request a code again.','تحقّق من الاتصال ثم اطلب الرمز مجددًا.','pair'],
    'invalid':['Check the code','تحقّق من الرمز','Type the eight characters shown in the parent’s Focus Center.','أدخل الأحرف والأرقام الثمانية التي تظهر في مركز التركيز لدى ولي الأمر.','enter','ios'],
    'offline':['Can’t reach the service','تعذّر الاتصال بالخدمة','Reconnect, then try the same code if it is still valid.','أعِد الاتصال وجرّب الرمز نفسه إذا كان لا يزال صالحًا.','enter','ios'],
    'expired':['Code expired','انتهت صلاحية الرمز','This code can no longer link a device. Create another one.','لم يعد هذا الرمز صالحًا للربط. أنشئ رمزًا جديدًا.','pair'],
    'denied':['Couldn’t link this device','تعذّر ربط هذا الجهاز','This code cannot be used. Ask the parent to create a new code.','لا يمكن استخدام هذا الرمز. اطلب من ولي الأمر إنشاء رمز جديد.','enter','ios'],
    'declined':['Link declined','رُفض الربط','The parent declined this request. No new link was made.','رفض ولي الأمر هذا الطلب. لم يحدث ربط جديد.','devices'],
    'revoked':['Code cancelled','أُلغي الرمز','The old code will no longer work. No new device was linked.','لن يعمل الرمز السابق. لم يُربط أي جهاز جديد.','pair'],
    'already':['Already linked','الجهاز مرتبط بالفعل','This device is already on Sam’s list. Review its setup there.','هذا الجهاز في قائمة سام بالفعل. راجع إعداده هناك.','devices'],
    'duplicate':['Device already enrolled','الجهاز مسجّل بالفعل','A managed device cannot be paired here. Ask its administrator about enrollment.','لا يمكن ربط جهاز مُدار من هنا. راجع مسؤول الجهاز بشأن التسجيل.','devices'],
    'link-failed':['Link not confirmed','لم يتأكد الربط','We couldn’t verify the link. Check linked devices before trying again.','لم نتمكن من التحقّق من الربط. راجع الأجهزة المرتبطة قبل المحاولة مجددًا.','devices'],
    'entitlement-failed':['Can’t check Focus access','تعذّر التحقق من الاشتراك','The device is linked. Protection setup is paused until the subscription can be checked.','الجهاز مرتبط. توقّف إعداد الحماية إلى حين التحقّق من الاشتراك.','linked'],
    'missing':['Device protection unavailable','حماية الجهاز غير متاحة','This app version supports the in-app guard only. Other apps remain available.','هذا الإصدار يدعم الحماية داخل التطبيق فقط. تبقى التطبيقات الأخرى متاحة.','guard','android'],
    'ios-denied':['Permission declined','رُفض الإذن','A parent can review the Screen Time permission in Settings on this device.','يمكن لولي الأمر مراجعة إذن مدة استخدام الجهاز في الإعدادات.','ios','ios'],
    'ios-restricted':['Screen Time restricted','مدة استخدام الجهاز مقيّدة','This device cannot use shields. Check restrictions with the device administrator.','لا يمكن تفعيل الحجب هنا. راجع القيود مع مسؤول الجهاز.','guard','ios'],
    'ios-auth-failed':['Permission check interrupted','توقّف التحقّق من الإذن','Permission was not confirmed. Try the Screen Time request again.','لم يتأكد الإذن. أعِد طلب إذن مدة استخدام الجهاز.','ios','ios'],
    'ios-none':['Nothing selected','لم يتم اختيار شيء','Choose at least one item on this device before testing.','اختر عنصرًا واحدًا على الأقل على هذا الجهاز قبل الاختبار.','ios-select','ios'],
    'ios-readback':['Shield not verified','لم يتأكد الحجب','The device did not confirm that shielding started.','لم يؤكد الجهاز بدء الحجب.','ios-check','ios'],
    'ios-schedule':['End time not scheduled','تعذّر جدولة وقت الانتهاء','The device could not schedule the end of the shield test.','تعذّرت جدولة انتهاء اختبار الحجب.','ios-check','ios'],
    'ios-extension':['No background response','لا استجابة من خدمة الخلفية','The device’s background service did not respond to the test.','لم تستجب خدمة الخلفية على الجهاز للاختبار.','ios-check','ios'],
    'ios-clear':['Shield removal unverified','لم تتأكد إزالة الحجب','Apps may still be shielded. Check this device with an adult before continuing.','قد تبقى التطبيقات محجوبة. تحقّق من الجهاز مع شخص بالغ قبل المتابعة.','ios-check','ios'],
    'ios-unknown':['Shield check incomplete','لم يكتمل اختبار الحجب','No result came back. Repeat the test before relying on shields.','لم تصل نتيجة. أعِد الاختبار قبل الاعتماد على الحجب.','ios-check','ios'],
    'android-cancel':['Pinning postponed','أُجّل التثبيت','The pin prompt was dismissed. Try the check whenever you are ready.','أُغلقت رسالة التثبيت. يمكنك إعادة الاختبار عندما تكون مستعدًا.','android','android'],
    'android-engage':['Couldn’t start protection','تعذّر تشغيل الحماية','Android did not verify protection. The in-app guard is still available.','لم يؤكد أندرويد تشغيل الحماية. ما زالت الحماية داخل التطبيق متاحة.','android','android'],
    'android-release':['Unlock not verified','لم يتأكد رفع القفل','Android did not confirm the test ended. Check the tablet with an adult before trying another session.','لم يؤكد أندرويد انتهاء الاختبار. راجع الجهاز مع شخص بالغ قبل بدء جلسة أخرى.','android','android']
  };
  add('Setup issues','FD-16 FD-17','6, 14, 15',Object.entries(failures).map(([id,[en,ar,,,target,os]])=>[id,en,ar,os]));

  const dest = id => id.includes('/') ? id : 'family/'+id;
  const link = (id,label,kind='') => '<button type="button" data-go="'+dest(id)+'" class="ff-btn '+kind+'">'+label+'</button>';
  function wrap(ctx,html,active='account'){
    const {t,icon,logo,ar} = ctx;
    const tabs = [
      ['home','House','Home','الرئيسية'],['progress','ChartNoAxesColumn','Progress','التقدّم'],
      ['plan','FileText','Plan','الخطة'],['messages','MessagesSquare','Messages','الرسائل']
    ];
    return '<div class="ff-shell" dir="'+(ar?'rtl':'ltr')+'"><header class="ff-top">'+
      '<div class="ff-logo">'+logo+'</div><nav class="ff-nav" aria-label="'+t('Family','الأسرة')+'">'+tabs.map(([id,ico,en,arabic])=>
      '<button type="button" data-go="family/'+id+'"'+(active===id?' aria-current="page"':'')+'>'+icon(ico,20)+t(en,arabic)+'</button>').join('')+
      '</nav><button type="button" data-go="family/account" class="ff-user"'+(active==='account'?' aria-current="page"':'')+'><span class="ff-avatar" aria-hidden="true">'+t('RR','ر ر')+'</span><span>'+t('Account','الحساب')+'</span></button></header>'+
      '<div class="ff-body">'+html+'</div></div>';
  }
  const initialRules = {on:true,mode:'strict',length:'25',count:'2',minutes:'5',protection:'ask',pins:true,shields:true,lessons:true,guided:true,assessment:false,homework:true,quiz:true,baseline:true,schedule:false,from:'08:00',to:'16:00'};
  let rules = {...initialRules};
  let platform = 'ios';
  let ready=false, closed = '', deviceEnded = false, unlinked = false, pairing = false;
  let next = '', returnFocus = '';
  function render(ctx){
    const {id,t,icon,ar} = ctx;
    // A direct review selection starts an independent example. Followed links keep the current decisions.
    if(next!==id){closed='';deviceEnded=unlinked=pairing=ready=false;rules={...initialRules};platform=ctx.os==='android'?'android':'ios';}
    next='';
    if(['approved','later','timed-out'].includes(id)) closed=id;
    if(id==='released')deviceEnded=true;
    if(id==='removed'){unlinked=true;pairing=false;}
    if(id==='linked'){pairing=true;unlinked=ready=false;}
    if(['ios','android','managed'].includes(id))platform=id;
    const title = key => {const s=states.find(x=>x.id===key); return t(s.en,s.ar);};
    const time = hhmm=>'<bdi>'+hhmm+'</bdi> '+t('AM','ص');
    const date=t('Dec 14, 2026','١٤ ديسمبر ٢٠٢٦');
    const timestamp = date+' · '+time('9:30')+' · '+t('Chicago','شيكاغو');
    const sample=t('Sample data','بيانات تجريبية');
    const name=t('Sam R.','سام ر.');
    const android=t('Study tablet','جهاز الدراسة اللوحي');
    const tab=t('Family laptop','حاسوب الأسرة');
    const phone=t('Blue iPad','آيباد الأزرق');
    const arrow=icon(ar?'ArrowLeft':'ArrowRight',19);
    const check=icon('CircleCheck',22);
    const cta=(target,label)=>link(target,label+arrow,'ff-primary');
    const ml=(msg)=>'<p class="ff-meta">'+msg+'</p>';
    const txt=s=>'<p>'+s+'</p>';
    const h=s=>'<h2>'+s+'</h2>';
    const card=(s,extra='')=>'<section class="ff-card '+extra+'">'+s+'</section>';
    const group=(...els)=>'<div class="ff-stack">'+els.join('')+'</div>';
    const split=(a,b)=>'<div class="ff-grid">'+a+b+'</div>';
    const actions=(...els)=>'<div class="ff-actions">'+els.join('')+'</div>';
    const badge=(ico,s)=>'<span class="ff-badge">'+icon(ico,18)+s+'</span>';
    const details=(...rows)=>'<dl class="ff-info">'+rows.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>';
    const note=(msg,ico='Info')=>'<div class="ff-note">'+icon(ico,21)+txt(msg)+'</div>';
    const proposal=(n,msg)=>ml(t('Proposed','مقترح')+' · '+t('Choice ','الخيار ')+n+' · '+msg);
    const strong=s=>'<strong>'+s+'</strong>';
    const tile=(ico)=>'<span class="ff-tile">'+icon(ico,24)+'</span>';
    const row=(ico,head,sub,target)=>'<button class="ff-row" type="button" data-go="'+dest(target)+'">'+tile(ico)+'<span>'+strong(head)+(sub?'<span>'+sub+'</span>':'')+'</span>'+icon('ChevronRight',20)+'</button>';
    const list=(...els)=>'<div class="ff-list">'+els.join('')+'</div>';
    const setting=(ico,key,sub)=>row(ico,title(key),sub,key);
    const back=(key,label)=>link(key,icon(ar?'ArrowRight':'ArrowLeft',18)+(label||title(key)),'ff-back');
    const heading=(label,meta,aside='')=>'<div class="ff-heading"><div><div class="ff-kicker">'+t('Family','الأسرة')+' · '+sample+'</div><h1 tabindex="-1">'+label+'</h1>'+(meta?ml(meta):'')+'</div>'+aside+'</div>';
    const scope=ml(name+' · '+timestamp);
    const browser=t('Browser','المتصفّح');
    const strict=t('Strict · This tab only','صارم · علامة التبويب هذه فقط');
    const last=t('Last confirmed','آخر تأكيد');
    const sessionRows=details([t('Device','الجهاز'),tab],[t('Mode','الوضع'),strict],[last,time('9:30')]);
    const deviceRows=details([t('Device','الجهاز'),android],[t('Protection','الحماية'),t('Managed Android','أندرويد مُدار')],[last,time(deviceEnded?'9:30':'9:29')]);
    const asked=t('Asked to unlock 2 minutes ago','طلب فتح الدرس قبل دقيقتين');
    const request=t('Sam would like to leave the lesson','يريد سام مغادرة الدرس');
    const emptyRequest=t('No open requests','لا توجد طلبات مفتوحة');
    const view=t('Review request','مراجعة الطلب');
    const cancel=t('Cancel','إلغاء');
    const retry=t('Try again','إعادة المحاولة');
    const controls=()=>card(h(t('Focus shortcuts','اختصارات التركيز'))+list(
      setting('Monitor','live',t('Browser and linked devices','المتصفّح والأجهزة المرتبطة')),
      setting('Settings2','settings',t('Rules, setup and privacy','القواعد والإعداد والخصوصية')),
      setting('History','history',t('Recent activity','النشاط الأخير'))
    ));
    const focusLabel=t('Focus Center','مركز التركيز');
    const beside = (ico,sub,body)=>card(tile(ico)+h(sub)+body,'ff-aside');
    const plain = (ico,label,body,buttons,meta='')=>'<div class="ff-narrow">'+card(tile(ico)+'<h1 tabindex="-1">'+label+'</h1>'+meta+body+buttons)+'</div>';
    const ack = (ico,label,body,buttons,meta='')=>plain(ico,label,body,actions(...buttons),meta);
    const image='<svg class="ff-art" viewBox="0 0 220 175" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.25">'+
      '<ellipse cx="111" cy="150" rx="82" ry="10" fill="currentColor" opacity=".07" stroke="none"/><g transform="rotate(-6 113 83)"><rect x="27" y="29" width="162" height="111" rx="12" fill="white"/><path d="M27 50H189"/><path stroke-width="4" d="M39 40h.1m8.5 0h.1m8.5 0h.1"/>'+
      '<circle cx="81" cy="94" r="31" fill="var(--canvas)"/><path d="M81 63V125M50 94H112"/><path d="M88 56A31 31 0 0 1 119 87H88Z" fill="currentColor"/><path d="M130 91H169M130 101H160M130 111H145"/></g>'+
      '<path d="M175 123h-36a10 10 0 0 0-10 10v15a10 10 0 0 0 10 10h16l10 7v-7h10a10 10 0 0 0 10-10v-15a10 10 0 0 0-10-10z" fill="var(--paper)" transform="translate(15 -18)"/><path d="M158 122h.1m13 0h.1m13 0h.1" stroke-width="5"/><path d="M18 68v10m-5-5h10M196 11v12m-6-6h12M13 126v8m-4-4h8"/></svg>';
    let body='',active='account';
    if(id==='home'){
      active='home';
      body=heading(t('Good morning, Rae','صباح الخير يا راي'),name+' · '+timestamp)+split(group(
        card(h(t('To decide today','للقرار اليوم'))+'<div class="ff-hero"><div>'+badge('Monitor',t('Focus request','طلب تركيز'))+
        '<h3>'+ (closed?emptyRequest:request)+'</h3>'+txt(closed?t('You can see the outcome in your activity.','يمكنك الاطلاع على النتيجة في سجل النشاط.'):asked)+
        ml(tab+' · '+browser)+'<div class="ff-actions">'+cta(closed?'history':'requests',closed?title('history'):view)+'</div></div>'+image+'</div>'),
        card(h(t('This week','هذا الأسبوع'))+list(
          row('BookOpen',t('Math · Fractions','الرياضيات · الكسور'),t('See what Sam practised','اطّلع على تدريبات سام'),'progress'),
          setting('FileText','plan',t('Review classroom supports','راجع وسائل الدعم في الصف'))
        ))),group(
        beside('ShieldCheck',deviceEnded?title('released'):t('Focus on the study tablet','التركيز على جهاز الدراسة'),
          txt(deviceEnded?t('The tablet confirmed release.','أكد الجهاز رفع القفل.'):t('The tablet confirmed a managed lock.','أكد الجهاز تفعيل القفل المُدار.'))+
          ml(android+' · '+last+' '+time(deviceEnded?'9:30':'9:29'))+actions(link('live',title('live')))),
        card(list(setting('MessagesSquare','messages',t('Focus alerts and delivery','تنبيهات التركيز وتسليمها')),setting('Settings2','settings',t('Settings and devices','الإعدادات والأجهزة'))))));
    }else if(id==='progress'||id==='plan'){
      active=id;
      body=heading(title(id),name+' · '+timestamp)+split(card(h(t('Math · Fractions','الرياضيات · الكسور'))+
        (id==='progress'?txt(t('Sam practised placing fractions on a number line. The next independent check has no result yet.','تدرّب سام على وضع الكسور على خط الأعداد. لا توجد نتيجة بعد للتقييم المستقل التالي.'))+ml(t('Source · Lesson record','المصدر · سجل الدرس')):
        txt(t('Sam can use read-aloud, a communication board and breaks during the lesson.','يمكن لسام استخدام القراءة بصوت عالٍ ولوحة التواصل والاستراحات أثناء الدرس.'))+ml(t('Source · Family copy of the plan','المصدر · نسخة الأسرة من الخطة')))+
        note(t('Focus does not change the learning plan or count requests as answers.','لا يغيّر التركيز خطة التعلّم ولا يحتسب الطلبات إجابات.'))),controls());
    }else if(id==='account'||id==='settings'){
      const account=id==='account';
      body=heading(account?t('Account','الحساب'):focusLabel,name+' · '+t('Parent view','عرض ولي الأمر'),back(account?'home':'account'))+split(
        card(h(account?t('Focus settings','إعدادات التركيز'):t('Manage Focus','إدارة التركيز'))+list(
          account?setting('Settings2','settings',t('Review protection and limits','راجع الحماية والحدود')):setting('Settings2','policy',t('Browser rules and session length','قواعد المتصفّح ومدة الجلسة')),
          setting('Tablet','devices',t('Device status and removal','حالة الأجهزة وإزالتها')),
          setting('Link2','pair',t('Use a one-time code','استخدم رمزًا لمرة واحدة')),
          setting('Shield','privacy',t('Access and data sharing','الوصول ومشاركة البيانات')),
          row('FileText',t('Billing and plan','الفوترة والخطة'),t('Focus add-on','إضافة التركيز'),'more/billing'))),
        group(beside('ShieldCheck',t('What Focus can do','إمكانات التركيز'),txt(t('Protection depends on the device. Strict mode applies only inside a browser lesson.','تختلف الحماية حسب الجهاز. يقتصر الوضع الصارم على الدرس في المتصفّح.'))+actions(link('platforms',title('platforms')))),
        card(list(setting('Monitor','live'),setting('History','history'),setting('MessagesSquare','messages')))));
    }else if(['requests','confirm','approved','later','timed-out'].includes(id)){
      active='home';
      if(id==='approved'||id==='later'||id==='timed-out'){
        const approved=id==='approved',later=id==='later';
        body=ack(approved?'CircleCheck':'Clock3',approved?t('Sam can leave the lesson','يمكن لسام الآن مغادرة الدرس'):title(id),
          txt(approved?t('You unlocked the browser lesson on the family laptop. This decision is in the session history.','فتحت درس المتصفّح على حاسوب الأسرة. سُجّل قرارك في سجل الجلسات.'):
          later?t('The lesson stays open. Sam can see your answer in the lesson and still ask for help or take a break.','يبقى الدرس مفتوحًا. يمكن لسام رؤية ردّك داخل الدرس وطلب المساعدة أو أخذ استراحة.'):
          t('This request is no longer open. No one approved it. Check the latest session status before deciding what to do next.','لم يعد الطلب مفتوحًا ولم تتم الموافقة عليه. راجع آخر حالة للجلسة قبل اتخاذ قرار.'))+
          (later?proposal(7,t('Reply in the lesson','الرد داخل الدرس')):''),
          [cta(approved?'history':'live',title(approved?'history':'live')),link('home',title('home'))],scope);
      }else{
        const inbox=!closed?card(badge('Monitor',browser)+h(request)+txt(asked)+sessionRows+
          note(t('Unlocking lets Sam leave this lesson. It doesn’t change the rules for the next one.','سيتمكن سام من مغادرة هذا الدرس دون تغيير قواعد الدرس التالي.'))+
          actions(cta('confirm',t('Approve unlock','الموافقة على الفتح')),link('later',title('later')))+
          proposal(7,t('“Not yet” is a reply in this preview.','«ليس الآن» ردّ متاح في هذا العرض التجريبي.'))):
          card(h(emptyRequest)+txt(title(closed))+actions(link('live',title('live'))));
        body=heading(t('Focus requests','طلبات التركيز'),name+' · '+timestamp,back('home'))+split(inbox,
          beside('Bell',t('Alert status','حالة التنبيهات'),txt(closed?t('Check Messages for the previous alert.','راجع الرسائل للاطلاع على التنبيه السابق.'):t('This request is visible here. A notification on your phone has not been confirmed.','يظهر الطلب هنا. لم يتأكد وصول إشعار إلى هاتفك.'))+actions(link('alerts',title('alerts')))));
        if(id==='confirm')body+=dialog('LockKeyholeOpen',t('Unlock Sam’s browser lesson?','هل تريد فتح درس سام في المتصفّح؟'),
          t('Sam can leave the lesson on the family laptop right away. Your decision will be recorded.','سيتمكن سام من مغادرة الدرس على حاسوب الأسرة فورًا، وسيُسجّل قرارك.'),
          'approved',t('Unlock lesson','فتح الدرس'),closed?'live':'requests',t('Keep Focus on','إبقاء التركيز مفعّلًا'));
      }
    }else if(['messages','push','alerts','undelivered'].includes(id)){
      active='messages';
      const subject=t('A Focus request needs your review','طلب تركيز بانتظار مراجعتك');
      if(id==='push'){
        body=ack('Bell',subject,txt(t('Open your family account to review the request.','افتح حساب الأسرة لمراجعة الطلب.'))+
          proposal(11,t('Push preview. No identifying details appear on the lock screen.','معاينة إشعار. لا تظهر معلومات تعريفية على شاشة القفل.')),
          [cta('requests',view),link('messages',title('messages'))],ml(t('Push notification','إشعار الهاتف')+' · '+time('9:28')));
      }else{
        const failed=id==='undelivered',all=id==='messages';
        const status=details([t('In the app','داخل التطبيق'),t('Visible in Messages','ظاهر في الرسائل')],
          [t('Phone alert','إشعار الهاتف'),failed?t('Not delivered','لم يصل'):t('Delivery unconfirmed','لم يتأكد الوصول')],
          [t('Email','البريد الإلكتروني'),t('Turned off','متوقف')]);
        body=heading(all?title('messages'):title(id),t('Focus notifications','تنبيهات التركيز')+' · '+timestamp,all?'':back('messages'))+split(
          card(badge(failed?'BellOff':'Bell',all?t('Focus request','طلب تركيز'):t('Delivery report','تقرير التسليم'))+
            h(closed?title(closed):all?request:failed?t('The phone alert didn’t arrive','لم يصل إشعار الهاتف'):subject)+
            (all?txt(closed?emptyRequest:asked)+ml(tab+' · '+time('9:28')):status)+
            note(t('Open Focus Center to check the current status, even if no alert arrived.','افتح مركز التركيز للتحقّق من الحالة الحالية حتى لو لم يصلك تنبيه.'))+
            actions(cta(closed?'history':'requests',closed?title('history'):view),all?link('alerts',title('alerts')):link('live',title('live')))),
          card(h(t('Alert previews','معاينات التنبيهات'))+
            proposal(11,t('These samples do not send messages.','لا ترسل هذه النماذج أي رسائل.'))+
            list(setting('Smartphone','push'),row('Mail',t('Email preview','معاينة البريد الإلكتروني'),'','more/email-alert'),
              setting('BellOff',failed?'alerts':'undelivered'))));
      }
    }else if(['live','loading','stale','unavailable','empty','paused','release'].includes(id)){
      const paused=id==='paused',stale=id==='stale';
      const liveRows=group(
        closed==='approved'?'':card(badge('Monitor',browser+' · '+tab)+h(stale?t('Last seen at 9:23 AM','آخر ظهور الساعة ٩:٢٣ ص'):t('Browser lesson','درس في المتصفّح'))+
          (stale?note(t('The tab stopped checking in. Sam may be taking a break or the connection may have dropped.','توقّف تحديث علامة التبويب. ربما أخذ سام استراحة أو انقطع الاتصال.'))+ml(strict):
          txt(strict+' · '+t('12 minutes left','١٢ دقيقة متبقية'))+ml(last+' · '+time('9:30')))+
          (!closed&&!stale?strong(asked)+actions(cta('requests',view)):actions(link(stale?'live':'confirm',stale?t('Refresh status','تحديث الحالة'):t('Unlock lesson','فتح الدرس'))))),
        deviceEnded?'':card(badge('Tablet',t('Managed Android','أندرويد مُدار'))+h(android)+
          txt(t('Device locked to Aivo · 8 minutes left','الجهاز مقفل على تطبيق آيفو · ٨ دقائق متبقية'))+
          ml(last+' · '+time('9:29')+' · '+t('Verified by device','أكّد الجهاز ذلك'))+
          actions(link('release',t('Release this session','رفع القفل عن الجلسة')),link('recovery',t('Get recovery code','الحصول على رمز الاسترداد')))));
      const vacant=card(h(title('empty'))+txt(t('No browser or device sessions are running for Sam.','لا توجد جلسات نشطة لسام في المتصفّح أو على الأجهزة.'))+ml(t('Session records','سجل الجلسات')+' · '+timestamp));
      const current=id==='loading'?card(badge('Hourglass',t('Checking','جارٍ التحقّق'))+h(t('Looking for browser and device sessions…','جارٍ البحث عن جلسات المتصفّح والأجهزة…'))+actions(link('live',t('Refresh status','تحديث الحالة')))):
        id==='unavailable'?card(h(t('Couldn’t check sessions','تعذّر التحقّق من الجلسات'))+txt(t('The service did not respond. Sam may still have an active session.','لم تستجب الخدمة. قد تكون لدى سام جلسة نشطة.'))+actions(cta('live',retry))):
        id==='empty'||(deviceEnded&&closed==='approved')?vacant:liveRows;
      body=heading(title(paused?'paused':'live'),name+' · '+timestamp,back('settings'))+
        (paused?note(t('New sessions cannot start right now. You can still release existing sessions and view history.','لا يمكن بدء جلسات جديدة الآن. لا يزال بإمكانك رفع القفل عن الجلسات الحالية وعرض السجل.')):'')+
        split(current,group(beside('Info',t('What the status means','معنى الحالة'),txt(t('A recent check confirms protection only at the time shown. A gap does not mean Sam left.','يؤكد التحقّق حالة الحماية في الوقت الموضّح فقط. لا تعني الفجوة أن سام غادر.'))+actions(link('platforms',title('platforms')))),
          card(list(setting('History','history'),setting('Shield','privacy')))));
      if(id==='release')body+=dialog('LockKeyholeOpen',t('Release Sam’s study tablet?','هل تريد رفع القفل عن جهاز سام الدراسي؟'),
        t('Send an unlock request to the study tablet. Wait for the device to confirm before assuming Focus has ended.','أرسل طلبًا لرفع القفل عن جهاز الدراسة اللوحي. انتظر تأكيد الجهاز قبل اعتبار التركيز منتهيًا.'),
        'pending',t('Send release','إرسال طلب الرفع'),'live',t('Keep Focus on','إبقاء التركيز مفعّلًا'));
    }else if(['pending','failed','no-reply','released','recovery','recovery-failed'].includes(id)){
      const done=id==='released',pending=id==='pending',code=id==='recovery',badCode=id==='recovery-failed';
      const rail='<ol class="ff-rail">'+[t('Requested','طُلب رفع القفل'),done||pending?t('Sent to device','أُرسل إلى الجهاز'):t('Delivery unconfirmed','لم يتأكد الإرسال'),done?t('Device acknowledged','استلم الجهاز الطلب'):t('No acknowledgment yet','لم يتأكد الاستلام بعد'),done?t('Release verified','تأكّد رفع القفل'):t('Release unverified','لم يتأكّد رفع القفل')].map((s,i)=>
        '<li'+(pending&&i===2?' aria-current="step"':'')+'>'+(i<=(done?3:pending?1:0)?check:icon('Clock3',22))+s+'</li>').join('')+'</ol>';
      const finish=done?t('The tablet confirmed that Focus ended at 9:30 AM.','أكد الجهاز انتهاء التركيز الساعة ٩:٣٠ ص.'):
        pending?t('The request was sent to the tablet. Waiting for confirmation.','أُرسل الطلب إلى الجهاز. بانتظار التأكيد.'):
        id==='no-reply'?t('The tablet did not respond in time. It may still be locked.','لم يستجب الجهاز في الوقت المحدد. قد يظل مقفلًا.'):
        t('We couldn’t verify that Focus ended. Check the tablet before trying again.','لم يتأكد انتهاء التركيز. راجع الجهاز اللوحي قبل إعادة المحاولة.');
      const releasePanel=card(h(title(id))+'<p role="status">'+finish+'</p>'+rail+
        (done||pending?'':note(t('The session is set to end at 9:38 AM. Check the tablet then. If it’s still locked, try recovery with an adult present.','من المقرر أن تنتهي الجلسة الساعة ٩:٣٨ ص. تحقّق من الجهاز حينها. إذا بقي مقفلًا، جرّب الاسترداد بحضور شخص بالغ.')))+actions(
        cta(done?'history':pending?'released':'release',done?title('history'):pending?t('Check status','التحقق من الحالة'):retry),
        done?link('live',title('live')):pending?link('live',t('Back to sessions','العودة للجلسات')):link('recovery',title('recovery'))));
      const recoveryPanel=card(h(title(id))+(badCode?txt(t('We couldn’t create a code. Check the connection on your phone.','تعذّر إنشاء رمز. تحقّق من اتصال هاتفك.')):
        '<bdi class="ff-code">DEMO · 0246</bdi>'+txt(t('One use for this tablet. Expires at 9:40 AM. Closing this page hides the code.','لجهاز الدراسة فقط، ويُستخدم مرة واحدة. ينتهي الساعة ٩:٤٠ ص. يُخفى الرمز عند مغادرة الصفحة.'))+
        note(t('Sample only. This code does not unlock a device. The on-device recovery screen still needs verification.','مثال فقط. لا يفتح هذا الرمز أي جهاز. لا تزال شاشة الاسترداد على الجهاز بحاجة إلى التحقّق.')))+
        actions(cta(badCode?'recovery':'live',badCode?retry:t('Hide code','إخفاء الرمز')),badCode?link('live',cancel):''));
      body=heading(t('Device release','رفع القفل عن الجهاز'),name+' · '+timestamp,back('live'))+
        split(code||badCode?recoveryPanel:releasePanel,beside('Tablet',name,deviceRows+(!done?note(t('A recovery code is private. Keep it with the adult helping Sam.','رمز الاسترداد خاص. احتفظ به لدى البالغ الذي يساعد سام.')):'')));
    }else if(id==='history'||id==='history-error'){
      const item=(device,action,when)=>'<div>'+strong(action)+ml(device+' · '+time(when))+'</div>';
      body=heading(title('history'),name+' · '+timestamp,back('settings'))+split(
        card(id==='history-error'?h(title(id))+txt(t('The session record did not load.','تعذّر تحميل سجل الجلسات.'))+actions(cta('history',retry)):
          h(t('Recent activity','النشاط الأخير'))+'<div class="ff-log">'+
          (deviceEnded?item(android,title('released'),'9:30'):'')+(closed?item(tab,title(closed),'9:30'):'')+
          item(phone,t('Lesson complete','اكتمل الدرس'),'9:12')+item(tab,t('Released by a parent','رفع ولي الأمر القفل'),'8:49')+
          item(android,t('Session time ended','انتهى وقت الجلسة'),'8:20')+'</div>'+ml(t('Source · Focus session records','المصدر · سجل جلسات التركيز'))),controls());
    }else if(id==='privacy'||id==='platforms'){
      const platformCards=[
        ['Monitor',browser,t('The guard applies to the lesson in one tab. It cannot prevent closing that tab or opening other apps. Strict mode requires a parent to approve leaving through the lesson.','تقتصر الحماية على الدرس في علامة تبويب واحدة. يمكن إغلاقها أو فتح تطبيقات أخرى. يتطلب الخروج من داخل الدرس في الوضع الصارم موافقة ولي الأمر.')],
        ['Smartphone','iPhone / iPad',t('Screen Time shields only the apps, categories and websites chosen on this device. Other apps remain available.','تعني حماية مدة استخدام الجهاز حجب التطبيقات والفئات والمواقع المحدّدة على هذا الجهاز فقط. تبقى التطبيقات الأخرى متاحة.')],
        ['Tablet',t('Personal Android','أندرويد شخصي'),t('Pinning keeps the app in view. Anyone can use the device’s unpin gesture. Your device settings determine whether a passcode is needed.','يبقي التثبيت التطبيق ظاهرًا. يمكن إلغاء التثبيت بإيماءة الجهاز. وتحدّد إعداداته ما إذا كان ذلك يتطلب رمزًا.')],
        ['ShieldCheck',t('Managed Android and Pad','أندرويد المُدار وجهاز باد'),t('An enrolled device can limit switching away from the app. Only a verified session can display “Device locked”.','يمكن للجهاز المُسجّل منع التبديل إلى تطبيق آخر. لا تظهر عبارة «الجهاز مقفل» إلا عند التحقّق من القفل.')],
        ['Shield',t('Guard only','حماية داخل التطبيق فقط'),t('Focus guides the learner inside the lesson. Other apps stay available.','يبقى المتعلّم داخل الدرس أثناء استخدام التطبيق. تظل التطبيقات الأخرى متاحة.')]
      ];
      const privacyCards=[
        ['EyeOff',t('Private selections','اختيارات خاصة'),t('On iPhone and iPad, app names and website addresses stay on the device. Only counts are shared.','تبقى أسماء التطبيقات وعناوين المواقع على الآيفون والآيباد. تُشارك الأعداد فقط.')],
        ['KeyRound',t('Release access','صلاحية رفع القفل'),t('Only a signed-in parent can release a session here. An enrolled Pad may have a separate device passcode.','لا يمكن رفع القفل من هنا إلا لوليّ أمر سجّل الدخول. قد يكون لجهاز باد المسجّل رمز خاص بالجهاز.')],
        ['MessagesSquare',t('Private alerts','تنبيهات خاصة'),t('Alert previews omit the learner’s name and lesson. Open the account to review a request.','لا يظهر اسم المتعلّم أو الدرس في معاينة التنبيهات. افتح الحساب لمراجعة الطلب.')]];
      body=heading(title(id),name,back('settings'))+split(group(...(id==='privacy'?privacyCards:platformCards).map(([ico,label,msg])=>beside(ico,label,txt(msg)))),
        group(card(h(t('On phones and tablets','على الهواتف والأجهزة اللوحية'))+txt(t('Sam can end Focus from the lesson on a phone or tablet. Strict mode is browser only.','يمكن لسام إنهاء التركيز داخل الدرس على الهاتف أو الجهاز اللوحي. الوضع الصارم خاص بالمتصفّح.'))),controls()));
    }else if(['policy','save-failed','saved'].includes(id)){
      const field=(label,key,min,max)=>'<label class="ff-field">'+label+'<input type="number" name="'+key+'" min="'+min+'" max="'+max+'" value="'+rules[key]+'" required></label>';
      const box=(key,caption)=>'<label class="ff-check"><input type="checkbox" name="'+key+'"'+(rules[key]?' checked':'')+'>'+caption+'</label>';
      const radio=(key,val,caption)=>'<label class="ff-check"><input type="radio" name="'+key+'" value="'+val+'"'+(rules[key]===val?' checked':'')+'>'+caption+'</label>';
      const set=(label,items)=>'<fieldset><legend>'+label+'</legend>'+items+'</fieldset>';
      const clock=(key,label)=>'<label class="ff-field">'+label+'<input type="time" name="'+key+'" value="'+rules[key]+'" required></label>';
      const mode =rules.mode==='strict'?t('Strict','صارم'):t('Ordinary','عادي');
      const applies=t('Changes apply from the next session. Any session in progress keeps its current rules.','تسري التغييرات ابتداءً من الجلسة التالية. تبقى قواعد الجلسة الجارية كما هي.');
      if(id==='saved'){
        body=ack('CircleCheck',title(id),txt(applies)+details([t('Focus','التركيز'),rules.on?t('On','مفعّل'):t('Off','متوقف')],[browser,mode],
          [t('Session limit','حد الجلسة'),rules.length+t(' min',' د')]),[cta('settings',focusLabel),link('policy',t('Edit rules','تعديل القواعد'))],scope);
      }else{
        body=heading(title('policy'),name+' · '+t('For the next session','للجلسة التالية'),back('settings'))+split(
          card('<form class="ff-form" data-ff-form="policy">'+(id==='save-failed'?note(t('Rules weren’t saved. Your edits are here. Try saving again.','لم تُحفظ القواعد. لا تزال تعديلاتك هنا. حاول الحفظ مجددًا.'),'CircleAlert'):'')+
            box('on',strong(t('Use Focus for selected activities','تفعيل التركيز للأنشطة المحددة')))+
            set(t('Browser lesson','الدرس في المتصفّح'),radio('mode','save',t('Ordinary · Sam can save and leave','عادي · يستطيع سام الحفظ والخروج'))+
            radio('mode','strict',t('Strict · Leaving in the lesson requires my approval','صارم · يتطلب الخروج من داخل الدرس موافقتي'))+
            ml(t('Closing the tab is still possible. Check session status in Focus Center.','يبقى إغلاق علامة التبويب ممكنًا. راجع حالة الجلسة في مركز التركيز.')))+
            '<div class="ff-fields">'+field(t('Session limit (min)','حدّ الجلسة (دقائق)'),'length',5,120)+field(t('Breaks','الاستراحات'),'count',0,6)+field(t('Min per break','دقائق الاستراحة'),'minutes',1,15)+'</div>'+
            ml(t('Session length 5–120 minutes. Up to 6 breaks of 1–15 minutes.','مدة الجلسة من ٥ إلى ١٢٠ دقيقة. حتى ٦ استراحات من دقيقة إلى ١٥ دقيقة.'))+
            '<details><summary>'+t('Activities and schedule','الأنشطة والجدول')+'</summary>'+box('lessons',t('Lessons','الدروس'))+box('guided',t('Guided homework','الواجب الموجّه'))+box('homework',t('Homework','الواجبات'))+box('quiz',t('Quizzes','الاختبارات القصيرة'))+box('baseline',t('Initial check-ins','التقييمات الأولية'))+box('assessment',t('Assessments','التقييمات'))+
            box('schedule',t('Limit starts to a daily window','حصر البدء في فترة يومية'))+'<div class="ff-fields" data-ff-window '+(rules.schedule?'':'hidden')+'>'+clock('from',t('From','من'))+clock('to',t('Until','حتى'))+'</div>'+ml(t('Times follow the learner’s device. Without a window, sessions can start anytime.','يتبع الوقت جهاز المتعلّم. دون تحديد فترة، يمكن بدء الجلسات في أي وقت.'))+'</details>'+
            '<details><summary>'+t('Device requirements','متطلبات الجهاز')+'</summary>'+box('pins',t('Allow Android screen pinning','السماح بتثبيت الشاشة على أندرويد'))+box('shields',t('Require iPhone and iPad shields','اشتراط الحجب على آيفون وآيباد'))+
            set(t('If only the in-app guard works','إذا توفرت الحماية داخل التطبيق فقط'),radio('protection','never',t('Wait for full protection','انتظار الحماية الكاملة'))+radio('protection','ask',t('Ask me each time','اسألني في كل مرة'))+radio('protection','allow',t('Allow the in-app guard alone','السماح بالحماية داخل التطبيق فقط')))+
            ml(t('The guard leaves other apps available. Pinning can be ended with the device’s unpin gesture.','تظل التطبيقات الأخرى متاحة مع الحماية الداخلية. يمكن إلغاء التثبيت بإيماءة الجهاز.'))+'</details>'+
            note(applies)+actions('<button class="ff-btn ff-primary" type="submit">'+t('Save rules','حفظ القواعد')+'</button>',link('settings',cancel))+'</form>'),
          group(beside('UserRound',t('Who can release a session?','من يحق له رفع القفل؟'),txt(t('A signed-in parent for Sam. School staff and caregivers have no release control here.','ولي أمر سام الذي سجّل الدخول. لا يتوفر هذا الخيار هنا للعاملين في المدرسة أو مقدّمي الرعاية.'))),
          beside('Tablet',t('On phones and tablets','على الهواتف والأجهزة اللوحية'),txt(t('Sam can still save and leave the lesson. Strict mode is browser only.','يستطيع سام الحفظ ومغادرة الدرس. يقتصر الوضع الصارم على المتصفّح.'))+actions(link('platforms',title('platforms'))))));
      }
    }else if(['devices','remove','removed'].includes(id)){
      const ipad=pairing?t('Green iPad','آيباد الأخضر'):phone;
      body=heading(title('devices'),name+' · '+timestamp,back('settings'))+split(group(
        unlinked?note(t('The iPad was removed from Sam’s devices.','تمت إزالة الآيباد من أجهزة سام.'),'CircleCheck'):'',
        !unlinked||pairing?card(badge('Tablet','iPadOS')+h(ipad)+
          (pairing&&!ready?note(t('Linked. The protection check is still pending.','تم الربط. ما زال اختبار الحماية معلّقًا.')):
          txt(t('Shields configured for 3 apps and 1 website. The selections stay on this device.','أُعدّ الحجب لثلاثة تطبيقات وموقع واحد. تبقى الاختيارات على الجهاز.'))+
          ml(t('Screen Time approved · Last check passed','مُنح إذن مدة استخدام الجهاز · نجح آخر اختبار')+' · '+time('9:14')))+
          actions(link('ios',t('Review setup','مراجعة الإعداد')),link('remove',t('Remove','إزالة')))):'',
        card(badge('Tablet',t('Managed Android','أندرويد مُدار'))+h(android)+txt(t('Managed by the school. Check each session to see which protection the device verified.','تديره المدرسة. راجع كل جلسة لمعرفة الحماية التي أكدها الجهاز.'))+actions(link('live',title('live'))))),
        group(beside('Link2',t('Set up another device','إعداد جهاز آخر'),txt(t('Have the learner’s device nearby. You will confirm the link here.','أبقِ جهاز المتعلّم قريبًا. ستؤكد الربط هنا.'))+actions(cta('pair',title('pair')))),card(list(setting('Tablet','setup'),setting('Shield','privacy'),setting('Monitor','platforms')))));
      if(id==='remove')body+=dialog('Tablet',t('Remove ','هل تريد إزالة ')+ipad+t(' from Sam’s devices?',' من أجهزة سام؟'),t('Any active session must end before unlinking. You’ll need a new pairing code to link this device again.','يجب إنهاء أي جلسة نشطة قبل إلغاء الربط. ستحتاج إلى رمز جديد للربط مجددًا.'),'removed',t('Remove device','إزالة الجهاز'),'devices',t('Keep device','إبقاء الجهاز'));
    }else if(id==='pair'||id==='code'){
      const code=id==='code';
      body=heading(title('pair'),name,back('devices'))+split(
        card(badge('UserRound',t('On the parent’s device','على جهاز ولي الأمر'))+h(code?t('Enter this code on Sam’s device','أدخل هذا الرمز على جهاز سام'):t('Keep both devices nearby','ضع الجهازين بالقرب منك'))+
         (code?'<bdi class="ff-code">DEMO 0246</bdi>'+ml(t('Sample only · One use · Expires at 9:40 AM','مثال فقط · لمرة واحدة · ينتهي الساعة ٩:٤٠ ص'))+txt(t('Waiting for the device. Check the device name before confirming.','بانتظار الجهاز. تحقّق من اسم الجهاز قبل التأكيد.'))+
          actions(cta('enter',t('Go to learner device','الانتقال إلى جهاز المتعلّم')),link('revoked',t('Cancel code','إلغاء الرمز'))):
          txt(t('Open the app on Sam’s phone or tablet. Select “Set up Focus” and enter the code you create here.','افتح التطبيق على هاتف سام أو جهازه اللوحي. اختر «إعداد التركيز» وأدخل الرمز الذي ستنشئه هنا.'))+
          note(t('The code works once for 10 minutes. You must still confirm the device here.','الرمز صالح لمرة واحدة خلال ١٠ دقائق. عليك أيضًا تأكيد الجهاز هنا.'))+actions(cta('code',t('Create code','إنشاء رمز'))))),
        beside('Shield',t('Check before linking','تحقّق قبل الربط'),txt(t('Only pair a device you recognize. Pairing does not start a lesson or lock a device.','اربط جهازًا تعرفه فقط. لا يؤدي الربط إلى بدء درس أو قفل الجهاز.'))+actions(link('platforms',title('platforms')))));
    }else if(id==='enter'||id==='invalid'){
      body=plain('KeyRound',title('enter'),txt(t('Use the code in the parent’s Focus Center. For this sample, enter ','استخدم الرمز في مركز التركيز لدى ولي الأمر. في هذا المثال، أدخل ')+strong('<bdi>DEMO 0246</bdi>')+'.')+
        (id==='invalid'?note(t('That code didn’t work. Check all eight characters.','الرمز غير صالح. تحقّق من الأحرف والأرقام الثمانية.'),'CircleAlert'):''),
        '<form class="ff-form" data-ff-form="code"><label class="ff-field">'+t('Pairing code','رمز الربط')+'<input type="text" name="code" dir="ltr" maxlength="9" placeholder="DEMO 0246" autocomplete="off" spellcheck="false" required></label>'+
        actions('<button type="submit" class="ff-btn ff-primary">'+t('Connect device','توصيل الجهاز')+'</button>',link('code',cancel))+'</form>');
    }else if(id==='waiting'){
      body=ack('Hourglass',title(id),txt(t('A parent must confirm the green iPad in Focus Center. This device is not linked yet.','على ولي الأمر تأكيد الآيباد الأخضر في مركز التركيز. لم يُربط هذا الجهاز بعد.')),
        [cta('connect',t('Go to parent device','الانتقال إلى جهاز ولي الأمر')),link('revoked',cancel)]);
    }else if(['connect','reassign'].includes(id)){
      const move=id==='reassign';
      body=ack('Link2',move?title(id):t('Link the green iPad to Sam?','هل تريد ربط الآيباد الأخضر بسام؟'),
        details([t('Learner','المتعلّم'),name],[t('Device','الجهاز'),t('Green iPad','آيباد الأخضر')],[t('System','النظام'),'iPadOS'])+
        (move?note(t('This device is linked to another learner. Confirming ends any active session first, then moves this device to Sam.','الجهاز مرتبط بمتعلّم آخر. يؤدي التأكيد إلى إنهاء أي جلسة نشطة أولًا ثم نقل الجهاز إلى سام.'),'CircleAlert'):
        txt(t('Confirm only if this is the device you just connected.','أكّد فقط إذا كان هذا الجهاز هو الذي وصلته للتوّ.'))),
        [cta('linked',move?t('Confirm reassignment','تأكيد النقل'):t('Confirm and link','تأكيد الربط')),link('declined',t('Decline','رفض'))]);
    }else if(id==='linked'){
      body=ack('CircleCheck',title(id),txt(t('The green iPad is linked to Sam. Check the subscription, then finish protection setup on the learner’s device.','ارتبط الآيباد الأخضر بسام. تحقّق من الاشتراك ثم أكمل إعداد الحماية على جهاز المتعلّم.')),
        [cta('ios',t('Continue on the iPad','المتابعة على الآيباد')),link('devices',title('devices'))]);
    }else if(id==='setup'){
      body=plain('Shield',title('setup'),txt(t('On the learner’s device, check the protection available for this platform. A check does not start a lesson.','تحقّق على جهاز المتعلّم من الحماية المتاحة للمنصة. لا يبدأ الاختبار درسًا.')),
        list(setting('Smartphone','ios'),setting('Tablet','android'),setting('ShieldCheck','managed'),setting('Tablet','pad')));
    }else if(id==='ios'){
      body=ack('Smartphone',title(id),txt(t('Allow Screen Time to pause selected apps and websites during lessons. iOS asks for permission on this device.','اسمح لميزة مدة استخدام الجهاز بحجب تطبيقات ومواقع محددة أثناء الدروس. سيطلب النظام الإذن على هذا الجهاز.')),
        [cta('ios-select',t('Parent approval','موافقة ولي الأمر')),link('ios-select',t('Allow on this device','السماح على هذا الجهاز')),link('guard',t('Skip for now','تخطَّ الآن'))],proposal(14,t('Device setup preview','معاينة إعداد الجهاز')));
    }else if(id==='ios-select'||id==='ios-check'){
      const chosen=id==='ios-check';
      body=ack('ShieldCheck',title(id),badge('Check',t('Permission granted','تم منح الإذن'))+
        txt(chosen?t('3 apps · 1 website. Check that shielding turns on and then clears.','٣ تطبيقات · موقع واحد. تحقّق من تشغيل الحجب ثم إيقافه.'):
          t('Choose what to pause in Screen Time. Only counts leave this device.','اختر ما تريد حجبه في إعدادات مدة استخدام الجهاز. لا تُشارك سوى الأعداد.'))+
        ml(chosen?t('Selection counts · Sample data','أعداد العناصر المختارة · بيانات تجريبية'):t('Nothing selected yet','لم يتم اختيار شيء بعد')),
        [cta(chosen?'ready':'ios-check',chosen?t('Run shield check','اختبار الحجب'):t('Choose apps and websites','اختيار التطبيقات والمواقع')),link(chosen?'ios-select':'guard',chosen?t('Edit choices','تعديل الاختيارات'):t('Skip for now','تخطَّ الآن'))]);
    }else if(id==='android'||id==='managed'){
      const managed=id==='managed';
      body=ack('Tablet',title(id),txt(managed?t('Check that this enrolled tablet can lock to the app and then unlock. A successful test does not prove a future lock.','تحقّق من إمكانية قفل هذا الجهاز المسجّل على التطبيق ثم فتحه. نجاح الاختبار لا يؤكد قفل أي جلسة لاحقة.'):
        t('Android will ask to pin the app for a short check. Pinning can be ended with the device’s unpin gesture.','سيطلب أندرويد تثبيت التطبيق لاختبار قصير. يمكن إلغاء التثبيت بإيماءة الجهاز.'))+
        note(t('Preview only. This example does not change device settings.','معاينة فقط. لا يغيّر هذا المثال إعدادات الجهاز.')),
        [cta('ready',t('Run check','بدء الاختبار')),link('guard',t('Skip for now','تخطَّ الآن'))]);
    }else if(['pad','ready','guard'].includes(id)){
      if(id==='ready')ready=true;
      body=ack(id==='ready'?'CircleCheck':'Shield',title(id),txt(id==='pad'?t('The Pad’s enrollment determines its protection. Check each session for its verified mode.','يحدّد تسجيل باد مستوى حمايته. تحقّق من الوضع المؤكد لكل جلسة.'):
        id==='guard'?t('Only the lesson inside the app is protected. Other apps remain accessible. Review the rules before continuing.','تقتصر الحماية على الدرس داخل التطبيق. تبقى التطبيقات الأخرى متاحة. راجع القواعد قبل المتابعة.'):
        platform==='ios'?t('The shield check passed. Shielding started and cleared in this test.','نجح اختبار الحجب. تم تشغيل الحجب وإزالته أثناء الاختبار.'):
        t('Protection turned on and off during the test. Check the actual mode when a lesson starts.','تم تشغيل الحماية وإيقافها خلال الاختبار. راجع الوضع الفعلي عند بدء الدرس.')),
        [cta(id==='guard'?'policy':'devices',id==='guard'?title('policy'):title('devices')),link('setup',title('setup'))],ml(sample));
    }else if(failures[id]){
      const [,,en,arabic,target]=failures[id];
      body=ack(id==='offline'?'WifiOff':'CircleAlert',title(id),txt(t(en,arabic)),
        [cta(target,title(target)),link('settings',focusLabel)],ml(sample));
    }
    function dialog(ico,label,message,ok,okText,no,noText){
      return '<dialog class="ff-dialog" data-ff-cancel="'+no+'" aria-labelledby="ff-confirm" aria-describedby="ff-effect">'+
        '<div class="ff-stack">'+tile(ico)+'<h2 tabindex="-1" id="ff-confirm">'+label+'</h2><p id="ff-effect">'+message+'</p>'+
        actions(cta(ok,okText),link(no,noText))+'</div></dialog>';
    }
    const narrow=body.startsWith('<div class="ff-narrow">');
    return wrap(ctx,'<div class="ff-content">'+(narrow?'<div class="ff-narrow ff-kicker">'+t('Family','الأسرة')+' · '+sample+'</div>':'')+body+'</div>',active);
  }
  function afterRender(ctx,root){
    const shell=root.querySelector('.ff-shell');
    if(!shell)return;
    const ac=new AbortController();
    const opt={signal:ac.signal};
    const go=id=>{next=id;ctx.go('family/'+id)};
    const modal=shell.querySelector('dialog');
    shell.addEventListener('click',e=>{
      const button=e.target.closest('[data-go]');
      if(button){
        next=button.dataset.go.replace(/^family\//,'');
        if(modal?.dataset.ffCancel===next)returnFocus=ctx.id;
      }
    },opt);
    if(modal){
      modal.addEventListener('cancel',e=>{e.preventDefault();returnFocus=ctx.id;go(modal.dataset.ffCancel)},opt);
      modal.showModal();
      modal.querySelector('h2').focus({preventScroll:true});
    }else if(returnFocus){
      const trigger=shell.querySelector('[data-go="family/'+returnFocus+'"]');
      returnFocus='';
      if(trigger) requestAnimationFrame(()=>{if(trigger.isConnected)trigger.focus()});
    }
    const form=shell.querySelector('form');
    if(form) {
      const el=form.elements;
      const valid=()=>{
        if(!el.schedule)return;
        form.querySelector('[data-ff-window]').hidden=!el.schedule.checked;
        el.to.setCustomValidity(el.schedule.checked && el.from.value>=el.to.value?ctx.t('Choose a later end time.','اختر وقت انتهاء لاحقًا.'):'');
      };
      form.addEventListener('input',valid,opt);
      form.addEventListener('invalid',e=>{ const d=e.target.closest('details'); if(d)d.open=true; },{...opt,capture:true});
      form.addEventListener('submit',e=>{
        e.preventDefault();
        if(form.dataset.ffForm==='code'){
          if(el.code.value.toUpperCase().replace(/\s/g,'')==='DEMO0246')go('waiting');
          else if(ctx.id==='invalid'){el.code.value='';el.code.focus();}
          else go('invalid');
          return;
        }
        for(const input of form.querySelectorAll('[name]')){
          if(input.type==='radio'&&!input.checked)continue;
          rules[input.name]=input.type==='checkbox'?input.checked:input.value;
        }
        go('saved');
      },opt);
    }
    return ()=>{ac.abort();if(modal?.open)modal.close()};
  }
  window.FocusFamily={states,render,afterRender,wrap};
})();
