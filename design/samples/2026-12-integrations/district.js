// District and school review fixtures. No sign-in or network requests.
window.districtSample = (root, arabic, school) => {
  const t = (en, ar) => arabic ? ar : en;
  const uri = "https://api.aivolearning.com/api/integrations/oauth/callback";
  const paths = {
    users: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 8m3 3a5 5 0 0 1 3 5v1"/>',
    book: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 9l4 1m6 0 4-1"/>',
    task: '<rect x="4" y="4" width="16" height="18" rx="3"/><rect x="8" y="2" width="8" height="5" rx="2" fill="white"/><path d="m8 14 3 3 5-6"/>',
    link: '<path d="m10 13 4-4m-7 1-3 3a5 5 0 0 0 7 7l3-3m-4-10 3-3a5 5 0 0 1 7 7l-3 3"/>',
    check: '<path d="m5 12 4 4 10-10"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.2"/>',
    wait: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    sync: '<path d="M20 4v6h-6M4 20v-6h6M4 9a8 8 0 0 1 14-3l2 4M4 14l2 4a8 8 0 0 0 14-3"/>',
    down: '<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
    up: '<path d="M12 16V3M7 8l5-5 5 5M4 17v4h16v-4"/>',
    sliders: '<path d="M3 7h5m4 0h9M3 17h10m4 0h4"/><circle cx="10" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>'
  };
  const icon = (type, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[type]}</svg>`;
  const states = {
    ready: [t("Connected", "متصل"), "check", "good"],
    off: [t("Not connected", "غير متصل"), "link", ""],
    setup: [t("Finish setup", "أكمل الإعداد"), "alert", "warn"],
    syncing: [t("Syncing", "جارٍ التحديث"), "sync", "sync"],
    expired: [t("Needs attention", "يحتاج إلى مراجعة"), "alert", "warn"],
    retry: [t("Sync interrupted", "توقّف التحديث"), "alert", "warn"],
    unavailable: [t("Not available yet", "غير متاح بعد"), "wait", ""],
    removed: [t("Disconnected", "تم قطع الاتصال"), "check", ""]
  };
  const providers = {
    clever: ["Clever", "users", t("Class lists and sign-in", "قوائم الصفوف وتسجيل الدخول")],
    google: ["Google Classroom", "book", t("Courses and assignments", "المقررات والواجبات")],
    canvas: ["Canvas", "task", t("Courses and assignments", "المقررات والواجبات")],
    classlink: ["ClassLink", "link", t("Class lists", "قوائم الصفوف")]
  };
  const defaults = { clever:"ready", google:"ready", canvas:"off", classlink:"unavailable" };
  const status = { ...defaults };
  const ids = Object.keys(providers);
  const name = id => `<bdi dir="ltr">${providers[id][0]}</bdi>`;
  const isRoster = id => id === "clever" || id === "classlink";
  const type = id => isRoster(id) ? t("class lists", "قوائم الصفوف") : t("courses, class lists and assignments", "المقررات وقوائم الصفوف والواجبات");
  const reads = id => isRoster(id) ?
    t("Classes, teachers, students and any family contacts the district shares.", "الصفوف والمعلّمون والطلاب وجهات الاتصال العائلية التي تشاركها المنطقة.") :
    t("Courses, class lists, assignment titles and descriptions. No attachments.", "المقررات وقوائم الصفوف وعناوين الواجبات وأوصافها من دون المرفقات.");
  const sends = id => isRoster(id) ? t("Nothing.", "لا شيء.") :
    t("Grades for assignments created in Aivo only.", "درجات الواجبات التي أُنشئت في أيفو فقط.");
  const flows = id => `<dl class="dist-list">
    <div><dt>${icon("down",16)}${t("Aivo reads", "يقرأ أيفو")}</dt><dd>${reads(id)}</dd></div>
    <div><dt>${icon("up",16)}${t("Aivo sends back", "يرسل أيفو إلى النظام")}</dt><dd>${sends(id)}</dd></div></dl>`;
  const scenarios = {
    standard:t("District overview", "نظرة عامة"),
    empty:t("No connections", "بلا اتصالات"),
    problem:t("Expired access and interrupted sync", "انتهاء الإذن وتوقّف التحديث"),
    working:t("Sync in progress", "جارٍ التحديث"),
    missing:t("Deletion date unavailable", "تاريخ الحذف غير متاح"),
    failed:t("Provider unavailable", "تعذّر الاتصال بالنظام"),
    error:t("Status unavailable", "تعذّر عرض الحالة"),
    denied:t("Access denied", "الوصول مرفوض")
  };
  let scenario = "standard";
  let notes = {};
  let current = "";
  let basis = "";
  let opener;
  const action = (key, text, style="", id="") => `<button type="button" class="dist-btn ${style}" data-do="${key}"${id ? ` data-for="${id}" aria-label="${text} · ${providers[id][0]}"` : ""}>${text}</button>`;
  const picker = (key,label,items,selected) => `<label>${label}<select id="dist-${key}">${Object.entries(items)
    .map(([value,item]) => `<option value="${value}" ${value === selected ? "selected" : ""}>${item}</option>`).join("")}</select></label>`;
  const deleted = t("Access ended Dec 14. Aivo will delete imported records on Jan 13, 2027 under the example schedule.",
    "انتهى الوصول في ١٤ ديسمبر. وفقًا للجدول الافتراضي سيحذف أيفو السجلات المستوردة في ١٣ يناير ٢٠٢٧.");
  function syncInfo(id) {
    const schoolAsk = t("Ask the district administrator to check the connection.", "اطلب من مسؤول المنطقة التحقق من الاتصال.");
    const never = t("No sync yet", "لم يُجرَ أي تحديث بعد");
    const changes = {
      clever: [t("Dec 14 · 6:10 am CST", "١٤ ديسمبر · ٦:١٠ ص بتوقيت شيكاغو"), t("2 students joined. 1 class list changed.", "انضم طالبان وتغيّرت قائمة صف واحد.")],
      google: [t("Dec 14 · 9:30 am CST", "١٤ ديسمبر · ٩:٣٠ ص بتوقيت شيكاغو"), t("3 assignments sent to teachers for review.", "أُرسلت ٣ واجبات إلى المعلّمين للمراجعة.")],
      canvas: [t("Dec 13 · 9:15 am CST", "١٣ ديسمبر · ٩:١٥ ص بتوقيت شيكاغو"), t("1 assignment sent for review.", "أُرسل واجب واحد للمراجعة.")],
      classlink: [t("Dec 14 · 6:00 am CST", "١٤ ديسمبر · ٦ ص بتوقيت شيكاغو"), t("1 class list changed.", "تغيّرت قائمة صف واحد.")]
    };
    const [stamp, change] = changes[id];
    const last = t("Last sync · ", "آخر تحديث · ") + stamp;
    const lines = {
      off:[never, school ? t("The district administrator connects this system.", "يتولى مسؤول المنطقة ربط هذا النظام.") :
        id === "canvas" ? t("You’ll need your district’s Canvas developer key.", "ستحتاج إلى مفتاح المطوّر الخاص بمنطقتك في Canvas.") :
        t("Connect to choose what your district shares.", "اتصل لتحديد ما تشاركه منطقتك.")],
      unavailable:[never, id === "canvas" ? t("The district’s Canvas key is unavailable.", "مفتاح Canvas الخاص بالمنطقة غير متاح.") :
        t("Aivo hasn’t set up access for this district yet.", "لم يُعِدّ أيفو الوصول لهذه المنطقة بعد.")],
      ready:[last, change], syncing:[last, change + " " + t("Checking for updates now.", "يجري البحث عن تحديثات.")],
      retry:[last, change + " " + (school ? schoolAsk : t("The next update stopped. Retry a full sync.", "توقّف التحديث التالي. أعِد التحديث الكامل."))],
      expired:[last, change + " " + (school ? schoolAsk : t("Access expired. Reconnect to resume updates.", "انتهى الإذن. أعِد الاتصال لاستئناف التحديثات."))],
      setup:[never, school ? schoolAsk : t("Access granted. Confirm your class links before the first sync.", "مُنح الإذن. أكّد روابط الصفوف قبل أول تحديث.")],
      removed:[t("Deletion scheduled", "تم تحديد موعد الحذف"), deleted]
    };
    const [title,summary] = notes[id] || lines[status[id]];
    const body = summary + (notes[id] && status[id] === "syncing" ? t(" Checking for updates now.", " يجري البحث عن تحديثات.") :
      notes[id] && status[id] === "retry" ? t(" The update stopped. Retry a full sync.", " توقّف التحديث. أعِد التحديث الكامل.") : "");
    return `<div class="dist-syncinfo"><strong>${title}</strong><p>${body}</p></div>`;
  }
  function tools(id) {
    const state = status[id];
    if (school || ["unavailable","removed"].includes(state)) return "";
    const btn = (key,text,mode) => action(key,text,mode,id);
    const disconnect = btn("disconnect",t("Disconnect", "قطع الاتصال"),"quiet");
    const test = btn("test",t("Test", "اختبار"));
    const actions = {
      ready: btn("sync",t("Sync now", "تحديث الآن"),"primary") + test + disconnect,
      off: btn("connect",t("Connect", "اتصال"),"primary"),
      setup: btn("link",t("Review links", "مراجعة الروابط"),"primary") + test + disconnect,
      syncing: btn("progress",t("View progress", "عرض التقدّم")) + disconnect,
      expired: btn("connect",t("Reconnect", "إعادة الاتصال"),"primary") + disconnect,
      retry: btn("sync",t("Retry full sync", "إعادة التحديث"),"primary") + test + disconnect
    };
    return `<div class="dist-tools">${actions[state]}</div>`;
  }
  function card(id) {
    const [_,symbol,subtitle] = providers[id];
    const [state,mark,tone] = states[status[id]];
    const secondary = id === "classlink";
    const badge = `<span class="dist-chip dist-${tone}">${icon(mark,16)}${state}</span>`;
    const heading = `<h2 id="dist-title-${id}" tabindex="-1">${name(id)}</h2>`;
    const visual = `<span class="dist-icon">${icon(symbol,24)}</span>`;
    return `<article class="${secondary ? "dist-more" : "dist-card"}" data-id="${id}" aria-labelledby="dist-title-${id}">
      ${secondary ? `<div class="dist-row"><div class="dist-top">${visual}<div>${heading}${badge}</div></div>` :
        `<div class="dist-top">${visual}${badge}</div><div class="dist-head">${heading}<p class="dist-small">${subtitle}</p></div>`}
      ${flows(id)}${syncInfo(id)}${tools(id)}${secondary ? "</div>" : ""}</article>`;
  }
  root.innerHTML = '<div class="dist"></div><dialog class="dist-modal" aria-labelledby="dist-title"></dialog>';
  const page = root.querySelector(".dist");
  const modal = root.querySelector("dialog");
  function draw(message="") {
    const blocked = ["error","denied"].includes(scenario);
    const unavailable = scenario === "error";
    const heading = school ? t("School connections", "اتصالات المدرسة") : t("Integrations", "الأنظمة المتصلة");
    const caption = school ? t("School admin · Cedar Grove School", "إدارة المدرسة · مدرسة سيدار غروف") : t("District admin · Willow Creek Schools", "إدارة المنطقة · مدارس ويلو كريك");
    const lead = school ? t("View only. Your district administrator manages these connections.", "للعرض فقط. يدير مسؤول المنطقة هذه الاتصالات.") :
      t("Manage how your district shares class lists and assignments with Aivo.", "تحكّم في كيفية مشاركة قوائم الصفوف والواجبات مع أيفو.");
    page.innerHTML = `<div class="dist-title"><div><p class="dist-small">${caption}</p><h1>${heading}</h1>
        ${blocked ? "" : `<p class="dist-summary">${lead}</p>`}</div>
        ${action("preview",icon("sliders")+t("Preview states","حالات العرض"))}</div>
      ${message ? `<div class="dist-banner" role="status">${icon("check")}<span>${message}</span>${action("dismiss",t("Dismiss","إخفاء"),"quiet")}</div>` : ""}
      ${blocked ? `<div class="dist-empty"><h2>${unavailable ? t("We couldn’t load connection details","تعذّر تحميل تفاصيل الاتصال") : t("You don’t have access to this page","ليس لديك إذن لعرض هذه الصفحة")}</h2>
        <p>${unavailable ? t("Try again to check the latest status. Your settings haven’t changed.", "حاول مجددًا للتحقق من الحالة. لم تتغير إعداداتك.") : t("Ask your district administrator for access.", "اطلب الإذن من مسؤول المنطقة.")}</p>
        ${unavailable ? action("reload",t("Try again","حاول مجددًا"),"primary") : ""}</div>` :
        `<div class="dist-grid">${ids.slice(0,3).map(card).join("")}</div>${card("classlink")}`}`;
  }
  function sheet(title, body, buttons, label = current ? name(current) : t("Design preview", "نموذج للتصميم")) {
    modal.innerHTML = `<div class="dist-sheet">
      <div class="dist-top"><strong class="dist-small">${label}</strong>
        <button type="button" class="dist-btn" data-do="cancel" aria-label="${t("Close","إغلاق")}">${icon("close")}</button></div>
      <h2 id="dist-title" tabindex="-1">${title}</h2>${body}
      <div class="dist-actions">${buttons}</div></div>`;
    if (!modal.open) modal.showModal();
    modal.querySelector("h2").focus({preventScroll:true});
    modal.scrollTop = 0;
  }
  const cancel = () => action("cancel",t("Cancel","إلغاء"));
  const finish = () => action("cancel",t("Done","تم"),"primary");
  function close() {
    modal.close();
    opener?.focus();
  }
  function update(next,message,note) {
    if (next) status[current] = next;
    if (note) notes[current] = note;
    else if (next) delete notes[current];
    modal.close();
    draw(message);
    page.querySelector("#dist-title-"+current)?.focus();
  }
  const presets = {
    standard: defaults,
    empty:Object.fromEntries(ids.map(id => [id,"off"])),
    problem:{clever:"expired",google:"retry",canvas:"setup",classlink:"off"},
    working:{clever:"syncing",google:"setup",canvas:"ready",classlink:"ready"},
    missing:{...defaults,canvas:"ready"},
    failed:{...defaults,canvas:"ready"}
  };
  function preview() {
    const options = Object.fromEntries(Object.entries(states).map(([code, labels])=>[code,labels[0]]));
    const modes = { ...scenarios };
    if (school) { delete modes.missing; delete modes.failed; }
    sheet(t("Preview states","حالات العرض"),
      `<p>${t("Choose a scenario or set each system separately. All changes stay in this preview.",
        "اختر حالة عامة أو حدّد حالة كل نظام على حدة. كل التغييرات محصورة في هذا العرض.")}</p>` +
      picker("scenario",t("Page state","حالة الصفحة"),modes,scenario) +
      `<div id="dist-presets" class="dist-box">${ids.map(id=>picker(id,name(id),options,status[id])).join("")}</div>`,
      action("reset",t("Reset preview","استعادة العرض الأصلي"),"quiet") + action("apply",t("Show preview","عرض الحالة"),"primary"));
    const choose = modal.querySelector("#dist-scenario");
    function showFields() {
      modal.querySelector("#dist-presets").hidden = ["denied","error"].includes(choose.value);
    }
    choose.onchange = () => {
      showFields();
      for (const id of ids) modal.querySelector("#dist-"+id).value = (presets[choose.value] || defaults)[id];
    };
    showFields();
  }
  const redirect = () => `<div class="dist-box">
    <strong>${t("Redirect URI", "رابط إعادة التوجيه")}</strong>
    <div class="dist-copy"><code id="dist-uri" dir="ltr" tabindex="0">${uri}</code>
      ${action("copy",t("Copy","نسخ"))}</div>
    <p class="dist-small" id="dist-result" role="status"></p></div>`;
  const choice = (key,text) => `<label class="dist-choice"><input type="radio" name="basis" value="${key}" ${basis === key ? "checked" : ""}>${text}</label>`;
  const basisLabels = {
    agreement:t("The district has a signed agreement for this use.", "لدى المنطقة اتفاقية موقّعة لهذا الاستخدام."),
    written:t("The district has recorded permission from families.", "وثّقت المنطقة إذن الأسر.")
  };
  const disclosure = () => `<div class="dist-box"><strong>${t("District authorization", "إذن المنطقة")}</strong>${basisLabels[basis]}</div>`;
  function authorize() {
    sheet(t("Check permission to share","تحقّق من إذن المشاركة"),
      `<p>${t("Choose the record that covers this connection. If you’re unsure, ask your district’s privacy contact before continuing.",
        "اختر السجل الذي يجيز هذا الاتصال. إذا لم تكن متأكدًا فاسأل مسؤول الخصوصية في المنطقة قبل المتابعة.")}</p>
        ${flows(current)}
        <fieldset><legend>${t("What authorizes this use?", "ما الذي يجيز هذا الاستخدام؟")}</legend>
        ${Object.entries(basisLabels).map(([k,v])=>choice(k,v)).join("")}</fieldset>
        <label class="dist-choice"><input id="dist-checked" type="checkbox">${t("I checked the district’s record for these students and this use.",
          "تحققت من سجل المنطقة لهؤلاء الطلاب ولهذا الاستخدام.")}</label>
        <p class="dist-small">${t("Preview only. No record will be saved.", "هذا عرض فقط. لن يُحفظ أي سجل.")}</p>`,
      cancel() + action("next",t("Continue","متابعة"),"primary"));
    const next = modal.querySelector('[data-do="next"]');
    const check = () => { next.disabled = !modal.querySelector("input:checked[name=basis]") || !modal.querySelector("#dist-checked").checked; };
    modal.querySelector("fieldset").onchange = check;
    modal.querySelector("#dist-checked").onchange = check;
    check();
  }
  function provider() {
    const canvas = current === "canvas";
    const details = canvas ? `<p>${t("In Canvas, open your district’s developer key. Add this exact address to Redirect URIs, then save the key.",
      "في Canvas، افتح مفتاح المطوّر الخاص بالمنطقة. أضف هذا العنوان كما هو إلى روابط إعادة التوجيه ثم احفظ المفتاح.")}</p>
      ${redirect()}
      <div class="dist-box"><strong>${t("Example settings · read only","مثال للإعدادات · للعرض فقط")}</strong>
        <label>${t("Canvas address","عنوان Canvas")}<input dir="ltr" type="text" readonly value="https://willow.example.org"></label>
        <label>${t("Client ID","معرّف العميل")}<input dir="ltr" type="text" readonly value="10000000000001"></label>
        <p>${t("Client secret","المفتاح السري")} · <bdi>••••••••</bdi></p>
        <p class="dist-small">${t("Never enter a real key in a preview.", "لا تُدخل مفتاحًا حقيقيًا في العرض.")}</p></div>` :
      `<p>${current === "google" ? t("Use your district account. Only courses this account can see will appear. Aivo won’t open Google Drive files.",
        "استخدم حساب المنطقة. لن تظهر إلا المقررات التي يستطيع هذا الحساب عرضها. لن يفتح أيفو ملفات Google Drive.") :
        t("Use your district administrator account. Check the schools and class lists you want to share.",
          "استخدم حساب مسؤول المنطقة. راجع المدارس وقوائم الصفوف التي تريد مشاركتها.")}</p>`;
    sheet(t("Connect to ","الاتصال بنظام ") + name(current), details + disclosure() +
        `<p class="dist-small">${t("The next step previews the return from the provider. No sign-in page will open.",
          "تعرض الخطوة التالية نتيجة العودة من النظام. لن تُفتح صفحة تسجيل دخول.")}</p>` +
        picker("return",t("Preview result","نتيجة العرض"),{
          allow:t("Access granted","مُنح الإذن"),
          deny:t("Permission declined","رُفض الإذن"),
          stop:t("Sign-in canceled","أُلغي تسجيل الدخول"),
          account:t("Wrong district account","حساب منطقة أخرى"),
          ...(canvas ? {uri:t("Redirect URI doesn’t match","رابط إعادة التوجيه غير مطابق")} : {}),
          error:t("Connection failed","تعذّر الاتصال")
        },"allow"), cancel() + action("grant",t("Preview connection","معاينة الاتصال"),"primary"));
  }
  function complete() {
    const result = modal.querySelector("#dist-return").value;
    if (result === "allow") {
      if (status[current] === "expired") {
        update("ready",t("Access renewed. You can sync again.","تجدّد الإذن. يمكنك التحديث من جديد."));
      } else {
        update("setup",t("Access granted. Review the class link to finish setup.","مُنح الإذن. راجع رابط الصف لإكمال الإعداد."));
      }
      return;
    }
    const errors = {
      deny:t("Permission was declined. Review the sharing details with your district administrator before trying again.",
        "رُفض الإذن. راجع تفاصيل المشاركة مع مسؤول المنطقة قبل المحاولة مجددًا."),
      stop:t("Sign-in was canceled. You can return to setup when you’re ready.","أُلغي تسجيل الدخول. يمكنك العودة إلى الإعداد عندما تكون مستعدًا."),
      account:t("Use a Willow Creek Schools administrator account. No other district can be linked here.",
        "استخدم حساب مسؤول مدارس ويلو كريك. لا يمكن ربط منطقة أخرى هنا."),
      uri:t("Check the redirect URI on your Canvas developer key. Copy the whole address below and save it in Canvas.",
        "تحقّق من رابط إعادة التوجيه في مفتاح المطوّر. انسخ العنوان الكامل أدناه واحفظه في Canvas."),
      error:t("The school system didn’t respond. Wait a few minutes and try again.","لم يستجب النظام. انتظر بضع دقائق ثم حاول مجددًا.")
    };
    sheet(t("Connection not completed","لم يكتمل الاتصال"),`<p>${errors[result]}</p>${result === "uri" ? redirect() : ""}`,
      cancel() + action("back",t("Back to setup","العودة إلى الإعداد"),"primary"));
  }
  function disconnect() {
    const missing = scenario === "missing";
    const explain = t("Aivo will stop updates and end access immediately. Your original records in ","سيوقف أيفو التحديثات وينهي الوصول فورًا. ستبقى سجلاتك الأصلية في ") + name(current) +
      t(" will stay there."," كما هي.");
    const deletion = t("Aivo will delete imported ","سيحذف أيفو البيانات المستوردة من ") + type(current) +
      t(" after 30 days, on January 13, 2027."," بعد ٣٠ يومًا، في ١٣ يناير ٢٠٢٧.");
    sheet(t("Disconnect ","قطع الاتصال بنظام ") + name(current) + t("?","؟"),
      missing ? `<p>${t("We couldn’t check when Aivo would delete imported records. The connection stays active. Ask the district privacy contact for the schedule.",
        "تعذّر التحقق من موعد حذف السجلات المستوردة. يبقى الاتصال نشطًا. اطلب الجدول من مسؤول الخصوصية.")}</p>` :
        `<p>${explain}</p><div class="dist-box"><strong>${t("Example schedule · for review only","جدول افتراضي للمراجعة فقط")}</strong>
        <p>${deletion}</p></div>`, missing ? finish() : action("cancel",t("Stay connected","إبقاء الاتصال")) + action("remove",t("Disconnect","قطع الاتصال"),"primary"));
  }
  function link() {
    sheet(t("Review the class link","مراجعة رابط الصف"),
      `<div class="dist-box"><strong>${name(current)}</strong><p>${t("Grade 5 math · Section B","رياضيات الصف الخامس · الشعبة ب")}</p>
        <strong>${t("Aivo class","الصف في أيفو")}</strong><p>${t("Cedar Grove School · Class 5B · Dana M.","مدرسة سيدار غروف · الصف الخامس ب · دانا م.")}</p></div>
        <p>${t("If these are different classes, cancel and ask the school to check its records. Unmatched students stay out of this class until the school reviews them.",
          "إذا كان الصفّان مختلفين فألغِ العملية واطلب من المدرسة مراجعة السجلات. لا يُضاف أي طالب لم تتطابق بياناته حتى تراجعها المدرسة.")}</p>`,
      cancel() + action("linked",t("Confirm link","تأكيد الربط"),"primary"));
  }
  function progress() {
    sheet(t("Sync in progress","جارٍ التحديث"),
      `<p>${t("Aivo is checking for changes. You can leave this page. The last sync time changes only when the update finishes.",
      "يبحث أيفو عن تغييرات. يمكنك مغادرة الصفحة. لن يتغير وقت آخر تحديث إلا عند اكتماله.")}</p>` +
      picker("outcome",t("Preview result","نتيجة العرض"),{complete:t("Finished","اكتمل التحديث"),failure:t("Interrupted","توقّف التحديث")}, "complete"),
      action("cancel",t("Close","إغلاق")) + action("resolve",t("Preview result","عرض النتيجة"),"primary"));
  }
  function test() {
    const fail = scenario === "failed";
    const report = fail ? t("The system didn’t respond. Check its availability and try again. Access settings haven’t changed.",
      "لم يستجب النظام. تحقّق من توفره ثم حاول مجددًا. لم تتغيّر إعدادات الوصول.") :
      t("Aivo can read the selected ","يستطيع أيفو قراءة ") + type(current) + t(". This test didn’t import or send any records.", ". لم يستورد الاختبار أي سجلات ولم يرسلها.");
    sheet(fail ? t("Connection test failed","تعذّر اختبار الاتصال") : t("Connection test passed","نجح اختبار الاتصال"), `<p>${report}</p>`, finish());
  }
  async function copyURI() {
    const output = modal.querySelector("#dist-result");
    const code = modal.querySelector("#dist-uri");
    try {
      await navigator.clipboard.writeText(uri);
      output.textContent = t("Redirect URI copied.","نُسخ رابط إعادة التوجيه.");
    } catch {
      if (!code.isConnected) return;
      code.focus();
      const range = document.createRange();
      range.selectNodeContents(code);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      output.textContent = t("Copy the selected address using your device’s Copy command.","استخدم أمر النسخ في جهازك لنسخ العنوان المحدد.");
    }
  }
  root.addEventListener("click",event => {
    const button = event.target.closest("[data-do]");
    if (!button) return;
    if (page.contains(button)) {
      current = button.dataset.for || "";
      opener = button;
    }
    const key = button.dataset.do;
    switch (key) {
      case "preview": return preview();
      case "cancel": return close();
      case "dismiss":
        page.querySelector(".dist-banner").remove();
        page.querySelector("[data-do=preview]").focus();
        return;
      case "reset":
      case "reload":
      case "apply": {
        scenario = key === "apply" ? modal.querySelector("#dist-scenario").value : "standard";
        for (const id of ids) status[id] = key === "apply" ? modal.querySelector("#dist-"+id).value : defaults[id];
        notes = {};
        modal.close();
        draw();
        page.querySelector("[data-do=preview]").focus();
        return;
      }
    }
    if (school || !ids.includes(current)) return;
    switch (key) {
      case "connect": basis = ""; return authorize();
      case "next":
        if (!modal.querySelector("#dist-checked").checked || !modal.querySelector("input[name=basis]:checked")) return;
        basis = modal.querySelector("input[name=basis]:checked").value;
        return provider();
      case "copy": return copyURI();
      case "back": return provider();
      case "grant": return complete();
      case "link": return link();
      case "linked": return update("ready",t("Class 5B linked. Start the first sync when you’re ready.", "تم ربط الصف الخامس ب. يمكنك الآن بدء أول تحديث."),
        [t("No sync yet","لم يُجرَ أي تحديث بعد"), t("Class 5B is ready to sync.","الصف الخامس ب جاهز للتحديث.")]);
      case "test": return test();
      case "sync":
        if (scenario === "failed") return sheet(t("Sync couldn’t start","تعذّر بدء التحديث"),
          `<p>${t("The system didn’t respond. Wait a few minutes, then try a full sync again.","لم يستجب النظام. انتظر بضع دقائق ثم حاول التحديث الكامل مجددًا.")}</p>`, finish());
        return update("syncing",t("Sync requested. Check progress for the result.","طُلب التحديث. اطّلع على التقدّم لمعرفة النتيجة."),
          notes[current] || undefined);
      case "progress": return progress();
      case "resolve": {
        const failed = modal.querySelector("#dist-outcome").value === "failure";
        if (failed) return update("retry",t("The sync stopped. Retry to check all records.","توقّف التحديث. حاول مجددًا للتحقق من كل السجلات."), notes[current]);
        const summary = isRoster(current) ? t("1 class list updated. The school needs to check 2 student matches.",
          "حُدّثت قائمة صف واحد. تحتاج المدرسة إلى التحقق من مطابقة طالبين.") :
          t("2 new assignments sent to teachers for review.","أُرسل واجبان جديدان للمعلّمين للمراجعة.");
        return update("ready", t("Sync finished. ","اكتمل التحديث. ") + summary, [t("Last sync · Dec 14 · 10:15 am CST","آخر تحديث · ١٤ ديسمبر · ١٠:١٥ ص بتوقيت شيكاغو"), summary]);
      }
      case "disconnect": return disconnect();
      case "remove": if (scenario !== "missing") update("removed", deleted);
    }
  });
  draw();
};
