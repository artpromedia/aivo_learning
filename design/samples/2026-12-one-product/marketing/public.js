const labels = {
  "ar": {
    "families": "العائلات",
    "schools": "المدارس",
    "pricing": "الأسعار",
    "language": "اللغة",
    "login": "الدخول",
    "trust": "الثقة",
    "special": "التربية الخاصة",
    "subjects": "المواد",
    "skip": "انتقل إلى المحتوى",
    "help": "المساعدة في الواجبات",
    "samples": "جميع النماذج",
    "sample": "بيانات تجريبية · مراجعة التصميم",
    "menu": "القائمة",
    "main": "الرئيسية",
    "footer": "التذييل"
  },
  "de": {
    "families": "Für Familien",
    "schools": "Für Schulen",
    "pricing": "Preise",
    "language": "Sprache",
    "login": "Anmelden",
    "trust": "Vertrauen",
    "special": "Sonderpädagogik und MTSS",
    "subjects": "Fächer",
    "skip": "Zum Inhalt",
    "help": "Hausaufgabenhilfe",
    "samples": "Alle Beispiele",
    "sample": "Beispieldaten · Entwurf",
    "menu": "Menü",
    "main": "Hauptnavigation",
    "footer": "Fußzeile"
  },
  "es": {
    "families": "Para familias",
    "schools": "Para escuelas",
    "pricing": "Precios",
    "language": "Idioma",
    "login": "Iniciar sesión",
    "trust": "Confianza",
    "special": "Educación especial y MTSS",
    "subjects": "Materias",
    "skip": "Ir al contenido",
    "help": "Ayuda con las tareas",
    "samples": "Todos los ejemplos",
    "sample": "Datos de ejemplo · Revisión del diseño",
    "menu": "Menú",
    "main": "Principal",
    "footer": "Pie de página"
  },
  "fr": {
    "families": "Pour les familles",
    "schools": "Pour les écoles",
    "pricing": "Tarifs",
    "language": "Langue",
    "login": "Se connecter",
    "trust": "Confiance",
    "special": "Éducation spécialisée et MTSS",
    "subjects": "Matières",
    "skip": "Aller au contenu",
    "help": "Aide aux devoirs",
    "samples": "Tous les exemples",
    "sample": "Données fictives · Revue du design",
    "menu": "Menu",
    "main": "Principale",
    "footer": "Pied de page"
  },
  "hi": {
    "families": "परिवारों के लिए",
    "schools": "स्कूलों के लिए",
    "pricing": "मूल्य",
    "language": "भाषा",
    "login": "लॉग इन",
    "trust": "विश्वास",
    "special": "विशेष शिक्षा और MTSS",
    "subjects": "विषय",
    "skip": "सामग्री पर जाएँ",
    "help": "होमवर्क में मदद",
    "samples": "सभी उदाहरण",
    "sample": "नमूना डेटा · डिज़ाइन समीक्षा",
    "menu": "मेन्यू",
    "main": "मुख्य",
    "footer": "फ़ुटर"
  },
  "ja": {
    "families": "ご家庭の方へ",
    "schools": "学校の方へ",
    "pricing": "料金",
    "language": "言語",
    "login": "ログイン",
    "trust": "信頼と安全",
    "special": "特別支援教育と MTSS",
    "subjects": "教科",
    "skip": "本文へ移動",
    "help": "宿題のヘルプ",
    "samples": "すべてのサンプル",
    "sample": "サンプルデータ · デザイン確認",
    "menu": "メニュー",
    "main": "メイン",
    "footer": "フッター"
  },
  "ko": {
    "families": "학부모용",
    "schools": "학교용",
    "pricing": "요금제",
    "language": "언어",
    "login": "로그인",
    "trust": "신뢰",
    "special": "특수교육 및 MTSS",
    "subjects": "과목",
    "skip": "본문 바로 가기",
    "help": "숙제 도움",
    "samples": "모든 예시",
    "sample": "예시 데이터 · 디자인 검토",
    "menu": "메뉴",
    "main": "기본",
    "footer": "바닥글"
  },
  "pt": {
    "families": "Para famílias",
    "schools": "Para escolas",
    "pricing": "Preços",
    "language": "Idioma",
    "login": "Entrar",
    "trust": "Confiança",
    "special": "Educação especial e MTSS",
    "subjects": "Disciplinas",
    "skip": "Ir para o conteúdo",
    "help": "Ajuda nos trabalhos de casa",
    "samples": "Todos os exemplos",
    "sample": "Dados de exemplo · Revisão do design",
    "menu": "Menu",
    "main": "Principal",
    "footer": "Rodapé"
  },
  "zh": {
    "families": "面向家庭",
    "schools": "面向学校",
    "pricing": "定价",
    "language": "语言",
    "login": "登录",
    "trust": "信任",
    "special": "特殊教育与 MTSS",
    "subjects": "科目",
    "skip": "跳到正文",
    "help": "作业帮助",
    "samples": "所有示例",
    "sample": "示例数据 · 设计评审",
    "menu": "菜单",
    "main": "主导航",
    "footer": "页脚"
  }
};
const find = (selector) => document.querySelector(selector);
const language = new URLSearchParams(location.search).get('lang');
const ar = language === 'ar';
const useAr = ar && find('#arabic');
const label = Object.hasOwn(labels, language) ? labels[language] : null;
const menu = find('#menu');
const text = (en, arabic) => useAr ? arabic : en;
if (label) {
  document.documentElement.lang = language;
  document.documentElement.dir = ar ? 'rtl' : 'ltr';
  find('#languages').value = language;
  find('#languages').setAttribute('aria-label', label.language);
  find('#primary').setAttribute('aria-label', label.main);
  find('footer nav').setAttribute('aria-label', label.footer);
  menu.setAttribute('aria-label', label.menu);
  for (const item of document.querySelectorAll('[data-label]')) item.textContent = label[item.dataset.label];
  if (useAr) {
    find('main').replaceChildren(useAr.content.cloneNode(true));
    document.title = find('h1').textContent;
  } else {
    find('main').lang = 'en';
  }
  for (const link of document.links) {
    if (link.getAttribute('href').startsWith('#')) continue;
    const url = new URL(link.href);
    if (language === 'ar' && link.getAttribute('href').startsWith('../')) {
      url.pathname = url.pathname.replace('.html', '-ar.html');
    } else {
      url.searchParams.set('lang', language);
    }
    link.href = url;
  }
}
find('#languages').addEventListener('change', (event) => {
  const url = new URL(location.href);
  url.searchParams.set('lang', event.target.value);
  location.href = url.href;
});
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    menu.setAttribute('aria-expanded', 'false');
    menu.focus();
  }
});
document.addEventListener('focusin', (event) => {
  if (!event.target.closest('#menu, #primary')) menu.setAttribute('aria-expanded', 'false');
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('#menu, #primary')) menu.setAttribute('aria-expanded', 'false');
});
if (find('#review')) {
  const expanded = window.matchMedia('(min-width: 850px)');
  const updatePath = () => { find('.path').open = expanded.matches; };
  expanded.addEventListener('change', updatePath);
  updatePath();
  const show = (msg) => { find('#message').textContent = msg; };
  const modal = find('dialog');
  const audio = find('audio');
  const points = Array.from(document.querySelectorAll('[data-point]'));
  let selection;
  function stop() {
    audio.pause();
    if (useAr && window.speechSynthesis) window.speechSynthesis.cancel();
  }
  const tell = (title, words, confirm = false) => {
    stop();
    find('#dialog-title').textContent = title;
    find('#detail').textContent = words;
    find('#keep').hidden = !confirm;
    modal.showModal();
  };
  for (const point of points) {
    point.onclick = () => {
      selection = point.dataset.point;
      for (const button of points) button.setAttribute('aria-pressed', String(button === point));
      show(text('Your choice is ', 'اخترت ') + selection + text('. You can try another point.', '. يمكنك تجربة نقطة أخرى.'));
    };
  }
  find('#close').onclick = () => modal.close();
  find('#review').onclick = () => {
    if (!selection) {
      show(text('Choose a point on the line first.', 'اختر نقطة على الخط أولاً.'));
      points[0].focus();
      return;
    }
    tell(text('Keep this choice?', 'هل تريد تأكيد اختيارك؟'), text('You chose ', 'اخترت ') + selection + text('. Your choice stays on this page.', '. يبقى اختيارك على هذه الصفحة.'), true);
  };
  find('#keep').onclick = () => {
    modal.close();
    show(text('Choice kept on this page. You can keep exploring.', 'حُفظ اختيارك في هذه الصفحة. يمكنك مواصلة الاستكشاف.'));
  };
  find('#help-read').onclick = () => {
    stop();
    const offline = () => show(text('Sound unavailable. ', 'الصوت غير متاح. ') + find('h1').textContent);
    if (useAr) {
      const voice = window.speechSynthesis?.getVoices().find((entry) => entry.localService && entry.lang.startsWith('ar'));
      if (!voice) return offline();
      const line = new SpeechSynthesisUtterance(find('h1').textContent);
      line.voice = voice;
      line.onerror = offline;
      window.speechSynthesis.speak(line);
    } else {
      audio.currentTime = 0;
      audio.play().catch(offline);
    }
  };
  find('#help-again').onclick = () => {
    stop();
    show(text('Fold a strip in half. Open it. The fold marks one half.', 'اطوِ شريطًا إلى نصفين ثم افتحه. تحدّد الثنية موضع النصف.'));
  };
  find('#help-hint').onclick = () => {
    stop();
    show(text('Start at zero. Count the equal spaces between the points.', 'ابدأ من الصفر. عُدّ المسافات المتساوية بين النقاط.'));
  };
  find('#help-break').onclick = () => tell(text('Take a break', 'خذ استراحة'),text('Your choice will be here when you return.', 'سيبقى اختيارك هنا حتى تنتهي من الاستراحة.'));
  find('#help-adult').onclick = () => tell(text('I need help', 'أحتاج إلى مساعدة'),text('Show this screen to an adult near you. No message has been sent.', 'أرِ هذه الشاشة لشخص بالغ بجانبك. لم تُرسَل أي رسالة.'));
}
