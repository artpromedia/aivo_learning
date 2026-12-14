// Local review only. Reloading discards the example history and board.
(() => {
  "use strict";
  let previous;
  window.records = function(page, { t, go, icon }) {
    previous?.abort();
    previous = new AbortController();
    const { signal } = previous;
    const on = (type, handle) => document.addEventListener(type, handle, { signal });
    const esc = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
    const language = t("en-US", "ar-EG");
    // Start all actions after the dated sample entries, in the viewer's time zone.
    let sampleTime = Date.parse("2026-12-14T17:00:00Z");
    const nextTime = () => new Date(sampleTime += 60000).toISOString();
    const count = n => new Intl.NumberFormat(language).format(n);
    const clock = new Intl.DateTimeFormat(language, {
      day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "shortOffset"
    });
    const stamp = iso => `<time class="sub" datetime="${iso}">${clock.format(new Date(iso))}</time>`;
    const day = iso => new Intl.DateTimeFormat(language, {
      day: "numeric", month: "long", year: "numeric"
    }).format(new Date(iso + "T12:00:00"));
    const school = t("Cedar Grove School", "مدرسة سيدار غروف");
    const district = t("Brightwater District", "منطقة برايت ووتر التعليمية");
    const contact = t("School coordinator", "منسقة المدرسة");
    const address = '<bdi>school@example.invalid</bdi>';
    const requester = '<bdi>family@example.invalid</bdi>';
    const me = t("You", "أنت");
    const link = (where, title, symbol, primary = false) =>
      `<a class="btn${primary ? " primary" : ""}" href="${go(where)}">${icon(symbol)}${title}</a>`;
    const pill = (symbol, title, tone = "") => `<span class="pill ${tone}">${icon(symbol)}${title}</span>`;
    const heading = (symbol, title, meta, actions) => `
      <section class="card between">
        <div class="rd-title">
          <span class="rd-badge">${icon(symbol)}</span>
          <div><h2>${title}</h2><div class="rd-meta">${meta}</div></div>
        </div>
        <div class="flex">${actions}</div>
      </section>`;
    const block = (title, body) => `<section class="card rd-block"><h2>${title}</h2>${body}</section>`;
    const facts = rows => `<dl class="rd-facts">${rows.map(([k,v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
    const more = (label, body) => `<details class="rd-details"><summary>${label}${icon("plus")}</summary>${body}</details>`;
    const pick = (name, title, list) => `<label>${title}<select name="${name}">${list.map(s => `<option>${s}</option>`).join("")}</select></label>`;
    const submit = (title, symbol) => `<button type="submit" class="btn primary">${icon(symbol)}${title}</button>`;
    const receipt = '<p data-rd-receipt role="status" aria-live="polite"></p>';
    const timelineItem = (symbol, title, audience, text, iso, privateNote = false) => `
      <li class="${privateNote ? "rd-private" : ""}">
        <span class="rd-badge">${icon(symbol)}</span>
        <div class="rd-entry">
          <div class="between"><strong>${title}</strong>${stamp(iso)}</div>
          <div class="sub rd-line">${privateNote ? icon("lock") : ""}${audience}</div>
          <p>${text}</p>
        </div>
      </li>`;
    const event = t("Event", "حدث");
    const internal = t("Staff only", "للموظفين فقط");
    const note = t("Internal note", "ملاحظة داخلية");
    const visible = t("Visible to the customer", "مرئي للعميل");
    const timeline = items => `<ol class="rd-feed" role="list" data-rd-history>${items.join("")}</ol>`;
    const initialNext = t("Confirm a pilot start date", "تأكيد موعد بدء التجربة");
    const caseNext = t("Check the hand-off status", "التحقق من حالة الإحالة");
    const nextLabel = t("Next step", "الخطوة التالية");
    const dueLabel = t("Due date", "تاريخ الاستحقاق");
    const reminder = t("Remind me", "ذكّرني");
    const reminderDay = t("One day before", "قبل يوم واحد");

    // Only the request and case reference cross into the receiving team's preview.
    // The requester, notes and Support's follow-up stay on the original case.
    const targets = [
      [t("Finance", "المالية"), t("Refund request", "طلب استرداد مبلغ"), "RF"],
      [t("Security", "الأمن"), t("Privacy request", "طلب خصوصية"), "PR"],
      [t("Focus operations", "فريق التركيز"), t("Focus release", "إنهاء وضع التركيز"), "FO"],
      [t("Content seat", "مسؤول المحتوى"), t("Content correction", "تصحيح المحتوى"), "CC"],
      [t("Engineering", "الهندسة"), t("Bug report", "بلاغ عن خلل"), "EN"]
    ];
    const caseNumber = t("Case 1042", "الحالة ١٠٤٢");
    let nextReference = 204;
    function handoff(target, reason, when, followUp, returned = false) {
      const [team, kind, prefix] = target;
      const ref = prefix + "-" + nextReference++;
      const id = "rd-handoff-" + ref;
      const number = `<bdi dir="ltr">${ref}</bdi>`;
      const actor = t("Support agent", "موظف الدعم");
      const status = returned
        ? pill("alert", t("Needs details", "مطلوب تفاصيل"), "warn")
        : pill("clock", t("Awaiting review", "بانتظار المراجعة"));
      const title = `${kind} · ${number}`;
      const label = t("Internal case event", "حدث داخلي للحالة");
      const link = `<a class="rd-jump" href="#${id}">${t("View hand-off", "عرض الإحالة")} ${number}${icon("arrow")}</a>`;
      const entry = timelineItem("arrow", t("Handed off to ", "أُحيلت إلى ") + team,
        `${label} · ${me} · ${internal}`, `${reason}<br>${link}`, when, true);
      const card = `<article class="rd-transfer rd-block" data-rd-handoff id="${id}" tabindex="-1">
        <div class="between"><h3>${title}</h3>${status}</div>
        <div class="rd-meta sub">${icon("lock")}${internal} · ${me} (${actor}) ${icon("arrow")} <strong>${team}</strong> ${stamp(when)}</div>
        <div><strong>${t("Reason", "السبب")}</strong><p dir="auto">${reason}</p></div>
        ${returned ? `<p class="rd-preview">${t("Finance asked for both payment dates. Follow up before requesting another review.", "طلب الفريق المالي تاريخَي الدفعتين. تابع الطلب قبل إحالته للمراجعة مجددًا.")}</p>` : ""}
        <div class="rd-line">${icon("calendar")}<div><strong>${t("Support follow-up", "متابعة الدعم")}</strong><p>${followUp}</p></div></div>
        <details class="rd-details">
          <summary data-rd-recipient>${t("Preview the receiving team’s record", "معاينة السجل لدى الفريق المستلم")}${icon("plus")}</summary>
          <section data-rd-inbox class="rd-preview rd-block">
            <div class="between"><h4>${team} · ${title}</h4>${status}</div>
            <div class="rd-meta sub">${actor} ${stamp(when)}</div>
            <p dir="auto">${reason}</p>
            <div class="rd-meta">${caseNumber} <a class="rd-jump" href="#rd-case">${t("Back to case", "العودة إلى الحالة")}${icon("arrow")}</a></div>
          </section>
        </details>
      </article>`;
      return { card, entry, link };
    }

    function composer(caseMode) {
      const first = caseMode ? 1 : 0;
      const types = caseMode ? [
        ["mail", t("Reply", "رد"), t("Reply to customer", "الرد على العميل"), t("Send reply", "إرسال الرد")],
        ["note", note, note, t("Save note", "حفظ الملاحظة")],
        ["arrow", t("Hand off", "إحالة"), t("Reason for the receiving team", "سبب الإحالة للفريق المستلم"), t("Hand off case", "إحالة الحالة")],
        ["phone", t("Call", "مكالمة"), t("Call outcome", "نتيجة المكالمة"), t("Log call", "تسجيل المكالمة")],
        ["calendar", t("Meeting", "اجتماع"), t("Meeting summary", "ملخص الاجتماع"), t("Log meeting", "تسجيل الاجتماع")],
        ["check", t("Resolve", "حلّ"), t("Resolution for the customer", "الحل المرسل إلى العميل"), t("Resolve and notify", "حلّ وإشعار العميل")]
      ] : [
        ["phone", t("Call", "مكالمة"), t("Call outcome", "نتيجة المكالمة"), t("Log call", "تسجيل المكالمة")],
        ["calendar", t("Meeting", "اجتماع"), t("Meeting summary", "ملخص الاجتماع"), t("Log meeting", "تسجيل الاجتماع")],
        ["mail", t("Email", "بريد إلكتروني"), t("Message", "الرسالة"), t("Send and log", "إرسال وتسجيل")],
        ["note", t("Note", "ملاحظة"), note, t("Save note", "حفظ الملاحظة")]
      ];
      const channel = (i) => {
        const [symbol,, label, action] = types[i];
        const publicMessage = symbol === "mail" || symbol === "check";
        let recipient = "";
        if (publicMessage) {
          recipient = `<div class="rd-preview rd-block">
            <div class="rd-line">${icon("mail")}<strong>${t("To", "إلى")}</strong> ${caseMode ? requester : address}</div>
            <span class="sub">${caseMode ? visible : t("The contact agreed to receive this follow-up.", "وافقت جهة الاتصال على تلقي رسالة المتابعة.")}</span>
          </div>`;
          if (!caseMode) recipient += `<label>${t("Subject","الموضوع")}<input name="subject" required maxlength="100"></label>`;
        } else if (symbol === "arrow") {
          recipient = pick("team", t("Receiving team and request", "الفريق المستلم والطلب"),
            targets.map(([team, kind]) => `${team} · ${kind}`)) +
            `<p class="rd-preview rd-line">${icon("lock")}${t("Only the receiving team gets the reason and case reference. Leave out names and contact details.", "يتلقى الفريق المستلم وحده السبب ومرجع الحالة. لا تكتب أسماءً أو بيانات تواصل.")}</p>`;
        } else if (symbol === "note") {
          recipient = `<p class="rd-preview rd-line">${icon("lock")}${internal}</p>`;
        }
        return `<form class="rd-block" data-rd-compose="${i}" ${i === first ? "" : "hidden"}>
          ${recipient}
          <label>${label}<textarea dir="auto" name="message" maxlength="1200" required rows="3"></textarea></label>
          ${symbol === "check" ? "" : `${caseMode ? `<strong class="sub">${internal}</strong>` : ""}
            <label>${nextLabel}<input type="text" dir="auto" name="next" maxlength="120" required value="${caseMode ? caseNext : initialNext}"></label>
            <div class="rd-pair">
              <label>${dueLabel}<input type="date" name="due" required min="2026-12-14" value="2026-12-17"></label>
              ${pick("reminder", reminder, [reminderDay, t("On the due date", "في يوم الاستحقاق"), t("No reminder", "من دون تذكير")])}
            </div>`}
          <div class="flex">${submit(action, symbol)}</div>
        </form>`;
      };
      on("click", e => {
        const choice = e.target.closest("[data-rd-channel]");
        if (!choice) return;
        const section = choice.closest(".card");
        section.querySelectorAll("[data-rd-channel]").forEach(b => b.setAttribute("aria-pressed", String(b === choice)));
        section.querySelectorAll("[data-rd-compose]").forEach(form => { form.hidden = form.dataset.rdCompose !== choice.dataset.rdChannel; });
        section.querySelector("[data-rd-receipt]").textContent = "";
      });
      on("submit", e => {
        const form = e.target.closest("[data-rd-compose]");
        if (!form) return;
        e.preventDefault();
        const rec = form.closest(".rd");
        const data = new FormData(form);
        const [symbol, title] = types[Number(form.dataset.rdCompose)];
        const privateNote = symbol === "note";
        const publicMessage = symbol === "mail" || symbol === "check";
        let text = esc(data.get("message"));
        let name = title;
        if (symbol === "mail") {
          name = t("Email queued", "أُضيفت الرسالة إلى قائمة الإرسال");
          if (data.has("subject")) text = `<strong>${esc(data.get("subject"))}</strong><br>${text}`;
        }
        let transfer;
        if (symbol === "arrow") {
          const reason = form.elements.message;
          if (!reason.value.trim()) {
            reason.setCustomValidity(t("Enter a reason for this request.", "أدخل سببًا لهذا الطلب."));
            reason.addEventListener("input", () => reason.setCustomValidity(""), { once: true });
            reason.reportValidity();
            return;
          }
          const followUp = `<bdi>${esc(data.get("next"))}</bdi> · ${day(data.get("due"))}`;
          transfer = handoff(targets[form.elements.team.selectedIndex], text, nextTime(), followUp);
          rec.querySelector("[data-rd-handoffs]").insertAdjacentHTML("afterbegin", transfer.card);
          rec.querySelector("[data-rd-status]").textContent = t("With another team", "لدى فريق آخر");
        }
        if (symbol === "check") {
          name = t("Case resolved", "حُلّت الحالة");
          rec.querySelector("[data-rd-status]").textContent = name;
          form.closest(".card").querySelectorAll("button,input,textarea,select").forEach(el=> { el.disabled = true; });
          rec.querySelector("[data-rd-next]").textContent = t("No follow-up due", "لا توجد متابعة مستحقة");
        } else {
          const next = esc(data.get("next"));
          const due = day(data.get("due"));
          rec.querySelector("[data-rd-next]").innerHTML = facts([
            [nextLabel, next], [dueLabel, due], [reminder, esc(data.get("reminder"))]
          ]);
          for (const field of ["next", "due", "reminder"]) {
            rec.querySelectorAll(`[data-rd-compose] [name="${field}"]`).forEach(el => { el.value = data.get(field); });
          }
          if (!caseMode) text += `<br><small>${nextLabel} · ${next} · ${due}</small>`;
        }
        rec.querySelector("[data-rd-history]").insertAdjacentHTML("afterbegin",
          transfer?.entry ?? timelineItem(symbol, name, `${me} · ${publicMessage ? visible : internal}`, text, nextTime(), privateNote));
        form.querySelector("textarea").value = "";
        const feedback = form.closest(".card").querySelector("[data-rd-receipt]");
        if (transfer) {
          feedback.innerHTML = t("Hand-off saved in this preview. ", "حُفظت الإحالة في هذه المعاينة. ") + transfer.link;
          return;
        }
        feedback.textContent = (
          publicMessage ? t("Message added to the sample queue. No email was sent.", "أُضيفت الرسالة إلى قائمة الإرسال التجريبية. لم يُرسل بريد إلكتروني.") :
          t("Saved to this activity log.", "حُفظ في سجل النشاط.")
        );
      });
      return block(caseMode ? t("Respond to case", "متابعة الحالة") : t("Log outreach", "تسجيل التواصل"), `
        <div class="rd-switch" role="group" aria-label="${t("Activity type", "نوع النشاط")}">
          ${types.map(([symbol, title], i) => `<button type="button" class="btn" aria-pressed="${i===first}" data-rd-channel="${i}">${icon(symbol)}${title}</button>`).join("")}
        </div>
        ${types.map((_, i) => channel(i)).join("")}
        ${receipt}
      `);
    }

    function lead(){
      const deal = t("Open a deal", "فتح صفقة");
      const customer = t("Organisation", "المؤسسة");
      const payer = t("Payer", "جهة الدفع");
      const recipient = t("Receiving school", "المدرسة المستفيدة");
      const kind = t("Deal type", "نوع الصفقة");
      const dealForm = `
        <form class="rd-block" data-rd-deal>
          ${pick("organisation", customer, [district, school])}
          ${pick("payer", payer, [district, school])}
          ${pick("school", recipient, [school])}
          ${pick("kind", kind, [t("New contract","عقد جديد"),t("Expansion","توسعة"),t("Renewal","تجديد")])}
          ${submit(deal, "plus")}
        </form>`;
      const add = t("Add contact", "إضافة جهة اتصال");
      const family = t("District purchasing team", "فريق المشتريات في المنطقة");
      on("submit", e => {
        const form = e.target.closest("[data-rd-deal],[data-rd-contact]");
        if (!form) return;
        e.preventDefault();
        const rec = form.closest(".rd");
        const isDeal = form.hasAttribute("data-rd-deal");
        const data = new FormData(form);
        let title, summary;
        if (isDeal) {
          title = t("Deal opened","فُتحت الصفقة");
          const fields = [customer,payer,recipient,kind];
          const entries = Array.from(data.values()).map((value, i) => [fields[i], esc(value)]);
          summary = entries.map(([,val]) => val).join(" · ");
          form.closest("details").querySelector("summary").textContent = t("Deal details","تفاصيل الصفقة");
          form.outerHTML = `<div class="rd-block">${facts(entries)}${link("quote",t("Preview quote email","معاينة رسالة عرض السعر"),"mail")}</div>`;
        } else {
          title = t("Contact added","أُضيفت جهة اتصال");
          summary = `${family} · <bdi>purchasing@example.invalid</bdi>`;
          form.closest("details").outerHTML = `<div class="rd-preview">${summary}</div>`;
        }
        rec.querySelector("[data-rd-history]").insertAdjacentHTML("afterbegin",
          timelineItem("plus",title,`${event} · ${me}`,summary,nextTime()));
        rec.querySelector("[data-rd-changes]").textContent = title;
      });
      return `
        ${heading("building", school,
          `${pill("phone",t("Contacted","تم التواصل"),"good")}<span class="sub">${t("Assigned to you","مسند إليك")}</span>`,
          link("pipeline",t("View pipeline","عرض مراحل البيع"),"chart") +
          link("pilot",t("Plan a pilot","تخطيط تجربة"),"calendar",true)
        )}
        <div class="duo major rd-split">
          <div class="stack">
            ${composer(false)}
            ${block(t("Outreach history", "سجل التواصل"), timeline([
              timelineItem("phone", t("Call with the school", "مكالمة مع المدرسة"), `${me} · ${internal}`,
                t("The district will pay for 120 seats. The coordinator wants a reading pilot before the spring term.",
                  "ستدفع المنطقة التعليمية تكلفة ١٢٠ مقعدًا. ترغب المنسقة في تجربة برنامج القراءة قبل الفصل الربيعي."), "2026-12-14T15:30:00Z"),
              timelineItem("note", note, `${me} · ${internal}`,
                t("Include the district purchasing team in the quote review.", "أشرك فريق المشتريات في المنطقة في مراجعة عرض السعر."),
                "2026-12-14T15:00:00Z", true),
              timelineItem("mail", t("Inquiry received", "ورد استفسار"), `${event} · ${contact}`,
                t("Could we try reading lessons in two classes before we expand?", "هل يمكننا تجربة دروس القراءة في فصلين قبل التوسع؟"), "2026-12-14T14:05:00Z")
            ]))}
          </div>
          <aside class="stack">
            ${block(t("Follow-up","المتابعة"),
              `<div data-rd-next>${facts([[nextLabel,initialNext],[dueLabel,day("2026-12-17")],[reminder,reminderDay]])}</div>`)}
            ${block(t("Lead details","تفاصيل العميل المحتمل"), `
              ${facts([
                [t("Primary contact","جهة الاتصال الرئيسية"), `${contact}<br>${address}`],
                [t("District","المنطقة التعليمية"), district],
                [t("Source","المصدر"),t("Demo request","طلب عرض توضيحي")],
                [t("Campaign tracking (UTM)","تتبع الحملة (UTM)"), t("Winter reading · Newsletter","القراءة الشتوية · النشرة البريدية")]
              ])}
              ${more(add, `<form class="rd-block" data-rd-contact>
                ${pick("contact",t("Contact","جهة الاتصال"),[family])}
                <bdi>purchasing@example.invalid</bdi>
                ${submit(add,"user")}</form>`)}
              ${more(deal,dealForm)}
              <p role="status" data-rd-changes></p>
            `)}
          </aside>
        </div>`;
    }

    function support(){
      const customer = t("Parent", "ولي الأمر");
      const invoice = t("Duplicate charge", "رسوم مكررة");
      const prior = handoff(targets[0],
        t("Check whether the second December payment is a duplicate.", "تحقّق مما إذا كانت الدفعة الثانية في ديسمبر مكرّرة."),
        "2026-12-14T16:22:00Z", `${caseNext} · ${day("2026-12-17")}`, true);
      return `
        <div id="rd-case" tabindex="-1">${heading("mail", invoice,
          `${pill("clock",`<span data-rd-status>${t("Open","مفتوحة")}</span>`)}<span class="sub">${t("Case 1042 · Opened 2 hours ago", "الحالة ١٠٤٢ · فُتحت منذ ساعتين")}</span>`,
          link("consent",t("Preview parent consent","معاينة موافقة ولي الأمر"),"shield")
        )}</div>
        <div class="duo major rd-split">
          <div class="stack">
            ${block(t("Conversation","المحادثة"),timeline([
              prior.entry,
              timelineItem("note", note, `${me} · ${internal}`,
                t("I found two charges for the same month. Ask Finance to review the second payment.", "وجدت دفعتين للشهر نفسه. اطلب من المالية مراجعة الدفعة الثانية."), "2026-12-14T16:10:00Z", true),
              timelineItem("mail",t("Reply to parent","رد على ولي الأمر"), `${me} · ${visible}`,
                t("I’ll check the two payments on your December statement.", "سأراجع الدفعتين في كشف حساب ديسمبر."), "2026-12-14T15:32:00Z"),
              timelineItem("user",customer, t("Help center · Customer message","مركز المساعدة · رسالة العميل"),
                t("I was charged twice in December. Can you return the extra payment?", "خُصم المبلغ مرتين في ديسمبر. هل يمكنكم رد الدفعة الإضافية؟"), "2026-12-14T15:00:00Z")
            ]))}
            ${composer(true)}
            ${block(t("Linked hand-offs", "الإحالات المرتبطة"), `<div class="rd-block" data-rd-handoffs>${prior.card}</div>`)}
          </div>
          <aside class="stack">
            ${block(t("Case details", "تفاصيل الحالة"),facts([
              [t("Requester","مقدّم الطلب"), `${customer}<br>${requester}`],
              [t("Account","الحساب"), t("Family · Monthly plan", "عائلة · خطة شهرية")],
              [t("Assigned to","المسؤول"), me],
              [t("Received","وقت الاستلام"),stamp("2026-12-14T15:00:00Z")],
              [t("Topic","الموضوع"), t("Billing","الفوترة")]
            ]))}
            ${block(t("Staff follow-up","متابعة الموظفين"), `
              <div data-rd-next>${facts([[nextLabel,caseNext],[dueLabel,day("2026-12-17")],[reminder,reminderDay]])}</div>`)}
            ${block(t("Support view","عرض الدعم"), `
              <div>${pill("lock",t("No access","الوصول غير متاح"))}</div>
              <p>${t("The parent has not given permission to view their screen. Billing questions can go straight to Finance.", "لم يوافق ولي الأمر على عرض شاشته. يمكن إحالة أسئلة الفوترة إلى المالية مباشرة.")}</p>`)}
          </aside>
        </div>`;
    }

    function tenant(){
      return `
        ${heading("building",district,`${pill("check", t("Active","نشطة"), "good")}<span class="sub">${t("District account","حساب المنطقة التعليمية")}</span>`,
          link("sales",t("View school lead","عرض استفسار المدرسة"),"user") +
          link("provision",t("Review provisioning","مراجعة الإعداد"),"arrow",true)
        )}
        <div class="duo major rd-split">
          <div class="stack">
            ${block(t("School access","وصول المدارس"),`
              <div class="between">
                <div class="rd-record"><strong>${school}</strong><span class="sub">${t("Reading pilot · 120 seats requested","تجربة القراءة · طُلب ١٢٠ مقعدًا")}</span></div>
                ${link("pilot",t("Pilot plan","خطة التجربة"),"calendar")}
              </div>
              <div class="between">
                <div class="rd-record"><strong>${t("Elm Ridge School","مدرسة إلم ريدج")}</strong><span class="sub">${t("Annual plan · 240 seats","خطة سنوية · ٢٤٠ مقعدًا")}</span></div>
                ${pill("check",t("Active","نشطة"), "good")}
              </div>`)}
            ${block(t("Account activity","نشاط الحساب"),timeline([
              timelineItem("calendar", t("Pilot requested","طُلبت تجربة"),`${event} · ${school}`,
                t("Sales is confirming a start date with the school.", "ينسّق فريق المبيعات موعد البدء مع المدرسة."),"2026-12-14T15:30:00Z"),
              timelineItem("note",note,`${t("Sales","المبيعات")} · ${internal}`,
                t("Send quotes to district purchasing for review.", "أرسل عروض الأسعار إلى فريق المشتريات في المنطقة لمراجعتها."),"2026-12-10T16:45:00Z", true),
              timelineItem("check",t("Contract renewed","جُدّد العقد"),`${event} · ${t("Finance","المالية")}`,
                t("Elm Ridge School renewed 240 seats for the year.", "جدّدت مدرسة إلم ريدج اشتراك ٢٤٠ مقعدًا لمدة عام."),"2026-12-01T17:23:00Z")
            ]))}
          </div>
          <aside class="stack">${block(t("Account details","تفاصيل الحساب"),facts([
            [t("Account owner","مسؤول الحساب"),t("District administrator","مسؤول المنطقة التعليمية")],
            [t("Billing contact","جهة اتصال الفوترة"),"<bdi>purchasing@example.invalid</bdi>"],
            [t("Active seats","المقاعد النشطة"), count(240)],
            [t("Next renewal","التجديد القادم"),day("2027-12-01")]
          ]))}</aside>
        </div>`;
    }

    function pipeline() {
      // Moving a deal changes its follow-up queue only. It never authorises an order.
      const data = [
        {
          label: t("Leads", "العملاء المحتملون"),
          stages: [
            t("New","جديد"),t("Contacted","تم التواصل"),t("Qualified","مؤهل"),
            t("Pilot","تجربة"),t("Won","نجاح البيع"),t("Lost","لم يتم البيع")
          ],
          next: [[1,5],[2,5],[3,4,5],[4,5],[],[]],
          cards: [
            [0,t("Juniper Primary","مدرسة جونيبر الابتدائية"), t("Request for a demo","طلب عرض توضيحي")],
            [0,t("Brookside Academy","أكاديمية بروكسايد"), t("Family access","وصول الأسر")],
            [1,school,t("Reading · 120 seats","القراءة · ١٢٠ مقعدًا"),"sales"],
            [2,t("Meadow District","منطقة ميدو التعليمية"),t("Two schools","مدرستان")],
            [2,t("Linden Primary","مدرسة ليندن الابتدائية"),t("Writing programme","برنامج الكتابة")],
            [3,t("Sunrise School","مدرسة الشروق"),t("Review due next week","موعد المراجعة الأسبوع المقبل")],
            [4,t("Elm Ridge School","مدرسة إلم ريدج"),t("240 seats renewed","جُدّد ٢٤٠ مقعدًا"),"tenant"]
          ]
        },
        {
          label: t("Deals","الصفقات"),
          stages: [t("Quote","عرض السعر"),t("Acceptance","القبول"),t("Authorisation","الموافقة المالية"),t("Fulfilment","تنفيذ الطلب")],
          next: [[1,2,3],[0,2,3],[0,1,3],[0,1,2]],
          cards: [
            [0,school,t("New contract · 120 seats","عقد جديد · ١٢٠ مقعدًا"),"quote"],
            [1,t("Lakeview School","مدرسة ليك فيو"),t("Expansion · 50 seats","توسعة · ٥٠ مقعدًا")],
            [1,t("North Park Academy","أكاديمية نورث بارك"),t("Renewal · 75 seats","تجديد · ٧٥ مقعدًا")],
            [2,t("Ridgeway School","مدرسة ريدجواي"),t("New contract · 90 seats","عقد جديد · ٩٠ مقعدًا")],
            [3,t("Pine Hill District","منطقة باين هيل التعليمية"),t("Expansion · 280 seats","توسعة · ٢٨٠ مقعدًا")]
          ]
        }
      ];
      let selected = 0;
      let stage = 0;
      const message = t("Move to","نقل إلى");
      const positions = data.map(board => board.cards.map(item => item[0]));
      const numberIn = i => positions[selected].filter(n => n === i).length;
      const nameAndCount = (name,i) => `${name} (${count(numberIn(i))})`;
      function card(id) {
        const board = data[selected];
        const [,name,description,target] = board.cards[id];
        const next = board.next[positions[selected][id]];
        const label = t(`Move ${name} to`, `نقل ${name} إلى`);
        return `<li><article class="card rd-block">
          <h4 tabindex="-1" data-rd-heading="${id}">${target ? `<a href="${go(target)}">${name}</a>` : name}</h4>
          <div class="rd-record">
            <p>${description}</p><span class="sub rd-line">${icon("user")}${me}</span>
          </div>
          ${next.length ? `
            <button type="button" class="btn" data-rd-menu="${id}" aria-label="${label}" aria-expanded="false"
              aria-haspopup="menu" aria-controls="rd-targets-${id}">${message}${icon("arrow")}</button>
            <div role="menu" aria-label="${label}" id="rd-targets-${id}" hidden>
              ${next.map(i => `<button type="button" class="btn" role="menuitem" tabindex="-1" data-rd-move="${i}"
                aria-label="${message} ${board.stages[i]}">${board.stages[i]}</button>`).join("")}
            </div>` : `<span class="pill">${icon("lock")}${t("Closed","مغلق")}</span>`}
        </article></li>`;
      }
      function columns(){
        const { stages, cards, label } = data[selected];
        const winning = numberIn(4);
        const percentage = new Intl.NumberFormat(language,{style:"percent",maximumFractionDigits:1}).format(winning/cards.length);
        return `
          <div class="card between">
            <div class="rd-switch" role="group" aria-label="${t("Pipeline type","نوع المسار")}">
              ${data.map(({label},i)=>`<button type="button" class="btn" data-rd-view="${i}" aria-pressed="${selected===i}">${label}</button>`).join("")}
            </div>
            ${selected ? `<p class="sub">${t("Moving a deal changes your follow-up list only. Finance still approves orders.", "نقل الصفقة يغيّر قائمة المتابعة فقط. تبقى الموافقة على الطلبات من اختصاص المالية.")}</p>` :
              `<div class="rd-meta"><strong>${t(`${percentage} converted`, `نسبة التحويل ${percentage}`)}</strong>
              <span class="sub">${t(`${count(winning)} won out of ${count(cards.length)} leads`, `${count(winning)} عملية بيع من أصل ${count(cards.length)} عملاء محتملين`)}</span></div>`}
            <button class="btn" type="button" data-rd-reset>${t("Reset board","إعادة ضبط اللوحة")}</button>
          </div>
          <div class="rd-switch rd-stage-tabs" role="group" aria-label="${t("Stage","المرحلة")}">
            ${stages.map((s,i) => `<button type="button" class="btn" data-rd-stage="${i}" aria-pressed="${stage===i}">${nameAndCount(s,i)}</button>`).join("")}
          </div>
          <section class="rd-stages" aria-labelledby="rd-title">
            <h2 class="sr" id="rd-title">${label}</h2>
            ${stages.map((s,i)=>{
              const ids = positions[selected].flatMap((position,id) => position===i ? [id] : []);
              return `<section class="rd-stage" aria-labelledby="rd-col-${i}" ${stage===i ? "data-show" : ""}>
                <h3 id="rd-col-${i}" class="rd-line">${s} <span>${count(ids.length)}</span></h3>
                ${ids.length ? `<ul role="list">${ids.map(card).join("")}</ul>` : `<p class="muted">${t("Nothing at this stage.","لا يوجد شيء في هذه المرحلة.")}</p>`}
              </section>`;
            }).join("")}
          </section>`;
      }
      function refresh(selector, notice){
        const area = document.querySelector("[data-rd-columns]");
        area.innerHTML = columns();
        area.querySelector(selector)?.focus();
        document.querySelector("[data-rd-board-status]").textContent = notice;
      }
      function closeMenu(restore) {
        const opened = document.querySelector('[data-rd-menu][aria-expanded="true"]');
        if (!opened) return;
        opened.setAttribute("aria-expanded","false");
        opened.nextElementSibling.hidden = true;
        if (restore) opened.focus();
      }
      function openMenu(button) {
        closeMenu(false);
        button.setAttribute("aria-expanded","true");
        button.nextElementSibling.hidden = false;
        button.nextElementSibling.querySelector("button").focus();
      }
      function move(id, next){
        const { cards, stages } = data[selected];
        const from = stages[positions[selected][id]];
        positions[selected][id] = next;
        stage = next;
        const destination = nameAndCount(stages[next], next);
        const name = cards[id][1];
        refresh(`[data-rd-${data[selected].next[next].length ? "menu" : "heading"}="${id}"]`,
          t(`Moved ${name} from ${from} to ${destination}.`, `نُقلت ${name} من ${from} إلى ${destination}.`));
      }
      on("click", e => {
        const button = e.target.closest("button");
        if (!button?.closest("[data-rd-columns]")) return closeMenu(false);
        const d = button.dataset;
        if (d.rdMove !== undefined) return move(Number(button.parentElement.previousElementSibling.dataset.rdMenu),Number(d.rdMove));
        if (d.rdMenu !== undefined) return button.getAttribute("aria-expanded")==="true" ? closeMenu(true) : openMenu(button);
        if (d.rdView !== undefined) {
          selected = Number(d.rdView);
          stage = 0;
          refresh(`[data-rd-view="${selected}"]`,data[selected].label);
        } else if (d.rdStage !== undefined) {
          stage = Number(d.rdStage);
          refresh(`[data-rd-stage="${stage}"]`,nameAndCount(data[selected].stages[stage],stage));
        } else if (d.rdReset !== undefined) {
          positions[selected] = data[selected].cards.map(item=>item[0]);
          stage = 0;
          refresh("[data-rd-reset]", t("Original stages restored.","تمت استعادة المراحل الأصلية."));
        }
      });
      on("keydown", e => {
        const trigger = e.target.closest("[data-rd-menu]");
        if (trigger && e.key === "ArrowDown") {
          e.preventDefault();
          return openMenu(trigger);
        }
        const menu = e.target.closest("[data-rd-columns] [role=menu]");
        if (!menu) return;
        if (["Escape","Tab"].includes(e.key)) {
          if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); }
          return closeMenu(true);
        }
        const buttons = [...menu.querySelectorAll("button")];
        const i = buttons.indexOf(e.target);
        const index = {
          ArrowDown:(i+1)%buttons.length, ArrowUp:(i-1+buttons.length)%buttons.length,
          Home:0, End:buttons.length-1
        }[e.key];
        if (index !== undefined) { e.preventDefault(); buttons[index].focus(); }
      });
      return `
        <div class="stack" data-rd-columns>${columns()}</div>
        <div class="sr" data-rd-board-status role="status" aria-live="polite" aria-atomic="true"></div>
        <p class="sub">${t("Sales records · Assigned to you · Example as of", "سجلات المبيعات · مسندة إليك · مثال بتاريخ")} ${stamp("2026-12-14T17:00:00Z")}</p>`;
    }
    const render = {sales:lead, support, tenant, pipeline}[page];
    return render ? `<div class="rd">${render()}</div>` : "";
  };
})();
