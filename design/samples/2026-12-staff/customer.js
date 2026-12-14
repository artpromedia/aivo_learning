// D18 customer views. All data is fictional and changes last only in this document.
(() => {
  "use strict";
  let previous;
  window.customerViews = function(page,{t,go,icon}) {
    previous?.abort();
    previous = new AbortController();
    const on = (event, handler) => document.addEventListener(event,handler,{signal:previous.signal});
    const lang = t("en-US","ar-EG");
    const date = iso => new Intl.DateTimeFormat(lang,{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(new Date(iso));
    const time = iso => `<time class="sub" datetime="${iso}">${new Intl.DateTimeFormat(lang,{
      year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"shortOffset"
    }).format(new Date(iso))}</time>`;
    const money = cents => `<bdi>${new Intl.NumberFormat(lang,{style:"currency",currency:"USD",currencyDisplay:"code"}).format(cents/100)}</bdi>`;
    const school = t("Cedar Grove School","مدرسة سيدار غروف");
    const district = t("Brightwater District","منطقة برايت ووتر التعليمية");
    const issue = t("Duplicate charge","رسوم مكررة");
    const caseNumber = t("Case 1042","الحالة ١٠٤٢");
    const account = "<bdi>family@example.invalid</bdi>";
    const requestText = t("I was charged twice in December. Can you return the extra payment?", "خُصم المبلغ مرتين في ديسمبر. هل يمكنكم رد الدفعة الإضافية؟");
    const requestStatus = t("View request status","عرض حالة الطلب");
    const action = (name,label,primary=false) =>
      `<button type="button" class="btn${primary ? " primary":""}" data-cu-action="${name}">${label}</button>`;
    const link = (where,label,primary=false) =>
      `<a class="btn${primary ? " primary":""}" href="${go(where)}">${label}${icon("arrow")}</a>`;
    const badge = (symbol,label) => `<span class="pill">${icon(symbol)}${label}</span>`;
    const heading = (symbol,title,note="") =>
      `<div class="cu-heading"><span class="s-symbol">${icon(symbol)}</span><div><h2>${title}</h2>${note?`<p>${note}</p>`:""}</div></div>`;
    const pairs = rows => `<dl class="cu-details">${rows.map(([a,b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl>`;
    const panel = content => `<section class="card cu-panel">${content}</section>`;
    const replace = (root, html) => {
      root.innerHTML = html;
      const title = root.querySelector("h2");
      if (title) { title.tabIndex=-1; title.focus(); }
    };

    function contact(){
      const billing = t("Billing","الفوترة");
      const topics = [billing,t("Signing in","تسجيل الدخول"),t("School access","الوصول إلى المدرسة"),t("Something else","موضوع آخر")];
      const form = `
        <form class="cu-panel card" data-cu-contact>
          ${heading("mail",t("Tell us what happened","أخبرنا بما حدث"),account)}
          <label>${t("Topic","الموضوع")}
            <select name="topic">${topics.map(v=>`<option>${v}</option>`).join("")}</select>
          </label>
          <label>${t("Subject","العنوان")}<input name="subject" required maxlength="90" dir="auto" value="${issue}"></label>
          <label>${t("Details","التفاصيل")}<textarea rows="4" name="message" required maxlength="1000" dir="auto" aria-describedby="cu-safe">${requestText}</textarea></label>
          <p id="cu-safe" class="sub">${t("Leave out passwords, payment details and learner names.","لا تُدرج كلمات المرور أو بيانات الدفع أو أسماء المتعلمين.")}</p>
          <div class="flex cu-actions"><button class="btn primary" type="submit">${t("Review request","مراجعة الطلب")}${icon("arrow")}</button></div>
        </form>`;
      const review = `
        <section hidden class="cu-panel card" data-cu-review>
          ${heading("file",t("Review your request","راجع طلبك"),account)}
          <strong data-cu-topic></strong>
          <h3 data-cu-subject></h3>
          <p class="cu-reply" data-cu-message></p>
          <div class="cu-flow cu-line">
            <p>${t("This is a preview. Nothing will be sent or stored.","هذه معاينة. لن يُرسل طلبك أو يُحفظ.")}</p>
            <div class="flex cu-actions">${action("send",t("Simulate submission","محاكاة إرسال الطلب"),true)}
              ${action("edit",t("Edit details","تعديل التفاصيل"))}</div>
            <div>${action("failure",t("Try a failed submission","تجربة تعذّر الإرسال"))}</div>
            <p role="alert" class="cu-problem" data-cu-error></p>
          </div>
        </section>`;
      const tips = `<aside class="stack">
        ${panel(`${heading("clock",t("Already asked for help?","هل سبق أن طلبت المساعدة؟"))}
          <p>${t("Check the latest update on your request before opening another one.","تحقّق من آخر تحديث لطلبك قبل تقديم طلب جديد.")}</p>
          ${link("request",requestStatus)}`)}
        ${panel(`${heading("shield",t("Your privacy","خصوصيتك"))}
          <p>${t("Sending a request does not let support view your account. You can decide separately whether to give access.","إرسال الطلب لا يمنح فريق الدعم صلاحية عرض حسابك. يمكنك اتخاذ قرار منفصل بشأن السماح بالوصول.")}</p>`)}
      </aside>`;
      on("submit", e => {
        if(!e.target.matches("[data-cu-contact]")) return;
        e.preventDefault();
        const node=e.target;
        const review=node.parentElement.querySelector("[data-cu-review]");
        for(const key of ["topic","subject","message"]) review.querySelector(`[data-cu-${key}]`).textContent=node.elements[key].value;
        review.querySelector("[data-cu-error]").textContent="";
        node.hidden=true;
        review.hidden=false;
        const title=review.querySelector("h2"); title.tabIndex=-1; title.focus();
      });
      on("click", e => {
        const btn=e.target.closest("[data-cu-review] [data-cu-action]");
        if(!btn) return;
        const review=btn.closest("[data-cu-review]");
        if(btn.dataset.cuAction==="edit"){
          review.hidden=true;
          const node=review.parentElement.querySelector("[data-cu-contact]");
          node.hidden=false; node.elements.subject.focus();
        } else if(btn.dataset.cuAction==="failure"){
          review.querySelector("[data-cu-error]").textContent=t("We couldn’t save this request. Your details are still here. You can try again.","تعذّر حفظ الطلب. لا تزال التفاصيل هنا. يمكنك المحاولة مجددًا.");
        } else {
          replace(review,`${heading("check", t("Submission preview complete","اكتملت معاينة إرسال الطلب"))}
            <p>${t("A saved request would have a case number. View an example to see how you can follow up.","يحصل الطلب المحفوظ على رقم حالة. اطّلع على مثال لمعرفة كيفية المتابعة.")}</p>
            ${link("request",t("Open example case 1042","عرض نموذج الحالة ١٠٤٢"),true)}`);
        }
      });
      return `<div class="duo major cu-help"><div>${form}${review}</div>${tips}</div>`;
    }

    function request(){
      const step = (symbol,title,iso,body) => `<li>
        <span class="s-symbol">${icon(symbol)}</span>
        <div><div class="between"><strong>${title}</strong>${time(iso)}</div><p>${body}</p></div>
      </li>`;
      return panel(`
        <div class="between">${heading("file",issue,caseNumber)}${badge("clock",t("Open","مفتوحة"))}</div>
        <p>${t("Support is reviewing the charges on your December statement. No refund has been recorded.","يراجع فريق الدعم الرسوم الواردة في كشف حساب ديسمبر. لم يُسجّل أي رد للمبلغ.")}</p>
        <div class="cu-tint">${pairs([[t("Account","الحساب"),account],[t("Topic","الموضوع"),t("Billing","الفوترة")]])}</div>
        <h3>${t("Updates","التحديثات")}</h3>
        <ol role="list" class="cu-list">
          ${step("mail",t("Support replied","ردّ فريق الدعم"),"2026-12-14T15:32:00Z",
            t("I’ll check the two payments on your December statement.", "سأراجع الدفعتين في كشف حساب ديسمبر."))}
          ${step("user",t("Your request","طلبك"),"2026-12-14T15:00:00Z",requestText)}
        </ol>
        <div class="cu-line between cu-actions">
          <span class="muted">${t("Support access is off.","وصول فريق الدعم متوقف.")}</span>
          ${link("consent",t("Review access request","مراجعة طلب الوصول"))}
        </div>`);
    }

    function consent(){
      const review = `${caseNumber} · ${issue}`;
      const back = link("request",requestStatus);
      const stop = t("Revoke access","سحب الإذن");
      const tenMinutes = t("Up to 10 minutes", "١٠ دقائق كحد أقصى");
      const scope = t("December charges and payment dates","رسوم ديسمبر وتواريخ الدفع");
      const title = t("Allow support to view your charges?","هل تسمح لفريق الدعم بالاطّلاع على الرسوم؟");
      const details = `
        ${heading("shield",title,review)}
        <p>${t("A support team member wants to check whether the same payment appears twice. You can decline and keep your case open.", "يريد أحد موظفي الدعم التحقق من ظهور الدفعة نفسها مرتين. يمكنك الرفض وستبقى حالتك مفتوحة.")}</p>
        <div class="cu-tint cu-flow">
          <h3>${t("What they can see","ما يستطيع الموظف رؤيته")}</h3>
          <p>${scope}</p>
          <div class="flex">${badge("lock",t("View only","للعرض فقط"))}${badge("clock",tenMinutes)}</div>
        </div>
        <p>${t("Card numbers and learner records stay hidden. You can end access at any time.","تبقى أرقام البطاقات وسجلات المتعلمين مخفية. يمكنك إيقاف الوصول في أي وقت.")}</p>
        <div class="cu-choice">
          ${action("decline",t("Decline","رفض"))}
          ${action("accept",t("Allow access","السماح بالوصول"))}
        </div>
        <p class="sub">${t("This example does not give anyone access to a real account.","لا يتيح هذا المثال لأي شخص الوصول إلى حساب حقيقي.")}</p>`;
      const ended = reason => panel(`
        ${heading("lock", reason,review)}
        <p>${t("Support has no access to this view. Your case is still open.","لا يملك فريق الدعم صلاحية العرض. لا تزال حالتك مفتوحة.")}</p>
        <div class="flex cu-actions">${back}${action("reset",t("Restart preview","إعادة المعاينة"))}</div>`);
      let timer;
      function active(root){
        const expires = Date.now()+10*60*1000;
        const end = time(new Date(expires).toISOString());
        replace(root,`
          <section role="status" class="cu-banner cu-flow">
            ${heading("shield", t("Support is viewing your charges","يشاهد فريق الدعم الرسوم الآن"),t("Preview session","جلسة تجريبية"))}
            <div class="between"><span>${t("Ends","تنتهي في")} ${end}</span>${action("revoke",stop)}</div>
          </section>
          ${panel(`
            ${heading("wallet", t("Shared view","المعلومات المعروضة"),review)}
            <p>${t("Only the two entries below are visible in this example.","يظهر لفريق الدعم في هذا المثال السجلّان التاليان فقط.")}</p>
            <div class="cu-tint">
              ${pairs([["2026-12-04",11900],["2026-12-05",11900]].map(([iso,cents])=>[date(iso),money(cents)]))}
            </div>
            <div class="flex">${badge("lock",t("View only","للعرض فقط"))}${action("expire",t("Preview expiry","معاينة انتهاء المهلة"))}</div>`)}
        `);
        timer = setTimeout(()=>replace(root,ended(t("Access expired","انتهت صلاحية الوصول"))),Math.max(0,expires-Date.now()));
      }
      previous.signal.addEventListener("abort",()=>clearTimeout(timer));
      on("click", e=>{
        const btn=e.target.closest("[data-cu-consent] [data-cu-action]");
        if(!btn) return;
        const root=btn.closest("[data-cu-consent]");
        clearTimeout(timer);
        switch(btn.dataset.cuAction) {
          case "accept": active(root); break;
          case "decline": replace(root,ended(t("Access declined","رُفض طلب الوصول"))); break;
          case "revoke": replace(root,ended(t("Access revoked","سُحب الإذن"))); break;
          case "expire": replace(root,ended(t("Access expired","انتهت صلاحية الوصول"))); break;
          case "reset": replace(root,panel(details)); break;
        }
      });
      return `<div class="cu" data-cu-consent>${panel(details)}</div>`;
    }

    function plan(){
      const price=11900;
      const savings=price*20/100;
      const code="<bdi>WELCOME20</bdi>";
      const name=t("Aivo Pro monthly","أيفو برو الشهرية");
      const january=t("Winter reading club · January 2027","نادي القراءة الشتوي · يناير ٢٠٢٧");
      const first=t("First payment","الدفعة الأولى");
      const recurring=t("Monthly from ","شهريًا ابتداءً من ")+date("2027-02-10");
      const codeLabel=t("Discount code","رمز الخصم");
      const instructions=t("Try the sample code ","جرّب الرمز التجريبي ")+code+t(" for 20% off the first payment."," للحصول على خصم ٢٠٪ على الدفعة الأولى.");
      const total=amount=>`<div class="cu-tint cu-flow">
        <div class="between"><h3>${first}</h3><strong class="cu-amount">${money(amount)}</strong></div>
        <p>${recurring} · ${money(price)}</p>
      </div>`;
      const summary=checked=>`
        ${checked ? `<p class="cu-ok flex">${icon("check")}${code}${t("Code accepted in this example","الرمز صالح في هذا المثال")}</p>
          ${pairs([[t("Standard price","السعر العادي"),money(price)],[t("First payment discount","خصم الدفعة الأولى"),money(-savings)]])}` : ""}
        ${total(checked?price-savings:price)}
        ${checked?`<div>${action("checkout",t("Review checkout","مراجعة الدفع"),true)}</div>`:""}`;
      const card=()=>panel(`
        ${heading("ticket",name,january)}
        <form data-cu-code class="cu-flow" autocomplete="off">
          <div class="cu-code">
            <label>${codeLabel}
              <input dir="ltr" name="discount" aria-describedby="cu-instructions cu-invalid" required maxlength="32" spellcheck="false">
            </label>
            <button type="submit" class="btn">${t("Check code","تحقّق من الرمز")}</button>
          </div>
          <p class="sub" id="cu-instructions">${instructions}</p>
          <p class="cu-problem" role="alert" id="cu-invalid"></p>
        </form>
        <div class="cu-flow" data-cu-summary aria-live="polite">${summary(false)}</div>
        <p class="sub">${t("These prices are examples. Check the total before you pay.","الأسعار هنا أمثلة. راجع المبلغ الإجمالي قبل الدفع.")}</p>`);
      const update=(form,validate)=>{
        const field=form.elements.discount;
        const ok=validate && field.value.trim().toUpperCase()==="WELCOME20";
        field.setAttribute("aria-invalid",String(validate&&!ok));
        form.querySelector("#cu-invalid").textContent=validate&&!ok ? t("This code does not match the offer. The price has not changed.","لا يطابق هذا الرمز العرض. لم يتغير السعر.") : "";
        form.closest(".card").querySelector("[data-cu-summary]").innerHTML=summary(ok);
      };
      on("input",e=>{
        if(e.target.matches("[data-cu-code] input"))update(e.target.form,false);
      });
      on("submit",e=>{
        if(!e.target.matches("[data-cu-code]"))return;
        e.preventDefault();
        update(e.target,true);
      });
      on("click",e=>{
        const btn=e.target.closest("[data-cu-plan] [data-cu-action]");
        if(!btn)return;
        const root=btn.closest("[data-cu-plan]");
        if(btn.dataset.cuAction==="checkout"){
          replace(root,panel(`
            ${heading("wallet",t("Checkout preview","معاينة الدفع"),name)}
            ${pairs([[t("Start date","تاريخ البدء"),date("2027-01-10")],[codeLabel,code],[t("You save","قيمة التوفير"),money(savings)]])}
            ${total(price-savings)}
            <p class="cu-line">${t("Preview complete. No subscription started and no payment was taken.","اكتملت المعاينة. لم يبدأ اشتراك ولم يُخصم أي مبلغ.")}</p>
            <div>${action("restart",t("Try another code","جرّب رمزًا آخر"))}</div>`));
        } else replace(root,card());
      });
      return `<div data-cu-plan>${card()}</div>`;
    }

    function quote(){
      const seats=120;
      const unitCost=12000;
      const subject=t("Reading programme for 120 learners","برنامج القراءة لـ١٢٠ متعلمًا");
      const validity=t("Valid through","صالح حتى");
      const lines=[
        [t("School","المدرسة"),school],
        [t("Payer","جهة الدفع"),district],
        [t("Seats","عدد المقاعد"),new Intl.NumberFormat(lang).format(seats)],
        [t("Annual price per seat","السعر السنوي للمقعد"),money(unitCost)]
      ];
      return `<article class="cu-panel card">
        ${heading("mail",subject,t("Aivo Learning sales · Draft email","مبيعات أيفو للتعلّم · مسودة رسالة"))}
        ${pairs([
          [t("From","من"),"<bdi>sales@example.invalid</bdi>"],
          [t("To","إلى"),"<bdi>purchasing@example.invalid</bdi>"],
          [t("Date","التاريخ"),date("2026-12-14")]
        ])}
        <div class="cu-flow cu-line">
          <p>${t("Hello Brightwater purchasing team,","مرحبًا بفريق المشتريات في منطقة برايت ووتر،")}</p>
          <p>${t("Here is the annual quote you requested for Cedar Grove School. The proposed term starts the day after the pilot ends.","إليكم عرض السعر السنوي الذي طلبتموه لمدرسة سيدار غروف. تبدأ المدة المقترحة في اليوم التالي لانتهاء التجربة.")}</p>
        </div>
        <div class="cu-tint cu-flow">
          ${pairs(lines)}
          <div class="cu-line between"><strong>${t("Annual subtotal","المجموع السنوي قبل الضريبة")}</strong>
            <strong class="cu-amount">${money(unitCost*seats)}</strong></div>
          <span>${validity} ${date("2027-01-31")}</span>
        </div>
        <details class="cu-terms">
          <summary>${icon("file")}${t("Review quote terms","مراجعة شروط العرض")}</summary>
          <div class="cu-flow">
            ${pairs([[t("Start","البداية"),date("2027-04-01")],[t("End","النهاية"),date("2028-03-31")]])}
            <p>${t("The quoted amount excludes taxes. Reviewing these terms does not place an order or extend the pilot.","لا يشمل المبلغ الضرائب. مراجعة الشروط لا تُنشئ طلبًا ولا تمدّد التجربة.")}</p>
          </div>
        </details>
        <p>${t("Please let your sales contact know if the seat count needs to change.","يرجى إبلاغ مسؤول المبيعات إذا كنتم بحاجة إلى تعديل عدد المقاعد.")}</p>
        <p>${t("Aivo Learning sales","فريق مبيعات أيفو للتعلّم")}</p>
      </article>`;
    }

    const render = {contact, request, consent, plan, quote}[page];
    return render ? `<div class="cu">${render()}</div>` : "";
  };
})();
