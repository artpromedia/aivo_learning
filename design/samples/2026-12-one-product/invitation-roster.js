// Offline examples for the recipient of a district teacher’s guardian request.
window.rosterReview = function ({ stage, t, root, button, icon, state, learner, school, finish }) {
  const previous = state.rosterView;
  const matched = ['roster-match', 'roster-returning', 'roster-approved'];
  const canDecline = [...matched, 'roster-wait', 'roster-unmatched', 'roster-correction', 'roster-stale', 'roster-unavailable'];

  // Opening a result directly must never stand in for the recipient's decision.
  if (stage === 'roster-confirm' && matched.includes(previous)) {
    state.rosterView = null;
    return finish('accepted');
  }
  if (stage === 'roster-declined' && previous === 'roster-decline') {
    state.rosterView = null;
    return finish('declined');
  }
  if (stage === 'roster-decline') {
    if (canDecline.includes(previous)) state.rosterBack = previous;
    else if (previous !== stage) stage = 'roster-check';
  }

  const examples = [
    ['roster-check', t('Check the school record', 'التحقق من سجل المدرسة')],
    ['roster-returning', t('Returning parent', 'عودة ولي الأمر')],
    ['roster-wait', t('Parent decision pending', 'بانتظار قرار ولي الأمر')],
    ['roster-rejected', t('Parent declined', 'رفض ولي الأمر الطلب')],
    ['roster-unmatched', t('No matching record', 'لا يوجد سجل مطابق')],
    ['roster-correction', t('Correction pending', 'التصحيح قيد المراجعة')],
    ['roster-resent', t('Replacement link', 'رابط بديل')],
    ['roster-stale', t('Record changed', 'تغيّر السجل')],
    ['roster-unavailable', t('Record unavailable', 'السجل غير متاح')],
  ];

  function draw(title, description, content, actions, symbol = 'shield-check') {
    state.rosterView = stage;
    root.innerHTML = `
      <div class="narrow stack">
        <section class="card stack" aria-labelledby="roster-title">
          <span class="badge">${icon(symbol)}${t('Guardian request', 'طلب تأكيد صفة ولي الأمر')}</span>
          <h1 id="roster-title" tabindex="-1">${title}</h1>
          <p class="muted">${description}</p>
          ${content}
          <div class="buttons">${actions}</div>
        </section>
        <details>
          <summary>${t('Explore sample outcomes', 'استعراض النتائج التجريبية')}</summary>
          <div class="grid">${examples.filter(([id]) => id !== stage)
            .map(([id, label]) => button(id, label)).join('')}</div>
        </details>
      </div>`;
  }

  const decline = button('roster-decline', t('Decline request', 'رفض الطلب'));
  const check = next => button(next, t('Check again', 'إعادة التحقق'), true);
  const note = text => `<p class="notice">${text}</p>`;
  const privateRecord = note(t(
    'The learner’s details stay private until the school’s record matches your account.',
    'تبقى بيانات المتعلّم خاصة إلى أن يتطابق سجل المدرسة مع حسابك.'
  ));

  if (matched.includes(stage)) {
    const message = stage === 'roster-approved'
      ? t('The current parent approved your request. You still need to confirm your connection.',
          'وافق ولي الأمر الحالي على طلبك. يلزم الآن تأكيد صلتك بالمتعلّم بنفسك.')
      : stage === 'roster-returning'
        ? t('Your account matches the school record again. Confirm to resume access to this learner’s profile.',
            'عاد حسابك إلى مطابقة سجل المدرسة. أكّد صلتك بالمتعلّم لاستعادة الوصول إلى ملفه.')
        : t('Your account matches the school’s guardian record. Check the learner and school before you confirm.',
            'يتطابق حسابك مع سجل أولياء الأمور لدى المدرسة. راجع اسم المتعلّم والمدرسة قبل التأكيد.');
    return draw(
      t('Confirm your connection', 'تأكيد صلتك بالمتعلّم'), message,
      `<dl class="soft queue">
         <div class="item"><dt>${t('Learner', 'المتعلّم')}</dt><dd><bdi>${learner}</bdi></dd></div>
         <div class="item"><dt>${t('School', 'المدرسة')}</dt><dd><bdi>${school}</bdi></dd></div>
         <div class="item"><dt>${t('Your role', 'دورك')}</dt><dd>${t('Parent or guardian', 'والد أو ولي أمر')}</dd></div>
       </dl>
       <p>${t('You’ll be able to open this learner’s school profile and manage who has access. Confirm only if you are their parent or legal guardian.',
               'ستتمكن من فتح الملف المدرسي لهذا المتعلّم وإدارة من يمكنه الاطلاع عليه. لا تؤكّد إلا إذا كنت أحد والديه أو وليّ أمره القانوني.')}</p>`,
      button('roster-confirm', t('Confirm my connection', 'تأكيد صلتي بالمتعلّم'), true) + decline,
    );
  }

  switch (stage) {
    case 'roster-wait':
      return draw(
        t('Waiting for a parent’s decision', 'بانتظار قرار ولي الأمر'),
        t('Your account matches the school record. A parent who already manages this profile needs to approve the request.',
          'يتطابق حسابك مع سجل المدرسة. ننتظر موافقة ولي الأمر الذي يدير الملف حاليًا.'),
        note(t('After approval, you’ll review the details and confirm for yourself.',
               'بعد الموافقة، ستراجع التفاصيل وتؤكّد صلتك بالمتعلّم بنفسك.')),
        button('roster-approved', t('Check status', 'التحقق من الحالة'), true) + decline, 'calendar-days'
      );
    case 'roster-rejected':
      return draw(
        t('The current parent declined', 'رفض ولي الأمر الحالي الطلب'),
        t('This request is closed. Your account has no new access. If you think there’s a mistake, contact the school office.',
          'أُغلق الطلب ولم يحصل حسابك على صلاحيات جديدة. إذا كنت تعتقد أن هناك خطأ، فتواصل مع إدارة المدرسة.'),
        '', button('roster-check', t('Restart the sample', 'إعادة التجربة'), true), 'lock'
      );
    case 'roster-unmatched':
      return draw(
        t('We couldn’t match your account', 'تعذّرت مطابقة حسابك'),
        t('Ask the school office to check the guardian email on file. After the school updates it, return to this link.',
          'اطلب من إدارة المدرسة مراجعة البريد الإلكتروني المسجّل لولي الأمر. عُد إلى هذا الرابط بعد تحديثه.'),
        privateRecord, check('roster-correction') + decline, 'lock'
      );
    case 'roster-correction':
      return draw(
        t('The school is reviewing a correction', 'تراجع المدرسة تصحيحًا في السجل'),
        t('Check again once the school confirms the update. If this link expires, ask the teacher to send a new one.',
          'أعِد التحقق بعد أن تؤكّد المدرسة التحديث. إذا انتهت صلاحية الرابط، فاطلب من المعلّم إرسال رابط جديد.'),
        privateRecord, check('roster-match') + decline, 'calendar-days'
      );
    case 'roster-resent':
      return draw(
        t('Use the latest link', 'استخدم أحدث رابط'),
        t('The teacher sent a replacement. The earlier link has expired. Open the newest message and verify the invited account again.',
          'أرسل المعلّم رابطًا بديلًا وأصبح الرابط السابق غير صالح. افتح أحدث رسالة وتحقّق مجددًا من الحساب المدعو.'),
        privateRecord, button('receive', t('Open latest email', 'فتح أحدث رسالة'), true), 'mail'
      );
    case 'roster-stale':
      return draw(
        t('The school record changed', 'تغيّر سجل المدرسة'),
        t('Your earlier review is out of date. Check the latest record before confirming. Your access hasn’t changed.',
          'تغيّر السجل منذ آخر مراجعة. تحقّق من أحدث سجل قبل التأكيد. لم تتغيّر صلاحياتك.'),
        privateRecord, check('roster-check') + decline, 'refresh-cw'
      );
    case 'roster-unavailable':
      return draw(
        t('We can’t check the record right now', 'يتعذّر التحقق من السجل الآن'),
        t('Your request is still pending. Try again later using the same link.',
          'ما زال طلبك قيد الانتظار. أعِد المحاولة لاحقًا باستخدام الرابط نفسه.'),
        privateRecord, check('roster-check') + decline, 'refresh-cw'
      );
    case 'roster-decline':
      return draw(
        t('Decline this request?', 'هل تريد رفض هذا الطلب؟'),
        t('This will close the request without adding access. Your other connections will stay the same.',
          'سيُغلق الطلب من دون إضافة صلاحيات. ستبقى صلاتك الأخرى كما هي.'),
        '', button(state.rosterBack, t('Go back', 'رجوع')) +
          button('roster-declined', t('Yes, decline', 'نعم، أرفض الطلب'), true), 'lock'
      );
    default:
      stage = 'roster-check';
      return draw(
        t('Check your guardian record', 'التحقق من سجل ولي الأمر'),
        t('You verified your email. We’ll check whether the school lists you as a parent or guardian.',
          'تم التحقق من بريدك الإلكتروني. سنتحقق من تسجيلك لدى المدرسة بصفتك أحد الوالدين أو ولي أمر.'),
        privateRecord, button('roster-match', t('Check school record', 'التحقق من سجل المدرسة'), true)
      );
  }
};
