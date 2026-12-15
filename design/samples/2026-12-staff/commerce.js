/* D18 design review. All transitions are local to a fictional example.
   No storage, credentials, real export, invitation or payment is involved. */
(() => {
  const safe = text => String(text).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);

  window.commerce = (page, { t, go, icon }) => {
    const locale = t('en-US', 'ar');
    const num = n => Number(n).toLocaleString(locale);
    const pct = n => (n / 100).toLocaleString(locale, { style: 'percent', maximumFractionDigits: 1 });
    const date = d => new Intl.DateTimeFormat(locale, {
      month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
    }).format(new Date(d + 'T00:00:00Z'));
    const params = new URLSearchParams(location.search);
    const readNumber = (key, fallback, max) => {
      const value = Number(params.get(key));
      return Number.isInteger(value) && value > 0 && value <= max ? value : fallback;
    };
    const url = (view, keys) => {
      const link = new URL(go(view), location.href);
      for (const [key, val] of Object.entries(keys)) link.searchParams.set(key, val);
      return safe(link.href);
    };
    const school = t('Cedar Grove School', 'مدرسة سيدار غروف');
    const district = t('Brightwater District', 'منطقة برايت ووتر التعليمية');
    const camp = t('Winter reading club', 'نادي القراءة الشتوي');
    const plans = [t('Aivo Pro monthly', 'أيفو برو الشهرية'), t('Aivo Premium monthly', 'أيفو بريميوم الشهرية')];
    const discount = page === 'approval' ? readNumber('percent', 20, 100) : 20;
    const timeFormat = new Intl.DateTimeFormat(locale, {
      month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'shortOffset'
    });
    const time = iso => `<time datetime="${iso}" title="${iso}">${timeFormat.format(new Date(iso))}</time>`;
    const code = `<bdi dir="ltr">WELCOME${discount}</bdi>`;
    const web = t('Web checkout', 'الدفع عبر الويب');
    const household = t('Household checkout', 'الدفع العائلي');
    const first = t('First payment only', 'الدفعة الأولى فقط');
    const source = t('Campaign report', 'تقرير الحملة') + ' · ' + time('2026-12-14T09:00:00Z');
    const head = (name, title, note = '') =>
      `<div class="cm-head"><span class="cm-badge" aria-hidden="true">${icon(name)}</span>
         <div><h2>${title}</h2>${note ? `<p class="sub">${note}</p>` : ''}</div></div>`;
    const facts = (pairs, style = 'cm-facts') =>
      `<dl class="${style}">${pairs.map(([key, val]) =>
        `<div><dt>${key}</dt><dd>${val}</dd></div>`).join('')}</dl>`;
    const arrow = icon('arrow');
    const pill = (label, kind = '', mark = 'clock') =>
      `<span class="pill ${kind}">${icon(mark)} ${label}</span>`;
    const status = '<div data-cm-status role="status" tabindex="-1"></div>';
    const options = (label, key, choices) =>
      `<label>${label}<select name="${key}" required>${choices.map((value, i) =>
        `<option value="${i}">${safe(value)}</option>`).join('')}</select></label>`;
    const field = (label, name, value, attrs = '') =>
      `<label>${label}<input name="${name}" required value="${safe(value)}" ${attrs}></label>`;
    const note = (label, name, value = '', help = '') =>
      `<label class="cm-wide">${label}<textarea rows="2" name="${name}" required maxlength="240">${safe(value)}</textarea>
       ${help ? `<small>${help}</small>` : ''}</label>`;
    const button = (label, action, primary = false) =>
      `<button type="button" class="btn${primary ? ' primary' : ''}" data-cm-action="${action}">${label}</button>`;
    const submit = label => `<button class="btn primary" type="submit">${label}</button>`;
    const rail = (steps, now) => `<ol class="cm-rail">${steps.map(([label, hint], i) =>
      `<li ${now === i ? 'aria-current="step"' : now > i ? 'class="cm-done"' : ''}>
         <span aria-hidden="true">${now > i ? icon('check') : num(i + 1)}</span>
         <div><strong>${label}</strong><p class="sub">${hint}</p></div>
       </li>`).join('')}</ol>`;
    const right = label => `<span>${label}</span> ${arrow}`;
    const preview = t('Example only. Nothing leaves this page.', 'مثال فقط. لا تُرسَل أي بيانات من هذه الصفحة.');
    const identity = t('Preview identity check', 'معاينة التحقق من الهوية');
    const approveReason = t('Reason for the decision', 'سبب القرار');
    const financeData = [
      [t('Offer', 'العرض'), `${pct(discount)} · ${first}`],
      [t('Redemption limit', 'الحد الأقصى للاستخدام'), num(readNumber('limit', 250, Number.MAX_SAFE_INTEGER))],
      [t('Checkout', 'الدفع'), readNumber('channel', 1, 2) === 2 ? household : web],
      [t('Valid through', 'صالح حتى'), date(params.get('period') === '1' ? '2027-01-15' : '2027-01-31')]
    ];

    function funnel(short) {
      const [visits, signups, paid, used] = short ? [1250, 375, 75, 48] : [4800, 1440, 360, 216];
      return `<div class="cm-summary cm-flow cm-close">
        <div class="between"><span>${t('Visitor to subscriber', 'من الزيارة إلى الاشتراك')}</span>${pill(t('Paid plans', 'خطط مدفوعة'), 'good', 'chart')}</div>
        <strong class="cm-total">${pct(100 * paid / visits)}</strong>
        <p class="sub">${t('Share of visitors who started a paid plan.', 'نسبة الزوّار الذين اشتركوا في خطة مدفوعة.')}</p>
      </div>
      <div class="cm-plot">${[
        [t('Site visitors', 'زوّار الموقع'), visits],
        [t('New accounts', 'حسابات جديدة'), signups],
        [t('Paid subscriptions', 'اشتراكات مدفوعة'), paid]
      ].map(([name, value]) => `<div>
        <div class="between"><span>${name}</span><strong>${num(value)}</strong></div>
        <div class="cm-meter" aria-hidden="true"><i style="width:${100 * value / visits}%"></i></div></div>`).join('')}</div>
      <div class="cm-line cm-flow cm-close"><div class="between">
        <strong>${t('Redemptions', 'مرات استخدام الرمز')}</strong><strong>${num(used)}</strong>
      </div><p class="sub">${t('Subscriptions that used the previous offer.', 'الاشتراكات التي استفادت من العرض السابق.')}</p></div>
      <p class="sub">${source}</p>`;
    }

    function marketing() {
      return `<div class="between card"><div class="cm-flow cm-close">
          <div class="flex"><h2>${camp}</h2>${pill(t('Running', 'قيد التنفيذ'), 'good', 'check')}</div>
          <p class="muted">${t('Family memberships · December 2026', 'عضويات العائلات · ديسمبر ٢٠٢٦')}</p>
        </div><a class="btn" href="${go('export')}">${t('Export audience', 'تصدير الجمهور')} ${arrow}</a></div>
        <div class="duo major">
          <form class="card cm-flow" data-cm-form="campaign">
            ${head('edit', t('Next price campaign', 'حملة الأسعار التالية'), t('Prepare a code for January. Finance reviews it before anyone can use it.', 'جهّز رمزًا لشهر يناير. يراجعه فريق المالية قبل أن يتمكن أي شخص من استخدامه.'))}
            <fieldset class="cm-flow">
              <div class="cm-fields">
                ${options(t('Plan', 'الخطة'), 'plan', plans)}
                ${options(t('Checkout', 'الدفع'), 'channel', [web, household])}
              </div>
              <div class="cm-offer cm-fields">
                <label>${t('Discount (%)', 'الخصم (٪)')}<input name="percent" type="number" min="1" max="100" step="1" required value="20"><small>${first}</small></label>
                <div class="cm-flow cm-close"><strong>${t('Requested code', 'الرمز المطلوب')}</strong><output class="cm-cost" data-cm-code>${code}</output></div>
              </div>
              <div class="cm-fields">
                ${field(t('Redemption limit', 'الحد الأقصى للاستخدام'), 'limit', 250, 'type="number" min="1" max="9007199254740991"')}
                ${options(t('Offer dates', 'فترة العرض'), 'period', [t('Jan 1–31, 2027', '١–٣١ يناير ٢٠٢٧'), t('Jan 1–15, 2027', '١–١٥ يناير ٢٠٢٧')])}
                ${note(t('Why offer this discount?', 'ما سبب تقديم هذا الخصم؟'), 'reason', t('Invite new families to the January reading programme.', 'دعوة عائلات جديدة للمشاركة في برنامج القراءة لشهر يناير.'))}
              </div>
              <div class="cm-actions cm-line">
                ${button(t('Save draft', 'حفظ المسودة'), 'save')}
                ${submit(right(t('Request code', 'طلب الرمز')))}
              </div>
            </fieldset>${status}
          </form>
          <section class="card cm-flow">
            ${head('chart', t('Campaign funnel', 'مسار التحوّل في الحملة'), t('December offer', 'عرض ديسمبر'))}
            <div class="tabs">
              <button type="button" data-cm-action="month" aria-pressed="true">${t('Month to date', 'منذ أول الشهر')}</button>
              <button type="button" data-cm-action="week" aria-pressed="false">${t('Last 7 days', 'آخر ٧ أيام')}</button>
            </div>
            <div class="cm-flow" data-cm-plot aria-live="polite">${funnel(false)}</div>
          </section>
        </div>`;
    }

    // Separate examples avoid guessing a batch's value from its redemption limit.
    const examples = {
      provision: t('Provisioning code batch', 'دفعة رموز تفعيل'),
      batch500: t('Code batch · USD 500', 'دفعة رموز · ٥٠٠ دولار أمريكي'),
      batch501: t('Code batch · USD 501', 'دفعة رموز · ٥٠١ دولار أمريكي'),
      refund500: t('Refund · USD 500', 'استرداد · ٥٠٠ دولار أمريكي'),
      refund501: t('Refund · USD 501', 'استرداد · ٥٠١ دولار أمريكي')
    };
    const example = Object.hasOwn(examples, params.get('example')) ? params.get('example') : 'code';
    const refund = example.startsWith('refund');
    const batch = example === 'provision';
    const second = example === 'code' ? discount === 100 : batch || example.endsWith('501');
    const maker = refund ? t('Support · Case owner', 'الدعم · مسؤول الحالة') :
      batch ? t('Sales · Pilot owner', 'المبيعات · مسؤول التجربة') :
        t('Marketing · Campaign planner', 'التسويق · مخطط الحملة');
    const reviewers = [t('Finance · Analyst A', 'المالية · المحلل أ'), t('Finance · Manager B', 'المالية · المدير ب')];
    const actionName = refund ? t('Issue refund', 'ردّ المبلغ') :
      example === 'code' ? t('Issue code', 'إصدار الرمز') : t('Issue codes', 'إصدار الرموز');
    const impact = example === 'code' ? code : examples[example];
    const request = t('Requested by', 'مقدّم الطلب');
    const recorded = t('Recorded', 'وقت التسجيل');
    const firstReview = t('First approval', 'الموافقة الأولى');
    const secondReview = t('Second approval', 'الموافقة الثانية');
    const outcome = t('Decision', 'القرار');
    const reasonHint = t('Explain your decision in at least 10 characters.', 'اشرح قرارك في ١٠ أحرف على الأقل.');
    let prior = null;

    function decisionForm() {
      return `<form class="cm-line cm-flow" data-cm-form="decision">
        <div><h2>${t('Record your decision', 'تسجيل قرارك')}</h2>
          <p class="sub">${reviewers[prior ? 1 : 0]}</p></div>
        <label class="cm-wide">${approveReason}
          <textarea name="reason" rows="3" required aria-required="true" minlength="10" maxlength="240" aria-describedby="cm-reason"></textarea>
          <small id="cm-reason">${reasonHint}</small>
        </label>
        <div class="cm-actions">
          <button type="submit" name="decision" value="decline" class="btn">${t('Decline', 'رفض')}</button>
          <button type="submit" name="decision" value="approve" class="btn primary">${icon('lock')}
            ${second && !prior ? t('Give first approval', 'تقديم الموافقة الأولى') : actionName}</button>
        </div>
      </form>`;
    }

    function approval() {
      const checks = [
        [t('Request received', 'استلام الطلب'), maker + ' · ' + time('2026-12-14T09:00:00Z')],
        [second ? firstReview : t('Finance review', 'مراجعة المالية'), reviewers[0]]
      ];
      if (second) checks.push([secondReview, reviewers[1]]);
      const scope = refund ? t('Billing adjustment', 'تسوية الفاتورة') : batch ? school : camp;
      const details = example === 'code' ? financeData : refund ?
        [[t('Scope', 'النطاق'), t('District invoice · December', 'فاتورة المنطقة التعليمية · ديسمبر')]] :
        [[t('Code count', 'عدد الرموز'), num(batch ? 120 : 25)], [t('Scope', 'النطاق'), batch ? district : first]];
      return `<div class="duo major">
        <section class="card cm-flow">
          <div class="between">${head('shield', scope, batch ? district : refund ? school : plans[params.get('plan') === '1' ? 1 : 0])}
            ${pill(second ? t('Review 1 of 2', 'المراجعة ١ من ٢') : t('Finance review', 'مراجعة المالية'), 'warn')}</div>
          <div class="cm-summary cm-flow cm-close"><p class="sub">${actionName}</p>
            <b class="cm-total">${impact}</b>
            <p>${second ? t('Two different Finance reviewers must approve this request.', 'يتطلب هذا الطلب موافقة مراجعَين مختلفَين من المالية.') :
              t('One independent Finance reviewer can approve and issue this request.', 'يمكن لمراجع مالي مستقل الموافقة على هذا الطلب وتنفيذه.')}</p></div>
          ${facts([[request, maker], ...details])}
          ${decisionForm()}
          <div data-cm-next></div>
        </section>
        <aside class="card cm-flow">
          <h2>${t('Approval history', 'سجل الموافقات')}</h2>
          ${rail(checks, 1)}
          <p class="cm-line">${t('A drafter cannot approve or issue their own request.', 'لا يمكن لمن أعدّ الطلب الموافقة عليه أو تنفيذه.')}</p>
          <p class="sub">${t('Two approvals are required for every 100% code, every provisioning code batch, and refunds or code batches above USD 500.', 'تلزم موافقتان لكل رمز خصم بنسبة ١٠٠٪، ولكل دفعة رموز تفعيل، ولأي استرداد أو دفعة رموز تتجاوز ٥٠٠ دولار أمريكي.')}</p>
          <details class="cm-line">
            <summary>${t('Compare review examples', 'مقارنة أمثلة المراجعة')} ${icon('down')}</summary>
            <div class="cm-flow cm-close">
              <a class="btn" href="${go('approval')}">${t('20% discount', 'خصم ٢٠٪')}</a>
              <a class="btn" href="${go('approval', { percent: 100 })}">${t('100% discount', 'خصم ١٠٠٪')}</a>
              ${Object.entries(examples).map(([key, name]) =>
                `<a class="btn" href="${go('approval', { example: key })}">${name}</a>`).join('')}
            </div>
          </details>
        </aside>
      </div>`;
    }

    function pilot() {
      return `<div class="duo major">
        <form data-cm-form="pilot" class="card cm-flow">
          ${head('building', school, district)}
          <div class="cm-fields cm-line">
            ${field(t('Seats', 'عدد المقاعد'), 'seats', 120, 'type="number" min="1" max="120"')}
            ${options(t('School contact', 'جهة الاتصال بالمدرسة'), 'contact', [t('School administrator', 'مسؤول المدرسة'), t('Reading coordinator', 'منسق القراءة')])}
            ${field(t('Start date', 'تاريخ البدء'), 'start', '2027-01-11', 'type="date" min="2027-01-01" max="2027-03-30"')}
            ${field(t('Check-in date', 'تاريخ المتابعة'), 'check', '2027-01-25', 'type="date" min="2027-01-02" max="2027-03-31"')}
            ${note(t('Pilot goal', 'هدف التجربة'), 'goal', t('Each classroom completes two guided reading sessions a week.', 'ينفّذ كل صف جلستين للقراءة الموجهة أسبوعيًا.'))}
          </div>
          <div class="cm-actions cm-line">${button(t('Save draft', 'حفظ المسودة'), 'save')}
            ${submit(right(t('Review setup', 'مراجعة الإعداد')))}
          </div>${status}
        </form>
        <aside class="cm-flow">
          <section class="card cm-flow">
            ${head('calendar', t('Spring pilot', 'التجربة الربيعية'), t('School reading programme', 'برنامج القراءة المدرسي'))}
            ${facts([[t('Payer', 'جهة الدفع'), district],[t('Seat allowance', 'المقاعد المتاحة'), num(120)],[t('Ends', 'تاريخ الانتهاء'), date('2027-03-31')]])}
            <a class="btn" href="${go('sales')}">${t('Open lead', 'فتح بيانات العميل المحتمل')} ${arrow}</a>
          </section>
          <section class="card cm-flow">
            <h3>${t('Before the pilot ends', 'قبل انتهاء التجربة')}</h3>
            <p>${t('Use the check-in to review the goal with the school. Record whether to extend the pilot, end it or open a deal.', 'راجع الهدف مع المدرسة في موعد المتابعة. سجّل قرار تمديد التجربة أو إنهائها أو فتح صفقة.')}</p>
          </section>
        </aside>
      </div>`;
    }

    function deployment() {
      return `<div class="duo major">
        <form class="card cm-flow" data-cm-form="deployment">
          ${head('building', t('School rollout', 'إطلاق الخدمة في المدرسة'), t('Choose a school and its signed agreement.', 'اختر مدرسة واتفاقيتها الموقعة.'))}
          <div class="cm-fields">
            ${options(t('District', 'المنطقة التعليمية'), 'district', [district])}
            ${options(t('School', 'المدرسة'), 'school', [school, t('Elm Ridge School', 'مدرسة إلم ريدج')])}
            ${options(t('Contract', 'العقد'), 'contract', [t('Spring reading pilot', 'تجربة القراءة الربيعية')])}
            ${options(t('Subscription', 'الاشتراك'), 'plan', [t('Pilot · 120 seats', 'تجربة · ١٢٠ مقعدًا')])}
            ${options(t('Rollout owner', 'مسؤول الإطلاق'), 'owner', [t('District coordinator', 'منسق المنطقة التعليمية'), t('School administrator', 'مسؤول المدرسة')])}
            ${field(t('Launch date', 'تاريخ الإطلاق'), 'launch', '2027-01-11', 'type="date" min="2027-01-01" max="2027-03-31"')}
          </div>
          <h3 class="cm-line">${t('Set up access', 'إعداد الوصول')}</h3>
          <div class="cm-fields">
            ${options(t('Class lists', 'قوائم الصفوف'), 'lists', [t('Import reviewed roster', 'استيراد القائمة بعد مراجعتها'), t('Add classes individually', 'إضافة الصفوف يدويًا')])}
            ${options(t('Sign-in', 'تسجيل الدخول'), 'login', [t('School account', 'حساب المدرسة'), t('School email', 'البريد الإلكتروني المدرسي')])}
            ${options(t('Subjects', 'المواد'), 'subject', [t('Reading', 'القراءة'), t('Reading and writing', 'القراءة والكتابة')])}
            ${options(t('Progress reports', 'تقارير التقدم'), 'reports', [t('Weekly', 'أسبوعيًا'), t('Every month', 'شهريًا')])}
          </div>
          <div class="cm-actions cm-line">${submit(t('Save rollout plan', 'حفظ خطة الإطلاق'))}</div>${status}
        </form>
        <section class="card cm-flow">
          ${head('calendar', t('Launch checklist', 'قائمة متطلبات الإطلاق'))}
          ${rail([[t('Agreement signed', 'تم توقيع الاتفاقية'), district],
            [t('Plan the rollout', 'تخطيط الإطلاق'), t('Confirm the school and access settings.', 'تأكيد المدرسة وإعدادات الوصول.')],
            [t('Check readiness', 'التحقق من الجاهزية'), t('Test sign-in with the school before launch.', 'اختبر تسجيل الدخول مع المدرسة قبل الإطلاق.')]], 1)}
        </section>
      </div>`;
    }

    function wizard() {
      const exporting = page === 'export';
      const seats = readNumber('seats', 120, 120);
      const picked = name => {
        const v = params.get(name);
        return /^2027-0[123]-[0-3]\d$/.test(v) && !Number.isNaN(Date.parse(v)) &&
          new Date(v).toISOString().startsWith(v) ? v : '';
      };
      const launch = picked('start') || '2027-01-11';
      const follow = picked('check') || '2027-01-25';
      const steps = [
        [exporting ? t('Audience', 'الجمهور') : t('Pilot', 'التجربة'), exporting ?
          t('Choose a list and purpose.', 'اختر قائمة وغرضًا.') : t('Confirm seats and the school contact.', 'أكّد عدد المقاعد وجهة الاتصال بالمدرسة.')],
        [t('Review', 'المراجعة'), exporting ?
          t('Check consent and scope.', 'راجع الموافقة والنطاق.') : t('Check the plan and dates.', 'راجع الخطة والتواريخ.')],
        [t('Receipt', 'الإيصال'), exporting ?
          t('Check the export status.', 'تحقق من حالة التصدير.') : t('Check the invitation separately.', 'تحقق من حالة الدعوة بشكل منفصل.')]
      ];
      const fields = exporting ?
        `${options(t('Campaign', 'الحملة'), 'campaign', [camp])}
         ${options(t('Audience', 'الجمهور'), 'audience', [t('All eligible subscribers', 'جميع المشتركين المؤهلين'), t('New eligible subscribers', 'المشتركون الجدد المؤهلون')])}
         ${options(t('Destination', 'الوجهة'), 'destination', [t('Approved newsletter list', 'قائمة النشرة البريدية المعتمدة')])}
         ${options(t('Purpose', 'الغرض'), 'purpose', [t('Reading club updates', 'مستجدات نادي القراءة')])}
         ${note(t('Reason for export', 'سبب التصدير'), 'why', t('Share January reading dates with families who opted in.', 'مشاركة مواعيد القراءة في يناير مع العائلات التي وافقت على تلقي المستجدات.'))}` :
        `${options(t('School', 'المدرسة'), 'school', [school])}
         ${options(t('Payer', 'جهة الدفع'), 'payer', [district])}
         ${field(t('Seats', 'عدد المقاعد'), 'seats', seats, 'type="number" min="1" max="120"')}
         ${options(t('Invited contact', 'جهة الاتصال المدعوة'), 'contact',
            params.get('contact') === '1' ? [t('Reading coordinator', 'منسق القراءة'), t('School administrator', 'مسؤول المدرسة')] :
            [t('School administrator', 'مسؤول المدرسة'), t('Reading coordinator', 'منسق القراءة')])}
         ${field(t('Start date', 'تاريخ البدء'), 'start', launch, 'type="date" min="2027-01-01" max="2027-03-30"')}
         ${field(t('Check-in date', 'تاريخ المتابعة'), 'check', follow, 'type="date" min="2027-01-02" max="2027-03-31"')}`;
      return `<div class="cm-focused">
        <aside class="card cm-flow" data-cm-rail>${rail(steps, 0)}</aside>
        <section class="card cm-flow">
          <form data-cm-form="wizard" class="cm-flow">
            ${exporting ? head('shield', t('Consented audience', 'الجمهور الذي أعطى الموافقة'), t('Only people who asked for these updates are eligible.', 'تقتصر القائمة على من طلبوا تلقي هذه المستجدات.')) :
              head('building', t('Set up a pilot', 'إعداد تجربة'), t('This sets up a single school pilot.', 'يخص هذا الإعداد تجربة مدرسة واحدة.'))}
            <div class="cm-fields">${fields}</div>
            <div class="cm-summary">${exporting ? t('Export counts and an audience reference. Family addresses and learner names stay hidden.', 'يقتصر التصدير على الأعداد ومرجع الجمهور. تبقى عناوين العائلات وأسماء المتعلمين مخفية.') :
              t('The pilot ends on March 31, 2027. The school can invite up to 120 learners.', 'تنتهي التجربة في ٣١ مارس ٢٠٢٧. يمكن للمدرسة دعوة ما يصل إلى ١٢٠ متعلمًا.')}</div>
            ${exporting ? '' : `<a class="btn" href="${go('approval', { example: 'provision' })}">${t('Preview separate approval for code batches', 'معاينة الموافقة المنفصلة لدفعات الرموز')} ${arrow}</a>`}
            <div class="cm-actions cm-line">${submit(right(t('Continue to review', 'المتابعة للمراجعة')))}</div>
          </form>
          <div data-cm-next class="cm-flow" tabindex="-1" hidden></div>
        </section>
      </div>`;
    }

    function show(node, html) {
      node.innerHTML = html;
      node.hidden = false;
      const focus = node.querySelector('h2, h3') || node;
      focus.tabIndex = -1;
      focus.focus();
    }
    function progress(root, current) {
      root.querySelectorAll('.cm-rail li').forEach((item, i) => {
        const done = i < current;
        if (i === current) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
        item.classList.toggle('cm-done', done);
        item.querySelector('span').innerHTML = done ? icon('check') : num(i + 1);
      });
    }
    function valid(form) {
      const { start, check } = form.elements;
      if (check && start) {
        check.setCustomValidity(check.value && check.value <= start.value ?
          t('Choose a date after the pilot starts.', 'اختر تاريخًا بعد بدء التجربة.') : '');
      }
      form.querySelectorAll('textarea[required]').forEach(area => {
        const decision = form.dataset.cmForm === 'decision';
        const enough = area.value.trim().length >= (decision ? 10 : 1);
        area.setCustomValidity(enough ? '' : decision ? reasonHint : t('Enter a short explanation.', 'أدخل شرحًا موجزًا.'));
      });
      return form.reportValidity();
    }
    function reviewWizard(root, form) {
      const exporting = page === 'export';
      const pairs = Array.from(form.elements).filter(el => el.name).map(el => {
        const label = el.labels[0].firstChild.textContent;
        const value = el.tagName === 'SELECT' ? el.selectedOptions[0].textContent :
          el.type === 'date' ? date(el.value) : el.type === 'number' ? num(el.value) : el.value;
        return [safe(label), safe(value)];
      });
      if (exporting) {
        pairs.push([t('Included with consent', 'المشمولون بموافقتهم'), num(form.elements.audience.value === '0' ? 180 : 52)]);
      } else {
        pairs.push([t('End date', 'تاريخ الانتهاء'), date('2027-03-31')]);
      }
      progress(root, 1);
      form.hidden = true;
      show(root.querySelector('[data-cm-next]'), `
        ${head('shield', exporting ? t('Review export', 'مراجعة التصدير') : t('Review pilot', 'مراجعة التجربة'))}
        ${facts(pairs)}
        <div class="cm-summary">${exporting ?
          t('Anyone who withdrew consent is excluded. No contact details are in the preview.', 'استُبعد كل من سحب موافقته. لا تعرض المعاينة أي بيانات اتصال.') :
          t('The school contact gets one invitation. Creating a pilot and delivering the invitation are separate steps.', 'تصل إلى جهة الاتصال في المدرسة دعوة واحدة. إنشاء التجربة وإيصال الدعوة خطوتان منفصلتان.')}</div>
        <p class="sub">${preview}</p>
        <div class="cm-actions cm-line">
          ${button(t('Back', 'رجوع'), 'back')}
          ${button(icon('lock') + ' ' + identity, 'verify', true)}
        </div>`);
    }
    function verify(root, decision) {
      const target = root.querySelector('[data-cm-next]');
      if (decision) target.dataset.decision = decision;
      const confirm = page === 'export' ? t('Confirm export', 'تأكيد التصدير') :
        page === 'provision' ? t('Confirm pilot', 'تأكيد التجربة') :
        decision === 'decline' ? t('Confirm refusal', 'تأكيد الرفض') :
        second && !prior ? t('Confirm first approval', 'تأكيد الموافقة الأولى') : actionName;
      const reason = root.querySelector('[name=reason]');
      const challenge = `
        <h2 tabindex="-1" id="cm-verify-title">${t('Verify your identity', 'التحقق من هويتك')}</h2>
        ${reason ? facts([[t('Request', 'الطلب'), impact], [approveReason, safe(reason.value.trim())]]) : ''}
        <div class="cm-ring">
          <h3>${t('Passkey or security key', 'مفتاح مرور أو مفتاح أمان')}</h3>
          <p>${t('This example simulates verification. No device or real credential is used.', 'هذا المثال يحاكي التحقق ولا يستخدم جهازًا أو بيانات اعتماد حقيقية.')}</p>
          <div class="cm-active">${pill(t('Example check passed', 'نجح التحقق التجريبي'), 'good', 'check')}</div>
        </div>
        <div class="cm-actions cm-line">
          ${button(t('Cancel', 'إلغاء'), 'cancel')}
          ${button(confirm, 'confirm', true)}
        </div>`;
      if (!decision) {
        show(target, challenge);
        return;
      }
      target.innerHTML = `<dialog aria-modal="true" aria-labelledby="cm-verify-title"><div class="cm-flow">${challenge}</div></dialog>`;
      const dialog = target.querySelector('dialog');
      dialog.showModal();
      dialog.querySelector('h2').focus();
    }
    function financeReceipt(root) {
      const next = root.querySelector('[data-cm-next]');
      const form = root.querySelector('[data-cm-form=decision]');
      const refused = next.dataset.decision === 'decline';
      const pending = !refused && second && !prior;
      const state = refused ? t('Declined', 'مرفوض') :
        pending ? t('Awaiting second approval', 'بانتظار الموافقة الثانية') : t('Issued', 'تم الإصدار');
      const message = refused ? t('Request declined. Nothing was issued.', 'رُفض الطلب ولم يُنفّذ شيء.') :
        pending ? t('First approval recorded', 'سُجّلت الموافقة الأولى') :
        refund ? t('Refund issued by Finance', 'ردّ فريق المالية المبلغ') :
        example === 'code' ? t('Code issued by Finance', 'أصدر فريق المالية الرمز') : t('Codes issued by Finance', 'أصدر فريق المالية الرموز');
      const entry = {
        reviewer: reviewers[prior ? 1 : 0],
        reason: safe(form.elements.reason.value.trim()),
        when: time(prior ? '2026-12-14T09:25:00Z' : '2026-12-14T09:15:00Z')
      };
      const log = [
        [t('Reviewer', 'المراجع'), entry.reviewer],
        [approveReason, entry.reason],
        [recorded, entry.when]
      ];
      const ref = prior ? '486' : '483';
      const list = root.querySelector('.cm-rail');
      if (refused && second && !prior) list.lastElementChild.remove();
      progress(root, list.children.length - (pending ? 1 : 0));
      list.children[prior ? 2 : 1].querySelector('strong').textContent =
        refused ? state : pending ? firstReview : actionName;
      root.querySelector('.pill').outerHTML = pill(state, refused || pending ? 'warn' : 'good',
        refused ? 'alert' : pending ? 'clock' : 'check');
      form.hidden = true;
      show(next, `<section class="cm-flow cm-line">
        ${head('file', message, t('Sample receipt', 'إيصال تجريبي') + ' · ' + num(ref))}
        ${facts([[outcome, state], ...(prior ? [[firstReview, prior.reviewer]] : []), ...log])}
        ${pending ? `<p class="cm-summary" role="status">${t('You gave the first approval. Another Finance reviewer must approve before anything is issued.', 'قدّمت الموافقة الأولى. يجب أن يوافق مراجع مالي آخر قبل تنفيذ الطلب.')}</p>` : ''}
        <details>
          <summary>${t('View sample activity entry', 'عرض سجل النشاط التجريبي')} ${icon('down')}</summary>
          ${facts([[t('Request', 'الطلب'), impact], [request, maker], [outcome, state], ...log])}
        </details>
        <p class="sub">${t('Recorded in the sample activity log. No live changes.', 'سُجّل في سجل النشاط التجريبي. لم يُغيّر أي شيء فعليًا.')}</p>
        <div class="cm-actions">
          ${pending ? button(t('Preview as second reviewer', 'المعاينة بدور المراجع الثاني'), 'review-next', true) :
            button(t('Reset example', 'إعادة ضبط المثال'), 'reset')}
        </div>
      </section>`);
      if (pending) prior = entry;
    }
    function receipt(root) {
      const next = root.querySelector('[data-cm-next]');
      const form = root.querySelector('form');
      let result, rows;
      if (page === 'export') {
        progress(root, 2);
        result = t('Audience export prepared', 'تم إعداد تصدير الجمهور');
        rows = [
          [t('Campaign', 'الحملة'), camp],
          [t('Included with consent', 'المشمولون بموافقتهم'), num(form.elements.audience.value === '0' ? 180 : 52)],
          [t('Destination', 'الوجهة'), t('Approved newsletter list', 'قائمة النشرة البريدية المعتمدة')]
        ];
      } else {
        progress(root, 2);
        result = t('Pilot created', 'تم إنشاء التجربة');
        rows = [
          [t('School', 'المدرسة'), school],
          [t('Seats', 'عدد المقاعد'), num(form.elements.seats.value)],
          [t('Invitation', 'الدعوة'), t('Queued · Delivery pending', 'في قائمة الانتظار · بانتظار التسليم')]
        ];
      }
      const ref = page === 'export' ? '484' : '485';
      show(next, `<div class="cm-line">${head('check', result, t('Sample receipt', 'إيصال تجريبي'))}</div>
        ${facts([...rows,
          [t('Receipt number', 'رقم الإيصال'), num(ref)],
          [recorded, time('2026-12-14T09:15:00Z')]
        ])}
        <p class="sub">${preview}</p>
        <div class="cm-actions">${button(t('Reset example', 'إعادة ضبط المثال'), 'reset')}</div>`);
    }

    function onSubmit(root, event) {
      const form = event.target;
      event.preventDefault();
      if (!valid(form)) return;
      const feedback = form.querySelector('[data-cm-status]');
      const data = Object.fromEntries(new FormData(form));
      switch (form.dataset.cmForm) {
        case 'campaign':
          form.querySelector('fieldset').disabled = true;
          show(feedback, `<strong>${t('Waiting for Finance', 'بانتظار المالية')}</strong>
            <p>${t('You drafted this request. Only an independent Finance reviewer can approve and issue the code.', 'أعددت هذا الطلب. وحده مراجع مالي مستقل يمكنه الموافقة على الرمز وإصداره.')}</p>
            <div class="cm-actions">
              ${button(t('Withdraw and edit', 'سحب الطلب وتعديله'), 'withdraw')}
              <a class="btn" href="${url('approval', { limit: data.limit, channel: Number(data.channel) + 1, percent: data.percent, plan: data.plan, period: data.period })}">${right(t('Preview as Finance', 'المعاينة بدور فريق المالية'))}</a>
            </div>`);
          break;
        case 'pilot':
          show(feedback, `<p>${t('Pilot details checked. Continue to confirm the school and invitation.', 'تم التحقق من تفاصيل التجربة. تابع لتأكيد المدرسة والدعوة.')}</p>
            <a class="btn" href="${url('provision', { seats: data.seats, contact: data.contact, start: data.start, check: data.check })}">${right(t('Continue to setup', 'متابعة الإعداد'))}</a>`);
          break;
        case 'deployment':
          show(feedback, `<strong>${t('Rollout plan saved in this preview', 'حُفظت خطة الإطلاق في المعاينة')}</strong>
            <p>${safe(form.elements.school.selectedOptions[0].textContent)} · ${date(data.launch)}</p>`);
          break;
        case 'decision':
          if (!event.submitter?.value || form.hidden) return;
          verify(root, event.submitter.value);
          break;
        case 'wizard':
          reviewWizard(root, form);
          break;
      }
    }

    function onClick(root, control) {
      const action = control.dataset.cmAction;
      const form = root.querySelector('form');
      const next = root.querySelector('[data-cm-next]');
      if (action === 'month' || action === 'week') {
        root.querySelectorAll('[aria-pressed]').forEach(button => {
          button.setAttribute('aria-pressed', String(control === button));
        });
        root.querySelector('[data-cm-plot]').innerHTML = funnel(action === 'week');
      } else if (action === 'save') {
        if (valid(form)) show(form.querySelector('[data-cm-status]'),
          t('Draft saved in this preview until you reload or leave the page.', 'حُفظت المسودة في هذه المعاينة حتى إعادة تحميل الصفحة أو مغادرتها.'));
      } else if (action === 'withdraw') {
        form.querySelector('fieldset').disabled = false;
        form.querySelector('[data-cm-status]').replaceChildren();
        form.querySelector('select').focus();
      } else if (action === 'review-next' && prior) {
        const history = root.querySelector('.cm-rail li:nth-child(2)');
        history.querySelector('p').innerHTML = `${prior.reviewer} · ${prior.when}`;
        history.querySelector('div').insertAdjacentHTML('beforeend', `<p>${prior.reason}</p>`);
        root.querySelector('.pill').outerHTML = pill(t('Review 2 of 2', 'المراجعة ٢ من ٢'), 'warn');
        next.replaceChildren();
        form.outerHTML = decisionForm();
        root.querySelector('[name=reason]').focus();
      } else if (page === 'approval' && (action === 'confirm' || action === 'cancel')) {
        const dialog = next.querySelector('dialog[open]');
        if (!dialog) return;
        dialog.close();
        if (action === 'confirm') financeReceipt(root);
      } else if (action === 'back') {
        progress(root, 0);
        next.hidden = true;
        form.hidden = false;
        form.querySelector('select,textarea,input').focus();
      } else if (action === 'cancel') {
        reviewWizard(root, form);
      } else if (action === 'verify') {
        verify(root);
      } else if (action === 'confirm') {
        receipt(root);
      } else if (action === 'reset') {
        prior = null;
        root.innerHTML = render();
        const heading = root.querySelector('h2');
        heading.tabIndex = -1;
        heading.focus();
      }
    }
    const render = { marketing, approval, deployment, pilot, provision: wizard, export: wizard }[page];
    if (!render) return '';
    actions.set(page, { onSubmit, onClick });
    return `<div class="cm" data-cm-page="${page}">${render()}</div>`;
  };

  const actions = new Map();
  document.addEventListener('submit', event => {
    const root = event.target.closest('[data-cm-page]');
    if (root && event.target.hasAttribute('data-cm-form')) {
      actions.get(root.dataset.cmPage).onSubmit(root, event);
    }
  });
  document.addEventListener('input', event => {
    const form = event.target.closest('[data-cm-form]');
    if (!form) return;
    const status = form.querySelector('[data-cm-status]');
    if (status) status.replaceChildren();
    if (event.target.name === 'percent') {
      const code = form.querySelector('[data-cm-code]');
      code.dir = 'ltr';
      code.textContent = event.target.validity.valid ? 'WELCOME' + event.target.valueAsNumber : '…';
    }
    event.target.setCustomValidity('');
    if (form.elements.check) form.elements.check.setCustomValidity('');
  });
  document.addEventListener('click', event => {
    const control = event.target.closest('[data-cm-action]');
    const root = control?.closest('[data-cm-page]');
    if (root) actions.get(root.dataset.cmPage).onClick(root, control);
  });
})();
