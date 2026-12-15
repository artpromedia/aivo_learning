/* D17 · Learner study. No account, notifications, OS controls, calls or lesson records.
   The illustrations at the foot are unchanged from apps/web/public/assets/cloud-coach. */
(() => {
  'use strict';
  const groups = [
    ['In the lesson', 'داخل الدرس'],
    ['Asking to leave', 'طلب المغادرة'],
    ['How Focus ends', 'نهاية التركيز'],
    ['Connection and recovery', 'الاتصال والاستعادة'],
    ['Device protection', 'حماية الجهاز'],
    ['Here if you need it', 'نحن هنا لمساعدتك'],
  ];
  const states = [
    ['start', 'Start Focus', 'بدء التركيز', 0, 'FD-06', '5, 12'],
    ['pin', 'Android pinning', 'تثبيت التطبيق في أندرويد', 0, 'FD-17', '6', 'android'],
    ['setup', 'Screen Time setup', 'إعداد مدة استخدام الجهاز', 0, 'FD-06', '6', 'ios'],
    ['lesson', 'Lesson indicator', 'مؤشر التركيز', 0, 'FD-07, FD-08, FD-27', '12'],
    ['details', 'Focus details', 'تفاصيل التركيز', 0, 'FD-09, FD-25', '12'],
    ['leave', 'Leave the lesson', 'مغادرة الدرس', 0, 'FD-09, FD-24', '6'],
    ['strict', 'Permission to leave', 'إذن المغادرة', 0, 'FD-02, FD-09', '4, 6'],
    ['asked', 'Request recorded', 'تسجيل الطلب', 1, 'FD-02, FD-11', '11'],
    ['waiting', 'Waiting for an answer', 'انتظار الرد', 1, 'FD-11', '7, 11'],
    ['no-adult', 'No linked adult', 'لا يوجد شخص بالغ مرتبط', 1, 'FD-11', '4, 8'],
    ['send-failed', 'Request failed', 'تعذر إرسال الطلب', 1, 'FD-02, FD-11', '11'],
    ['already', 'Already asked', 'سبق تقديم الطلب', 1, 'FD-11', '11'],
    ['yes', 'Permission granted', 'السماح بالمغادرة', 1, 'FD-11', '4'],
    ['not-yet', 'Not yet', 'ليس بعد', 1, 'FD-11, FD-15', '7'],
    ['no-answer', 'No answer yet', 'لم يصل رد بعد', 1, 'FD-11', '7'],
    ['time-up', 'Focus time ended', 'انتهى وقت التركيز', 2, 'FD-11', '12'],
    ['done', 'Lesson completed', 'اكتمل الدرس', 2, 'FD-11', '12'],
    ['ended', 'An adult ended Focus', 'أنهى شخص بالغ التركيز', 2, 'FD-11', '4'],
    ['saved', 'Saved and left', 'تم الحفظ والمغادرة', 2, 'FD-11', '6'],
    ['home', 'Back to Today', 'العودة إلى اليوم', 2, 'FD-11', '5'],
    ['offline', 'Offline', 'غير متصل', 3, 'FD-11', '12'],
    ['reconnecting', 'Reconnecting', 'إعادة الاتصال', 3, 'FD-11', '12'],
    ['unknown', 'Could not check', 'تعذر التحقق', 3, 'FD-11, FD-17', '12'],
    ['degraded', 'In-app guard only', 'الحماية داخل التطبيق فقط', 3, 'FD-17', '6', 'android'],
    ['recovery', 'Offline adult recovery', 'استعادة البالغ دون اتصال', 3, 'FD-05', '9, 10', 'android'],
    ['recover-failed', 'Recovery refused', 'رفض الاستعادة', 3, 'FD-05', '9, 10', 'android'],
    ['unsupported', 'Cannot use Focus', 'التركيز غير متاح', 3, 'FD-17', '6', 'ios'],
    ['shield', 'iOS app shield', 'حماية التطبيقات في iOS', 4, 'FD-20', '6', 'ios'],
    ['emergency', 'Emergency exit', 'الخروج في حالة طارئة', 4, 'FD-05', '10', 'android'],
    ['emergency-off', 'Emergency exit confirmed', 'تأكيد الخروج الطارئ', 4, 'FD-05', '10, 11', 'android'],
    ['emergency-failed', 'Exit unconfirmed', 'تعذر تأكيد الخروج', 4, 'FD-05', '10', 'android'],
    ['pad-locked', 'Pad • verified lock', 'الجهاز اللوحي • تأكيد القفل', 4, 'FD-04', '9', 'pad'],
    ['pad-pinned', 'Pad • pinned', 'الجهاز اللوحي • مثبّت', 4, 'FD-04, FD-17', '9', 'pad'],
    ['pad-failed', 'Pad • lock unavailable', 'الجهاز اللوحي • تعذر القفل', 4, 'FD-04', '9', 'pad'],
    ['pad-access', 'Pad • adult override', 'الجهاز اللوحي • دخول البالغ', 4, 'FD-04', '9', 'pad'],
    ['calm', 'Calm corner', 'ركن الهدوء', 5, 'FD-09, FD-13', '10'],
    ['adult', 'Ask for help', 'طلب المساعدة', 5, 'FD-09, FD-24', '11'],
    ['adult-failed', 'Help request failed', 'تعذر طلب المساعدة', 5, 'FD-02, FD-24', '11'],
    ['board', 'Talk board', 'لوحة التواصل', 5, 'FD-03, FD-12', '12'],
    ['break', 'Take a break', 'استراحة', 5, 'FD-09, FD-13', '12'],
  ].map(([id, en, ar, group, fd, choice, os = 'web']) => ({
    id, en, ar, fd, choice, os, group: groups[group][0], groupAr: groups[group][1],
  }));
  const supports = new Set(['adult', 'adult-failed', 'calm', 'board', 'break']);
  const alternate = {
    'asked': 'send-failed', 'waiting': 'no-adult', 'send-failed': 'asked',
    'pad-locked': 'pad-failed', 'pad-pinned': 'pad-failed', 'pad-failed': 'pad-locked',
    'emergency-off': 'emergency-failed', 'emergency-failed': 'emergency-off',
    'lesson': 'unknown', 'yes': 'not-yet', 'adult': 'adult-failed',
  };
  for (const state of states) state.compare = alternate[state.id];
  const esc = str => String(str).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const temporary = { source: null, navigate: null, resume: null };

  function lessonText(ctx) {
    const { t, grade, os } = ctx;
    const early = grade === 'early', older = grade === 'middle' || grade === 'teen';
    const word = older ? 'adult' : 'grown-up';
    const title = (a, b, c, d) => ({ early: a, primary: b, middle: c, teen: d }[grade] || b);
    const ask = ['asked', 'Send', t('Ask to leave', 'طلب المغادرة')];
    const stay = ['lesson', 'Play', t('Keep going', 'متابعة')];
    const next = ['lesson', 'BookOpen', t('Back to lesson', 'العودة إلى الدرس')];
    const desk = ['home', 'Home', t('Go to Today', 'العودة إلى اليوم')];
    const check = ['waiting', 'RefreshCw', t('Check my request', 'متابعة طلبي')];
    const nearby = ['adult', 'Users', t('Get my ' + word, 'أحتاج إلى شخص بالغ')];
    const verify = ['reconnecting', 'RefreshCw', t('Try again', 'حاول مجددًا')];
    const tryRecovery = ['recovery', 'Unlock', t('Try again', 'المحاولة مجددًا')];
    const time = t('Focus will end on its own.', 'سينتهي التركيز تلقائيًا.');
    const needsHelp = t('Show this screen to someone nearby.', 'أرِ هذه الشاشة لشخص قريب منك.');
    const adultChoice = ['!sign-in', 'UserRound', t('Preview sign-in', 'معاينة تسجيل الدخول')];
    const topics = t('Math · Fractions', 'الرياضيات · الكسور');
    const readOne = t('Read to me', 'اقرأ لي');
    const quiet = t('I need quiet', 'أحتاج إلى الهدوء');
    const emergency = ['emergency-off', 'DoorOpen', t('Exit for help', 'خروج لطلب المساعدة')];
    const helpLabel = t('Here if you need it', 'نحن هنا لمساعدتك');
    const help = [
      ['calm', 'Leaf', t('Calm corner', 'ركن الهدوء')],
      nearby,
      ['board', 'MessageSquare', t('Talk board', 'لوحة التواصل')],
      ['break', 'Pause', t('Break', 'استراحة')],
    ];
    const account = t('Your ' + word, 'الشخص البالغ المسؤول عنك');
    const safe = t('Focus stays on while you take a break.', 'يبقى التركيز مفعّلًا أثناء الاستراحة.');
    const setup = os === 'ios' ? 'setup' : os === 'android' ? 'pin' : os === 'pad' ? 'pad-locked' : 'lesson';
    const platform = os === 'ios'
      ? t('Some apps can wait until the lesson ends.', 'يمكن لبعض التطبيقات الانتظار حتى نهاية الدرس.')
      : os === 'android'
        ? t('Your device will ask about keeping this app on screen.', 'سيسألك جهازك عن إبقاء هذا التطبيق على الشاشة.')
        : os === 'pad'
          ? t('Your school tablet will check how this lesson opens.', 'سيتحقق جهاز المدرسة اللوحي من طريقة فتح الدرس.')
          : title(
              t('Focus helps you stay with this page.', 'يساعدك التركيز على البقاء في هذه الصفحة.'),
              t('Focus helps you stay with this lesson. You can still take a break.', 'يساعدك التركيز على متابعة الدرس. يمكنك أخذ استراحة.'),
              t('Focus helps you stay on this lesson tab. Your tools are always here.', 'يساعدك التركيز على البقاء في علامة تبويب الدرس. أدواتك متاحة دائمًا.'),
              t('Focus stays with this lesson tab. You choose when to pause or ask for help.', 'يعمل التركيز في علامة تبويب الدرس. يمكنك التوقف مؤقتًا أو طلب المساعدة.'),
            );
    const pad = t('School tablet', 'الجهاز اللوحي المدرسي');
    const off = t('Focus is off', 'التركيز متوقف');
    const ready = t('Focus is on', 'التركيز مفعّل');
    const waiting = t('Waiting for a reply', 'بانتظار الرد');
    const unavailable = t('Can’t check Focus', 'تعذر التحقق من التركيز');
    const status = {
      start: t('Before you start', 'قبل أن تبدأ'),
      setup: t('Setting up', 'جارٍ الإعداد'),
      pin: t('Setting up', 'جارٍ الإعداد'),
      asked: waiting, waiting, already: waiting, 'no-answer': waiting,
      'time-up': off, done: off, ended: off, yes: off, saved: off, home: off,
      offline: t('Offline', 'غير متصل'), reconnecting: t('Connecting', 'جارٍ الاتصال'), unknown: unavailable,
      shield: t('App paused', 'التطبيق متوقف مؤقتًا'),
      degraded: t('In-app only', 'داخل التطبيق فقط'), unsupported: off,
      'pad-locked': t('Device locked', 'الجهاز مقفل'),
      'pad-pinned': t('App pinned', 'التطبيق مثبّت'), 'pad-failed': t('Couldn’t lock', 'تعذر القفل'),
      'pad-access': t(older ? 'Adult sign-in' : 'Grown-up sign-in', 'دخول البالغ'), recovery: t('Offline access', 'دخول دون اتصال'),
      'recover-failed': unavailable, 'emergency-off': off, 'emergency-failed': unavailable,
    };
    // [title, explanation, illustration, symbol, actions, optional additional content].
    const back = ['!back', 'CornerDownLeft', t('Go back', 'رجوع')];
    const endNote = t('You can leave this lesson or stay a little longer.', 'يمكنك مغادرة الدرس أو المتابعة قليلًا.');
    const cards = {
      start: [
        title(t('Let’s try fractions', 'لنجرّب الكسور'), t('Ready to focus?', 'هل أنت مستعد للتركيز؟'), t('Ready for fractions?', 'هل أنت مستعد للكسور؟'), t('Focus on fractions', 'التركيز على الكسور')),
        platform, 'fractions', 'Focus',
        [[setup, 'ArrowRight', t('Start', 'ابدأ')]],
      ],
      pin: [t('Keep the lesson on screen?', 'هل تريد إبقاء الدرس على الشاشة؟'),
        t('Android will ask if you want to pin this app. You can use the device’s unpin gesture to leave.', 'سيسألك أندرويد إن كنت تريد تثبيت هذا التطبيق. يمكنك استخدام إيماءة إلغاء التثبيت للمغادرة.'), 'pin', 'Pin',
        [['lesson', 'Pin', t('Pin app', 'تثبيت التطبيق')], ['degraded', 'X', t('Cancel', 'إلغاء')]], 'android'],
      setup: [t('Set up Screen Time', 'إعداد مدة استخدام الجهاز'),
        t('Hand over the device to your ' + word + '. They choose which apps pause during the lesson.', 'أعطِ الجهاز للشخص البالغ المسؤول عنك ليختار التطبيقات التي تتوقف أثناء الدرس.'),
        'setup', 'Smartphone', [['lesson', 'ShieldCheck', t('Allow', 'السماح')], ['degraded', 'X', t('Don’t allow', 'عدم السماح')]], 'ios'],
      lesson: [title(t('Find one third', 'ابحث عن الثلث'), t('Where is one third?', 'أين يقع الثلث؟'), t('Locate one third', 'حدّد موقع الثلث'), t('Mark one third on the line', 'حدّد الثلث على الخط')),
        t('Choose a point. You can change your mind.', 'اختر نقطة. يمكنك تغيير اختيارك.'),
        null, 'Pencil', [['!choose', 'Check', t('Review my choice', 'مراجعة اختياري')], ['leave', 'LogOut', t('Leave', 'مغادرة')]], 'line'],
      details: [ready,
        os === 'ios' ? t('Some apps are paused until Focus ends. You can leave from your lesson.', 'بعض التطبيقات متوقفة حتى ينتهي التركيز. يمكنك المغادرة من الدرس.') :
        os === 'android' ? t('This app is pinned. You can unpin it using the gesture on this device.', 'هذا التطبيق مثبّت. يمكنك إلغاء التثبيت باستخدام إيماءة الجهاز.') :
        os === 'pad' ? t('Your school tablet is keeping this lesson open.', 'يبقي جهاز المدرسة اللوحي هذا الدرس مفتوحًا.') :
        t('Focus works in this lesson tab. ' + time, 'يعمل التركيز في علامة تبويب هذا الدرس. ' + time),
        'reading', 'Focus', [next, ['leave', 'LogOut', t('Leave lesson', 'مغادرة الدرس')]]],
      leave: [title(t('All done for now?', 'هل انتهيت الآن؟'), t('Leave the lesson?', 'هل تريد مغادرة الدرس؟'), t('Ready to leave?', 'هل تريد المغادرة؟'), t('Leave this lesson?', 'هل تريد مغادرة هذا الدرس؟')),
        t('You can keep going or save your work for later.', 'يمكنك المتابعة أو حفظ عملك لوقت لاحق.'),
        'adult', 'DoorOpen', [stay, ['saved', 'LogOut', t('Save and leave', 'حفظ ومغادرة')]]],
      strict: [title(t('Want to stop?', 'هل تريد التوقف؟'), t('Ready to leave?', 'هل تريد المغادرة؟'), t('Ask to leave?', 'هل تريد طلب المغادرة؟'), t('Leave this lesson?', 'هل تريد مغادرة هذا الدرس؟')),
        early ? t('Your grown-up can help you stop. We can ask together.', 'يمكن للشخص البالغ مساعدتك على التوقف. لنطلب ذلك معًا.') :
        t(account + ' can end Focus for you. You can take a break while you wait.', 'يمكن للشخص البالغ المسؤول عنك إنهاء التركيز. يمكنك أخذ استراحة أثناء الانتظار.'),
        'adult', 'Hand', [stay, ask]],
      asked: [t('You asked to leave', 'طلبت المغادرة'),
        t(account + ' can see your request in Aivo.', 'يمكن للشخص البالغ المسؤول عنك رؤية طلبك في التطبيق.'),
        'adult', 'Send', [stay, check]],
      waiting: [t('Let’s wait for a reply', 'لننتظر الرد'),
        t('You can keep going or take a break. ' + time, 'يمكنك المتابعة أو أخذ استراحة. ' + time),
        'listening', 'Ear', [stay, ['already', 'RefreshCw', t('Check again', 'تحقق مجددًا')]]],
      'no-adult': [t('No one is connected yet', 'لا يوجد شخص مرتبط بعد'),
        t('We couldn’t send your request. ' + needsHelp, 'لم نتمكن من إرسال طلبك. ' + needsHelp),
        'adult', 'Users', [nearby, stay]],
      'send-failed': [t('Your request didn’t go through', 'لم يصل طلبك'),
        t('Try again or find someone nearby. ' + time, 'حاول مجددًا أو اطلب المساعدة من شخص قريب. ' + time),
        'listening', 'CloudOff', [['asked', 'RefreshCw', t('Try again', 'حاول مجددًا')], stay]],
      already: [t('You already asked', 'سبق أن طلبت المغادرة'),
        t('Your request is still there. You don’t need to send it again.', 'لا يزال طلبك موجودًا. لا حاجة إلى إرساله مرة أخرى.'),
        'listening', 'Check', [stay, ['no-answer', 'RefreshCw', t('Check for a reply', 'التحقق من الرد')]]],
      yes: [t(account + ' said yes', 'تمت الموافقة على طلبك'), endNote, 'wave', 'Check', [desk, stay]],
      'not-yet': [t(account + ' says “not yet”', 'الرد هو «ليس بعد»'),
        t('You can keep going or pause for a break.', 'يمكنك المتابعة أو التوقف لأخذ استراحة.'), 'listening', 'Pause', [stay]],
      'no-answer': [t('No answer yet', 'لم يصل رد بعد'),
        t('You don’t need to ask again. ' + time, 'لا تحتاج إلى الطلب مجددًا. ' + time), 'listening', 'Ear', [stay, check]],
      'time-up': [t('Focus time is over', 'انتهى وقت التركيز'), endNote, 'wave', 'CircleCheck', [desk, stay]],
      done: [t('You finished the lesson', 'أنهيت الدرس'), t('Focus has ended. You can rest now.', 'انتهى التركيز. يمكنك أن ترتاح الآن.'), 'well-done', 'Check', [desk]],
      ended: [t(account + ' ended Focus', 'أنهى الشخص البالغ التركيز'), endNote, 'wave', 'Unlock', [desk, stay]],
      saved: [t('Your work is saved', 'حُفظ عملك'), t('Focus has ended. You can come back later.', 'انتهى التركيز. يمكنك العودة لاحقًا.'), 'wave', 'CircleCheck', [desk]],
      home: [t('Put fractions on a number line', 'ضع الكسور على خط الأعداد'), t('Start when you’re ready.', 'ابدأ عندما تكون مستعدًا.'), 'fractions', 'BookOpen', [['start', 'ArrowRight', t('Start', 'ابدأ')]]],
      offline: [t('You’re offline', 'أنت غير متصل'), t('You can take a break. ' + time, 'يمكنك أخذ استراحة. ' + time), 'quiet', 'WifiOff', [verify]],
      reconnecting: [t('Checking your connection', 'نتحقق من اتصالك'), t('Your place is safe. You can rest while we check.', 'يمكنك الاستراحة بينما نتحقق من الاتصال.'), 'quiet', 'RefreshCw', [['lesson', 'RefreshCw', t('Check connection', 'التحقق من الاتصال')]]],
      unknown: [t('We couldn’t check Focus', 'تعذر التحقق من التركيز'), t('You can still use your tools or get help.', 'لا يزال بإمكانك استخدام أدواتك أو طلب المساعدة.'), 'quiet', 'CircleHelp', [verify]],
      degraded: [t('Focus works only inside the app', 'يعمل التركيز داخل التطبيق فقط'), t('Other apps are available. Your lesson stays here.', 'يمكنك استخدام التطبيقات الأخرى. يبقى الدرس هنا.'), 'quiet', 'Shield',
        [stay, [os === 'ios' ? 'setup' : 'pin', 'RefreshCw', t('Try setup again', 'إعادة الإعداد')]]],
      recovery: [t('Unlock with a nearby ' + word, 'فتح القفل بمساعدة شخص بالغ'),
        t('A saved recovery code works offline. Hand the device to your ' + word + '.', 'يعمل رمز الاستعادة المحفوظ دون اتصال. أعطِ الجهاز للشخص البالغ المسؤول عنك.'),
        'recovery', 'Unlock', [['!recovery', 'Unlock', t('Preview code check', 'معاينة التحقق من الرمز')], ['recover-failed', 'CircleAlert', t('Code rejected', 'رفض الرمز')]], 'recovery'],
      'recover-failed': [t('This code didn’t work', 'لم يعمل هذا الرمز'),
        t('Focus hasn’t ended. Ask your ' + word + ' to check the saved code.', 'لم ينتهِ التركيز. اطلب من الشخص البالغ التحقق من الرمز المحفوظ.'), 'quiet', 'CircleAlert', [tryRecovery]],
      unsupported: [t('Focus is unavailable here', 'التركيز غير متاح هنا'), t('You can use this device for your lesson without Focus.', 'يمكنك متابعة الدرس على هذا الجهاز دون التركيز.'), 'quiet', 'Smartphone', [stay, desk]],
      shield: [t('This app is paused', 'هذا التطبيق متوقف مؤقتًا'),
        t('You can use this app again when Focus ends.', 'يمكنك استخدام هذا التطبيق مجددًا عند انتهاء التركيز.'), 'shield', 'Shield',
        [['lesson', 'BookOpen', t('Return to lesson', 'العودة إلى الدرس')]], 'ios'],
      emergency: [t('Need help right now?', 'هل تحتاج إلى مساعدة الآن؟'),
        t('You can leave Focus to get help. You don’t need to wait for permission.', 'يمكنك الخروج لطلب المساعدة دون انتظار إذن.'), 'adult', 'HeartHandshake', [emergency, next], 'safety'],
      'emergency-off': [t('Focus ended for help', 'انتهى التركيز لطلب المساعدة'),
        t('Ask someone nearby for help. This preview can’t call or send a message.', 'اطلب المساعدة من شخص قريب. لا يمكن لهذه المعاينة إجراء اتصال أو إرسال رسالة.'),
        'adult', 'DoorOpen', [desk], 'safety'],
      'emergency-failed': [t('We can’t confirm the exit', 'تعذر تأكيد الخروج'),
        t('Find someone nearby now. Show them this screen.', 'اطلب المساعدة من شخص قريب فورًا وأرِه هذه الشاشة.'),
        'adult', 'TriangleAlert', [['emergency-off', 'DoorOpen', t('Try exit again', 'إعادة محاولة الخروج')], ['recovery', 'Unlock', t('Use recovery', 'الاستعادة')]], 'safety'],
      'pad-locked': [t('This tablet is locked to your lesson', 'هذا الجهاز اللوحي مقفل على درسك'),
        t('Other apps will be available when Focus ends.', 'ستتوفر التطبيقات الأخرى عند انتهاء التركيز.'), 'locked', 'Lock', [next]],
      'pad-pinned': [t('Your lesson is pinned', 'درسك مثبّت'),
        t('You can leave using this tablet’s unpin gesture.', 'يمكنك المغادرة باستخدام إيماءة إلغاء التثبيت على هذا الجهاز.'), 'pin', 'Pin', [next]],
      'pad-failed': [t('We couldn’t lock this tablet', 'تعذر قفل هذا الجهاز اللوحي'),
        t('Other apps can still open. You can keep working here.', 'لا يزال بإمكانك فتح التطبيقات الأخرى. يمكنك المتابعة هنا.'), 'quiet', 'CircleAlert', [stay]],
      'pad-access': [t('Sign in on this tablet', 'الدخول على هذا الجهاز اللوحي'),
        t('Your ' + word + ' uses their own account to end Focus.', 'يستخدم الشخص البالغ المسؤول عنك حسابه الخاص لإنهاء التركيز.'),
        'recovery', 'UserRound', [adultChoice, next], 'access'],
      calm: [t('Calm corner', 'ركن الهدوء'),
        t('Rest your hands. Breathe in and out at your own pace.', 'أرح يديك. خذ شهيقًا وزفيرًا بهدوء وبالوتيرة التي تناسبك.'), 'break', 'Leaf',
        [['!breath', 'Wind', t('Breathe with me', 'تنفّس معي')], back]],
      adult: [t('I need help', 'أحتاج إلى مساعدة'),
        t(needsHelp + ' No message has been sent.', 'أرِ هذه الشاشة لشخص قريب منك. لم تُرسل أي رسالة.'),
        'adult', 'Users', [back, ['!help', 'Send', t('Ask in Aivo', 'طلب المساعدة في التطبيق')]]],
      'adult-failed': [t('We couldn’t send for help', 'تعذر إرسال طلب المساعدة'),
        needsHelp, 'adult', 'CloudOff', [['adult', 'Users', t('Show my message', 'عرض رسالتي')], back]],
      board: [t('Talk board', 'لوحة التواصل'), t('Choose a message to show someone.', 'اختر رسالة لعرضها على شخص قريب.'), null, 'MessageSquare',
        [back], 'board'],
      break: [t('Take a break', 'خذ استراحة'), t('Your lesson can wait. Return when you’re ready.', 'يمكن للدرس أن ينتظر. عُد عندما تكون مستعدًا.'), 'break', 'Pause', [back]],
    };
    return { cards, status, ready, help, helpLabel, readOne, topics, pad, quiet, off, time, safe, older };
  }
  // The fraction and device drawings are confirmation cues, never assessment evidence.
  function illustration(ctx, pose, glyph) {
    if (!pose) return '';
    const { icon, grade, mode, ar } = ctx;
    const single = mode === 'pre' || mode === 'symbol';
    const device = ['locked', 'pin', 'setup', 'shield', 'recovery'].includes(pose);
    const quiet = mode === 'low';
    const character = !device && pose !== 'fractions';
    const coach = quiet ? 'quiet' : grade === 'teen' ? 'teen' : pose;
    const art = (kind, cls = '') => '<img aria-hidden="true" class="fl-coach ' + cls + '" alt="" src="data:image/svg+xml;base64,' + artwork[kind] + '">';
    const fraction = `<svg aria-hidden="true" class="fl-fraction" viewBox="0 0 372 250" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2">
      <path d="M52 176C42 121 92 48 214 47S377 132 326 180 61 235 52 176Z" stroke="var(--line)" stroke-dasharray="4 4" />
      <ellipse cx="184" cy="128" rx="173" ry="65" transform="rotate(-21 184 128)" stroke="var(--line)"/>
      <ellipse cx="177" cy="201" rx="75" ry="8" fill="var(--soft)" stroke="none"/>
      <g transform="rotate(-12 176 125)">
        <path d="M110 110V130a69 65 0 0 0 138 0v-20Z" fill="#e3e0ee" stroke="var(--edge)" />
        <path d="M179 45a69 65 0 1 0 69 65h-69Z" fill="white" stroke="var(--edge)"/>
        <path d="M179 45v150M110 110h138" stroke="var(--edge)"/>
        <path d="M190 30v69h70V83Z" fill="currentColor"/>
        <path d="M190 19v65h70a70 65 0 0 0-70-65Z" fill="var(--muted)"/>
      </g>
      <g transform="translate(23 52) rotate(-12)"><rect width="69" height="69" rx="13" fill="white" stroke="var(--line)"/>
        <circle cx="34" cy="34" r="21"/><path d="M34 34v-21a21 21 0 0 1 18.19 31.5Z" fill="currentColor"/><path d="M34 34 16 45"/>
      </g>
      <g transform="translate(239 167) rotate(9)" stroke-width="2.6"><rect width="124" height="55" rx="13" fill="white" stroke="var(--line)" stroke-width="1.5"/>
        <path d="M14 27H110M14 20v14M110 20v14M46 21v12"/><circle cx="78" cy="27" r="5" fill="currentColor"/>
      </g>
      <path d="M299 18c2 13 2 14 15 16-13 3-13 3-15 16-2-13-2-13-15-16 13-2 13-3 15-16ZM315 13v8m4-4h-8M82 197v13m-6-6h12" stroke-linecap="round"/>
    </svg>`;
    const artClass = 'fl-art' + (character ? ' fl-character' : '') + (single ? ' fl-single' : '');
    let visual;
    if (single) {
      visual = '<div class="fl-symbol">' + icon(glyph, 70) + '</div>' + art(grade === 'teen' ? 'teen' : character ? pose : 'pointing', 'fl-sidekick');
    } else if (quiet) {
      visual = character ? art(coach) : '<div class="fl-symbol">' + icon(glyph, 61) + '</div>';
    } else if (device) {
      visual = '<div class="fl-orbits"></div><div class="fl-device"><span>' + icon(glyph,50) + '</span><i></i><i></i></div>';
    } else if (character) {
      visual = '<div class="fl-orbits"></div>' + art(coach) + '<div class="fl-bubble">' + icon(glyph,36) + '</div>';
    } else {
      visual = fraction;
    }
    return '<figure class="' + artClass + '" aria-hidden="true">' + visual + '</figure>';
  }

  // Preserve the displayed mode on an in-sample detour. A fresh review URL always
  // starts from the named fixture, independent of the preceding example.
  function flow(ctx) {
    const { id } = ctx;
    const memory = temporary.navigate === id ? temporary.resume : null;
    temporary.navigate = null;
    // Pending requests, confirmed device modes and released sessions survive a
    // return to practice. A transition out of setup starts a new active lesson.
    const restore = memory && (supports.has(id) || (memory.returning && memory.back === id)
      || (['lesson','details'].includes(id) && !['start','pin','setup','home','reconnecting','shield','recovery','pad-access','emergency'].includes(memory.origin)));
    const from = restore ? memory : {};
    const key = from.origin || id;
    const ended = ['home','done','yes','time-up','ended','emergency-off','saved'].includes(key);
    return {
      origin: key,
      strict: ['strict','asked','waiting','already','no-adult','send-failed','not-yet','no-answer'].includes(key),
      tip: !ended && !['unsupported','pin','setup','start','degraded','pad-failed'].includes(key),
      back: supports.has(id) ? from.back || 'lesson' : id,
      focusTarget: memory?.focusTarget,
      ended, choice: ['start','home'].includes(id) ? undefined : memory?.choice,
    };
  }

  function render(ctx) {
    const { id, grade, t, ar, icon, logo, mode, os } = ctx;
    const text = lessonText(ctx);
    const { cards, help, status, ready, topics, pad, off, helpLabel, readOne, quiet } = text;
    const route = flow(ctx);
    temporary.source = route;
    const { origin, ended } = route;
    let [title, body, pose, glyph, actions, special] = cards[id];
    const pre = mode === 'pre', symbols = mode === 'symbol' || pre;
    const native = os !== 'web', compact = grade === 'early';
    const activeFocus = status[origin] || status[id] || ready;
    const isOff = activeFocus === off;
    const canCompare = route.strict || origin === 'degraded' || origin.startsWith('pad-') || isOff;
    const currentFocus = route.strict && id === 'lesson' ? (status[origin] || ready) : activeFocus;
    const chipIcon = isOff ? 'CircleCheck' : ['unknown','pad-failed','emergency-failed'].includes(origin) ? 'CircleAlert'
      : origin === 'offline' ? 'WifiOff' : origin === 'pad-pinned' ? 'Pin'
      : origin === 'pad-locked' ? 'Lock' : 'Focus';
    const detailRoute = canCompare && origin !== 'strict' ? origin : 'details';
    const chipAction = (id === 'lesson' && !isOff) ? detailRoute : '';
    const mirrored = { ArrowRight: 'ArrowLeft', ChevronRight: 'ChevronLeft', ArrowLeft: 'ArrowRight', ChevronLeft:'ChevronRight' };
    const pic = (glyph, size) => icon(ar && mirrored[glyph] || glyph, size);
    const button = (item, style = '', size = 24) => {
      const [to, sym, label] = item;
      const local = to.startsWith('!');
      const ico = pic(sym, symbols ? Math.max(38,size) : size);
      const forward = sym === 'ArrowRight' && !symbols;
      return `<button type="button" ${local ? 'data-fl="' + to.slice(1) + '"' : 'data-go="' + to + '"'} class="fl-button ${style}">${forward ? '' : ico}<span>${esc(label)}</span>${forward ? ico : ''}</button>`;
    };
    const head = `<header class="fl-bar">
      <div class="fl-brand">${logo}</div>
      ${chipAction ? `<button type="button" class="fl-pill" data-go="${chipAction}">${icon(chipIcon,25)}<span>${esc(currentFocus)}</span>${pic('ChevronRight',21)}</button>`
        : `<span role="status" class="fl-pill">${icon(chipIcon,24)}<span>${esc(currentFocus)}</span></span>`}
      <button class="fl-speak" data-fl="read" type="button" title="${readOne}" aria-label="${readOne}">${icon('Volume2',25)}<span>${readOne}</span></button>
    </header>`;
    const standaloneHelp = supports.has(id);
    const scan = mode === 'switch' ? `<div class="fl-scan">${icon('Focus',25)}
      <p>${t('Use the arrow keys to move. Press Enter or Space to choose.', 'استخدم الأسهم للتنقل، ثم اضغط على مفتاح الإدخال أو المسافة للاختيار.')}</p></div>` : '';
    const pending = ['asked','waiting','already','no-answer'].includes(origin);
    if (id === 'lesson') actions = [actions[0], [ended ? 'home' : pending ? 'already' : route.strict ? 'strict' : 'leave', 'LogOut', t('Leave','مغادرة')]];
    if (id === 'details' && route.strict) actions = [actions[0], ['strict', 'Hand', t('Ask to leave','طلب المغادرة')]];
    if (id === 'lesson' && pre) {
      title = t('Choose a point', 'اختر نقطة');
      body = t('You can explore each place on the line.', 'يمكنك استكشاف كل نقطة على الخط.');
    }
    if (id === 'adult' && ['no-adult','offline','unknown','emergency-failed','adult-failed'].includes(origin)) actions = [actions[0]];
    if (id === 'adult' && origin === 'no-adult') body = t('No one is connected. Show this message to someone nearby.', 'لا يوجد شخص مرتبط. أرِ هذه الرسالة لشخص قريب.');
    if (id === 'adult' && origin === 'offline') body = t('You’re offline. Show this to someone nearby.', 'أنت غير متصل. أرِ هذه الشاشة لشخص قريب.');
    if (id === 'details' && route.strict) body = cards.strict[1];
    const adultHand = t('For your ' + (text.older ? 'adult' : 'grown-up'), 'للشخص البالغ المسؤول عنك');
    const kicker = special === 'android' ? t('Android · System preview', 'أندرويد · معاينة النظام')
      : special === 'ios' ? t('iOS · System preview', 'iOS · معاينة النظام')
      : special === 'safety' ? t('Safety preview only', 'معاينة السلامة فقط')
      : special === 'access' || special === 'recovery' ? adultHand
      : id.startsWith('pad-') ? pad : standaloneHelp ? helpLabel : topics;
    const visibleTitle = symbols && id === 'start' ? t('Math','الرياضيات') : title;
    const lineLabels = ['0',t('Point A', 'النقطة أ'),t('Point B', 'النقطة ب'),'1'];
    const interactive = special === 'line'
      ? `<div class="fl-graph" role="group" aria-label="${t('Number line from zero to one','خط أعداد من صفر إلى واحد')}" dir="ltr">${['0',t('A','أ'),t('B','ب'),'1'].map((mark,i)=>`<button type="button" data-fl="point" data-point="${i}" aria-pressed="${route.choice === i}" aria-label="${lineLabels[i]}"><i></i><span>${mark}</span></button>`).join('')}</div>`
      : special === 'board'
        ? `<div class="fl-words">${[
          ['!phrase', 'Hand', t('I need help','أحتاج إلى مساعدة')],
          ['!phrase', 'Pause', t('I need a break','أحتاج إلى استراحة')],
          ['!phrase', 'Heart', t('Stay with me','ابقَ معي')],
          ['!phrase', 'Leaf', quiet],
        ].map(a=>button(a,'fl-word',33)).join('')}</div>`
        : special === 'recovery'
          ? `<div class="fl-sample">${icon('Shield',23)} ${t('Sample code only', 'رمز تجريبي فقط')}</div>`
          : '';
    const name = t('Focus choices', 'خيارات التركيز');
    const mainActions = actions.map((a,n)=>button(a,'fl-choice ' + (!n ? (['start','home'].includes(id) ? 'fl-start' : 'fl-main') : ''))).join('');
    const helpActions = help.filter(a => a[0] !== id && !actions.some(b => b[0] === a[0]));
    const multiple = pre && (actions.length > 1 || special === 'board' || special === 'line');
    const usePre = multiple ? button(['!more', 'ChevronRight', t('Next choice', 'الخيار التالي')],'fl-more') : '';
    const deviceActions = [];
    if (native && route.tip && !['emergency','emergency-failed','shield'].includes(id)) deviceActions.push(['emergency','HeartHandshake',t('Emergency help', 'مساعدة طارئة')]);
    if (native && ['details','leave','strict','offline','degraded','pad-locked','pad-pinned','recover-failed'].includes(id) && route.tip && id !== 'recover-failed') {
      deviceActions.push(['recovery','Unlock',t('Offline unlock','فتح دون اتصال')]);
    }
    if (os === 'pad' && ['details','leave','strict','pad-locked','pad-pinned'].includes(id)) {
      deviceActions.push(['pad-access','UserRound',status['pad-access']]);
    }
    const visual = illustration(ctx, pose, glyph);
    const preTitle = pre ? ' fl-audio-only' : '';
    return `<main class="learner fl-${mode} fl-${grade}" lang="${ar ? 'ar' : 'en'}" dir="${ar ? 'rtl' : 'ltr'}" data-fl-view="${id}">
      ${head}
      <div class="fl-column">${scan}
        <div class="fl-caption" role="status" hidden></div>
        <article class="fl-card ${visual ? '' : 'fl-center'} ${special ? 'fl-special-'+special : ''}" aria-labelledby="fl-title">
          <div class="fl-copy">
            <div class="fl-kicker">${icon((standaloneHelp || (special && special !== 'line')) ? glyph : 'BookOpen',23)}<span>${esc(kicker)}</span></div>
            <h1 id="fl-title" tabindex="-1" class="${preTitle}">${esc(visibleTitle)}</h1>
            <p class="fl-desc${pre ? ' fl-audio-only' : ''}">${esc(body)}</p>
            ${interactive}
            <div class="fl-feedback" role="status" hidden></div>
            <div class="fl-actions" role="group" aria-label="${name}">${mainActions}${usePre}</div>
          </div>
          ${visual}
        </article>
        ${id === 'shield' ? '' : `<section class="fl-help" aria-label="${helpLabel}">
          <h2>${standaloneHelp ? t('More ways to help', 'طرق أخرى للمساعدة') : helpLabel}</h2>
          <div class="fl-tools" data-count="${helpActions.length}">${helpActions.map(a => button(a,'fl-tool',27)).join('')}</div>
          ${deviceActions.length ? `<div class="fl-device-actions">${deviceActions.map(a => button(a,'fl-support')).join('')}</div>` : ''}
        </section>`}
      </div>
    </main>`;
  }
  function afterRender(ctx, root) {
    const main = root.querySelector('.learner');
    if (!main) return;
    const { id, t, mode, ar, go } = ctx;
    const session = temporary.source;
    const text = lessonText(ctx);
    const feedback = main.querySelector('.fl-feedback');
    const caption = main.querySelector('.fl-caption');
    const describe = (target, label) => { target.textContent = label; target.hidden = false; };
    const say = (label) => {
      const speech = window.speechSynthesis;
      // Do not submit learner text to a remote voice.
      const voice = speech?.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith(ar ? 'ar' : 'en'));
      if (!voice || !window.SpeechSynthesisUtterance) {
        describe(caption,t('No local voice available. ', 'لا يوجد صوت محلي متاح. ') + label);
        return;
      }
      const utterance = new SpeechSynthesisUtterance(label);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = ctx.grade === 'early' ? 0.84 : 0.96;
      utterance.onerror = err => {
        if (main.isConnected && !['interrupted','canceled'].includes(err.error)) describe(caption,label);
      };
      speech.cancel();
      caption.hidden = true;
      speech.speak(utterance);
    };
    const choices = [...main.querySelectorAll('.fl-choice')];
    const phrases = [...main.querySelectorAll('.fl-word')];
    const points = [...main.querySelectorAll('[data-point]')];
    const actualChoices = phrases.length ? phrases : points.length ? points : choices;
    let position = 0, reviewed = false, breath = 0;
    const enabled = () => [...main.querySelectorAll('button')].filter(b=>!b.hidden && !b.disabled);
    const preChoices = (speak = false) => {
      actualChoices.forEach((b,index)=> {
        if (points.length) {
          b.tabIndex = index === position ? 0 : -1;
          b.disabled = index !== position;
          b.dataset.current = index === position;
        } else b.hidden = index !== position;
      });
      const active = actualChoices[position];
      if (speak) say(active.getAttribute('aria-label') || active.textContent);
    };
    if (mode === 'pre') preChoices();
    if (mode === 'switch') {
      enabled().forEach((b,index)=>{
        const n = document.createElement('span');
        n.className = 'fl-number';
        n.setAttribute('aria-hidden','true');
        n.dataset.order = String(index+1);
        b.append(n);
      });
    }
    const prep = (to, anchor) => {
      temporary.navigate = to;
      const back = supports.has(to) ? (supports.has(id) ? session.back : id) : to;
      temporary.resume = { ...session, back, focusTarget:anchor, returning:supports.has(id) };
    };
    const jump = (to,anchor) => { prep(to,anchor); go(to); };
    const listen = event => {
      const btn = event.target.closest('button');
      if (!btn || !main.contains(btn)) return;
      if (btn.dataset.go) {
        prep(btn.dataset.go);
        return;
      }
      const note = msg => describe(feedback,msg);
      switch(btn.dataset.fl) {
        case 'read':
          say([main.querySelector('h1').textContent, main.querySelector('.fl-desc').textContent, feedback.textContent].filter(Boolean).join('. '));
          break;
        case 'back': jump(session.back, id); break;
        case 'point':
          session.choice = Number(btn.dataset.point);
          points.forEach(b => b.setAttribute('aria-pressed', b === btn));
          reviewed = false;
          feedback.hidden = true;
          feedback.textContent = '';
          choices[0].querySelector('span').textContent = t('Review my choice','مراجعة اختياري');
          break;
        case 'choose':
          if (reviewed) { jump('done'); break; }
          if (session.choice === undefined) {
            note(t('Pick a point on the line first.', 'اختر نقطة على الخط أولًا.'));
            points[position]?.focus();
            break;
          }
          reviewed = true;
          note(t('You chose ', 'اخترت ') + points[session.choice].getAttribute('aria-label') + t('. You can change your choice.', '. يمكنك تغيير اختيارك.'));
          btn.querySelector('span').textContent = t('Finish practice', 'إنهاء التدريب');
          break;
        case 'phrase': {
          const words = btn.querySelector('span').textContent;
          phrases.forEach(b=>b.setAttribute('aria-pressed',b===btn));
          note(words);
          say(words);
          break;
        }
        case 'more':
          position = (position+1) % actualChoices.length;
          preChoices(true);
          if (points.length) points[position].focus();
          break;
        case 'breath':
          note([t('Breathe in gently.', 'خذ شهيقًا برفق.'),t('Let the air out slowly.', 'أخرج الهواء ببطء.')][breath % 2]);
          breath++;
          btn.querySelector('span').textContent = breath % 2 ? t('Breathe out', 'زفير') : t('Breathe in', 'شهيق');
          break;
        case 'help':
          note(t('Help request saved in this preview. Nobody has been contacted.', 'حُفظ طلب المساعدة في هذه المعاينة. لم يتم الاتصال بأي شخص.'));
          btn.disabled = true;
          break;
        case 'sign-in':
        case 'recovery':
          if (btn.dataset.checked) { jump('ended'); break; }
          note(t('Sample approved. No real account or code was used.', 'تم قبول العينة. لم يُستخدم حساب أو رمز حقيقي.'));
          btn.dataset.checked = 'yes';
          btn.querySelector('span').textContent = t('End Focus', 'إنهاء التركيز');
          break;
      }
    };
    const keys = event => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
      if (event.key === 'Escape' && supports.has(id)) {
        event.preventDefault(); jump(session.back,id); return;
      }
      if (event.key === 'Escape' && ['leave','details','strict'].includes(id)) {
        event.preventDefault(); jump('lesson',id); return;
      }
      if (mode !== 'switch') return;
      const step = {ArrowDown:1,ArrowUp:-1,ArrowLeft:ar?1:-1,ArrowRight:ar?-1:1}[event.key];
      if (!step) return;
      event.preventDefault();
      const candidates = enabled();
      const previous = candidates.indexOf(document.activeElement);
      candidates[previous < 0 ? 0 : (previous + step + candidates.length) % candidates.length].focus();
    };
    main.addEventListener('click', listen);
    main.addEventListener('keydown', keys);
    const target = session.focusTarget ? main.querySelector('[data-go="' + session.focusTarget + '"]') : null;
    if (target) target.focus();
    else if (mode === 'switch') enabled()[0]?.focus({preventScroll:true});
    else if (mode === 'pre') (actualChoices[position] || choices[0])?.focus({preventScroll:true});
    else if (['leave','strict','details'].includes(id) || supports.has(id)) main.querySelector('h1').focus({preventScroll:true});
    return () => {
      main.removeEventListener('click', listen);
      main.removeEventListener('keydown', keys);
      if (window.speechSynthesis?.speaking) window.speechSynthesis.cancel();
    };
  }
  const artwork = {
    "adult": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNMjEwIDIxMUMyMjYgMjI0IDI0NiAyMTYgMjU5IDIwMkMyNzMgMTg2IDI5MiAxODkgMjkxIDIwNkMyOTEgMjI0IDI2MyAyNTQgMjIyIDI1NFoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTIyMSAyNDJDMjUxIDI0NiAyODQgMjE4IDI4OCAyMDNDMjkxIDIyNiAyNTEgMjU1IDIyMSAyNTFaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPC9nPgo8cGF0aCBkPSJNMTA3IDI2M0MxMDUgMjgwIDExMSAzMDMgMTI3IDMwNEMxNDQgMzA2IDE0OSAyOTEgMTQ5IDI3MloiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTExMCAyNzVRMTMwIDI4NCAxNDYgMjg0TDE0NCAyODlRMTI0IDI4OSAxMTEgMjgzWiIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDMyMCAwKSBzY2FsZSgtMSAxKSI+CjxwYXRoIGQ9Ik0xMDcgMjYzQzEwNSAyODAgMTExIDMwMyAxMjcgMzA0QzE0NCAzMDYgMTQ5IDI5MSAxNDkgMjcyWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTEwIDI3NVExMzAgMjg0IDE0NiAyODRMMTQ0IDI4OVExMjQgMjg5IDExMSAyODNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPC9nPgo8cGF0aCBkPSJNMTA1IDE5NkM5OSAyMTIgOTAgMjMyIDk2IDI1NUMxMDIgMjc3IDEyMCAyODQgMTU5IDI4NEMxOTcgMjg0IDIxOSAyNzcgMjI0IDI1NEMyMjggMjM0IDIyMCAyMTEgMjE0IDE5NVoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTEwMSAyMTlDMTMzIDIyNSAxODcgMjI2IDIxOSAyMTdMMjEzIDE5N0gxMDZaIiBmaWxsPSIjRDhEMUYyIiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTk3IDIzNUM5OCAyNTkgMTE0IDI3MSAxNTggMjcxQzIwMCAyNzEgMjE3IDI2NCAyMjMgMjQwQzIyNCAyNjggMjA1IDI4MiAxNTkgMjgyQzExNyAyODIgOTYgMjc2IDk3IDIzNSIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDAgMCkgcm90YXRlKDIuOCAxNjAgMTQ4KSI+CjxwYXRoIGQ9Ik0xNTcgMzNDMTc3IDIxIDIxMSAyMyAyMzcgNDhDMjUyIDYzIDI1OCA3OSAyNTggMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iMTYiLz4KPHBhdGggZD0iTTE1NyAzM0MxNzcgMjEgMjExIDIzIDIzNyA0OEMyNTIgNjMgMjU4IDc5IDI1OCAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQyQzhDMSIgc3Ryb2tlLXdpZHRoPSI4LjIiLz4KPHBhdGggZD0iTTgzIDIwNEM1MCAyMDEgMTYgMTg1IDE2IDE0N0MxNiAxMjAgMzIgMTAyIDU2IDkzQzY4IDg5IDY5IDgzIDcwIDY5QzcxIDM3IDkxIDE1IDEyNCAxNUMxNTMgMTUgMTcwIDMxIDE4NiA0OUMxOTQgNTggMjAxIDU3IDIxMiA1NEMyNDIgNDUgMjY2IDYwIDI3MSA5MUMyNzMgMTA1IDI4MSAxMDggMjkxIDExOEMzMDEgMTI4IDMwNCAxMzkgMzA0IDE1NEMzMDQgMTgzIDI4MiAyMDIgMjUxIDIwMkMyMzMgMjAyIDIxNiAyMDkgMTYyIDIwOUMxMjYgMjA5IDEwNCAyMDcgODMgMjA0WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik0xOSAxNDNDMjQgMTc0IDQ1IDE4NyA4NCAxOTBDMTMwIDE5NiAxODYgMTk2IDIyMiAxOTFDMjQxIDE4OCAyNDYgMTkxIDI1OSAxODhDMjgwIDE4NCAyOTUgMTczIDMwMSAxNDZDMzA1IDE4MSAyODIgMjAwIDI1MSAyMDBDMjMyIDIwMCAyMTEgMjA3IDE2MiAyMDdDMTMwIDIwNyAxMDIgMjA1IDgzIDIwMkM0NSAxOTkgMTQgMTgxIDE5IDE0M1oiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNODMgMjA0QzUwIDIwMSAxNiAxODUgMTYgMTQ3QzE2IDEyMCAzMiAxMDIgNTYgOTNDNjggODkgNjkgODMgNzAgNjlDNzEgMzcgOTEgMTUgMTI0IDE1QzE1MyAxNSAxNzAgMzEgMTg2IDQ5QzE5NCA1OCAyMDEgNTcgMjEyIDU0QzI0MiA0NSAyNjYgNjAgMjcxIDkxQzI3MyAxMDUgMjgxIDEwOCAyOTEgMTE4QzMwMSAxMjggMzA0IDEzOSAzMDQgMTU0QzMwNCAxODMgMjgyIDIwMiAyNTEgMjAyQzIzMyAyMDIgMjE2IDIwOSAxNjIgMjA5QzEyNiAyMDkgMTA0IDIwNyA4MyAyMDRaIiBmaWxsPSJub25lIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxlbGxpcHNlIGN4PSIxMDAiIGN5PSIxNDQiIHJ4PSIxNS41IiByeT0iMTMuNSIgZmlsbD0iI0Y4QjVCQyIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjIxMiIgY3k9IjE0NCIgcng9IjE1LjUiIHJ5PSIxMy41IiBmaWxsPSIjRjhCNUJDIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTI0IiBjeT0iMTIzIiByeD0iOC41IiByeT0iMTEuOCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjEyNi40IiBjeT0iMTE3LjciIHJ4PSIyLjkiIHJ5PSIzIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTg4IiBjeT0iMTIzIiByeD0iOC41IiByeT0iMTEuOCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjE5MC40IiBjeT0iMTE3LjciIHJ4PSIyLjkiIHJ5PSIzIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8cGF0aCBkPSJNMTQ3IDEzOHE5IDcgMTggMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjQuNyIvPgo8cGF0aCBkPSJNMTEyIDEwMlExMTkgMTAzIDEyNSA5N00xODUgOTdRMTkzIDEwMyAyMDAgMTAyIiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iMy43Ii8+CjxwYXRoIGQ9Ik0yMzggNDlDMjU0IDY2IDI1OCA4NCAyNTkgMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM2MzMxQzgiIHN0cm9rZS13aWR0aD0iMTIiLz4KPHBhdGggZD0iTTI1NCAxNTBRMjM2IDE3NyAxOTYgMTc1IiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iNS42Ii8+CjxwYXRoIGQ9Ik0xODggMTY4SDE5OUMyMDggMTY4IDIwOCAxODIgMTk5IDE4MkgxODhDMTc5IDE4MiAxNzkgMTY4IDE4OCAxNjhaIiBmaWxsPSIjMjgyMzNGIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iMS4yIi8+CjxwYXRoIGQ9Ik0xODggMTcwSDE5OFEyMDEgMTcwIDIwMSAxNzNIMTg2UTE4NiAxNzEgMTg4IDE3MFoiIGZpbGw9IiM3MzY2ODkiIHN0cm9rZT0ibm9uZSIvPgo8ZWxsaXBzZSBjeD0iMjU5IiBjeT0iMTI4IiByeD0iMjMiIHJ5PSIyOSIgZmlsbD0iIzQyQzhDMSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuMiIvPgo8cGF0aCBkPSJNMjM5IDEzMEMyNDEgMTQ1IDI1MSAxNTEgMjYyIDE1MEMyNjkgMTQ5IDI3NiAxNDQgMjc5IDEzNkMyNzYgMTUwIDI2NyAxNTUgMjU4IDE1NUMyNDkgMTU1IDI0MSAxNDggMjM5IDEzMCIgZmlsbD0iIzE0N0Q4MCIgc3Ryb2tlPSJub25lIi8+CjxlbGxpcHNlIGN4PSIyNjciIGN5PSIxMjYiIHJ4PSIxNCIgcnk9IjE5IiBmaWxsPSIjOTdFOURGIiBzdHJva2U9IiMxNDdEODAiIHN0cm9rZS13aWR0aD0iMi44Ii8+CjwvZz4KPHBhdGggZD0iTTEzOSAyMjNRMTM5IDIxNSAxNDcgMjE1SDE3N1ExODUgMjE1IDE4NSAyMjNWMjYzUTE4NSAyNzEgMTc3IDI3MUgxNDdRMTM5IDI3MSAxMzkgMjYzWiIgZmlsbD0iIzk3RTlERiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjMuNyIvPgo8ZWxsaXBzZSBjeD0iMTYyIiBjeT0iMjM0IiByeD0iNy44IiByeT0iNy44IiBmaWxsPSIjMjgyMzNGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8cGF0aCBkPSJNMTQ4IDI1OFExNDggMjQ2IDE2MiAyNDZRMTc2IDI0NiAxNzYgMjU4WiIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDMyMCAwKSBzY2FsZSgtMSAxKSI+CjxwYXRoIGQ9Ik0xMDcgMjI1QzkyIDIxNiA3OCAyMzAgODUgMjQ2QzkxIDI2MCAxMTYgMjY1IDEzNSAyNTZDMTUyIDI0OCAxNDUgMjMwIDEyOCAyMzJDMTIxIDIzMyAxMTUgMjI5IDEwNyAyMjVaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjwvZz4KPC9zdmc+Cg==",
    "break": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgwIDI1KSBzY2FsZSgxIC45MSkiPgo8cGF0aCBkPSJNMTA1IDE5NkM5OSAyMTIgOTAgMjMyIDk2IDI1NUMxMDIgMjc3IDEyMCAyODQgMTU5IDI4NEMxOTcgMjg0IDIxOSAyNzcgMjI0IDI1NEMyMjggMjM0IDIyMCAyMTEgMjE0IDE5NVoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTEwMSAyMTlDMTMzIDIyNSAxODcgMjI2IDIxOSAyMTdMMjEzIDE5N0gxMDZaIiBmaWxsPSIjRDhEMUYyIiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTk3IDIzNUM5OCAyNTkgMTE0IDI3MSAxNTggMjcxQzIwMCAyNzEgMjE3IDI2NCAyMjMgMjQwQzIyNCAyNjggMjA1IDI4MiAxNTkgMjgyQzExNyAyODIgOTYgMjc2IDk3IDIzNSIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjwvZz4KPHBhdGggZD0iTTE0NyAyNzdDMTQzIDMwOSA4OCAyOTggOTAgMjczQzkxIDI0NyAxNTAgMjUxIDE0NyAyNzdaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDMyMCAwKSBzY2FsZSgtMSAxKSI+CjxwYXRoIGQ9Ik0xNDcgMjc3QzE0MyAzMDkgODggMjk4IDkwIDI3M0M5MSAyNDcgMTUwIDI1MSAxNDcgMjc3WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8L2c+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDAgOSkgcm90YXRlKDAgMTYwIDE0OCkiPgo8cGF0aCBkPSJNMTU3IDMzQzE3NyAyMSAyMTEgMjMgMjM3IDQ4QzI1MiA2MyAyNTggNzkgMjU4IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjE2Ii8+CjxwYXRoIGQ9Ik0xNTcgMzNDMTc3IDIxIDIxMSAyMyAyMzcgNDhDMjUyIDYzIDI1OCA3OSAyNTggMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM0MkM4QzEiIHN0cm9rZS13aWR0aD0iOC4yIi8+CjxwYXRoIGQ9Ik04MyAyMDRDNTAgMjAxIDE2IDE4NSAxNiAxNDdDMTYgMTIwIDMyIDEwMiA1NiA5M0M2OCA4OSA2OSA4MyA3MCA2OUM3MSAzNyA5MSAxNSAxMjQgMTVDMTUzIDE1IDE3MCAzMSAxODYgNDlDMTk0IDU4IDIwMSA1NyAyMTIgNTRDMjQyIDQ1IDI2NiA2MCAyNzEgOTFDMjczIDEwNSAyODEgMTA4IDI5MSAxMThDMzAxIDEyOCAzMDQgMTM5IDMwNCAxNTRDMzA0IDE4MyAyODIgMjAyIDI1MSAyMDJDMjMzIDIwMiAyMTYgMjA5IDE2MiAyMDlDMTI2IDIwOSAxMDQgMjA3IDgzIDIwNFoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNMTkgMTQzQzI0IDE3NCA0NSAxODcgODQgMTkwQzEzMCAxOTYgMTg2IDE5NiAyMjIgMTkxQzI0MSAxODggMjQ2IDE5MSAyNTkgMTg4QzI4MCAxODQgMjk1IDE3MyAzMDEgMTQ2QzMwNSAxODEgMjgyIDIwMCAyNTEgMjAwQzIzMiAyMDAgMjExIDIwNyAxNjIgMjA3QzEzMCAyMDcgMTAyIDIwNSA4MyAyMDJDNDUgMTk5IDE0IDE4MSAxOSAxNDNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTgzIDIwNEM1MCAyMDEgMTYgMTg1IDE2IDE0N0MxNiAxMjAgMzIgMTAyIDU2IDkzQzY4IDg5IDY5IDgzIDcwIDY5QzcxIDM3IDkxIDE1IDEyNCAxNUMxNTMgMTUgMTcwIDMxIDE4NiA0OUMxOTQgNTggMjAxIDU3IDIxMiA1NEMyNDIgNDUgMjY2IDYwIDI3MSA5MUMyNzMgMTA1IDI4MSAxMDggMjkxIDExOEMzMDEgMTI4IDMwNCAxMzkgMzA0IDE1NEMzMDQgMTgzIDI4MiAyMDIgMjUxIDIwMkMyMzMgMjAyIDIxNiAyMDkgMTYyIDIwOUMxMjYgMjA5IDEwNCAyMDcgODMgMjA0WiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8ZWxsaXBzZSBjeD0iOTUiIGN5PSIxNDciIHJ4PSIxNS41IiByeT0iMTMuNSIgZmlsbD0iI0Y4QjVCQyIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjIwNyIgY3k9IjE0NyIgcng9IjE1LjUiIHJ5PSIxMy41IiBmaWxsPSIjRjhCNUJDIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8cGF0aCBkPSJNMTA5IDEyNnExMCAxMiAyMCAwIiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iNS42Ii8+CjxwYXRoIGQ9Ik0xNzMgMTI2cTEwIDEyIDIwIDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSI1LjYiLz4KPHBhdGggZD0iTTE0MiAxNDFxOSA3IDE4IDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSI0LjciLz4KPHBhdGggZD0iTTIzOCA0OUMyNTQgNjYgMjU4IDg0IDI1OSAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzYzMzFDOCIgc3Ryb2tlLXdpZHRoPSIxMiIvPgo8cGF0aCBkPSJNMjU0IDE1MFEyMzYgMTc3IDE5NiAxNzUiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSI1LjYiLz4KPHBhdGggZD0iTTE4OCAxNjhIMTk5QzIwOCAxNjggMjA4IDE4MiAxOTkgMTgySDE4OEMxNzkgMTgyIDE3OSAxNjggMTg4IDE2OFoiIGZpbGw9IiMyODIzM0YiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSIxLjIiLz4KPHBhdGggZD0iTTE4OCAxNzBIMTk4UTIwMSAxNzAgMjAxIDE3M0gxODZRMTg2IDE3MSAxODggMTcwWiIgZmlsbD0iIzczNjY4OSIgc3Ryb2tlPSJub25lIi8+CjxlbGxpcHNlIGN4PSIyNTkiIGN5PSIxMjgiIHJ4PSIyMyIgcnk9IjI5IiBmaWxsPSIjNDJDOEMxIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC4yIi8+CjxwYXRoIGQ9Ik0yMzkgMTMwQzI0MSAxNDUgMjUxIDE1MSAyNjIgMTUwQzI2OSAxNDkgMjc2IDE0NCAyNzkgMTM2QzI3NiAxNTAgMjY3IDE1NSAyNTggMTU1QzI0OSAxNTUgMjQxIDE0OCAyMzkgMTMwIiBmaWxsPSIjMTQ3RDgwIiBzdHJva2U9Im5vbmUiLz4KPGVsbGlwc2UgY3g9IjI2NyIgY3k9IjEyNiIgcng9IjE0IiByeT0iMTkiIGZpbGw9IiM5N0U5REYiIHN0cm9rZT0iIzE0N0Q4MCIgc3Ryb2tlLXdpZHRoPSIyLjgiLz4KPC9nPgo8cGF0aCBkPSJNOTMgMjIxQzgzIDIzMiA4OSAyNTMgMTEwIDI2MkMxMzAgMjcwIDE2NCAyNjQgMTYwIDI0OUMxNTYgMjM3IDEzOSAyNDIgMTI4IDIzM0MxMTQgMjIwIDEwMyAyMTEgOTMgMjIxWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNOTMgMjIxQzgzIDIzMiA4OSAyNTMgMTEwIDI2MkMxMzAgMjcwIDE2NCAyNjQgMTYwIDI0OUMxNTYgMjM3IDEzOSAyNDIgMTI4IDIzM0MxMTQgMjIwIDEwMyAyMTEgOTMgMjIxWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8L2c+Cjwvc3ZnPgo=",
    "quiet": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDcgMjYzQzEwNSAyODAgMTExIDMwMyAxMjcgMzA0QzE0NCAzMDYgMTQ5IDI5MSAxNDkgMjcyWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTEwIDI3NVExMzAgMjg0IDE0NiAyODRMMTQ0IDI4OVExMjQgMjg5IDExMSAyODNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzIwIDApIHNjYWxlKC0xIDEpIj4KPHBhdGggZD0iTTEwNyAyNjNDMTA1IDI4MCAxMTEgMzAzIDEyNyAzMDRDMTQ0IDMwNiAxNDkgMjkxIDE0OSAyNzJaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxwYXRoIGQ9Ik0xMTAgMjc1UTEzMCAyODQgMTQ2IDI4NEwxNDQgMjg5UTEyNCAyODkgMTExIDI4M1oiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDUgMTk2Qzk5IDIxMiA5MCAyMzIgOTYgMjU1QzEwMiAyNzcgMTIwIDI4NCAxNTkgMjg0QzE5NyAyODQgMjE5IDI3NyAyMjQgMjU0QzIyOCAyMzQgMjIwIDIxMSAyMTQgMTk1WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTAxIDIxOUMxMzMgMjI1IDE4NyAyMjYgMjE5IDIxN0wyMTMgMTk3SDEwNloiIGZpbGw9IiNEOEQxRjIiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNOTcgMjM1Qzk4IDI1OSAxMTQgMjcxIDE1OCAyNzFDMjAwIDI3MSAyMTcgMjY0IDIyMyAyNDBDMjI0IDI2OCAyMDUgMjgyIDE1OSAyODJDMTE3IDI4MiA5NiAyNzYgOTcgMjM1IiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMCAwKSByb3RhdGUoMCAxNjAgMTQ4KSI+CjxwYXRoIGQ9Ik0xNTcgMzNDMTc3IDIxIDIxMSAyMyAyMzcgNDhDMjUyIDYzIDI1OCA3OSAyNTggMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iMTYiLz4KPHBhdGggZD0iTTE1NyAzM0MxNzcgMjEgMjExIDIzIDIzNyA0OEMyNTIgNjMgMjU4IDc5IDI1OCAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQyQzhDMSIgc3Ryb2tlLXdpZHRoPSI4LjIiLz4KPHBhdGggZD0iTTgzIDIwNEM1MCAyMDEgMTYgMTg1IDE2IDE0N0MxNiAxMjAgMzIgMTAyIDU2IDkzQzY4IDg5IDY5IDgzIDcwIDY5QzcxIDM3IDkxIDE1IDEyNCAxNUMxNTMgMTUgMTcwIDMxIDE4NiA0OUMxOTQgNTggMjAxIDU3IDIxMiA1NEMyNDIgNDUgMjY2IDYwIDI3MSA5MUMyNzMgMTA1IDI4MSAxMDggMjkxIDExOEMzMDEgMTI4IDMwNCAxMzkgMzA0IDE1NEMzMDQgMTgzIDI4MiAyMDIgMjUxIDIwMkMyMzMgMjAyIDIxNiAyMDkgMTYyIDIwOUMxMjYgMjA5IDEwNCAyMDcgODMgMjA0WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik04MyAyMDRDNTAgMjAxIDE2IDE4NSAxNiAxNDdDMTYgMTIwIDMyIDEwMiA1NiA5M0M2OCA4OSA2OSA4MyA3MCA2OUM3MSAzNyA5MSAxNSAxMjQgMTVDMTUzIDE1IDE3MCAzMSAxODYgNDlDMTk0IDU4IDIwMSA1NyAyMTIgNTRDMjQyIDQ1IDI2NiA2MCAyNzEgOTFDMjczIDEwNSAyODEgMTA4IDI5MSAxMThDMzAxIDEyOCAzMDQgMTM5IDMwNCAxNTRDMzA0IDE4MyAyODIgMjAyIDI1MSAyMDJDMjMzIDIwMiAyMTYgMjA5IDE2MiAyMDlDMTI2IDIwOSAxMDQgMjA3IDgzIDIwNFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPGVsbGlwc2UgY3g9IjExOSIgY3k9IjEyOSIgcng9IjciIHJ5PSIxMCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjE4MyIgY3k9IjEyOSIgcng9IjciIHJ5PSIxMCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPHBhdGggZD0iTTE0MiAxNDRxOSA3IDE4IDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSI0LjciLz4KPHBhdGggZD0iTTIzOCA0OUMyNTQgNjYgMjU4IDg0IDI1OSAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzYzMzFDOCIgc3Ryb2tlLXdpZHRoPSIxMCIvPgo8cGF0aCBkPSJNMjU0IDE1MFEyMzYgMTc3IDE5NiAxNzUiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSI1LjYiLz4KPHBhdGggZD0iTTE4OCAxNjhIMTk5QzIwOCAxNjggMjA4IDE4MiAxOTkgMTgySDE4OEMxNzkgMTgyIDE3OSAxNjggMTg4IDE2OFoiIGZpbGw9IiMyODIzM0YiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSIxLjIiLz4KPGVsbGlwc2UgY3g9IjI1OSIgY3k9IjEyOCIgcng9IjIzIiByeT0iMjkiIGZpbGw9IiM0MkM4QzEiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjIiLz4KPGVsbGlwc2UgY3g9IjI2NyIgY3k9IjEyNiIgcng9IjE0IiByeT0iMTkiIGZpbGw9IiM5N0U5REYiIHN0cm9rZT0iIzE0N0Q4MCIgc3Ryb2tlLXdpZHRoPSIyLjgiLz4KPC9nPgo8L3N2Zz4K",
    "listening": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNMTA3IDI2M0MxMDUgMjgwIDExMSAzMDMgMTI3IDMwNEMxNDQgMzA2IDE0OSAyOTEgMTQ5IDI3MloiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTExMCAyNzVRMTMwIDI4NCAxNDYgMjg0TDE0NCAyODlRMTI0IDI4OSAxMTEgMjgzWiIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDMyMCAwKSBzY2FsZSgtMSAxKSI+CjxwYXRoIGQ9Ik0xMDcgMjYzQzEwNSAyODAgMTExIDMwMyAxMjcgMzA0QzE0NCAzMDYgMTQ5IDI5MSAxNDkgMjcyWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTEwIDI3NVExMzAgMjg0IDE0NiAyODRMMTQ0IDI4OVExMjQgMjg5IDExMSAyODNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPC9nPgo8cGF0aCBkPSJNMTA1IDE5NkM5OSAyMTIgOTAgMjMyIDk2IDI1NUMxMDIgMjc3IDEyMCAyODQgMTU5IDI4NEMxOTcgMjg0IDIxOSAyNzcgMjI0IDI1NEMyMjggMjM0IDIyMCAyMTEgMjE0IDE5NVoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTEwMSAyMTlDMTMzIDIyNSAxODcgMjI2IDIxOSAyMTdMMjEzIDE5N0gxMDZaIiBmaWxsPSIjRDhEMUYyIiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTk3IDIzNUM5OCAyNTkgMTE0IDI3MSAxNTggMjcxQzIwMCAyNzEgMjE3IDI2NCAyMjMgMjQwQzIyNCAyNjggMjA1IDI4MiAxNTkgMjgyQzExNyAyODIgOTYgMjc2IDk3IDIzNSIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDAgMCkgcm90YXRlKDYgMTYwIDE0OCkiPgo8cGF0aCBkPSJNMTU3IDMzQzE3NyAyMSAyMTEgMjMgMjM3IDQ4QzI1MiA2MyAyNTggNzkgMjU4IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjE2Ii8+CjxwYXRoIGQ9Ik0xNTcgMzNDMTc3IDIxIDIxMSAyMyAyMzcgNDhDMjUyIDYzIDI1OCA3OSAyNTggMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM0MkM4QzEiIHN0cm9rZS13aWR0aD0iOC4yIi8+CjxwYXRoIGQ9Ik04MyAyMDRDNTAgMjAxIDE2IDE4NSAxNiAxNDdDMTYgMTIwIDMyIDEwMiA1NiA5M0M2OCA4OSA2OSA4MyA3MCA2OUM3MSAzNyA5MSAxNSAxMjQgMTVDMTUzIDE1IDE3MCAzMSAxODYgNDlDMTk0IDU4IDIwMSA1NyAyMTIgNTRDMjQyIDQ1IDI2NiA2MCAyNzEgOTFDMjczIDEwNSAyODEgMTA4IDI5MSAxMThDMzAxIDEyOCAzMDQgMTM5IDMwNCAxNTRDMzA0IDE4MyAyODIgMjAyIDI1MSAyMDJDMjMzIDIwMiAyMTYgMjA5IDE2MiAyMDlDMTI2IDIwOSAxMDQgMjA3IDgzIDIwNFoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNMTkgMTQzQzI0IDE3NCA0NSAxODcgODQgMTkwQzEzMCAxOTYgMTg2IDE5NiAyMjIgMTkxQzI0MSAxODggMjQ2IDE5MSAyNTkgMTg4QzI4MCAxODQgMjk1IDE3MyAzMDEgMTQ2QzMwNSAxODEgMjgyIDIwMCAyNTEgMjAwQzIzMiAyMDAgMjExIDIwNyAxNjIgMjA3QzEzMCAyMDcgMTAyIDIwNSA4MyAyMDJDNDUgMTk5IDE0IDE4MSAxOSAxNDNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTgzIDIwNEM1MCAyMDEgMTYgMTg1IDE2IDE0N0MxNiAxMjAgMzIgMTAyIDU2IDkzQzY4IDg5IDY5IDgzIDcwIDY5QzcxIDM3IDkxIDE1IDEyNCAxNUMxNTMgMTUgMTcwIDMxIDE4NiA0OUMxOTQgNTggMjAxIDU3IDIxMiA1NEMyNDIgNDUgMjY2IDYwIDI3MSA5MUMyNzMgMTA1IDI4MSAxMDggMjkxIDExOEMzMDEgMTI4IDMwNCAxMzkgMzA0IDE1NEMzMDQgMTgzIDI4MiAyMDIgMjUxIDIwMkMyMzMgMjAyIDIxNiAyMDkgMTYyIDIwOUMxMjYgMjA5IDEwNCAyMDcgODMgMjA0WiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8ZWxsaXBzZSBjeD0iOTkiIGN5PSIxNDciIHJ4PSIxNS41IiByeT0iMTMuNSIgZmlsbD0iI0Y4QjVCQyIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjIxMSIgY3k9IjE0NyIgcng9IjE1LjUiIHJ5PSIxMy41IiBmaWxsPSIjRjhCNUJDIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTIzIiBjeT0iMTI2IiByeD0iOC41IiByeT0iMTEuOCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjEyNS40IiBjeT0iMTIwLjciIHJ4PSIyLjkiIHJ5PSIzIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTg3IiBjeT0iMTI2IiByeD0iOC41IiByeT0iMTEuOCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjE4OS40IiBjeT0iMTIwLjciIHJ4PSIyLjkiIHJ5PSIzIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8cGF0aCBkPSJNMTQ2IDE0MXE5IDcgMTggMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjQuNyIvPgo8cGF0aCBkPSJNMTc5IDEwMnE4LTYgMTcgMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjMuNyIvPgo8cGF0aCBkPSJNMjM4IDQ5QzI1NCA2NiAyNTggODQgMjU5IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNjMzMUM4IiBzdHJva2Utd2lkdGg9IjEyIi8+CjxwYXRoIGQ9Ik0yNTQgMTUwUTIzNiAxNzcgMTk2IDE3NSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjUuNiIvPgo8cGF0aCBkPSJNMTg4IDE2OEgxOTlDMjA4IDE2OCAyMDggMTgyIDE5OSAxODJIMTg4QzE3OSAxODIgMTc5IDE2OCAxODggMTY4WiIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjEuMiIvPgo8cGF0aCBkPSJNMTg4IDE3MEgxOThRMjAxIDE3MCAyMDEgMTczSDE4NlExODYgMTcxIDE4OCAxNzBaIiBmaWxsPSIjNzM2Njg5IiBzdHJva2U9Im5vbmUiLz4KPGVsbGlwc2UgY3g9IjI1OSIgY3k9IjEyOCIgcng9IjIzIiByeT0iMjkiIGZpbGw9IiM0MkM4QzEiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjIiLz4KPHBhdGggZD0iTTIzOSAxMzBDMjQxIDE0NSAyNTEgMTUxIDI2MiAxNTBDMjY5IDE0OSAyNzYgMTQ0IDI3OSAxMzZDMjc2IDE1MCAyNjcgMTU1IDI1OCAxNTVDMjQ5IDE1NSAyNDEgMTQ4IDIzOSAxMzAiIGZpbGw9IiMxNDdEODAiIHN0cm9rZT0ibm9uZSIvPgo8ZWxsaXBzZSBjeD0iMjY3IiBjeT0iMTI2IiByeD0iMTQiIHJ5PSIxOSIgZmlsbD0iIzk3RTlERiIgc3Ryb2tlPSIjMTQ3RDgwIiBzdHJva2Utd2lkdGg9IjIuOCIvPgo8L2c+CjxwYXRoIGQ9Ik0yMDUgMjQzQzE5OSAyMjkgMjExIDIyMiAyMjYgMjEzQzIzNSAyMDggMjQzIDE5NyAyNDIgMTg1QzI0MCAxNzUgMjMzIDE2NSAyNDEgMTU4QzI0OCAxNTIgMjU1IDE1NiAyNjEgMTY1QzI3NiAxODQgMjY3IDIxOCAyNDggMjM4QzIzMiAyNTQgMjExIDI1OCAyMDUgMjQzWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMjA5IDI0NEMyMjYgMjQ3IDI1OCAyMjMgMjYzIDE5M0MyNjggMjIwIDIzNCAyNjIgMjA5IDI0NFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L3N2Zz4K",
    "reading": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDcgMjYzQzEwNSAyODAgMTExIDMwMyAxMjcgMzA0QzE0NCAzMDYgMTQ5IDI5MSAxNDkgMjcyWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTEwIDI3NVExMzAgMjg0IDE0NiAyODRMMTQ0IDI4OVExMjQgMjg5IDExMSAyODNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzIwIDApIHNjYWxlKC0xIDEpIj4KPHBhdGggZD0iTTEwNyAyNjNDMTA1IDI4MCAxMTEgMzAzIDEyNyAzMDRDMTQ0IDMwNiAxNDkgMjkxIDE0OSAyNzJaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxwYXRoIGQ9Ik0xMTAgMjc1UTEzMCAyODQgMTQ2IDI4NEwxNDQgMjg5UTEyNCAyODkgMTExIDI4M1oiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDUgMTk2Qzk5IDIxMiA5MCAyMzIgOTYgMjU1QzEwMiAyNzcgMTIwIDI4NCAxNTkgMjg0QzE5NyAyODQgMjE5IDI3NyAyMjQgMjU0QzIyOCAyMzQgMjIwIDIxMSAyMTQgMTk1WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTAxIDIxOUMxMzMgMjI1IDE4NyAyMjYgMjE5IDIxN0wyMTMgMTk3SDEwNloiIGZpbGw9IiNEOEQxRjIiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNOTcgMjM1Qzk4IDI1OSAxMTQgMjcxIDE1OCAyNzFDMjAwIDI3MSAyMTcgMjY0IDIyMyAyNDBDMjI0IDI2OCAyMDUgMjgyIDE1OSAyODJDMTE3IDI4MiA5NiAyNzYgOTcgMjM1IiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMCAwKSByb3RhdGUoMCAxNjAgMTQ4KSI+CjxwYXRoIGQ9Ik0xNTcgMzNDMTc3IDIxIDIxMSAyMyAyMzcgNDhDMjUyIDYzIDI1OCA3OSAyNTggMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iMTYiLz4KPHBhdGggZD0iTTE1NyAzM0MxNzcgMjEgMjExIDIzIDIzNyA0OEMyNTIgNjMgMjU4IDc5IDI1OCAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQyQzhDMSIgc3Ryb2tlLXdpZHRoPSI4LjIiLz4KPHBhdGggZD0iTTgzIDIwNEM1MCAyMDEgMTYgMTg1IDE2IDE0N0MxNiAxMjAgMzIgMTAyIDU2IDkzQzY4IDg5IDY5IDgzIDcwIDY5QzcxIDM3IDkxIDE1IDEyNCAxNUMxNTMgMTUgMTcwIDMxIDE4NiA0OUMxOTQgNTggMjAxIDU3IDIxMiA1NEMyNDIgNDUgMjY2IDYwIDI3MSA5MUMyNzMgMTA1IDI4MSAxMDggMjkxIDExOEMzMDEgMTI4IDMwNCAxMzkgMzA0IDE1NEMzMDQgMTgzIDI4MiAyMDIgMjUxIDIwMkMyMzMgMjAyIDIxNiAyMDkgMTYyIDIwOUMxMjYgMjA5IDEwNCAyMDcgODMgMjA0WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik0xOSAxNDNDMjQgMTc0IDQ1IDE4NyA4NCAxOTBDMTMwIDE5NiAxODYgMTk2IDIyMiAxOTFDMjQxIDE4OCAyNDYgMTkxIDI1OSAxODhDMjgwIDE4NCAyOTUgMTczIDMwMSAxNDZDMzA1IDE4MSAyODIgMjAwIDI1MSAyMDBDMjMyIDIwMCAyMTEgMjA3IDE2MiAyMDdDMTMwIDIwNyAxMDIgMjA1IDgzIDIwMkM0NSAxOTkgMTQgMTgxIDE5IDE0M1oiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNODMgMjA0QzUwIDIwMSAxNiAxODUgMTYgMTQ3QzE2IDEyMCAzMiAxMDIgNTYgOTNDNjggODkgNjkgODMgNzAgNjlDNzEgMzcgOTEgMTUgMTI0IDE1QzE1MyAxNSAxNzAgMzEgMTg2IDQ5QzE5NCA1OCAyMDEgNTcgMjEyIDU0QzI0MiA0NSAyNjYgNjAgMjcxIDkxQzI3MyAxMDUgMjgxIDEwOCAyOTEgMTE4QzMwMSAxMjggMzA0IDEzOSAzMDQgMTU0QzMwNCAxODMgMjgyIDIwMiAyNTEgMjAyQzIzMyAyMDIgMjE2IDIwOSAxNjIgMjA5QzEyNiAyMDkgMTA0IDIwNyA4MyAyMDRaIiBmaWxsPSJub25lIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxlbGxpcHNlIGN4PSI5NSIgY3k9IjE1NCIgcng9IjE1LjUiIHJ5PSIxMy41IiBmaWxsPSIjRjhCNUJDIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMjA3IiBjeT0iMTU0IiByeD0iMTUuNSIgcnk9IjEzLjUiIGZpbGw9IiNGOEI1QkMiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxlbGxpcHNlIGN4PSIxMTkiIGN5PSIxMzMiIHJ4PSI4LjUiIHJ5PSIxMS44IiBmaWxsPSIjMjgyMzNGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTIxLjQiIGN5PSIxMjcuNyIgcng9IjIuOSIgcnk9IjMiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxlbGxpcHNlIGN4PSIxODMiIGN5PSIxMzMiIHJ4PSI4LjUiIHJ5PSIxMS44IiBmaWxsPSIjMjgyMzNGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTg1LjQiIGN5PSIxMjcuNyIgcng9IjIuOSIgcnk9IjMiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxwYXRoIGQ9Ik0xMzkgMTQ2UTE1MSAxNTAgMTYzIDE0NkMxNjIgMTY1IDE0MyAxNjkgMTM5IDE0NloiIGZpbGw9IiMyODIzM0YiIHN0cm9rZT0iIzI4MjMzRiIgc3Ryb2tlLXdpZHRoPSIzIi8+CjxwYXRoIGQ9Ik0xNDUgMTU2cTYtNCAxMy0xcS01IDEwLTEzIDEiIGZpbGw9IiNGOEI1QkMiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNMjM4IDQ5QzI1NCA2NiAyNTggODQgMjU5IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNjMzMUM4IiBzdHJva2Utd2lkdGg9IjEyIi8+CjxwYXRoIGQ9Ik0yNTQgMTUwUTIzNiAxNzcgMTk2IDE3NSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjUuNiIvPgo8cGF0aCBkPSJNMTg4IDE2OEgxOTlDMjA4IDE2OCAyMDggMTgyIDE5OSAxODJIMTg4QzE3OSAxODIgMTc5IDE2OCAxODggMTY4WiIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjEuMiIvPgo8cGF0aCBkPSJNMTg4IDE3MEgxOThRMjAxIDE3MCAyMDEgMTczSDE4NlExODYgMTcxIDE4OCAxNzBaIiBmaWxsPSIjNzM2Njg5IiBzdHJva2U9Im5vbmUiLz4KPGVsbGlwc2UgY3g9IjI1OSIgY3k9IjEyOCIgcng9IjIzIiByeT0iMjkiIGZpbGw9IiM0MkM4QzEiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjIiLz4KPHBhdGggZD0iTTIzOSAxMzBDMjQxIDE0NSAyNTEgMTUxIDI2MiAxNTBDMjY5IDE0OSAyNzYgMTQ0IDI3OSAxMzZDMjc2IDE1MCAyNjcgMTU1IDI1OCAxNTVDMjQ5IDE1NSAyNDEgMTQ4IDIzOSAxMzAiIGZpbGw9IiMxNDdEODAiIHN0cm9rZT0ibm9uZSIvPgo8ZWxsaXBzZSBjeD0iMjY3IiBjeT0iMTI2IiByeD0iMTQiIHJ5PSIxOSIgZmlsbD0iIzk3RTlERiIgc3Ryb2tlPSIjMTQ3RDgwIiBzdHJva2Utd2lkdGg9IjIuOCIvPgo8L2c+CjxwYXRoIGQ9Ik0xNjAgMjI4UTEyNSAyMTIgODYgMjE4TDkwIDI3MFExMjkgMjY2IDE2MCAyODJRMTkyIDI2NiAyMzAgMjcwTDIzNCAyMThRMTkxIDIxMiAxNjAgMjI4WiIgZmlsbD0iIzYzMzFDOCIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTYwIDIyNVExMjkgMjA1IDk2IDIxMUwxMDAgMjU4UTEyNyAyNTUgMTYwIDI3MlExOTEgMjU1IDIyMCAyNThMMjI0IDIxMVExOTEgMjA1IDE2MCAyMjVaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iMy4yIi8+CjxwYXRoIGQ9Ik0xNjAgMjI2VjI3MiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjMuNiIvPgo8cGF0aCBkPSJNMTAyIDI0NVExMzIgMjQ0IDE1OCAyNTlWMjY5UTEyOCAyNTQgMTAyIDI1NlpNMTYyIDI1OVExOTIgMjQ0IDIxOSAyNDVMMjE4IDI1NlExODkgMjU0IDE2MiAyNjlaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTg2IDIxNkM3MCAyMzAgNzEgMjQ5IDg2IDI1N0M5OCAyNjQgMTA4IDI1NSAxMDggMjQ0QzEwOCAyMzUgMTA1IDIyMSA5OSAyMTdROTMgMjEyIDg2IDIxNloiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzIwIDApIHNjYWxlKC0xIDEpIj4KPHBhdGggZD0iTTg2IDIxNkM3MCAyMzAgNzEgMjQ5IDg2IDI1N0M5OCAyNjQgMTA4IDI1NSAxMDggMjQ0QzEwOCAyMzUgMTA1IDIyMSA5OSAyMTdROTMgMjEyIDg2IDIxNloiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPC9nPgo8L3N2Zz4K",
    "teen": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNyAzMikgc2NhbGUoLjg5IC44MikiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDcgMjYzQzEwNSAyODAgMTExIDMwMyAxMjcgMzA0QzE0NCAzMDYgMTQ5IDI5MSAxNDkgMjcyWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTEwIDI3NVExMzAgMjg0IDE0NiAyODRMMTQ0IDI4OVExMjQgMjg5IDExMSAyODNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzIwIDApIHNjYWxlKC0xIDEpIj4KPHBhdGggZD0iTTEwNyAyNjNDMTA1IDI4MCAxMTEgMzAzIDEyNyAzMDRDMTQ0IDMwNiAxNDkgMjkxIDE0OSAyNzJaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxwYXRoIGQ9Ik0xMTAgMjc1UTEzMCAyODQgMTQ2IDI4NEwxNDQgMjg5UTEyNCAyODkgMTExIDI4M1oiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDMgMTkyUTc4IDI2MiAxMjAgMjc0QzE0OCAyODEgMTg3IDI3OSAyMDIgMjczUTIzOSAyNTkgMjE2IDE5MloiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMCAwKSByb3RhdGUoMCAxNjAgMTQ4KSI+CjxwYXRoIGQ9Ik0xNTcgMzNDMTc3IDIxIDIxMSAyMyAyMzcgNDhDMjUyIDYzIDI1OCA3OSAyNTggMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iMTYiLz4KPHBhdGggZD0iTTE1NyAzM0MxNzcgMjEgMjExIDIzIDIzNyA0OEMyNTIgNjMgMjU4IDc5IDI1OCAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzQyQzhDMSIgc3Ryb2tlLXdpZHRoPSI4LjIiLz4KPHBhdGggZD0iTTgzIDIwNEM1MCAyMDEgMTYgMTg1IDE2IDE0N0MxNiAxMjAgMzIgMTAyIDU2IDkzQzY4IDg5IDY5IDgzIDcwIDY5QzcxIDM3IDkxIDE1IDEyNCAxNUMxNTMgMTUgMTcwIDMxIDE4NiA0OUMxOTQgNTggMjAxIDU3IDIxMiA1NEMyNDIgNDUgMjY2IDYwIDI3MSA5MUMyNzMgMTA1IDI4MSAxMDggMjkxIDExOEMzMDEgMTI4IDMwNCAxMzkgMzA0IDE1NEMzMDQgMTgzIDI4MiAyMDIgMjUxIDIwMkMyMzMgMjAyIDIxNiAyMDkgMTYyIDIwOUMxMjYgMjA5IDEwNCAyMDcgODMgMjA0WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik04MyAyMDRDNTAgMjAxIDE2IDE4NSAxNiAxNDdDMTYgMTIwIDMyIDEwMiA1NiA5M0M2OCA4OSA2OSA4MyA3MCA2OUM3MSAzNyA5MSAxNSAxMjQgMTVDMTUzIDE1IDE3MCAzMSAxODYgNDlDMTk0IDU4IDIwMSA1NyAyMTIgNTRDMjQyIDQ1IDI2NiA2MCAyNzEgOTFDMjczIDEwNSAyODEgMTA4IDI5MSAxMThDMzAxIDEyOCAzMDQgMTM5IDMwNCAxNTRDMzA0IDE4MyAyODIgMjAyIDI1MSAyMDJDMjMzIDIwMiAyMTYgMjA5IDE2MiAyMDlDMTI2IDIwOSAxMDQgMjA3IDgzIDIwNFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPGVsbGlwc2UgY3g9IjExOSIgY3k9IjEyOCIgcng9IjYuMiIgcnk9IjgiIGZpbGw9IiMyODIzM0YiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxlbGxpcHNlIGN4PSIxODMiIGN5PSIxMjgiIHJ4PSI2LjIiIHJ5PSI4IiBmaWxsPSIjMjgyMzNGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8cGF0aCBkPSJNMTQyIDE0M3E5IDcgMTggMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjQuNyIvPgo8cGF0aCBkPSJNMjM4IDQ5QzI1NCA2NiAyNTggODQgMjU5IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNjMzMUM4IiBzdHJva2Utd2lkdGg9IjEwIi8+CjxwYXRoIGQ9Ik0yNTQgMTUwUTIzNiAxNzcgMTk2IDE3NSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjUuNiIvPgo8cGF0aCBkPSJNMTg4IDE2OEgxOTlDMjA4IDE2OCAyMDggMTgyIDE5OSAxODJIMTg4QzE3OSAxODIgMTc5IDE2OCAxODggMTY4WiIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjEuMiIvPgo8ZWxsaXBzZSBjeD0iMjU5IiBjeT0iMTI4IiByeD0iMjMiIHJ5PSIyOSIgZmlsbD0iIzQyQzhDMSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuMiIvPgo8ZWxsaXBzZSBjeD0iMjY3IiBjeT0iMTI2IiByeD0iMTQiIHJ5PSIxOSIgZmlsbD0iIzk3RTlERiIgc3Ryb2tlPSIjMTQ3RDgwIiBzdHJva2Utd2lkdGg9IjIuOCIvPgo8L2c+CjwvZz4KPC9zdmc+Cg==",
    "wave": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNMjExIDIxMUMyMzggMjIyIDI1NCAyMTMgMjY1IDIwMEMyODAgMTgyIDI5OCAxODkgMjk1IDIwN0MyOTIgMjI4IDI2NSAyNTIgMjE4IDI1M1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTIxOCAyNDNDMjUzIDI0NiAyODUgMjI2IDI5MiAyMDNDMjkzIDIyNCAyNjIgMjUyIDIxOCAyNTBaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTEwNyAyNjNDMTA1IDI4MCAxMTEgMzAzIDEyNyAzMDRDMTQ0IDMwNiAxNDkgMjkxIDE0OSAyNzJaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxwYXRoIGQ9Ik0xMTAgMjc1UTEzMCAyODQgMTQ2IDI4NEwxNDQgMjg5UTEyNCAyODkgMTExIDI4M1oiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNMTA3IDI2M0MxMDUgMjgwIDExMSAzMDMgMTI3IDMwNEMxNDQgMzA2IDE0OSAyOTEgMTQ5IDI3MloiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTExMCAyNzVRMTMwIDI4NCAxNDYgMjg0TDE0NCAyODlRMTI0IDI4OSAxMTEgMjgzWiIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjwvZz4KPHBhdGggZD0iTTEwNSAxOTZDOTkgMjEyIDkwIDIzMiA5NiAyNTVDMTAyIDI3NyAxMjAgMjg0IDE1OSAyODRDMTk3IDI4NCAyMTkgMjc3IDIyNCAyNTRDMjI4IDIzNCAyMjAgMjExIDIxNCAxOTVaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxwYXRoIGQ9Ik0xMDEgMjE5QzEzMyAyMjUgMTg3IDIyNiAyMTkgMjE3TDIxMyAxOTdIMTA2WiIgZmlsbD0iI0Q4RDFGMiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik05NyAyMzVDOTggMjU5IDExNCAyNzEgMTU4IDI3MUMyMDAgMjcxIDIxNyAyNjQgMjIzIDI0MEMyMjQgMjY4IDIwNSAyODIgMTU5IDI4MkMxMTcgMjgyIDk2IDI3NiA5NyAyMzUiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgwIDApIHJvdGF0ZSgwIDE2MCAxNDgpIj4KPHBhdGggZD0iTTE1NyAzM0MxNzcgMjEgMjExIDIzIDIzNyA0OEMyNTIgNjMgMjU4IDc5IDI1OCAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSIxNiIvPgo8cGF0aCBkPSJNMTU3IDMzQzE3NyAyMSAyMTEgMjMgMjM3IDQ4QzI1MiA2MyAyNTggNzkgMjU4IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDJDOEMxIiBzdHJva2Utd2lkdGg9IjguMiIvPgo8cGF0aCBkPSJNODMgMjA0QzUwIDIwMSAxNiAxODUgMTYgMTQ3QzE2IDEyMCAzMiAxMDIgNTYgOTNDNjggODkgNjkgODMgNzAgNjlDNzEgMzcgOTEgMTUgMTI0IDE1QzE1MyAxNSAxNzAgMzEgMTg2IDQ5QzE5NCA1OCAyMDEgNTcgMjEyIDU0QzI0MiA0NSAyNjYgNjAgMjcxIDkxQzI3MyAxMDUgMjgxIDEwOCAyOTEgMTE4QzMwMSAxMjggMzA0IDEzOSAzMDQgMTU0QzMwNCAxODMgMjgyIDIwMiAyNTEgMjAyQzIzMyAyMDIgMjE2IDIwOSAxNjIgMjA5QzEyNiAyMDkgMTA0IDIwNyA4MyAyMDRaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTE5IDE0M0MyNCAxNzQgNDUgMTg3IDg0IDE5MEMxMzAgMTk2IDE4NiAxOTYgMjIyIDE5MUMyNDEgMTg4IDI0NiAxOTEgMjU5IDE4OEMyODAgMTg0IDI5NSAxNzMgMzAxIDE0NkMzMDUgMTgxIDI4MiAyMDAgMjUxIDIwMEMyMzIgMjAwIDIxMSAyMDcgMTYyIDIwN0MxMzAgMjA3IDEwMiAyMDUgODMgMjAyQzQ1IDE5OSAxNCAxODEgMTkgMTQzWiIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik04MyAyMDRDNTAgMjAxIDE2IDE4NSAxNiAxNDdDMTYgMTIwIDMyIDEwMiA1NiA5M0M2OCA4OSA2OSA4MyA3MCA2OUM3MSAzNyA5MSAxNSAxMjQgMTVDMTUzIDE1IDE3MCAzMSAxODYgNDlDMTk0IDU4IDIwMSA1NyAyMTIgNTRDMjQyIDQ1IDI2NiA2MCAyNzEgOTFDMjczIDEwNSAyODEgMTA4IDI5MSAxMThDMzAxIDEyOCAzMDQgMTM5IDMwNCAxNTRDMzA0IDE4MyAyODIgMjAyIDI1MSAyMDJDMjMzIDIwMiAyMTYgMjA5IDE2MiAyMDlDMTI2IDIwOSAxMDQgMjA3IDgzIDIwNFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPGVsbGlwc2UgY3g9Ijk1IiBjeT0iMTQ3IiByeD0iMTUuNSIgcnk9IjEzLjUiIGZpbGw9IiNGOEI1QkMiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxlbGxpcHNlIGN4PSIyMDciIGN5PSIxNDciIHJ4PSIxNS41IiByeT0iMTMuNSIgZmlsbD0iI0Y4QjVCQyIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjExOSIgY3k9IjEyNiIgcng9IjguNSIgcnk9IjExLjgiIGZpbGw9IiMyODIzM0YiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxlbGxpcHNlIGN4PSIxMjEuNCIgY3k9IjEyMC43IiByeD0iMi45IiByeT0iMyIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjE4MyIgY3k9IjEyNiIgcng9IjguNSIgcnk9IjExLjgiIGZpbGw9IiMyODIzM0YiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxlbGxpcHNlIGN4PSIxODUuNCIgY3k9IjEyMC43IiByeD0iMi45IiByeT0iMyIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPHBhdGggZD0iTTEzNyAxNDBxMTQgMTMgMjggMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjUuMyIvPgo8cGF0aCBkPSJNMjM4IDQ5QzI1NCA2NiAyNTggODQgMjU5IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNjMzMUM4IiBzdHJva2Utd2lkdGg9IjEyIi8+CjxwYXRoIGQ9Ik0yNTQgMTUwUTIzNiAxNzcgMTk2IDE3NSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjUuNiIvPgo8cGF0aCBkPSJNMTg4IDE2OEgxOTlDMjA4IDE2OCAyMDggMTgyIDE5OSAxODJIMTg4QzE3OSAxODIgMTc5IDE2OCAxODggMTY4WiIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjEuMiIvPgo8cGF0aCBkPSJNMTg4IDE3MEgxOThRMjAxIDE3MCAyMDEgMTczSDE4NlExODYgMTcxIDE4OCAxNzBaIiBmaWxsPSIjNzM2Njg5IiBzdHJva2U9Im5vbmUiLz4KPGVsbGlwc2UgY3g9IjI1OSIgY3k9IjEyOCIgcng9IjIzIiByeT0iMjkiIGZpbGw9IiM0MkM4QzEiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjIiLz4KPHBhdGggZD0iTTIzOSAxMzBDMjQxIDE0NSAyNTEgMTUxIDI2MiAxNTBDMjY5IDE0OSAyNzYgMTQ0IDI3OSAxMzZDMjc2IDE1MCAyNjcgMTU1IDI1OCAxNTVDMjQ5IDE1NSAyNDEgMTQ4IDIzOSAxMzAiIGZpbGw9IiMxNDdEODAiIHN0cm9rZT0ibm9uZSIvPgo8ZWxsaXBzZSBjeD0iMjY3IiBjeT0iMTI2IiByeD0iMTQiIHJ5PSIxOSIgZmlsbD0iIzk3RTlERiIgc3Ryb2tlPSIjMTQ3RDgwIiBzdHJva2Utd2lkdGg9IjIuOCIvPgo8L2c+Cjwvc3ZnPgo=",
    "well-done": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8cGF0aCBkPSJNMTA3IDI2M0MxMDUgMjgwIDExMSAzMDMgMTI3IDMwNEMxNDQgMzA2IDE0OSAyOTEgMTQ5IDI3MloiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTExMCAyNzVRMTMwIDI4NCAxNDYgMjg0TDE0NCAyODlRMTI0IDI4OSAxMTEgMjgzWiIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDMyMCAwKSBzY2FsZSgtMSAxKSI+CjxwYXRoIGQ9Ik0xMDcgMjYzQzEwNSAyODAgMTExIDMwMyAxMjcgMzA0QzE0NCAzMDYgMTQ5IDI5MSAxNDkgMjcyWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTEwIDI3NVExMzAgMjg0IDE0NiAyODRMMTQ0IDI4OVExMjQgMjg5IDExMSAyODNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPC9nPgo8cGF0aCBkPSJNMTA1IDE5NkM5OSAyMTIgOTAgMjMyIDk2IDI1NUMxMDIgMjc3IDEyMCAyODQgMTU5IDI4NEMxOTcgMjg0IDIxOSAyNzcgMjI0IDI1NEMyMjggMjM0IDIyMCAyMTEgMjE0IDE5NVoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTEwMSAyMTlDMTMzIDIyNSAxODcgMjI2IDIxOSAyMTdMMjEzIDE5N0gxMDZaIiBmaWxsPSIjRDhEMUYyIiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTk3IDIzNUM5OCAyNTkgMTE0IDI3MSAxNTggMjcxQzIwMCAyNzEgMjE3IDI2NCAyMjMgMjQwQzIyNCAyNjggMjA1IDI4MiAxNTkgMjgyQzExNyAyODIgOTYgMjc2IDk3IDIzNSIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDAgMCkgcm90YXRlKC0yIDE2MCAxNDgpIj4KPHBhdGggZD0iTTE1NyAzM0MxNzcgMjEgMjExIDIzIDIzNyA0OEMyNTIgNjMgMjU4IDc5IDI1OCAxMDgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSIxNiIvPgo8cGF0aCBkPSJNMTU3IDMzQzE3NyAyMSAyMTEgMjMgMjM3IDQ4QzI1MiA2MyAyNTggNzkgMjU4IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNDJDOEMxIiBzdHJva2Utd2lkdGg9IjguMiIvPgo8cGF0aCBkPSJNODMgMjA0QzUwIDIwMSAxNiAxODUgMTYgMTQ3QzE2IDEyMCAzMiAxMDIgNTYgOTNDNjggODkgNjkgODMgNzAgNjlDNzEgMzcgOTEgMTUgMTI0IDE1QzE1MyAxNSAxNzAgMzEgMTg2IDQ5QzE5NCA1OCAyMDEgNTcgMjEyIDU0QzI0MiA0NSAyNjYgNjAgMjcxIDkxQzI3MyAxMDUgMjgxIDEwOCAyOTEgMTE4QzMwMSAxMjggMzA0IDEzOSAzMDQgMTU0QzMwNCAxODMgMjgyIDIwMiAyNTEgMjAyQzIzMyAyMDIgMjE2IDIwOSAxNjIgMjA5QzEyNiAyMDkgMTA0IDIwNyA4MyAyMDRaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTE5IDE0M0MyNCAxNzQgNDUgMTg3IDg0IDE5MEMxMzAgMTk2IDE4NiAxOTYgMjIyIDE5MUMyNDEgMTg4IDI0NiAxOTEgMjU5IDE4OEMyODAgMTg0IDI5NSAxNzMgMzAxIDE0NkMzMDUgMTgxIDI4MiAyMDAgMjUxIDIwMEMyMzIgMjAwIDIxMSAyMDcgMTYyIDIwN0MxMzAgMjA3IDEwMiAyMDUgODMgMjAyQzQ1IDE5OSAxNCAxODEgMTkgMTQzWiIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik04MyAyMDRDNTAgMjAxIDE2IDE4NSAxNiAxNDdDMTYgMTIwIDMyIDEwMiA1NiA5M0M2OCA4OSA2OSA4MyA3MCA2OUM3MSAzNyA5MSAxNSAxMjQgMTVDMTUzIDE1IDE3MCAzMSAxODYgNDlDMTk0IDU4IDIwMSA1NyAyMTIgNTRDMjQyIDQ1IDI2NiA2MCAyNzEgOTFDMjczIDEwNSAyODEgMTA4IDI5MSAxMThDMzAxIDEyOCAzMDQgMTM5IDMwNCAxNTRDMzA0IDE4MyAyODIgMjAyIDI1MSAyMDJDMjMzIDIwMiAyMTYgMjA5IDE2MiAyMDlDMTI2IDIwOSAxMDQgMjA3IDgzIDIwNFoiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPGVsbGlwc2UgY3g9Ijk1IiBjeT0iMTQ3IiByeD0iMTUuNSIgcnk9IjEzLjUiIGZpbGw9IiNGOEI1QkMiIHN0cm9rZT0ibm9uZSIgc3Ryb2tlLXdpZHRoPSIwIi8+CjxlbGxpcHNlIGN4PSIyMDciIGN5PSIxNDciIHJ4PSIxNS41IiByeT0iMTMuNSIgZmlsbD0iI0Y4QjVCQyIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPHBhdGggZD0iTTEwOSAxMzBxOS0xNSAyMCAwIiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iNS43Ii8+CjxwYXRoIGQ9Ik0xNzMgMTMwcTktMTUgMjAgMCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMjgyMzNGIiBzdHJva2Utd2lkdGg9IjUuNyIvPgo8cGF0aCBkPSJNMTM2IDEzOHExNSAxOCAzMCAwIiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iNS40Ii8+CjxwYXRoIGQ9Ik0yMzggNDlDMjU0IDY2IDI1OCA4NCAyNTkgMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM2MzMxQzgiIHN0cm9rZS13aWR0aD0iMTIiLz4KPHBhdGggZD0iTTI1NCAxNTBRMjM2IDE3NyAxOTYgMTc1IiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iNS42Ii8+CjxwYXRoIGQ9Ik0xODggMTY4SDE5OUMyMDggMTY4IDIwOCAxODIgMTk5IDE4MkgxODhDMTc5IDE4MiAxNzkgMTY4IDE4OCAxNjhaIiBmaWxsPSIjMjgyMzNGIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iMS4yIi8+CjxwYXRoIGQ9Ik0xODggMTcwSDE5OFEyMDEgMTcwIDIwMSAxNzNIMTg2UTE4NiAxNzEgMTg4IDE3MFoiIGZpbGw9IiM3MzY2ODkiIHN0cm9rZT0ibm9uZSIvPgo8ZWxsaXBzZSBjeD0iMjU5IiBjeT0iMTI4IiByeD0iMjMiIHJ5PSIyOSIgZmlsbD0iIzQyQzhDMSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuMiIvPgo8cGF0aCBkPSJNMjM5IDEzMEMyNDEgMTQ1IDI1MSAxNTEgMjYyIDE1MEMyNjkgMTQ5IDI3NiAxNDQgMjc5IDEzNkMyNzYgMTUwIDI2NyAxNTUgMjU4IDE1NUMyNDkgMTU1IDI0MSAxNDggMjM5IDEzMCIgZmlsbD0iIzE0N0Q4MCIgc3Ryb2tlPSJub25lIi8+CjxlbGxpcHNlIGN4PSIyNjciIGN5PSIxMjYiIHJ4PSIxNCIgcnk9IjE5IiBmaWxsPSIjOTdFOURGIiBzdHJva2U9IiMxNDdEODAiIHN0cm9rZS13aWR0aD0iMi44Ii8+CjwvZz4KPHBhdGggZD0iTTE2MCAyNTlDMTUzIDI1MyAxMzQgMjQxIDEzNCAyMjlDMTM0IDIxNiAxNTEgMjEwIDE2MCAyMjNDMTY5IDIxMCAxODYgMjE2IDE4NiAyMjlDMTg2IDI0MSAxNjkgMjUzIDE2MCAyNTlaIiBmaWxsPSIjNjMzMUM4IiBzdHJva2U9IiM2MzMxQzgiIHN0cm9rZS13aWR0aD0iMiIvPgo8cGF0aCBkPSJNMTA3IDIyNUM5MiAyMTYgNzggMjMwIDg1IDI0NkM5MSAyNjAgMTE2IDI2NSAxMzUgMjU2QzE1MiAyNDggMTQ1IDIzMCAxMjggMjMyQzEyMSAyMzMgMTE1IDIyOSAxMDcgMjI1WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNMTA3IDIyNUM5MiAyMTYgNzggMjMwIDg1IDI0NkM5MSAyNjAgMTE2IDI2NSAxMzUgMjU2QzE1MiAyNDggMTQ1IDIzMCAxMjggMjMyQzEyMSAyMzMgMTE1IDIyOSAxMDcgMjI1WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8L2c+Cjwvc3ZnPgo=",
    "pointing": "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAzMjAgMzIwIiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPgo8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgzMjAgMCkgc2NhbGUoLTEgMSkiPgo8cGF0aCBkPSJNMTA3IDIwMUM5MCAyMDMgNjYgMjMxIDY2IDI0N0M2NSAyNjQgNzggMjcxIDkwIDI2MkMxMDMgMjUzIDEwOCAyMjggMTEzIDIxM1oiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0iIzczNjY4OSIgc3Ryb2tlLXdpZHRoPSI0LjQiLz4KPHBhdGggZD0iTTY4IDI0OEM3MiAyNTggODMgMjYxIDk4IDI0NEw5MiAyNTdRNzQgMjc4IDY4IDI0OFoiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDcgMjYzQzEwNSAyODAgMTExIDMwMyAxMjcgMzA0QzE0NCAzMDYgMTQ5IDI5MSAxNDkgMjcyWiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTEwIDI3NVExMzAgMjg0IDE0NiAyODRMMTQ0IDI4OVExMjQgMjg5IDExMSAyODNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMzIwIDApIHNjYWxlKC0xIDEpIj4KPHBhdGggZD0iTTEwNyAyNjNDMTA1IDI4MCAxMTEgMzAzIDEyNyAzMDRDMTQ0IDMwNiAxNDkgMjkxIDE0OSAyNzJaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxwYXRoIGQ9Ik0xMTAgMjc1UTEzMCAyODQgMTQ2IDI4NEwxNDQgMjg5UTEyNCAyODkgMTExIDI4M1oiIGZpbGw9IiNFN0UzRjYiIHN0cm9rZT0ibm9uZSIvPgo8L2c+CjxwYXRoIGQ9Ik0xMDUgMTk2Qzk5IDIxMiA5MCAyMzIgOTYgMjU1QzEwMiAyNzcgMTIwIDI4NCAxNTkgMjg0QzE5NyAyODQgMjE5IDI3NyAyMjQgMjU0QzIyOCAyMzQgMjIwIDIxMSAyMTQgMTk1WiIgZmlsbD0iI0ZGRkZGRiIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8cGF0aCBkPSJNMTAxIDIxOUMxMzMgMjI1IDE4NyAyMjYgMjE5IDIxN0wyMTMgMTk3SDEwNloiIGZpbGw9IiNEOEQxRjIiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNOTcgMjM1Qzk4IDI1OSAxMTQgMjcxIDE1OCAyNzFDMjAwIDI3MSAyMTcgMjY0IDIyMyAyNDBDMjI0IDI2OCAyMDUgMjgyIDE1OSAyODJDMTE3IDI4MiA5NiAyNzYgOTcgMjM1IiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMCAwKSByb3RhdGUoLTUgMTYwIDE0OCkiPgo8cGF0aCBkPSJNMTU3IDMzQzE3NyAyMSAyMTEgMjMgMjM3IDQ4QzI1MiA2MyAyNTggNzkgMjU4IDEwOCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjE2Ii8+CjxwYXRoIGQ9Ik0xNTcgMzNDMTc3IDIxIDIxMSAyMyAyMzcgNDhDMjUyIDYzIDI1OCA3OSAyNTggMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM0MkM4QzEiIHN0cm9rZS13aWR0aD0iOC4yIi8+CjxwYXRoIGQ9Ik04MyAyMDRDNTAgMjAxIDE2IDE4NSAxNiAxNDdDMTYgMTIwIDMyIDEwMiA1NiA5M0M2OCA4OSA2OSA4MyA3MCA2OUM3MSAzNyA5MSAxNSAxMjQgMTVDMTUzIDE1IDE3MCAzMSAxODYgNDlDMTk0IDU4IDIwMSA1NyAyMTIgNTRDMjQyIDQ1IDI2NiA2MCAyNzEgOTFDMjczIDEwNSAyODEgMTA4IDI5MSAxMThDMzAxIDEyOCAzMDQgMTM5IDMwNCAxNTRDMzA0IDE4MyAyODIgMjAyIDI1MSAyMDJDMjMzIDIwMiAyMTYgMjA5IDE2MiAyMDlDMTI2IDIwOSAxMDQgMjA3IDgzIDIwNFoiIGZpbGw9IiNGRkZGRkYiIHN0cm9rZT0ibm9uZSIvPgo8cGF0aCBkPSJNMTkgMTQzQzI0IDE3NCA0NSAxODcgODQgMTkwQzEzMCAxOTYgMTg2IDE5NiAyMjIgMTkxQzI0MSAxODggMjQ2IDE5MSAyNTkgMTg4QzI4MCAxODQgMjk1IDE3MyAzMDEgMTQ2QzMwNSAxODEgMjgyIDIwMCAyNTEgMjAwQzIzMiAyMDAgMjExIDIwNyAxNjIgMjA3QzEzMCAyMDcgMTAyIDIwNSA4MyAyMDJDNDUgMTk5IDE0IDE4MSAxOSAxNDNaIiBmaWxsPSIjRTdFM0Y2IiBzdHJva2U9Im5vbmUiLz4KPHBhdGggZD0iTTgzIDIwNEM1MCAyMDEgMTYgMTg1IDE2IDE0N0MxNiAxMjAgMzIgMTAyIDU2IDkzQzY4IDg5IDY5IDgzIDcwIDY5QzcxIDM3IDkxIDE1IDEyNCAxNUMxNTMgMTUgMTcwIDMxIDE4NiA0OUMxOTQgNTggMjAxIDU3IDIxMiA1NEMyNDIgNDUgMjY2IDYwIDI3MSA5MUMyNzMgMTA1IDI4MSAxMDggMjkxIDExOEMzMDEgMTI4IDMwNCAxMzkgMzA0IDE1NEMzMDQgMTgzIDI4MiAyMDIgMjUxIDIwMkMyMzMgMjAyIDIxNiAyMDkgMTYyIDIwOUMxMjYgMjA5IDEwNCAyMDcgODMgMjA0WiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuNCIvPgo8ZWxsaXBzZSBjeD0iODMiIGN5PSIxNTIiIHJ4PSIxNS41IiByeT0iMTMuNSIgZmlsbD0iI0Y4QjVCQyIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjE5NSIgY3k9IjE1MiIgcng9IjE1LjUiIHJ5PSIxMy41IiBmaWxsPSIjRjhCNUJDIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTA3IiBjeT0iMTMxIiByeD0iOC41IiByeT0iMTEuOCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjEwOS40IiBjeT0iMTI1LjciIHJ4PSIyLjkiIHJ5PSIzIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8ZWxsaXBzZSBjeD0iMTcxIiBjeT0iMTMxIiByeD0iOC41IiByeT0iMTEuOCIgZmlsbD0iIzI4MjMzRiIgc3Ryb2tlPSJub25lIiBzdHJva2Utd2lkdGg9IjAiLz4KPGVsbGlwc2UgY3g9IjE3My40IiBjeT0iMTI1LjciIHJ4PSIyLjkiIHJ5PSIzIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9Im5vbmUiIHN0cm9rZS13aWR0aD0iMCIvPgo8cGF0aCBkPSJNMTI1IDE0NXExNCAxMyAyOCAwIiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iNS4zIi8+CjxwYXRoIGQ9Ik0yMzggNDlDMjU0IDY2IDI1OCA4NCAyNTkgMTA4IiBmaWxsPSJub25lIiBzdHJva2U9IiM2MzMxQzgiIHN0cm9rZS13aWR0aD0iMTIiLz4KPHBhdGggZD0iTTI1NCAxNTBRMjM2IDE3NyAxOTYgMTc1IiBmaWxsPSJub25lIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iNS42Ii8+CjxwYXRoIGQ9Ik0xODggMTY4SDE5OUMyMDggMTY4IDIwOCAxODIgMTk5IDE4MkgxODhDMTc5IDE4MiAxNzkgMTY4IDE4OCAxNjhaIiBmaWxsPSIjMjgyMzNGIiBzdHJva2U9IiMyODIzM0YiIHN0cm9rZS13aWR0aD0iMS4yIi8+CjxwYXRoIGQ9Ik0xODggMTcwSDE5OFEyMDEgMTcwIDIwMSAxNzNIMTg2UTE4NiAxNzEgMTg4IDE3MFoiIGZpbGw9IiM3MzY2ODkiIHN0cm9rZT0ibm9uZSIvPgo8ZWxsaXBzZSBjeD0iMjU5IiBjeT0iMTI4IiByeD0iMjMiIHJ5PSIyOSIgZmlsbD0iIzQyQzhDMSIgc3Ryb2tlPSIjNzM2Njg5IiBzdHJva2Utd2lkdGg9IjQuMiIvPgo8cGF0aCBkPSJNMjM5IDEzMEMyNDEgMTQ1IDI1MSAxNTEgMjYyIDE1MEMyNjkgMTQ5IDI3NiAxNDQgMjc5IDEzNkMyNzYgMTUwIDI2NyAxNTUgMjU4IDE1NUMyNDkgMTU1IDI0MSAxNDggMjM5IDEzMCIgZmlsbD0iIzE0N0Q4MCIgc3Ryb2tlPSJub25lIi8+CjxlbGxpcHNlIGN4PSIyNjciIGN5PSIxMjYiIHJ4PSIxNCIgcnk9IjE5IiBmaWxsPSIjOTdFOURGIiBzdHJva2U9IiMxNDdEODAiIHN0cm9rZS13aWR0aD0iMi44Ii8+CjwvZz4KPHBhdGggZD0iTTEyMSAyMjFDMTEyIDIwNCA5MCAyMDMgNzIgMjExTDMxIDIzMEMxOCAyMzYgMjEgMjUwIDM0IDI0OUw2MSAyNDRDNTMgMjU5IDczIDI2NyA4NyAyNjFMMTA4IDI1MlExMjggMjQxIDEyMSAyMjFaIiBmaWxsPSIjRkZGRkZGIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iNC40Ii8+CjxwYXRoIGQ9Ik02MyAyNTFDNjcgMjY2IDk1IDI2MCAxMTUgMjQyQzk3IDI1MSA3OCAyNTggNjMgMjUxWiIgZmlsbD0iI0U3RTNGNiIgc3Ryb2tlPSJub25lIi8+CjxwYXRoIGQ9Ik02MSAyNDRMNzIgMjQxIiBmaWxsPSJub25lIiBzdHJva2U9IiM3MzY2ODkiIHN0cm9rZS13aWR0aD0iMy4yIi8+Cjwvc3ZnPgo="
};
  window.FocusLearner = { states, render, afterRender };
})();
