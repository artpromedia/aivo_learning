'use strict';
// A closed, fictional snapshot for 11 December 2026. Snapshot totals are never treated as historical observations.
const roster=t('Roster','السجل'), plans=t('Plan register','سجل الخطط'), seats=t('Seat pool','المقاعد'),
  usage=t('Usage','الاستخدام'), orgs=t('Organizations','المؤسسات'), lessons=t('Lessons','الدروس'),
  groupsLabel=t('Cohort impact','أثر المجموعات'), reviews=t('Plan reviews due','مراجعات مستحقة'),
  enrolled=t('Enrolled learners','المتعلمون المسجلون'),
  schoolName=t('School','المدرسة'), statusLabel=t('Status','الحالة'),
  alerts=t('Attention centre','مركز التنبيهات'), metrics=t('Metrics','المؤشرات'), billing=t('Billing','الفوترة'),
  voucherLog=t('Voucher register','سجل القسائم'), minutes=t('Learning minutes','دقائق التعلّم');
const overview = {
  district:{
    issues:[[6,t('plan reviews overdue','مراجعات متأخرة'),'queue.html?status=overdue','bad'],[2,t('schools need rosters','مدرستان بحاجة إلى سجلات'),'#mix'],[18,t('reviews due in 30 days','مراجعة خلال 30 يومًا'),'queue.html']],
    attention:t('Plans & rosters','الخطط والسجلات'),
    cards:[
      ['users',enrolled,8640,roster],
      ['school',t('Active schools','المدارس النشطة'),12,t('Schools & rosters','المدارس والسجلات')],
      ['review',reviews,24,plans],
      ['seats',t('Licence use','استخدام التراخيص'),80,t('Roster & licences','السجل والتراخيص'),null,'neutral','%']
    ],
    main:()=>daily(t('Learning participation','المشاركة في التعلّم'),t('Participation report','تقرير المشاركة'),
      [t('On track','على المسار'),t('Mastery','الإتقان')],[[62,71,65,82,74,86,89],[40,48,44,57,50,61,66]]),
    goal:()=>target(t('Licence capacity','سعة التراخيص'),t('Roster & licences','السجل والتراخيص'),8640,10800,t('in use','مستخدمة'),t('licences are in use.','ترخيص مستخدم.')),
    rank:()=>ranked(t('Enrolled learners by school','المتعلمون المسجلون حسب المدرسة'),roster,[
      [t('Maple Ridge','ميبل ريدج'),1080],[t('Northgate','نورث غيت'),994],[t('Birch Hill','بيرش هيل'),937],
      [t('Oak Falls','أوك فولز'),874],[t('Riverside','ريفرسايد'),810]
    ],t('Learners','المتعلمون'),'','',t('Five largest schools by enrolment.','أكبر خمس مدارس حسب عدد المسجلين.')),
    mix:()=>mix(t('School roster sync','مزامنة سجلات المدارس'),t('Roster health','حالة السجل'),[[t('Connected','متصلة'),10],[t('Pending','قيد الانتظار'),2]],'stack'),
    jobs:[t('Review workload','مراجعات الخطط'),t('Caseload · next 120 days','الحالات خلال 120 يومًا'),[schoolName,t('Reviews','المراجعات'),t('Caseload','الحالات'),t('Interventions','التدخلات')],
      [[t('Cedar Grove','سيدار غروف'),16,58,11],[t('Northgate','نورث غيت'),13,46,7],[t('Maple Ridge','ميبل ريدج'),10,51,9],[t('Oak Falls','أوك فولز'),9,32,5],[t('Birch Hill','بيرش هيل'),7,29,4]]],
    activity:[[t('Roster import completed','اكتمل استيراد السجل'),'09:08'],[t('School invitation sent','أُرسلت دعوة إلى المدرسة'),'08:52'],[t('Review dates updated','حُدّثت مواعيد المراجعة'),'08:17']],
    secondary:t('Active interventions','التدخلات النشطة')+' · 63'
  },
  school:{
    issues:[[2,t('plan reviews overdue','مراجعتان متأخرتان'),'#review-window','bad'],[18,t('learners need a class','متعلمًا دون فصل'),'#target'],[3,t('reviews due this week','مراجعات هذا الأسبوع'),'#review-window']],
    attention:t('Plans & rosters','الخطط والسجلات'),
    cards:[
      ['users',enrolled,600,roster],
      ['book',t('Classes','الفصول'),24,t('Class health','حالة الفصول')],
      ['review',reviews,8,plans],
      ['check',t('Completion rate','إكمال الدروس'),88,lessons,[66,77,74,82,71,84,88],'good','%']
    ],
    main:()=>daily(t('Daily lesson completion','إكمال الدروس يوميًا'),t('Lesson activity','نشاط الدروس'),[t('Completed','مكتملة')],[[66,77,74,82,71,84,88]]),
    goal:()=>target(t('Class placement','توزيع الفصول'),t('Roster health','حالة السجل'),582,600,t('assigned','موزّعون'),t('learners have a class.','متعلمًا في فصول.')),
    rank:()=>ranked(t('Class size','حجم الفصول'),t('Class health','حالة الفصول'),[['5B',31],['4A',29],['2A',28],['3C',26]],t('Learners','المتعلمون'),'','',t('Four largest classes by enrolment.','أكبر أربعة فصول حسب التسجيل.')),
    mix:()=>mix(t('Class status','حالة الفصول'),t('Class health','حالة الفصول'),[[t('On track','على المسار'),17],[t('At risk','معرّضة للخطر'),3],[t('Needs support','تحتاج إلى دعم'),3],[t('No data','لا بيانات'),1]]),
    jobs:[t('Class support queue','طلبات دعم الفصول'),t('Class health','حالة الفصول'),[t('Class','الفصل'),t('Learners','المتعلمون'),statusLabel],
      [['4A',29,pill(t('Needs support','يحتاج إلى دعم'),'bad')],['2A',28,pill(t('Needs support','يحتاج إلى دعم'),'bad')],['1B',22,pill(t('Needs support','يحتاج إلى دعم'),'bad')],['4C',20,pill(t('No teacher','بلا معلم'),'warn')]]],
    activity:[[t('Class roster updated','حُدّث سجل الفصل'),'08:57'],[t('Teacher assigned','عُيّن معلم'),'08:32'],[t('Review completed','اكتملت المراجعة'),'08:10']],
    secondary:t('2 overdue · 6 due within 30 days, including 3 this week','مراجعتان متأخرتان و6 خلال 30 يومًا، منها 3 هذا الأسبوع')
  },
  sponsor:{
    issues:[[8,t('renewals waiting','طلبات تجديد معلّقة'),'#signals','warn'],[50,t('seats available','مقعدًا متاحًا'),'#target'],[20,t('days until term ends','يومًا حتى نهاية المدة'),'#signals']],
    attention:t('Sponsor contract','عقد الرعاية'),
    cards:[
      ['seats',t('Seats assigned','المقاعد المخصصة'),450,seats,null,'good','',500],
      ['users',t('Active in 30 days','نشطون خلال 30 يومًا'),400,usage],
      ['wallet',t('Per active learner','تكلفة المتعلم النشط'),150,t('Contract & usage','العقد والاستخدام'),null,'neutral','$'],
      ['calendar',t('Days left in term','أيام متبقية'),20,t('Contract','العقد')]
    ],
    main:()=>ranked(t('Attendance by cohort','الحضور حسب المجموعة'),groupsLabel,[[t('Westside','الغرب'),94],[t('Lakeside','البحيرة'),88],[t('Hillcrest','التلال'),82],[t('Orchard','البستان'),null]],t('Attendance','الحضور'),'%','main-chart',t('Last 30 days. Results are hidden for groups smaller than five.','آخر 30 يومًا. تُحجب نتائج المجموعات التي تضم أقل من خمسة متعلمين.')),
    goal:()=>target(t('Funded seats','المقاعد المموّلة'),seats,450,500,t('assigned','مخصصة'),t('funded seats are assigned.','مقعد ممول مخصص.')),
    rank:()=>ranked(minutes,groupsLabel,[[t('Lakeside','البحيرة'),13280],[t('Westside','الغرب'),11320],[t('Hillcrest','التلال'),9640],[t('Orchard','البستان'),null]],minutes,'','',t('By cohort over the last 30 days.','حسب المجموعة خلال آخر 30 يومًا.')),
    mix:()=>mix(t('Latest 200 vouchers','أحدث 200 قسيمة'),voucherLog,[[t('Redeemed','مستخدمة'),148],[t('Available','متاحة'),42],[t('Expired','منتهية'),10]]),
    jobs:[t('Vouchers issued','القسائم الصادرة'),voucherLog,[t('Issue date','تاريخ الإصدار'),t('Tier','الفئة'),statusLabel],[
      [t('Dec 11','11 ديسمبر'),'Pro',pill(t('Available','متاحة'),'')],[t('Dec 10','10 ديسمبر'),'Premium',pill(t('Redeemed','مستخدمة'),'good')],
      [t('Dec 9','9 ديسمبر'),'Pro',pill(t('Available','متاحة'),'')],[t('Dec 7','7 ديسمبر'),'Premium',pill(t('Redeemed','مستخدمة'),'good')]]],
    activity:[[t('Pro voucher issued','صدرت قسيمة Pro'),'09:05'],[t('Premium voucher issued','صدرت قسيمة Premium'),t('Dec 10','10 ديسمبر')],[t('Pro voucher issued','صدرت قسيمة Pro'),t('Dec 9','9 ديسمبر')]],
    secondary:t('Contract ends Dec 31, 2026. Eight renewal requests are pending.','ينتهي العقد في 31 ديسمبر 2026. هناك ثمانية طلبات تجديد قيد الانتظار.')
  },
  platform:{
    issues:[[3,t('jobs failed','مهام فشلت'),'#work','bad'],[4,t('payments past due','دفعات متأخرة'),'#mix'],[2,t('tenants over capacity','مؤسستان تجاوزتا السعة'),'#work']],
    attention:alerts,
    cards:[
      ['users',t('New learners','المتعلمون الجدد'),308,t('Sign-ups','التسجيلات'),[152,218,173,240,207,271,308],'good'],
      ['building',orgs,126,metrics],
      ['pulse',t('Healthy services','خدمات سليمة'),4,t('Service health','حالة الخدمات'),null,'neutral','',5],
      ['seats',t('Seat use','استخدام المقاعد'),84,seats,null,'neutral','%']
    ],
    main:()=>daily(t('Daily sign-ups','التسجيلات اليومية'),t('Account trends','مؤشرات الحسابات'),[t('New learners','متعلمون جدد'),t('New users','مستخدمون جدد')],[[152,218,173,240,207,271,308],[103,123,90,143,119,178,196]],'',400),
    goal:()=>target(t('Seat capacity','سعة المقاعد'),seats,42000,50000,t('in use','مستخدمة'),t('seats in tenants with a positive cap are in use.','مقعد مستخدم في المؤسسات ذات الحد الموجب.')),
    rank:()=>ranked(t('AI cost by tenant','تكلفة الذكاء الاصطناعي لكل مؤسسة'),t('AI cost estimate','تقدير التكلفة'),[[t('Lakeview','ليكفيو'),386],[t('Clearwater','كلير ووتر'),299],[t('North Valley','نورث فالي'),218],[t('Summit','سميت'),143]],t('Estimated USD','تقدير بالدولار'),'$','',t('Estimated USD over the last 24 hours.','تقديرات بالدولار خلال آخر 24 ساعة.')),
    mix:()=>mix(t('Billing status','حالة الفوترة'),billing,[[t('Current','سارية'),115],[t('Past due','متأخرة'),4],[t('Canceled','ملغاة'),7]]),
    jobs:[t('Attention queue','قائمة التنبيهات'),alerts,[t('Item','البند'),countLabel,statusLabel],[
      [t('Background jobs','مهام الخلفية'),3,pill(t('Failed','فشلت'),'bad')],[t('Tenants','المؤسسات'),2,pill(t('Over capacity','فوق السعة'),'bad')],
      [billing,4,pill(t('Past due','متأخرة'),'warn')],[t('Services','الخدمات'),1,pill(t('Degraded','متدهورة'),'warn')]]],
    activity:[[t('Tenant provisioned','أُنشئت مؤسسة'),'09:07'],[t('Operator role updated','حُدّث دور المشغّل'),'08:36'],[t('Export requested','طُلب تصدير'),'08:29']],
    secondary:t('Total learners','إجمالي المتعلمين')+' · 48,620'
  }
};
function daily(title,src,labels,values,unit='%',max=100){
  if(params.get('days')==='30'){
    const earlier=[.46,.52,.55,.61,.53,.57,.63,.59,.52,.68,.65,.59,.56,.67,.71,.66,.58,.61,.63,.72,.62,.64,.68];
    values=values.map((series,i)=>[...earlier.map((x,j)=>Math.round(max*(x-i*.17+Math.sin(j+i*2)*.05))),...series]);
  }
  return trend({title,src,labels,values,unit,max});
}
function workCard([title,src,head,rows]){
  return `<section class="card workload" id="work"><div class="between"><h2>${title}</h2>
    <div class="flex"><button class="btn" data-filter aria-expanded="false">${icon('filter')}${t('Filter','تصفية')}</button>
    <button class="link" data-more aria-expanded="false">${t('See all','عرض الكل')}${icon('down')}</button></div></div>
    <input type="search" class="filter" hidden placeholder="${t('Filter rows','تصفية الصفوف')}" aria-label="${t('Filter rows','تصفية الصفوف')}">
    ${dataTable(head,rows,title)}<p class="sub counter" role="status"></p>${source(src)}</section>`;
}
// The extra figures explain the snapshot without implying a prior period.
function companion(index){
  const notes={
    district:[null, [t('2 need sync','بانتظار المزامنة'),'warn'],[t('6 overdue','6 متأخرة'),'bad'],[t('2,160 unused','2,160 متاح')]],
    school:[[t('18 unplaced','18 بلا فصل'),'warn'],[t('3 need help','3 تحتاج لدعم'),'warn'],[t('2 overdue','متأخرتان'),'bad'],null],
    sponsor:[null,[t('50 dormant','50 غير نشط')],null,[t('Dec 31','31 ديسمبر'),'warn']],
    platform:[null,null,[t('1 degraded','1 متدهورة'),'warn'],null]
  };
  const item=notes[role][index];
  if(!item)return '';
  return item[1]?pill(...item):'<span class="tag">'+item[0]+'</span>';
}
function home(){
  const d=overview[role];
  return `<div class="stack">
    <section class="attention card"><div><h2>${icon('alert')}${t('Needs attention','يحتاج إلى انتباه')}</h2>${source(d.attention,bdi('09:12'))}</div>
      <div class="issues">${d.issues.map(([n,label,href,tone])=>`<a href="${href}" class="issue"><b class="${tone||'warn'}">${n}</b>${label}${icon('arrow')}</a>`).join('')}</div>
    </section>
    <div class="kpis">${d.cards.map((k,i)=>kpi(k,companion(i))).join('')}</div>
    <div class="duo major">${d.main()}${d.goal()}</div>
    <div id="mix" class="duo">${d.rank()}${d.mix()}</div>
    <div class="duo major">${workCard(d.jobs)}
      <section class="card"><h2>${t('Recent activity','النشاط الأخير')}</h2>
        ${d.activity.map(([line,when])=>`<div class="event"><span>${line}</span><span class="sub">${when}</span></div>`).join('')}
        ${source(role==='sponsor'?voucherLog:t('Activity log','سجل النشاط'))}</section></div>
    <details class="card" id="signals"><summary class="between"><strong>${role==='school'?reviews:t('Other signals','مؤشرات إضافية')}</strong>${icon('down')}</summary>
      <p id="review-window">${d.secondary}</p>${source([t('Interventions','التدخلات'),plans,t('Contract','العقد'),metrics][homes.indexOf(role)])}
      ${role==='platform'?`<div class="between"><p>${t('Email delivery · Unavailable','تسليم البريد · غير متاح')}</p><button class="btn" data-retry>${t('Retry','إعادة المحاولة')}</button></div>${source(t('Email service','خدمة البريد'))}`:''}
    </details></div>`;
}
function wireWork(){
  const filter=$('[data-filter]'), more=$('[data-more]'), field=$('.filter'), rows=$$('.workload tbody tr');
  const headers=$$('.workload thead th');
  rows.forEach(r=>[...r.cells].forEach((cell,i)=>cell.dataset.label=headers[i].innerText));
  let full=false;
  function update(){
    const found=rows.filter(r=>r.textContent.toLowerCase().includes(field.value.toLowerCase()));
    const visible=full||field.value?found:found.slice(0,3);
    rows.forEach(r=>r.hidden=!visible.includes(r));
    $('.counter').textContent=t('Showing '+visible.length+' of '+rows.length+' rows','عرض '+visible.length+' من '+rows.length+' صفوف');
  }
  filter.onclick=()=>{
    field.hidden=!field.hidden;filter.setAttribute('aria-expanded',!field.hidden);
    if(!field.hidden)field.focus();else{field.value='';update()}
  };
  field.oninput=update;
  more.onclick=()=>{
    full=!full;more.setAttribute('aria-expanded',full);
    more.innerHTML=(full?t('Show less','عرض أقل'):t('See all','عرض الكل'))+icon('down');update();
  };
  update();
}
function wireHome(){
  wireWork();
  $$('.issue[href="#signals"],.issue[href="#review-window"]').forEach(a=>a.onclick=()=>$('#signals').open=true);
  $('[data-refresh]').onclick=()=>notify(t('Sample snapshot checked at 09:12 UTC.','تم التحقق من البيانات التجريبية عند الساعة 09:12 بالتوقيت العالمي.'));
  $('[data-period]').onclick=()=>{
    const options=role==='sponsor'?[30]:[7,30];
    popup(t('Reporting period','فترة التقرير'),`<p>${role==='sponsor'?t('Cohort impact covers the last 30 days.','يغطي أثر المجموعات آخر 30 يومًا.'):t('The daily chart uses this window. Cards retain their stated periods.','تخص هذه المدة الرسم اليومي. تحتفظ البطاقات بفتراتها المحددة.')}</p>`+
      options.map(n=>{const q=new URLSearchParams(params);q.set('days',n);return link(t('Last '+n+' days','آخر '+n+' '+(n===30?'يومًا':'أيام')),page+'.html?'+q)}).join(''));
  };
  if($('[data-retry]'))$('[data-retry]').onclick=()=>notify(t('Email service still unavailable.','لا تزال خدمة البريد غير متاحة.'));
  if($('[data-issue]'))$('[data-issue]').onclick=()=>{
    popup(t('Issue family vouchers','إصدار قسائم عائلية'),`<form id="voucher"><p>${t('Preview only. No vouchers will be created.','معاينة فقط. لن تُنشأ أي قسائم.')}</p>
      <label>${t('Number of vouchers','عدد القسائم')} <input type="number" min="1" max="50" value="1" required></label>
      <button class="btn primary">${t('Preview','معاينة')}</button><output role="status"></output></form>`);
    $('#voucher').onsubmit=e=>{e.preventDefault();$('output',modal).textContent=t('Vouchers in preview','القسائم في المعاينة')+' · '+$('input',modal).value};
  };
}
