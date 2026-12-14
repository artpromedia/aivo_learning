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
    const code = `<bdi dir="ltr">WELCOME${discount}</bdi>`;
    const web = t('Web checkout', 'الدفع عبر الويب');
    const household = t('Household checkout', 'الدفع العائلي');
    const first = t('First payment only', 'الدفعة الأولى فقط');
    const source = t('Campaign report · Dec 14, 2026, 09:00 UTC', 'تقرير الحملة · ١٤ ديسمبر ٢٠٢٦، ٠٩:٠٠ بالتوقيت العالمي');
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
      [t('Requested by', 'مقدّم الطلب'), t('Marketing · Campaign planner', 'التسويق · مخطط الحملة')],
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
            </div>${status}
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

    function approval() {
      const checks = [
        [t('Request received', 'استلام الطلب'), t('Marketing submitted the draft.', 'أرسل فريق التسويق المسودة.')],
        [t('First review complete', 'اكتملت المراجعة الأولى'), t('A finance analyst checked the offer and the budget.', 'تحقق محلل مالي من العرض والميزانية.')],
        [t('Your review', 'مراجعتك'), t('As a second approver, record your own decision.', 'بصفتك المسؤول الثاني عن الموافقة، سجّل قرارك بشكل مستقل.')]
      ];
      return `<div class="duo major">
        <section class="card cm-flow">
          <div class="between">${head('shield', camp, t('January offer', 'عرض يناير') + ' · ' + plans[params.get('plan') === '1' ? 1 : 0])}
            ${pill(t('Second review', 'المراجعة الثانية'), 'warn')}</div>
          <div class="cm-summary cm-flow cm-close"><p class="sub">${t('Requested code', 'الرمز المطلوب')}</p>
            <b class="cm-total">${code}</b></div>
          ${facts(financeData)}
          <form class="cm-line cm-flow" data-cm-form="decision">
            <h2>${t('Record your decision', 'تسجيل قرارك')}</h2>
            ${note(approveReason, 'reason', '', t('Explain why the request meets the budget or what needs to change.', 'اشرح كيف يتناسب الطلب مع الميزانية أو ما الذي يحتاج إلى تعديل.'))}
            <div class="cm-actions">
               <button type="submit" name="decision" value="decline" class="btn">${t('Decline', 'رفض')}</button>
               <button type="submit" name="decision" value="approve" class="btn primary">${icon('lock')} ${t('Approve code', 'الموافقة على الرمز')}</button>
            </div>
          </form>
        </section>
        <aside class="card cm-flow">
          <h2>${t('Approval history', 'سجل الموافقات')}</h2>
          ${rail(checks, 2)}
          <p class="cm-line sub">${t('This example requires two different approvers. The person who prepared the request cannot approve it.', 'يتطلب هذا المثال موافقة شخصين مختلفين. لا يمكن لمن أعدّ الطلب الموافقة عليه.')}</p>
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
              head('building', t('Set up a pilot', 'إعداد تجربة'), t('The school receives access only after you confirm.', 'تحصل المدرسة على صلاحية الوصول بعد تأكيدك فقط.'))}
            <div class="cm-fields">${fields}</div>
            <div class="cm-summary">${exporting ? t('Export counts and an audience reference. Family addresses and learner names stay hidden.', 'يقتصر التصدير على الأعداد ومرجع الجمهور. تبقى عناوين العائلات وأسماء المتعلمين مخفية.') :
              t('The pilot ends on March 31, 2027. The school can invite up to 120 learners.', 'تنتهي التجربة في ٣١ مارس ٢٠٢٧. يمكن للمدرسة دعوة ما يصل إلى ١٢٠ متعلمًا.')}</div>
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
        area.setCustomValidity(area.value.trim() ? '' :
          t('Enter a short explanation.', 'أدخل شرحًا موجزًا.'));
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
        decision === 'approve' ? t('Confirm approval', 'تأكيد الموافقة') : t('Confirm refusal', 'تأكيد الرفض');
      const reason = root.querySelector('[name=reason]');
      show(target, `
        ${head('lock', t('Verify your identity', 'التحقق من هويتك'), t('Step-up verification · Preview only', 'تحقّق إضافي · معاينة فقط'))}
        ${reason ? facts([[approveReason, safe(reason.value.trim())]]) : ''}
        <div class="cm-ring">
          <h3>${t('Staff passkey', 'مفتاح مرور الموظف')}</h3>
          <p>${t('In the console you would verify on your device before confirming. This preview uses a fictional verification result.', 'في لوحة الإدارة، ستتحقق من هويتك على جهازك قبل التأكيد. تستخدم هذه المعاينة نتيجة تحقق افتراضية.')}</p>
          <div class="cm-active">${pill(t('Example check passed', 'نجح التحقق التجريبي'), 'good', 'check')}</div>
        </div>
        <div class="cm-actions cm-line">
          ${button(t('Cancel', 'إلغاء'), 'cancel')}
          ${button(confirm, 'confirm', true)}
        </div>`);
    }
    function receipt(root) {
      const next = root.querySelector('[data-cm-next]');
      const refused = next.dataset.decision === 'decline';
      const form = root.querySelector('form');
      let result, rows;
      if (page === 'approval') {
        progress(root, 3);
        const state = refused ? t('Declined', 'مرفوض') : t('Approved', 'تمت الموافقة');
        const stamp = root.querySelector('.pill');
        stamp.outerHTML = pill(state, refused ? 'warn' : 'good', refused ? 'alert' : 'check');
        result = refused ? t('Request returned to Marketing', 'أُعيد الطلب إلى فريق التسويق') :
          t('Code approved for January', 'تمت الموافقة على رمز يناير');
        rows = [
          [t('Decision', 'القرار'), state],
          [approveReason, safe(form.elements.reason.value.trim())],
          [t('Reviewer', 'المراجع'), t('Finance · Second approver', 'المالية · المسؤول الثاني عن الموافقة')]
        ];
      } else if (page === 'export') {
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
      const ref = { approval: '483', export: '484', provision: '485' }[page];
      show(next, `<div class="cm-line">${head('check', result, t('Sample receipt', 'إيصال تجريبي'))}</div>
        ${facts([...rows,
          [t('Receipt number', 'رقم الإيصال'), num(ref)],
          [t('Recorded', 'وقت التسجيل'), t('Dec 14, 2026, 09:15 UTC', '١٤ ديسمبر ٢٠٢٦، ٠٩:١٥ بالتوقيت العالمي')]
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
          show(feedback, `<p>${t('Request ready for Finance. The code is inactive until approved.', 'الطلب جاهز لمراجعة فريق المالية. يظل الرمز غير مفعّل حتى الموافقة عليه.')}</p>
            <a class="btn" href="${url('approval', { limit: data.limit, channel: Number(data.channel) + 1, percent: data.percent, plan: data.plan, period: data.period })}">${right(t('Preview Finance review', 'معاينة مراجعة فريق المالية'))}</a>`);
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
          if (!event.submitter?.value) return;
          form.hidden = true;
          if (!root.querySelector('[data-cm-next]')) {
            form.insertAdjacentHTML('afterend', '<div class="cm-flow" data-cm-next hidden></div>');
          }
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
      } else if (action === 'back' || (action === 'cancel' && page === 'approval')) {
        if (page !== 'approval') progress(root, 0);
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
