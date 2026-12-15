// Offline review only. Each tab owns a fresh set of fictional records. No tokens,
// credentials, browser storage, service calls or background email delivery.
(() => {
  'use strict';
  const ar = document.documentElement.dir === 'rtl';
  const t = (en, arabic) => ar ? arabic : en;
  const root = document.getElementById('flow');
  const kind = document.body.dataset.journey;
  const family = kind === 'family', district = kind === 'district', contact = kind === 'teacher';
  const symbols = document.getElementById('symbols').content;
  const icon = name => symbols.querySelector('.lucide-' + name)?.outerHTML || '';
  const esc = value => String(value).replace(/[&<>"']/g, char =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const button = (action, label, primary = false) =>
    `<button type="button" data-go="${action}"${primary ? ' class="action"' : ''}>${label}</button>`;
  const buttons = (...items) => `<div class="buttons">${items.join('')}</div>`;
  const hero = (title, action = '') => `<div class="page-title"><h1>${title}</h1>${action}</div>`;
  const mark = name => `<span class="inv-mark">${icon(name)}</span>`;
  const title = (name, label) => `<div class="inv-head">${mark(name)}<h2>${label}</h2></div>`;
  const facts = pairs => `<dl class="inv-facts">${pairs.filter(Boolean).map(([label,value]) =>
    `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  const options = (items,selected) => Object.entries(items).map(([id,name]) =>
    `<option value="${id}" ${id === selected ? 'selected' : ''}>${name}</option>`).join('');
  const next = text => text + icon(t('arrow-right','arrow-left'));
  const choose = (name, label, items, value) =>
    `<label>${label}<select name="${name}">${options(items,value)}</select></label>`;
  const details = (label,...items) => `<details class="inv-bottom"><summary>${label}</summary>${buttons(...items)}</details>`;
  const more = (...items) => details(t('Try another outcome','جرّب نتيجة أخرى'), ...items);
  const stamp = t('Sample activity · Dec 14, 2026, 9:30 am CST · Chicago','نشاط توضيحي · ١٤ ديسمبر ٢٠٢٦، ٩:٣٠ صباحًا بتوقيت شيكاغو');
  const people = {sam:t('Sam R.','سام ر.'),mia:t('Mia P.','ميا ب.')};
  const schools = {cedar:t('Cedar School','مدرسة الأرز'),lake:t('Lake School','مدرسة البحيرة')};
  const region = t('Cedar District','منطقة الأرز التعليمية');
  const roles = family ? {
    'parent-second':t('Co-parent','وليّ أمر ثانٍ'), 'parent-caregiver':t('Caregiver','مقدّم الرعاية'),
    'parent-teacher':t('Teacher','معلّم'), 'parent-therapist':t('Therapist','أخصائي')
  } : district ? {
    SCHOOL_ADMIN:t('School administrator','مدير مدرسة'),TEACHER:t('Teacher','معلّم'),
    THERAPIST:t('Therapist','أخصائي'),SPED_LEAD:t('Special education lead','مسؤول التربية الخاصة'),
    CAREGIVER:t('Caregiver','مقدّم الرعاية'),DISTRICT_ADMIN:t('District administrator','مدير المنطقة التعليمية')
  } : {'teacher-guardian':t('Parent or guardian','وليّ أمر أو وصيّ')};
  const scopeLabels = {
    progress:t('Progress','التقدّم'), 'lesson-work':t('Lesson work','أعمال الدروس'),
    homework:t('Homework summary','ملخّص الواجبات'), messages:t('Messages','الرسائل'),
    assignments:t('Shared assignments','التكليفات المشتركة'),schedule:t('Session schedule','جدول الجلسات'),
    goals:t('Shared goals','الأهداف المشتركة'), observations:t('Observations','الملاحظات'),
    'session-notes':t('Session notes','ملاحظات الجلسات')
  };
  // INV1 templates and duration choices from services/family-svc/src/lib/adult-journeys.ts.
  const offers = {
    'parent-second':['progress','lesson-work','homework','messages'],
    'parent-teacher':['progress','lesson-work','homework','messages'],
    'parent-caregiver':['progress','assignments','schedule','goals','observations'],
    'parent-therapist':['progress','goals','schedule','session-notes','messages']
  };
  const optional = {'parent-teacher':'homework','parent-caregiver':'goals','parent-therapist':'messages'};
  const defaults = role => (offers[role] || []).filter(scope => scope !== optional[role]);
  const durations = {ongoing:t('Ongoing','مستمر'), 'school-year':t('School year','عام دراسي'),
    '90-days':t('90 days','٩٠ يومًا'),'30-days':t('30 days','٣٠ يومًا')};
  const statusNames = {
    pending:t('Pending','قيد الانتظار'),accepted:t('Accepted','مقبولة'),expired:t('Expired','منتهية الصلاحية'),
    declined:t('Declined','مرفوضة'),withdrawn:district?t('Revoked','ملغاة'):t('Withdrawn','مسحوبة')
  };
  const deliveryNames = {queued:t('Email queued','البريد بانتظار الإرسال'),sent:t('Email sent','أُرسل البريد'),
    failed:t('Email failed','تعذّر إرسال البريد')};
  const manage = t('Manage invitations','إدارة الدعوات');
  const fresh = t('New invitation','دعوة جديدة');
  const back = t('Go back','رجوع');
  const accept = t('Accept invitation','قبول الدعوة');
  const decline = t('Decline','رفض');
  const revoke = district ? t('Revoke','إلغاء الدعوة') : t('Withdraw','سحب الدعوة');
  const resend = t('Resend','إعادة الإرسال');
  const preview = t('Preview email','معاينة البريد');
  const actionLink = t('Link a family record to a school','ربط سجل الأسرة بمدرسة');
  const initial = Object.keys(roles)[0];
  const defaultName = district ? t('Dara Miles','دارا مايلز') : family ? t('Lee R.','لي ر.') : t('Rae R.','راي ر.');
  const email = district ? 'dara@example.test' : family ? 'lee@example.test' : 'rae@example.test';
  const draftFor = (role = initial) => ({role, learner:'sam',school:'cedar',scopes:defaults(role),duration:'ongoing',name:defaultName,email});
  const expires = district ? t('Dec 17, 2026','١٧ ديسمبر ٢٠٢٦') : t('Dec 28, 2026','٢٨ ديسمبر ٢٠٢٦');
  const expiry = row => row.status === 'expired' ? t('Dec 12, 2026','١٢ ديسمبر ٢٠٢٦') : expires;
  const ttl = district ? t('72 hours','٧٢ ساعة') : t('14 days','١٤ يومًا');
  const records = ['pending','expired','pending','accepted','withdrawn'].map((status,i) => ({
    ...draftFor(Object.keys(roles)[i%Object.keys(roles).length]), status, revision:1,
    name:[t('Noel K.','نويل ك.'),t('Lou A.','لو أ.'),t('Ari M.','آري م.'),t('Ren J.','رين ج.'),t('Kai C.','كاي س.')][i],
    email:['noel','lou','ari','ren','kai'][i]+'@example.test', delivery:i===2?'failed':'sent',
    learner:i%2?'mia':'sam', school:i%2?'lake':'cedar', roster:{}
  }));
  let draft = draftFor(), row = records[0], stage = '', filter='all', registryNote='';
  const linkState = {};
  const sender = family ? t('Family · Verified parent','الأسرة · وليّ أمر موثّق') :
    district ? region+' · '+roles.DISTRICT_ADMIN : schools.cedar+' · '+t('Class teacher','معلّم الصف');
  const addr = rec => `<bdi dir="ltr">${esc(rec.email)}</bdi>`;
  const campus = rec => rec.role === 'DISTRICT_ADMIN' ? region : schools[rec.school];
  const personLabel = rec => contact ? addr(rec) : `<bdi>${esc(rec.name)}</bdi>`;
  const when = rec => expiry(rec) + (rec.revision>1?t(' · 9:45 am CST',' · ٩:٤٥ صباحًا بتوقيت شيكاغو'):t(' · 9:30 am CST',' · ٩:٣٠ صباحًا بتوقيت شيكاغو'));
  const roleNote = rec => {
    if (contact) return t('A school record and the parent’s confirmation are required before access can start.','يلزم تطابق سجل المدرسة وتأكيد وليّ الأمر قبل منح حق الوصول.');
    if (family) return rec.role === 'parent-second' ?
      t('The invitation covers this learner only. Managing access requires verified parent authority.','تخصّ الدعوة هذا المتعلّم فقط. تتطلّب إدارة الصلاحيات إثبات صفة وليّ الأمر.') :
      t('The adult can use only the permissions you select for this learner.','يمكن للشخص استخدام الصلاحيات التي تختارها لهذا المتعلّم فقط.');
    if (rec.role === 'DISTRICT_ADMIN') return t('This role covers the whole district. Confirm your identity before sending.','تشمل هذه الصلاحية المنطقة بأكملها. أكّد هويتك قبل الإرسال.');
    if (rec.role === 'SCHOOL_ADMIN') return t('Invite a school through its administrator. Select a school in your district and verify your identity before sending.','ادعُ المدرسة عن طريق مديرها. اختر مدرسة من منطقتك وأكّد هويتك قبل الإرسال.');
    return t('The staff role applies to this school. Learner assignments are managed separately.','يرتبط الدور بهذه المدرسة. تُدار إحالات المتعلّمين بشكل منفصل.');
  };
  const roleInfo = rec => facts([
    [district?t('School or district','المدرسة أو المنطقة'):t('Learner','المتعلّم'),district?campus(rec):people[rec.learner]],
    [t('Role','الدور'),roles[rec.role]],
    family && [t('Shared access','الصلاحيات المشتركة'),rec.scopes.map(s=>scopeLabels[s]).join(t(', ','، '))],
    family && [t('Access duration','مدّة الوصول'),durations[rec.duration]]
  ]);
  const stepUp = () => ['DISTRICT_ADMIN','SCHOOL_ADMIN'].includes(draft.role);
  function story(steps) {
    return '<ol class="inv-story">'+steps.map(([name,copy])=>`<li>${icon(name)}<span>${copy}</span></li>`).join('')+'</ol>';
  }
  function panel(heading, body, actions = '', name='mail') {
    return `<div class="inv-centered stack"><section class="card stack"><div class="inv-head">${mark(name)}<h1>${heading}</h1></div>${body}${actions}</section></div>`;
  }
  function compose() {
    const question = family?t('Invite an adult','دعوة شخص بالغ'):district?t('Invite school staff','دعوة فريق المدرسة'):t('Invite a parent','دعوة وليّ أمر');
    const scope = family ? landingRoles() : district ?
      choose('role',t('Staff role','دور الموظّف'),roles,draft.role) +
      (draft.role==='DISTRICT_ADMIN'? '' : choose('school',t('School','المدرسة'),schools,draft.school)) :
      choose('learner',t('Learner on your class roster','المتعلّم في قائمة صفّك'),people,draft.learner);
    const learn = contact ? t('Check the guardian address against the school’s records.','تحقّق من بريد وليّ الأمر في سجلّ المدرسة.') :
      t('Check the role and access before sending.','راجع الدور والصلاحيات قبل الإرسال.');
    return hero(question,button('manage',icon('clipboard-list')+manage))+
      `<div class="inv-pair"><form id="create" class="card stack" novalidate>
      ${title(family?'users':district?'school':'user-round',family?t('Who will join the team?','من سينضم إلى الفريق؟'):district?t('School and role','المدرسة والدور'):t('Guardian request','طلب تأكيد صفة وليّ الأمر'))}
      ${scope}
      <div class="inv-names">
      ${contact ? '' : `<label>${t('Full name','الاسم الكامل')}<input type="text" autocomplete="off" required name="name" maxlength="80" value="${esc(draft.name)}"></label>`}
      <label>${contact?t('Parent or guardian email','بريد وليّ الأمر أو الوصيّ'):t('Email address','البريد الإلكتروني')}<input required autocomplete="off" dir="ltr" type="email" name="email" maxlength="140" aria-describedby="hint" value="${esc(draft.email)}"></label></div>
      <p class="meta" id="hint">${t('Use a fictional address ending in @example.test.','استخدم عنوانًا تجريبيًا ينتهي بـ ‎@example.test.')}</p>
      <p role="alert" class="inv-note notice" id="problem"></p>
      <div class="row"><button class="action" type="submit">${next(family?t('Choose access','اختيار الصلاحيات'):t('Review invitation','مراجعة الدعوة'))}</button></div></form>
      <div class="stack"><section class="card stack">${title('shield-check',t('How it works','كيف تتم الدعوة؟'))}
      <p id="role-copy" aria-live="polite">${roleNote(draft)}</p>
      ${story([['user-round',learn],['calendar-days',t('The link expires in ','تنتهي صلاحية الرابط خلال ')+ttl+'.'],
       ['mail-check',t('Track the response under Manage invitations.','تابع الرد من خلال إدارة الدعوات.')]])}</section>
      ${contact?`<section class="card stack"><h2>${t('Already have a family profile?','هل لديك ملف أسري؟')}</h2><p>${t('A verified parent can request a separate link to share selected records.','يمكن لوليّ الأمر الموثّق طلب رابط منفصل لمشاركة سجلات يختارها.')}</p>${button('link-start',actionLink)}</section>`:''}
      ${button('receive',icon('mail')+t('See a recipient example','عرض مثال للمستلم'))}</div></div>`;
  }
  function landingRoles(){
    return choose('learner',t('Learner','المتعلّم'),people,draft.learner) +
      `<fieldset class="inv-pick"><legend>${t('Role','الدور')}</legend><div class="inv-roles">${Object.entries(roles).map(([id,label]) =>
        `<label><input type="radio" name="role" value="${id}" ${id===draft.role?'checked':''}>${label}</label>`).join('')}</div></fieldset>`;
  }
  function access(){
    return hero(t('Choose what to share','اختر ما تريد مشاركته'))+
      `<div class="inv-pair"><form id="permissions" class="card stack" novalidate>
      ${title('shield-check',roles[draft.role]+' · '+people[draft.learner])}
      <fieldset class="inv-pick"><legend>${t('Allow access to','منح صلاحية الاطلاع على')}</legend>
       <div class="inv-checks">${offers[draft.role].map(s=>`<label><input type="checkbox" name="scope" value="${s}" ${draft.scopes.includes(s)?'checked':''}>${scopeLabels[s]}</label>`).join('')}</div></fieldset>
      ${choose('duration',t('How long should access last?','ما مدّة الصلاحية؟'),durations,draft.duration)}
      <p class="inv-note notice" id="problem" role="alert"></p>
      <div class="buttons">${button('new',back)}<button type="submit" class="action">${t('Review invitation','مراجعة الدعوة')}</button></div></form>
      <section class="card stack">${title('contact-round',personLabel(draft))}
      <p>${addr(draft)}</p><p>${roleNote(draft)}</p><p class="soft">${t('Access begins after acceptance. The invitation itself expires in 14 days.','تبدأ الصلاحيات بعد القبول. تنتهي صلاحية الدعوة نفسها بعد ١٤ يومًا.')}</p></section></div>`;
  }
  function review(){
    return hero(t('Review invitation','مراجعة الدعوة'))+
      `<div class="inv-pair"><section class="card stack">${title('mail',contact?t('Guardian request','طلب وليّ الأمر'):personLabel(draft))}
      <p>${addr(draft)}</p>${roleInfo(draft)}
      <p class="notice">${roleNote(draft)}</p>
      ${buttons(button(family?'access':'new',t('Edit details','تعديل التفاصيل')),
       button(stepUp()?'step-up':'send',stepUp()?t('Verify identity','التحقّق من الهوية'):t('Send invitation','إرسال الدعوة'),true))}</section>
      <div class="stack"><section class="card stack">${title('calendar-days',t('Before sending','قبل الإرسال'))}
      <p>${t('Only the person who verifies the invited address can continue.','لا يمكن المتابعة إلا لمن يتحقق من العنوان المدعو.')}</p>
      <p>${t('Link valid for ','الرابط صالح لمدة ')+ttl}.</p>
      <p class="meta">${t('Preview only. No message leaves this page.','معاينة فقط. لن تُرسَل أي رسالة من هذه الصفحة.')}</p></section>
      ${more(button('save-failed',t('Save failed','فشل الحفظ')),button('permission',t('Permission changed','تغيّرت الصلاحية')),button('send-failed',t('Email failed after saving','تعذّر إرسال البريد بعد الحفظ')))}
      </div></div>`;
  }
  const filters = {all:t('All invitations','كل الدعوات'),...statusNames};
  const number = new Intl.NumberFormat(t('en','ar-u-nu-arab')).format;
  function historyResults(){
    const list = records.filter(r=>filter==='all'||r.status===filter);
    const cards = list.map(r=>{
      const i=records.indexOf(r);
      const active=r.status==='pending';
      const extra=active && r.delivery==='failed'? '': button('see:'+i,t('Open link','فتح الرابط'));
      const renewed = r.status==='expired'||active ? button('resend:'+i,resend):'';
      const expiryInfo=active || r.status==='expired' ? (active?t('Expires ','تنتهي في '):t('Expired ','انتهت في '))+when(r):t('Link inactive','الرابط غير نشط');
      return `<li><article class="card" aria-label="${esc(r.email)}">
       <div><h2>${personLabel(r)}</h2>${contact?'':`<p>${addr(r)}</p>`}
       <p class="meta">${roles[r.role]} · ${district?campus(r):people[r.learner]}</p></div>
       <div><span class="badge">${icon(r.status==='accepted'?'circle-check':active?'mail':'lock')}${statusNames[r.status]}</span>
       <p>${deliveryNames[r.delivery]}</p><p class="meta">${expiryInfo}</p>
       ${r.revision>1?`<p class="meta">${t('Previous link replaced','استُبدل الرابط السابق')}</p>`:''}</div>
       <div class="row">${extra}${renewed}${active && !r.reviewed?button('withdraw:'+i,revoke):''}
       ${r.revision>1 ? button('replaced',t('Try old link','تجربة الرابط السابق')):''}</div></article></li>`;
    }).join('');
    const summary = filters[filter]+' · '+number(list.length)+t(' of ',' من ')+number(records.length);
    const rows = cards ? `<ul class="inv-list" role="list" aria-label="${filters[filter]}">${cards}</ul>` :
      `<div class="card stack"><h2>${t('No matching invitations','لا توجد دعوات مطابقة')}</h2>${button('show-all',filters.all)}</div>`;
    return {summary,rows};
  }
  function historyView(){
    const {summary,rows}=historyResults();
    return hero(manage,button('fresh',icon('user-plus')+fresh,true))+
      `<div class="between">${choose('filter',t('Filter by status','تصفية حسب الحالة'),filters,filter)}
      <p class="meta"><span id="inv-count" role="status" aria-live="polite" aria-atomic="true">${summary}</span><br>${stamp}</p></div>
      ${registryNote?`<p class="notice" id="inv-update" role="status">${registryNote}</p>`:''}
      <div id="inv-results">${rows}</div>
      ${more(button('unavailable',t('Invitation list unavailable','تعذّر تحميل الدعوات')))}`;
  }
  function filterHistory(value){
    filter=value;
    const {summary,rows}=historyResults();
    root.querySelector('#inv-update')?.remove();
    root.querySelector('#inv-results').innerHTML=rows;
    root.querySelector('#inv-count').textContent=summary;
  }
  function rotate(replace) {
    const headline = replace?t('Send a replacement link?','إرسال رابط بديل؟') : district ?
      t('Revoke this invitation?','إلغاء هذه الدعوة؟'):t('Withdraw this invitation?','سحب هذه الدعوة؟');
    return panel(headline,`<p>${addr(row)}</p>${roleInfo(row)}<p class="notice">${replace?
        t('The older link will stop working. The new link will be valid for ','سيتوقّف الرابط السابق عن العمل. سيبقى الرابط الجديد صالحًا لمدة ')+ttl+'.':
        t('The recipient can no longer use this invitation. This will not change any existing membership.','لن يتمكّن المستلم من استخدام هذه الدعوة. لن تتغيّر أي عضوية قائمة.')}</p>`,
        buttons(button('manage',t('Cancel','إلغاء')),button(replace?'replace':'remove',replace?resend:revoke,true)),'refresh-cw');
  }
  function receipt(){
    const failed = row.delivery==='failed';
    return panel(failed?t('Saved, but email failed','تمّ الحفظ وتعذّر إرسال البريد'):t('Invitation queued','الدعوة في انتظار الإرسال'),
      `<p>${addr(row)}</p><p>${failed?t('The invitation is still pending. Resend it from Manage invitations.','ما زالت الدعوة معلّقة. أعد إرسالها من خلال إدارة الدعوات.'):
        t('The email is waiting to be sent. The recipient has no new access yet.','البريد بانتظار الإرسال. لم يحصل المستلم على صلاحيات جديدة بعد.')}</p>
       ${facts([[t('Status','الحالة'),statusNames[row.status]],[t('Link expires','تنتهي الصلاحية'),when(row)]])}
       <p class="meta">${stamp}</p>`,
       buttons(button('manage',manage,failed),failed?'':button('delivered',preview,true)),failed?'circle-alert':'mail');
  }
  function emailView() {
    // No learner, school, instructor, permission, or role details in an unverified view.
    const intro = contact ? t('A school has asked you to verify a family connection.','طلبت منك مدرسة التحقّق من صلة أسرية.') :
      district ? t('You have a new workplace invitation.','لديك دعوة جديدة إلى مساحة عمل.') :
      t('A family has invited you to join their team.','دعتك أسرة للانضمام إلى فريقها.');
    return panel(t('You have an invitation','لديك دعوة'),
      `<p class="meta">${t('Email preview · To ','معاينة البريد · إلى ')}${addr(row)}</p>
       <p>${intro}</p><p>${t('Continue with the address that received this email. Opening the link alone gives no access.','تابع بالعنوان الذي تلقّى هذه الرسالة. فتح الرابط وحده لا يمنح أي صلاحية.')}</p>
       <p class="soft">${t('Link expires ','تنتهي صلاحية الرابط في ')}${when(row)}</p>`,
      buttons(button('verify',t('Review invitation','مراجعة الدعوة'),true)))+
      `<div class="inv-centered stack">${more(button('wrong',t('Wrong account','حساب مختلف')),button('expired',statusNames.expired),button('replaced',t('Replaced link','رابط مستبدل')),button('withdrawn',statusNames.withdrawn))}
        ${button('manage',t('Back to sender view','العودة إلى عرض المرسِل'))}</div>`;
  }
  const issues = {
    'wrong':[t('Use the invited account','استخدم الحساب المدعوّ'),t('This account does not match the invitation. Switch accounts to review it.','لا يتطابق هذا الحساب مع الدعوة. بدّل الحساب لمراجعتها.')],
    'expired':[t('This link has expired','انتهت صلاحية الرابط'),t('Ask the sender for a fresh invitation.','اطلب من المرسِل دعوة جديدة.')],
    'replaced':[t('This link was replaced','استُبدل هذا الرابط'),t('Use the link in your most recent invitation.','استخدم الرابط الوارد في أحدث دعوة.')],
    'withdrawn':[t('Invitation withdrawn','سُحبت الدعوة'),t('This invitation is no longer available. Contact the sender if you need help.','لم تعد هذه الدعوة متاحة. تواصل مع المرسِل إذا احتجت إلى مساعدة.')],
    'accepted':[t('Invitation already used','استُخدمت الدعوة من قبل'),t('Sign in to your account to check your access.','سجّل الدخول إلى حسابك للتحقّق من صلاحياتك.')],
    'declined':[t('Invitation declined','رُفضت الدعوة'),t('No access was added.','لم تُضف أي صلاحيات.')],
    'save-failed':[t('Invitation not saved','لم تُحفظ الدعوة'),t('Nothing was sent. Your draft is still here.','لم يُرسل شيء. مسوّدتك ما زالت هنا.')],
    'permission':[t('Your access has changed','تغيّرت صلاحياتك'),t('This account can no longer send this invitation. Check with the account owner.','لم يعد هذا الحساب مخوّلًا بإرسال الدعوة. راجع صاحب الحساب.')],
    'unavailable':[t('Invitations unavailable','الدعوات غير متاحة'),t('We could not load your invitations. Try again to see their status.','تعذّر تحميل الدعوات. حاول مجددًا لعرض حالتها.')],
    'no-access':[t('Access could not be confirmed','تعذّر تأكيد الصلاحيات'),t('The invitation changed. No access was added. Check with the sender.','تغيّرت الدعوة ولم تُضف صلاحيات. راجع المرسِل.')],
    'code-error':[t('Check your sign-in code','تحقّق من رمز الدخول'),t('That code is no longer valid. Request another code to continue.','هذا الرمز لم يعد صالحًا. اطلب رمزًا جديدًا للمتابعة.')]
  };
  function problemView(key) {
    const [headline,copy]=issues[key];
    const retry = {wrong:'verify','save-failed':'review','code-error':'code',unavailable:'manage'}[key];
    const again = key==='wrong'?t('Switch accounts','تبديل الحساب'):key==='code-error'?t('Request a new code','طلب رمز جديد'):t('Try again','المحاولة مجددًا');
    return panel(headline,`<p>${copy}</p>`,buttons(
      retry?button(retry,again,true):'',
      key==='save-failed'||key==='permission'?button('new',t('Edit details','تعديل التفاصيل')):
      key==='unavailable'?'':button('manage',t('Return to sender view','العودة إلى عرض المرسِل'))),'lock');
  }
  function signIn(){
    return panel(t('Verify your email','تحقّق من بريدك الإلكتروني'),
      `<p>${t('Use the address that received the invitation.','استخدم العنوان الذي تلقّى الدعوة.')}</p>
       <div class="soft">${addr(row)}</div><p class="meta">${t('This sample uses a fictional account. No credentials are needed.','يستخدم هذا المثال حسابًا وهميًا. لا حاجة إلى بيانات دخول.')}</p>`,
      button('existing',t('Sign in with a code','الدخول برمز'),true)+
      button('register',t('Create an account','إنشاء حساب'))+
      button('wrong',t('Use another account','استخدام حساب آخر')),'shield-check');
  }
  function register(){
    return panel(t('Create your account','أنشئ حسابك'),
      `<p>${addr(row)}</p>
       <p>${t('Verify your address first. Then review the account agreements before joining.','تحقّق من عنوانك أولًا. ثم راجع اتفاقيات الحساب قبل الانضمام.')}</p>`,
      buttons(button('verify',back),button('new-code',t('Continue to verification','متابعة التحقّق'),true)),'user-plus');
  }
  function code(){
    return panel(t('Check your email','تحقّق من بريدك'),
      `<p>${addr(row)}</p><p>${t('In the app, enter the code from your email. In this sample, continue with a verified address.','في التطبيق، أدخل الرمز الذي وصلك بالبريد. في هذا المثال، تابع بعنوان موثّق.')}</p>`,
      button('verified',t('Continue as verified','المتابعة بحساب موثّق'),true)+
      buttons(button('code-error',t('Try an expired code','تجربة رمز منتهي الصلاحية')),button('verify',back)),'mail-check');
  }
  function agreements(){
    return panel(t('Finish account setup','أكمل إعداد الحساب'),
      `<p>${addr(row)}</p><p>${t('This example shows where the account holder reviews the terms and privacy notice. No agreement is recorded.','هنا يراجع صاحب الحساب الشروط وإشعار الخصوصية. لا تُسجّل أي موافقة في المثال.')}</p>
       <label><input type="checkbox" id="setup-check">${t('Preview the completed account review','معاينة اكتمال مراجعة الحساب')}</label>`,
      buttons(button('verify',back),'<button class="action" data-go="offer" disabled>'+t('Return to invitation','العودة إلى الدعوة')+'</button>'),'file-check');
  }
  function offer(){
    return panel(district?t('Review your staff role','راجع دورك الوظيفي'):t('Review shared access','راجع الصلاحيات المشتركة'),
        `<p>${addr(row)}</p>${roleInfo(row)}
         <p class="soft">${district?t('Your workplace access is limited to the role shown above.','تقتصر صلاحيات حساب العمل على الدور الموضّح أعلاه.'):
          t('This invitation applies to one learner. Other learner records remain private.','تخصّ هذه الدعوة متعلّمًا واحدًا. تظلّ سجلات المتعلّمين الآخرين خاصة.')}</p>`,
        buttons(button('decline',decline),button('agree',accept))+
        more(button('no-access',t('Invitation changed','تغيّرت الدعوة'))),'shield-check');
  }
  function onboard(){
    const now = district ? campus(row) : people[row.learner];
    const area = contact ? t('School-linked family account','حساب أسري مرتبط بالمدرسة') :
      district ? t('School and district access','الدخول إلى المدرسة والمنطقة التعليمية') :
      t('Family invitation','دعوة أسرية');
    return panel(t('Invitation accepted','قُبلت الدعوة'),
      `<p>${t('Choose this workspace to get started. You can switch workspaces later.','اختر مساحة العمل للبدء. يمكنك تغيير المساحة لاحقًا.')}</p>
      <div class="soft stack"><strong>${area}</strong><span>${now} · ${roles[row.role]}</span></div>`,
      button('home',t('Open workspace','فتح مساحة العمل'),true),'circle-check');
  }
  function workspace(){
    const description = {
      SCHOOL_ADMIN:t('Review the school roster and organise your staff.','راجع قائمة المدرسة ونظّم فريقك.'),
      DISTRICT_ADMIN:t('Choose a school to invite its administrator or staff.','اختر مدرسة لدعوة مديرها أو أحد موظّفيها.'),
      TEACHER:t('Your class appears here when learners are assigned.','يظهر صفّك هنا عند إسناد المتعلّمين إليك.'),
      THERAPIST:t('Your caseload appears after a learner is assigned.','تظهر حالاتك عند إحالة متعلّم إليك.'),
      CAREGIVER:t('Activities appear here after a learner is assigned.','تظهر الأنشطة هنا بعد إسناد متعلّم إليك.'),
      SPED_LEAD:t('Review the special education work assigned to you.','راجع مهامّ التربية الخاصة المسندة إليك.')
    };
    const personal = contact ? t('Your connection has been confirmed. Open the family workspace to continue.','تأكّد ارتباطك بالمتعلّم. افتح مساحة الأسرة للمتابعة.') :
      t('You can now use the shared areas listed below for this learner.','يمكنك الآن استخدام الأقسام المشتركة أدناه لهذا المتعلّم.');
    return hero(district?campus(row):people[row.learner])+
      `<div class="inv-pair"><section class="card stack">${title(district?'school':'house',roles[row.role])}
      <p>${district?description[row.role]:personal}</p>
      ${family ? story(row.scopes.map(s=>['check',scopeLabels[s]])) : ''}
      ${contact ? '<a class="action" href="family'+(ar?'-ar':'')+'.html">'+t('Open parent home','فتح الصفحة الرئيسية لوليّ الأمر')+'</a>':''}
      ${row.role==='DISTRICT_ADMIN'?button('fresh',t('Invite school staff','دعوة فريق المدرسة'),true):''}
      <p class="meta">${stamp}</p></section>
      <section class="card stack">${title('circle-check',t('Setup complete','اكتمل الإعداد'))}
      <p>${t('The sender can now see the accepted invitation.','يستطيع المرسِل الآن رؤية أن الدعوة قُبلت.')}</p>
      ${button('manage',t('Check sender activity','عرض سجلّ المرسِل'))}
      <a class="btn" href="invitations${ar?'-ar':''}.html">${t('Try another journey','جرّب مسارًا آخر')}</a></section></div>`;
  }
  function notify(message, input){
    const notice = root.querySelector('#problem');
    notice.textContent=message;
    input.setAttribute('aria-invalid','true');
    input.setAttribute('aria-describedby','problem');
    input.focus();
  }
  function finish(outcome) {
    if (row.status !== 'pending') return go(row.status);
    row.status=outcome;
    go(outcome==='accepted'?'onboard':'declined');
  }
  function create(failed){
    const duplicate=records.find(r=>r.status==='pending' && r.email===draft.email &&
      (district || (r.learner===draft.learner && r.role===draft.role)));
    if (duplicate) {
      row=duplicate;
      return go('duplicate');
    }
    row={...draft,revision:1,status:'pending',delivery:failed?'failed':'queued',roster:{}};
    records.unshift(row);
    draft=draftFor();
    filter='all';
    go('receipt');
  }
  const senderStages=['new','access','review','step-up','receipt','save-failed','duplicate','permission','manage','unavailable','withdraw','resend'];
  let firstView = true, signup = false;
  function go(dest) {
    const [target,index] = dest.split(':');
    if(index!==undefined) row=records[Number(index)];
    if(target==='fresh'){
      if(stage!=='manage')draft=draftFor();
      return go('new');
    }
    if(target==='manage' && (stage==='new'||stage==='access'))readForm(root.querySelector('form'));
    const returnTo = target==='manage' && ['withdraw','resend'].includes(stage) && !registryNote
      ? stage+':'+records.indexOf(row) : null;
    if(target==='send'||target==='send-failed')return create(target==='send-failed');
    if(target==='delivered'){row.delivery='sent';return go('receive');}
    if(target==='see'||target==='receive'){
      if(row.status!=='pending') return go(row.status);
      if(row.delivery==='queued')return go('receipt');
      signup=false;
      row.roster={};
      dest='receive';
    }
    if(target==='resend'||target==='withdraw')dest=target;
    if(target==='replace' && ['pending','expired'].includes(row.status)){
      row.status='pending'; row.revision++; row.roster={}; row.delivery='queued';
      filter='all';
      return go('receipt');
    }
    if(target==='remove' && row.status==='pending' && !row.reviewed){
      row.status='withdrawn'; filter='all';
      registryNote=t('The invitation was withdrawn. Its link no longer works.','سُحبت الدعوة. لم يعد الرابط صالحًا.');
      return go('manage');
    }
    if(target==='show-all'){
      if(stage!=='manage'){filter='all';return go('manage');}
      const select=root.querySelector('[name=filter]');
      select.value='all';
      select.focus();
      return filterHistory('all');
    }
    if(target==='existing'||target==='new-code'){signup=target==='new-code';return go('code');}
    if(target==='verified')return go(signup?'agreements':'offer');
    if(target==='offer' && contact)dest='roster-check';
    if(target==='agree')return finish('accepted');
    if(target==='refuse')return finish('declined');
    stage=dest;
    root.dataset.view=stage;
    const host=document.getElementById(['manage','receive','link-start'].includes(stage)?stage:'journey');
    if(root.parentElement!==host) {
      root.parentElement.hidden=true;
      host.hidden=false;
      host.append(root);
    }
    const isLink=stage.startsWith('link-');
    const isRoster=stage.startsWith('roster-');
    document.getElementById('context').textContent=isLink ?
      t('Family record · School link','سجلّ الأسرة · الربط بالمدرسة') :
      senderStages.includes(stage) ? sender : t('Invitation · Recipient','الدعوة · المستلم');
    if (isLink) {
      window.learnerLink({stage,go,t,root,button,icon,state:linkState});
    } else if (isRoster) {
      if(['roster-match','roster-returning','roster-wait','roster-approved'].includes(stage))row.reviewed=true;
      window.rosterReview({stage,go,t,root,button,icon,state:row.roster,learner:people[row.learner],school:schools.cedar,finish});
      if(stage!==dest)return;
    } else {
      const views={
        new:compose,access,review,receipt,manage:historyView,receive:emailView,
        withdraw:()=>rotate(false),resend:()=>rotate(true),verify:signIn,register,code,agreements,offer,onboard,home:workspace,
        duplicate:()=>panel(t('An invitation is pending','توجد دعوة معلّقة'),
          '<p>'+t('Review the existing invitation before sending another.','راجع الدعوة الحالية قبل إرسال دعوة أخرى.')+'</p>',
          buttons(button('new',back),button('show-all',manage,true)),'info'),
        'step-up':()=>panel(t('Confirm your identity','أكّد هويتك'),
          '<p>'+t('An administrator must verify this action again. This example simulates a successful security check.','يجب على المسؤول تأكيد هويته مجددًا. يحاكي هذا المثال نجاح التحقّق الأمني.')+'</p>'+roleInfo(draft),
          buttons(button('review',back),button('send',t('Verify and send','تحقّق وأرسل'),true)),'shield-check'),
        decline:()=>panel(t('Decline this invitation?','هل ترفض الدعوة؟'),
          '<p>'+t('You will not join this workspace.','لن تنضم إلى مساحة العمل هذه.')+'</p>',
          buttons(button('offer',back),button('refuse',t('Confirm decline','تأكيد الرفض'))),'mail')
      };
      root.innerHTML = issues[stage]?problemView(stage):views[stage]();
    }
    registryNote='';
    const heading=root.querySelector('h1');
    heading.tabIndex=-1;
    document.title=heading.textContent+' · '+t('Invitations','الدعوات');
    const lang=document.querySelector('.switch-language');
    lang.hash=['manage','receive','link-start'].includes(stage)?stage:'';
    const origin=returnTo && root.querySelector(`[data-go="${returnTo}"]`);
    if(origin)origin.focus();
    else if(!firstView) {window.scrollTo(0,0);heading.focus({preventScroll:true});}
    firstView=false;
  }
  function readForm(form) {
    const data=new FormData(form);
    for(const k of ['name','email','learner','school','duration']) if(data.has(k))draft[k]=data.get(k);
    if(data.has('role') && draft.role!==data.get('role')) {
      draft.role=data.get('role');
      draft.scopes=defaults(draft.role);
    }
    if(form.id==='permissions')draft.scopes=data.getAll('scope');
  }
  root.addEventListener('change', event=>{
    const field=event.target;
    if(field.name==='filter'){
      filterHistory(field.value);
    } else if(field.id==='setup-check'){
      root.querySelector('[data-go=offer]').disabled=!field.checked;
    } else if(field.form?.id==='create'){
      readForm(field.form);
      if(field.name==='role' && district){
        root.innerHTML=compose();
        root.querySelector('[name=role]').focus();
      }else root.querySelector('#role-copy').textContent=roleNote(draft);
    }
  });
  root.addEventListener('submit', event=>{
    event.preventDefault();
    const form=event.target;
    if(!['create','permissions'].includes(form.id))return;
    readForm(form);
    form.querySelectorAll('[aria-invalid]').forEach(input=>input.removeAttribute('aria-invalid'));
    if(form.id==='create'){
      draft.name=draft.name.trim();
      draft.email=draft.email.trim().toLowerCase();
      if(!contact&&!draft.name)return notify(t('Enter a sample name.','أدخل اسمًا تجريبيًا.'),form.elements.namedItem('name'));
      if(!/^[a-z0-9][a-z0-9._+-]*@example\.test$/.test(draft.email))
        return notify(t('Use an example address such as sam@example.test.','استخدم عنوانًا تجريبيًا مثل sam@example.test.'),form.elements.email);
      if(family && draft.email==='rae@example.test')return notify(t('Choose someone other than yourself.','اختر شخصًا غيرك.'),form.elements.email);
      go(family?'access':'review');
    } else {
      if(!draft.scopes.length)return notify(t('Choose at least one permission.','اختر صلاحية واحدة على الأقل.'),form.querySelector('input'));
      go('review');
    }
  });
  root.addEventListener('click',event=>{
    const btn=event.target.closest('button[data-go]');
    if(!btn||btn.disabled)return;
    if(stage==='access'&&btn.dataset.go==='new')readForm(root.querySelector('form'));
    if(stage==='new' && btn.dataset.go==='receive') {
      row=records.find(r=>r.status==='pending'&&r.delivery==='sent') ||
        { ...draftFor(),status:'pending',delivery:'sent',revision:1,roster:{} };
    }
    go(btn.dataset.go);
  });
  // A copied URL may open a sample, never confirm a decision.
  const open = () => {
    const hash=location.hash.slice(1);
    if (hash==='receive') row=records.find(r=>r.status==='pending' && r.delivery==='sent') || row;
    go(['manage','receive',...(contact?['link-start']:[])].includes(hash) ? hash : 'new');
  };
  addEventListener('hashchange',open);
  open();
})();
