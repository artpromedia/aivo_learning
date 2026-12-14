// Local walkthrough of family_to_school_link. A guardian contact request
// contributes no identity, selection or approval to this separate request.
window.learnerLink = function ({ stage, go, t, root, button, icon, state }) {
  const request = state.recordLink ??= { page: 'link-start', version: 0 };
  const school = t('Cedar School', 'مدرسة الأرز');
  const district = t('Cedar District', 'منطقة الأرز التعليمية');
  const owner = t('Rae R. · Verified family owner', 'راي ر. · مالك حساب الأسرة الموثّق');
  const admin = t('Cedar District · Administrator preview', 'منطقة الأرز التعليمية · معاينة حساب المسؤول');
  const scopes = [
    ['profile_basics', t('Basic profile', 'الملف الشخصي الأساسي')],
    ['progress_summary', t('Progress summary', 'ملخص التقدم')],
    ['mastery_estimates', t('Mastery estimates', 'تقديرات الإتقان')],
    ['accommodations_active', t('Active accommodations', 'التسهيلات السارية')],
    ['assessment_history', t('Assessment history', 'سجل التقييمات')],
    ['iep_documents', t('Learning support documents', 'مستندات دعم التعلّم')],
  ];
  const number = new Intl.NumberFormat(t('en', 'ar')).format;
  const version = t('Preview', 'المعاينة') + ' ' + number(request.version);
  const current = request.page;
  const exit = button('new', t('Return to school invitations', 'العودة إلى دعوات المدرسة'));
  const back = button(current, t('Back to the request', 'العودة إلى الطلب'));
  const withdraw = button('link-withdraw', t('Withdraw request', 'سحب الطلب'));
  const approved = request.parent === request.version && request.school === request.version;
  const pending = ['link-preview', 'link-wait', 'link-receipt', 'link-stale'].includes(current);
  const team = t('No teacher or therapist gets individual access through this request.',
    'لا يحصل أي معلّم أو معالج على صلاحية فردية من خلال هذا الطلب.');
  const privateInfo = t('The family keeps the original record. Billing stays the same.',
    'يبقى السجل الأصلي لدى الأسرة ولا تتغير ترتيبات الدفع.');

  function action(id, text, primary = false) {
    return `<button type="button" data-link="${id}" class="${primary ? 'action' : 'btn'}">${text}</button>`;
  }
  function bind(id, fn) {
    const control = root.querySelector(`[data-link="${id}"]`);
    control.addEventListener('click', () => {
      if (control.isConnected && request.page === current && !control.disabled) fn();
    });
    return control;
  }
  function advance(page) {
    if (['link-declined', 'link-withdrawn', 'link-done'].includes(page)) delete request.withdrawalDraft;
    request.page = page;
    go(page);
  }
  function draw(role, title, description, body, actions, aside = '', extra = '') {
    const heading = `<span class="badge">${icon('shield-check')}${role}</span>
      <h1 id="link-title" tabindex="-1">${title}</h1>`;
    // Keep all categories ahead of the decision controls, including on phones.
    if (aside && stage !== 'link-start' && stage !== 'link-done') {
      root.innerHTML = `${heading}
        <div class="grid">
          ${aside}
          <section class="card stack" aria-labelledby="link-title">
            <p>${description}</p>${body}
            <div class="buttons">${actions}</div>
          </section>
        </div>${extra}`;
      return;
    }
    root.innerHTML = `
      <div class="${aside ? 'split' : 'narrow stack'}">
        <section class="card stack" aria-labelledby="link-title">
          ${heading}
          <p class="muted">${description}</p>
          ${body}
          <div class="buttons">${actions}</div>
        </section>
        ${aside}
      </div>${extra}`;
  }
  function list(items) {
    return '<ul>' + items.map(item => `<li>${item}</li>`).join('') + '</ul>';
  }
  function summary() {
    const selected = scopes.filter(([id]) => request.scope.includes(id)).map(([, name]) => name);
    const hidden = scopes.filter(([id]) => !request.scope.includes(id)).map(([, name]) => name);
    hidden.push(t('Conversations', 'المحادثات'));
    return `<section class="card stack">
      <div><span class="meta">${version} · ${district}</span><h2>${school}</h2></div>
      <div><h3>${t('Included in this link', 'ما يشمله الربط')}</h3>${list(selected)}</div>
      <div class="soft"><h3>${t('Stays private', 'ما يبقى خاصًا')}</h3>${list(hidden)}</div>
      <p class="muted">${team}</p>
    </section>`;
  }
  function outcomes() {
    return `<details><summary>${t('Explore sample outcomes', 'استعراض النتائج التجريبية')}</summary>
      <div class="buttons">
        ${button('link-denied', t('View as a co-parent', 'عرض بصفة وليّ أمر مشارك'))}
        ${action('expire', t('Preview changed', 'تغيّرت المعاينة'))}
      </div></details>`;
  }
  function expire() {
    bind('expire', () => {
      delete request.parent;
      delete request.school;
      advance('link-stale');
    });
  }
  function close(title, text) {
    draw(t('Request closed', 'أُغلق الطلب'), title, text,
      `<p class="notice">${t('No school link was created. Existing access has not changed.',
        'لم يُنشأ رابط مع المدرسة. بقيت صلاحيات الوصول الحالية كما هي.')}</p>`,
      action('reset', t('Start another request', 'بدء طلب آخر'), true) + exit);
    bind('reset', () => {
      delete state.recordLink;
      go('link-start');
    });
  }

  // Page fragments only select views. Only the local confirmation handlers
  // below can record decisions, advance the request or mark a link active.
  if (stage === 'link-denied') {
    return draw(t('Co-parent view', 'عرض وليّ الأمر المشارك'),
      t('Only the family owner can decide', 'القرار لمالك حساب الأسرة فقط'),
      t('A co-parent invitation does not give permission to connect a school. Ask the verified family owner to review the request in their own account.',
        'لا تتيح دعوة وليّ الأمر المشارك ربط السجل بمدرسة. اطلب من مالك حساب الأسرة الموثّق مراجعة الطلب من حسابه.'),
      '', button(current, t('Leave co-parent preview', 'مغادرة معاينة وليّ الأمر المشارك')) + exit);
  }
  if (stage === 'link-withdraw' && pending) {
    draw(owner, t('Withdraw this request?', 'هل تريد سحب هذا الطلب؟'),
      t('This closes the request before any records are linked. You can start a new request later.',
        'يُغلق الطلب قبل ربط أي سجلات. يمكنك بدء طلب جديد لاحقًا.'),
      `<label>${t('Reason for withdrawal', 'سبب السحب')}
        <textarea id="link-reason" maxlength="1000" required rows="3" aria-describedby="link-note"></textarea>
      </label><small id="link-note">${t('Use a sample reason. Leave out names and contact details.',
        'اكتب سببًا تجريبيًا من دون أسماء أو معلومات اتصال.')}</small>`,
      back + action('withdraw', t('Confirm withdrawal', 'تأكيد السحب')));
    const reason = root.querySelector('#link-reason');
    const commit = bind('withdraw', () => {
      if (reason.value.trim()) advance('link-withdrawn');
    });
    reason.value = request.withdrawalDraft ?? '';
    commit.disabled = !reason.value.trim();
    reason.addEventListener('input', () => {
      request.withdrawalDraft = reason.value;
      commit.disabled = !reason.value.trim();
    });
    return;
  }
  const handoffs = { 'link-parent': 'link-preview', 'link-school': 'link-wait', 'link-final': 'link-receipt' };
  if (stage !== current && handoffs[stage] !== current) {
    return draw(t('School link', 'الربط بالمدرسة'),
      t('Open the current step', 'افتح الخطوة الحالية'),
      t('This page is not available at this step. Opening a link cannot approve a request.',
        'هذه الصفحة غير متاحة في الخطوة الحالية. فتح الرابط لا يمنح الموافقة على الطلب.'),
      '', button(current, t('Continue', 'متابعة'), true) + exit);
  }

  switch (stage) {
    case 'link-start': {
      draw(owner, t('Link Sam R.’s record to a school', 'ربط سجل سام ر. بمدرسة'),
        t('Start a separate request from your family account. A school invitation cannot authorize sharing.',
          'ابدأ طلبًا مستقلًا من حساب الأسرة. دعوة المدرسة لا تمنح إذنًا بالمشاركة.'),
        `<fieldset>
          <legend>${t('Choose a destination', 'اختر الوجهة')}</legend>
          <label><input id="link-destination" type="radio" name="link-destination" required>
            <span>${school}<br><small>${district}</small></span></label>
        </fieldset>
        <fieldset>
          <legend>${t('Information to share', 'المعلومات المراد مشاركتها')}</legend>
          <p class="meta">${t('Choose at least one item. Conversations always stay private.',
            'اختر عنصرًا واحدًا على الأقل. تبقى المحادثات خاصة دائمًا.')}</p>
          <div class="inv-checks">
            ${scopes.map(([key, label], i) => `<label><input type="checkbox" name="link-scope" value="${key}"${i < 4 ? ' checked' : ''}>${label}</label>`).join('')}
          </div>
        </fieldset>`,
        action('preview', t('Create preview', 'إنشاء معاينة'), true) + exit,
        `<aside class="card stack">
          <h2>${t('Who decides?', 'من يقرّر؟')}</h2>
          <ol>
            <li>${t('You choose what the school may see.', 'تختار ما يمكن للمدرسة الاطلاع عليه.')}</li>
            <li>${t('You and a Cedar District administrator each review the same preview.', 'تراجع أنت ومسؤول منطقة الأرز التعليمية المعاينة نفسها، كلّ على حدة.')}</li>
            <li>${t('You confirm the link after both approvals.', 'تؤكّد الربط بعد الموافقتين.')}</li>
          </ol>
          <p class="notice">${t('Creating a preview puts the request in the district inbox. Sam’s learning records stay private until you confirm.',
            'يظهر الطلب في صندوق وارد المنطقة عند إنشاء المعاينة. تبقى سجلات تعلّم سام خاصة حتى تؤكّد الربط.')}</p>
          ${button('link-denied', t('View as a co-parent', 'عرض بصفة وليّ أمر مشارك'))}
        </aside>`);
      const destination = root.querySelector('#link-destination');
      const boxes = [...root.querySelectorAll('input[name="link-scope"]')];
      if (request.draft) {
        destination.checked = request.draft.destination;
        boxes.forEach(input => { input.checked = request.draft.scope.includes(input.value); });
      }
      const selected = () => boxes.filter(input => input.checked).map(input => input.value);
      const preview = bind('preview', () => {
        if (!destination.checked || !selected().length) return;
        request.scope = selected();
        request.version = 1;
        advance('link-preview');
      });
      const update = () => {
        request.draft = { destination: destination.checked, scope: selected() };
        preview.disabled = !destination.checked || !request.draft.scope.length;
      };
      [destination, ...boxes].forEach(control => control.addEventListener('change', update));
      update();
      return;
    }
    case 'link-preview':
      draw(owner, t('Review the proposed link', 'مراجعة الربط المقترح'),
        t('Cedar District can review your request. Sam’s learning records are still private.',
          'يمكن لمنطقة الأرز التعليمية مراجعة طلبك. لا تزال سجلات تعلّم سام خاصة.'),
        `<p class="notice">${privateInfo}</p>`,
        button('link-parent', t('Review my decision', 'مراجعة قراري'), true) + withdraw, summary(), outcomes());
      return expire();

    case 'link-parent': {
      draw(owner, t('Do you approve this preview?', 'هل توافق على هذه المعاينة؟'),
        t('Your approval applies only to the listed information for Sam R. The district must decide separately.',
          'تقتصر موافقتك على المعلومات المدرجة لسام ر. وتتخذ المنطقة التعليمية قرارها بصورة مستقلة.'),
        `<label class="soft"><input type="checkbox" id="link-review">
          <span>${t('I reviewed what Cedar School could see.', 'راجعت ما يمكن لمدرسة الأرز الاطلاع عليه.')}</span></label>`,
        action('approve', t('Approve this preview', 'الموافقة على هذه المعاينة')) +
        action('decline', t('Decline this request', 'رفض هذا الطلب')) + back, summary());
      const check = root.querySelector('#link-review');
      const approve = bind('approve', () => {
        if (!check.checked) return;
        request.parent = request.version;
        advance('link-wait');
      });
      approve.disabled = true;
      check.addEventListener('change', () => { approve.disabled = !check.checked; });
      bind('decline', () => advance('link-declined'));
      return;
    }
    case 'link-wait':
      draw(owner, t('Waiting for Cedar District', 'بانتظار منطقة الأرز التعليمية'),
        t('You approved this preview. A district administrator must review the request from a separate account.',
          'وافقت على هذه المعاينة. على مسؤول المنطقة مراجعة الطلب من حساب مستقل.'),
        `<p class="notice">${t('No records are linked yet.', 'لم تُربط أي سجلات بعد.')}</p>`,
        button('link-school', t('Preview administrator inbox', 'معاينة صندوق وارد المسؤول'), true) + withdraw, summary(), outcomes());
      return expire();

    case 'link-school':
      draw(admin, t('Review a family link request', 'مراجعة طلب ربط من أسرة'),
        t('The verified family owner approved this preview. Review the requested categories for Cedar School.',
          'وافق مالك حساب الأسرة الموثّق على المعاينة. راجع الفئات المطلوبة لمدرسة الأرز.'),
        `<p class="notice">${t('The family owner must complete the link. Your decision does not enroll a learner or grant staff access.',
          'يُتمّ مالك حساب الأسرة الربط. لا يُسجّل قرارك متعلّمًا ولا يمنح الموظفين صلاحية الوصول.')}</p>`,
        action('approve', t('Approve request', 'الموافقة على الطلب')) +
        action('decline', t('Decline request', 'رفض الطلب')) +
        button('link-wait', t('Return to family view', 'العودة إلى عرض الأسرة')), summary());
      bind('approve', () => {
        if (request.parent !== request.version) return;
        request.school = request.version;
        advance('link-receipt');
      });
      bind('decline', () => advance('link-declined'));
      return;

    case 'link-receipt':
      return draw(admin, t('District approval recorded', 'سُجّلت موافقة المنطقة'),
        t('Both decisions refer to the same preview. The request is waiting for the family owner to confirm.',
          'يتعلق القراران بالمعاينة نفسها. ينتظر الطلب تأكيد مالك حساب الأسرة.'),
        `<p class="notice">${version} · ${t('No records linked', 'لم تُربط سجلات')}</p>`,
        button('link-final', t('Return to family view', 'العودة إلى عرض الأسرة'), true));

    case 'link-final':
      draw(owner, t('Confirm the link to Cedar School', 'تأكيد الربط بمدرسة الأرز'),
        t('You and Cedar District approved this preview. Confirm to link only the categories listed for Sam R.',
          'وافقت أنت ومنطقة الأرز التعليمية على المعاينة. أكّد لربط الفئات المدرجة لسام ر. فقط.'),
        `<p class="notice">${privateInfo}</p>`,
        action('confirm', t('Confirm school link', 'تأكيد الربط بالمدرسة'), true) + withdraw, summary(), outcomes());
      bind('confirm', () => { if (approved) advance('link-done'); });
      return expire();

    case 'link-stale':
      draw(owner, t('This preview has changed', 'تغيّرت هذه المعاينة'),
        t('Previous approvals no longer count. Reload the preview so you and Cedar District can review it again.',
          'لم تعد الموافقات السابقة سارية. أعد تحميل المعاينة لتراجعها أنت ومنطقة الأرز من جديد.'),
        `<p class="notice">${t('No school link was created. Sam’s records are still private.', 'لم يُنشأ رابط مع المدرسة. لا تزال سجلات سام خاصة.')}</p>`,
        action('refresh', t('Reload latest preview', 'تحميل أحدث معاينة'), true) + withdraw);
      bind('refresh', () => { request.version += 1; advance('link-preview'); });
      return;

    case 'link-withdrawn':
      return close(t('Request withdrawn', 'سُحب الطلب'), t('The district can no longer approve this request.', 'لم يعد بإمكان المنطقة الموافقة على هذا الطلب.'));
    case 'link-declined':
      return close(t('Request declined', 'رُفض الطلب'),
        request.parent === request.version ? t('Cedar District declined this preview.', 'رفضت منطقة الأرز هذه المعاينة.') :
          t('The family owner declined this preview.', 'رفض مالك حساب الأسرة هذه المعاينة.'));
    case 'link-done':
      return draw(owner, t('School link confirmed', 'تأكد الربط بالمدرسة'),
        t('Sam R.’s family record is linked to Cedar School for the approved categories.', 'رُبط سجل أسرة سام ر. بمدرسة الأرز ضمن الفئات المعتمدة.'),
        `<div class="soft"><h2>${t('Link receipt', 'إيصال الربط')}</h2>
          <p>${version} · ${t('Family and district approved', 'وافقت الأسرة والمنطقة')}</p>
          <p>${privateInfo}</p></div>`, exit, summary());
  }
};
