/* The same syllabus review for both sources. All decisions live in this view only. */
window.teacherSample = function (root, arabic) {
  const t = (en, ar) => arabic ? ar : en;
  const teacher = t("Dana M.", "دانا م.");
  const group = t("Class 5B", "الصف الخامس ب");
  const school = t("Cedar Grove School", "مدرسة سيدار غروف");
  const week = t("Dec 14–18, 2026", "١٤ إلى ١٨ ديسمبر ٢٠٢٦");
  const at = t("Dec 14, 2026 · 9:30 am CST", "١٤ ديسمبر ٢٠٢٦ · ٩:٣٠ ص بتوقيت شيكاغو");
  const course = t("Grade 5 math · Section B", "رياضيات الصف الخامس · الشعبة ب");
  const source = name => `${t("From", "من")} <bdi dir="ltr">${name}</bdi>`;
  const decision = t(`Decision by ${teacher}`, `القرار بيد ${teacher}`);
  const objectives = {
    compare: t("Comparing fractions", "مقارنة الكسور"),
    place: t("Placing fractions on a number line", "تمثيل الكسور على خط الأعداد"),
    equivalent: t("Finding equivalent fractions", "إيجاد الكسور المتكافئة"),
    add: t("Adding fractions", "جمع الكسور")
  };
  const work = [
    {
      provider: "Google Classroom",
      title: t("Fractions on a number line", "الكسور على خط الأعداد"),
      description: t("Place one half and three quarters on the line. Explain which fraction is greater.",
        "ضع النصف وثلاثة أرباع على خط الأعداد. اشرح أيّ الكسرين أكبر."),
      match: "compare",
      reason: t("The description asks learners to decide which of two fractions is greater.",
        "يطلب وصف الواجب من المتعلّمين تحديد أيّ الكسرين أكبر.")
    },
    {
      provider: "Canvas",
      title: t("Make the same amount", "كوّن الكمية نفسها"),
      description: t("Shade half of a rectangle. Show the same amount in fourths and eighths.",
        "ظلّل نصف مستطيل. مثّل الكمية نفسها بالأرباع ثم بالأثمان."),
      match: "equivalent",
      reason: t("Learners use different denominators to show the same amount.",
        "يستخدم المتعلّمون مقامات مختلفة لتمثيل الكمية نفسها.")
    },
    {
      provider: "Google Classroom",
      title: t("Friday’s math journal", "يوميات الرياضيات ليوم الجمعة"),
      description: t("Tell me about a strategy you used this week.",
        "حدّثني عن طريقة استخدمتها لحلّ مسألة هذا الأسبوع."),
      reason: t("The title and description don’t name a skill. Choose an objective if you know the topic, keep this as extra practice or ignore it.",
        "لا يذكر العنوان أو الوصف مهارة محدّدة. اختر هدفًا إذا كنت تعرف الموضوع، أو احتفظ بالواجب للتدريب الإضافي، أو تجاهله.")
    }
  ];
  const states = {
    ready: t("Connected", "متصل"),
    empty: t("No assignments", "لا توجد واجبات"),
    disconnected: t("Not connected", "غير متصل"),
    delayed: t("Sync delayed", "تأخّر التحديث"),
    unavailable: t("Load error", "تعذّر التحميل"),
    readonly: t("Read only", "للقراءة فقط"),
    denied: t("Access denied", "الوصول مرفوض"),
    "save-error": t("Save error", "تعذّر الحفظ")
  };
  const outcomes = {
    confirm: t("Objective confirmed", "تم تأكيد الهدف"),
    ignore: t("Ignored", "تم التجاهل"),
    practice: t("Extra practice", "تدريب إضافي")
  };
  const effects = {
    confirm: t("This objective can guide lessons for learners who received the assignment. Each learner keeps their own level and supports.",
      "يمكن أن يوجّه هذا الهدف دروس المتعلّمين الذين تلقّوا الواجب. يحتفظ كلّ متعلّم بمستواه ووسائل الدعم الخاصة به."),
    ignore: t("Aivo will leave this assignment out of lessons and practice. The original assignment stays in the course.",
      "سيستبعد أيفو هذا الواجب من الدروس والتدريبات. يبقى الواجب الأصلي في المقرّر."),
    practice: t("Learners who received the assignment can use it for extra practice. It won’t guide their lessons.",
      "يمكن لمن تلقّى الواجب استخدامه للتدريب الإضافي. لن يوجّه الواجب دروسهم.")
  };
  const labels = {
    confirm: t("Confirm objective", "تأكيد الهدف"),
    practice: t("Keep as extra practice", "الاحتفاظ به للتدريب الإضافي"),
    ignore: t("Ignore", "تجاهل"),
    change: t("Change objective", "تغيير الهدف"),
    choose: t("Choose objective", "اختيار هدف"),
    revise: t("Review again", "مراجعة من جديد"),
    retry: t("Try again", "إعادة المحاولة")
  };
  const action = (key, primary = false, label = labels[key]) =>
    `<button type="button" class="${primary ? "review-primary" : ""}" data-review-action="${key}">${label}</button>`;
  const options = (items, current) => Object.entries(items).map(([key, label]) =>
    `<option value="${key}" ${key === current ? "selected" : ""}>${label}</option>`).join("");
  const view = document.createElement("div");
  view.className = "review-view";
  view.dir = arabic ? "rtl" : "ltr";
  view.lang = arabic ? "ar" : "en";
  view.innerHTML = `
    <div class="review-bar">
      <div class="review-tabs" role="group" aria-label="${t("Teacher workspace", "مساحة المعلّم")}">
        <button type="button" data-review-tab="review">${t("Review", "المراجعة")}</button>
        <button type="button" data-review-tab="class">${t("My class", "صفّي")}</button>
      </div>
      <label class="review-state">${t("Sample state", "حالة النموذج")}
        <select id="review-state">${options(states, "ready")}</select>
      </label>
    </div>
    <div class="review-content"></div>
    <dialog class="review-dialog" aria-labelledby="review-dialog-title"></dialog>`;
  root.replaceChildren(view);
  const state = view.querySelector("#review-state");
  const content = view.querySelector(".review-content");
  const dialog = view.querySelector("dialog");
  let tab = "review";
  let index = 0;
  let revising = false;

  function status(item) {
    if (item.saved) return outcomes[item.saved.action];
    return item.match ? t("To review", "بانتظار المراجعة") : t("No match", "لا يوجد تطابق");
  }

  function queue() {
    return `<aside class="review-card review-queue" aria-labelledby="review-list-title">
      <h2 id="review-list-title">${t("Imported work", "الواجبات المستوردة")}</h2>
      <p class="review-meta">${t("Course sync", "مزامنة المقرّرات")} · ${at}</p>
      <div class="review-list">
        ${work.map((item, i) => `<button type="button" data-review-item="${i}" aria-pressed="${i === index}">
          <span class="review-meta">${source(item.provider)}</span>
          <strong>${item.title}</strong>
          <span class="review-meta">${status(item)}</span>
        </button>`).join("")}
      </div>
      <select id="review-item" aria-labelledby="review-list-title">
        ${options(work.map(item => item.title), String(index))}
      </select>
    </aside>`;
  }

  function assignment(readonly) {
    const item = work[index];
    const saved = item.saved;
    const objective = saved?.objective || item.match;
    const proposal = objective && !saved?.objective;
    const body = saved && !revising ? `
      <div class="review-inset" data-review-receipt tabindex="-1">
        <span class="review-meta">${t("Sample decision", "قرار توضيحي")} · ${teacher} · ${at}</span>
        <h3>${outcomes[saved.action]}</h3>
        ${saved.objective ? `<strong>${objectives[saved.objective]}</strong>` : ""}
        <p>${effects[saved.action]}</p>
        ${saved.objective ? `<p class="review-meta">${t("No lesson results yet.", "لم تتوفّر نتائج الدروس بعد.")}</p>` : ""}
      </div>
      ${readonly ? "" : action("revise")}` : `
      <div class="review-inset">
        ${proposal ? `<span class="review-ai">${t("AI proposal", "اقتراح الذكاء الاصطناعي")}</span>` : ""}
        <h3>${objectives[objective] || t("No matching objective", "لا يوجد هدف مطابق")}</h3>
        <p>${saved?.objective ? t(`${teacher} chose this objective.`, `اختارت ${teacher} هذا الهدف.`) : item.reason}</p>
        ${readonly ? "" : action("change", !objective, objective ? labels.change : labels.choose)}
      </div>
      ${readonly ? "" : `<div class="review-decision">
        <strong>${decision}</strong>
        <p>${saved ? t("Your last decision stays in place until you save a new one.",
          "يبقى قرارك السابق ساريًا حتى تحفظ قرارًا جديدًا.") :
          t("Only a confirmed objective can guide lessons.", "لا يوجّه الدروس إلّا هدف تؤكّده.")}</p>
        <div class="review-actions">
          ${objective ? action("confirm", true) : ""}
          ${action("practice")}${action("ignore")}
        </div>
      </div>`}`;
    return `<article class="review-card review-detail" aria-labelledby="review-title">
      <div>
        <span class="review-meta">${source(item.provider)}</span>
        <h2 id="review-title">${item.title}</h2>
        <p>${item.description}</p>
      </div>
      ${body}
    </article>`;
  }

  function notice(title, message, retry = false) {
    return `<div class="review-card review-notice">
      <h2>${title}</h2><p>${message}</p>${retry ? action("retry") : ""}
    </div>`;
  }

  function classView() {
    return `<div class="review-courses">${["Google Classroom", "Canvas"].map(provider => `
      <article class="review-card review-notice">
        <span class="review-meta"><bdi dir="ltr">${provider}</bdi> · ${states.ready}</span>
        <h2>${course}</h2>
        <p>${t("Assignments from this course go to syllabus review. Only the title and description are used to suggest a match.",
          "تظهر واجبات هذا المقرّر في مراجعة المنهج. يُستخدم العنوان والوصف فقط لاقتراح هدف مطابق.")}</p>
        <p class="review-meta">${t("Last successful sync", "آخر مزامنة ناجحة")} · ${at}</p>
      </article>`).join("")}</div>
      <p>${t("Wrong course? Ask the district administrator at Willow Creek Schools to check the connection.",
        "هل المقرّر غير صحيح؟ اطلب من مسؤول منطقة ويلو كريك التعليمية التحقّق من الربط.")}</p>`;
  }

  function panels() {
    const mode = state.value;
    if (mode === "denied") return notice(t("You don’t have access", "لا تملك صلاحية الوصول"),
      t("If you teach this class, ask your school office to check your access.",
        "إذا كنت تدرّس هذا الصف، فاطلب من إدارة المدرسة التحقّق من صلاحياتك."));
    if (mode === "unavailable") return notice(t("We couldn’t load the class", "تعذّر تحميل بيانات الصف"),
      t("Try again to check the courses and assignments.", "أعد المحاولة لعرض المقرّرات والواجبات."), true);
    if (mode === "disconnected") return notice(t("No course connected", "الصف غير مرتبط بأيّ مقرّر"),
      t("Ask the district administrator at Willow Creek Schools to connect this class to Google Classroom or Canvas. Assignments will appear in Review.",
        "اطلب من مسؤول منطقة ويلو كريك التعليمية ربط الصف بمقرّر على Google Classroom أو Canvas. ستظهر الواجبات في المراجعة."));
    if (mode === "delayed") return notice(t("The course sync is taking longer than usual", "تستغرق مزامنة المقرّر وقتًا أطول من المعتاد"),
      t("New work may be missing. Check again before making a decision. If the delay continues, contact your district administrator.",
        "قد لا تظهر الواجبات الجديدة بعد. تحقّق مجدّدًا قبل اتخاذ قرار. إذا استمرّ التأخير، فتواصل مع مسؤول المنطقة التعليمية."), true);
    if (tab === "class") return classView();
    if (mode === "empty") return notice(t("No assignments yet", "لا توجد واجبات بعد"),
      t(`No work came through in the last course sync on ${at}. Check My class to see the connected courses.`,
        `لم تصل واجبات في آخر مزامنة للمقرّرات في ${at}. افتح «صفّي» للاطّلاع على المقرّرات المرتبطة.`));
    const readonly = mode === "readonly";
    return `${readonly ? `<p class="review-readonly">${t("Read only. Only a teacher with review access can save decisions.",
      "للقراءة فقط. يتطلّب حفظ القرارات صلاحية المراجعة للمعلّم.")}</p>` : ""}
      <div class="review-grid">${queue()}${assignment(readonly)}</div>`;
  }

  function render(focus) {
    for (const button of view.querySelectorAll("[data-review-tab]")) {
      button.setAttribute("aria-pressed", String(button.dataset.reviewTab === tab));
    }
    const heading = tab === "review" ? t("Syllabus review", "مراجعة المنهج") : t("My class", "صفّي");
    content.innerHTML = `<div class="review-heading">
      <span class="review-meta">${t("Teacher", "المعلّم")} · ${teacher}${state.value === "denied" ? "" : " · " + school}</span>
      <h1 tabindex="-1">${heading}</h1>
      ${state.value === "denied" ? "" : `<p>${group} · ${t("Math", "الرياضيات")} · ${week}</p>`}
    </div>${panels()}`;
    if (focus) content.querySelector(focus).focus();
  }

  function ask(key) {
    const item = work[index];
    const change = key === "change";
    const kind = change ? "confirm" : key;
    const objective = item.saved?.objective || item.match;
    const heading = change ? (objective ? labels.change : labels.choose) : labels[key];
    dialog.innerHTML = `<form>
      <h2 id="review-dialog-title">${heading}</h2>
      <div>
        <strong>${item.title}</strong>
        <p>${group} · ${week}</p>
      </div>
      ${change ? `<label>${t("Lesson objective", "هدف الدرس")}
        <select id="review-objective" required>
          <option value="">${labels.choose}</option>
          ${options(objectives, objective)}
        </select></label>` : kind === "confirm" ? `<strong>${objectives[objective]}</strong>` : ""}
      <p>${effects[kind]}</p>
      ${item.saved ? `<p>${t("This replaces your earlier decision for this assignment.", "يحلّ هذا القرار محل قرارك السابق لهذا الواجب.")}</p>` : ""}
      <p class="review-meta">${decision}</p>
      <p role="alert" hidden></p>
      <div class="review-actions">
        <button type="button" autofocus data-review-cancel>${t("Cancel", "إلغاء")}</button>
        <button class="review-primary" type="submit" data-review-save>${labels[kind]}</button>
      </div>
    </form>`;
    dialog.querySelector("[data-review-cancel]").onclick = () => dialog.close();
    const picker = dialog.querySelector("#review-objective");
    const save = dialog.querySelector("[data-review-save]");
    if (picker) {
      picker.onchange = () => { save.disabled = !picker.value; };
      save.disabled = !picker.value;
    }
    dialog.querySelector("form").onsubmit = event => {
      event.preventDefault();
      if (state.value === "save-error") {
        const error = dialog.querySelector("[role=alert]");
        error.hidden = false;
        error.textContent = t("We couldn’t save this decision. Nothing changed. Review your choice and try again.",
          "تعذّر حفظ القرار. لم يتغيّر شيء. راجع اختيارك وأعد المحاولة.");
        save.textContent = labels.retry;
        state.value = "ready";
        return;
      }
      item.saved = { action: kind, objective: kind === "confirm" ? (picker?.value || objective) : null };
      revising = false;
      dialog.close();
      render("[data-review-receipt]");
    };
    dialog.showModal();
  }

  state.onchange = () => {
    revising = false;
    for (const item of work) delete item.saved;
    render();
  };
  content.onchange = event => {
    if (event.target.id === "review-item") {
      index = Number(event.target.value);
      revising = false;
      render("#review-item");
    }
  };
  view.onclick = event => {
    const button = event.target.closest("button");
    if (!button) return;
    const { reviewTab, reviewItem, reviewAction } = button.dataset;
    if (reviewTab) {
      tab = reviewTab;
      revising = false;
      render();
    } else if (reviewItem !== undefined) {
      index = Number(reviewItem);
      revising = false;
      render(`[data-review-item="${index}"]`);
    } else if (reviewAction === "retry") {
      state.value = "ready";
      render("h1");
    } else if (reviewAction === "revise") {
      revising = true;
      render("[data-review-action=change]");
    } else if (reviewAction) {
      ask(reviewAction);
    }
  };
  render();
};
