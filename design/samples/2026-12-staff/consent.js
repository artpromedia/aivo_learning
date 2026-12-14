// Offline review only. The product must use the authenticated subject and server deadlines.
(() => {
  "use strict";
  const params = new URLSearchParams(location.search);
  const main = document.querySelector("main");
  const demo = document.getElementById("demo");
  const language = document.getElementById("language");
  const states = {
    pending: ["Request", "طلب جديد"],
    approved: ["Approved", "تمت الموافقة"],
    active: ["In session", "عرض جارٍ"],
    declined: ["Declined", "مرفوض"],
    expired: ["Expired", "منتهي الصلاحية"],
    revoked: ["Revoked", "إذن مسحوب"],
    loading: ["Loading", "جارٍ التحميل"],
    unavailable: ["Unavailable", "غير متاح"],
    denied: ["No permission", "دون صلاحية"]
  };
  let arabic = params.get("lang") === "ar";
  let surface = params.get("surface") === "mobile" ? "mobile" : "web";
  let state = Object.hasOwn(states,params.get("state")) ? params.get("state") : "pending";
  const t = (en,ar) => arabic ? ar : en;
  let timer;
  let deadline = Date.now() + 600000;
  let expiredRequest = state === "expired" && params.get("kind") === "request";
  const timed = () => ["pending","approved","active"].includes(state);
  const paths = {
    case: "M3 5h18v14H3z M3 10h18 M9 5v14",
    clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2",
    eye: "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
    lock: "M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3",
    globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c-6 5-6 15 0 20 6-5 6-15 0-20",
    shield: "M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z M8 12l3 3 5-6",
    alert: "M12 3 2 21h20Z M12 9v5 M12 17v.1"
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="${paths[key]}"/></svg>`;
  const drawing = `<svg class="illustration" viewBox="0 0 160 144" aria-hidden="true" fill="none">
    <circle cx="82" cy="73" r="65" fill="var(--tint)"/>
    <g stroke="var(--ink)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="49" y="23" width="71" height="95" rx="9" fill="var(--soft)" transform="rotate(11 84 70)"/>
      <g transform="rotate(-8 72 70)">
        <rect x="35" y="21" width="74" height="99" rx="9" fill="var(--white)"/>
        <path d="M49 43h23M49 58h45M49 70h44M49 82h25M49 99h12" stroke="var(--boundary)"/>
      </g>
      <path d="M106 66 77 77v18q0 23 29 35 29-12 29-35V77Z" fill="var(--primary)" stroke="var(--white)" stroke-width="4"/>
      <path d="M94 96l8 8 16-17" stroke="var(--white)" stroke-width="5"/>
    </g>
  </svg>`;
  const button = (action,label,primary=false) => `<button type="button" class="btn${primary?" primary":""}" data-action="${action}">${label}</button>`;
  const caseLine = () => `<div class="case-line" data-case>${icon("case")} <span>${t("Case 1042 · Duplicate charge","الحالة ١٠٤٢ · رسوم مكررة")}</span></div>`;
  function until(){
    const end = new Date(deadline);
    const value = new Intl.DateTimeFormat(t("en-US","ar-EG"),{
      hour:"numeric",minute:"2-digit",month:"short",day:"numeric",timeZoneName:"shortOffset"
    }).format(end);
    return `<time class="deadline" datetime="${end.toISOString()}"><bdi>${value}</bdi></time>`;
  }
  const fact = (glyph,title,body) => `<div class="fact"><span class="fact-icon">${icon(glyph)}</span><div><strong>${title}</strong><p>${body}</p></div></div>`;
  const scope = () => `<div class="facts">
    ${fact("eye",t("What support can see","ما يمكن لفريق الدعم رؤيته"),t("Only your December payment dates and amounts. Support can’t change anything.","تواريخ دفعات ديسمبر ومبالغها فقط. لا يمكن لفريق الدعم تغيير أي شيء."))}
    ${fact("lock",t("What stays private","ما يبقى خاصًا"),t("Your card details and your child’s learning records stay hidden.","تبقى بيانات بطاقتك وسجلات تعلّم طفلك مخفية."))}
    ${fact("clock",t("Up to 10 minutes","١٠ دقائق كحد أقصى"),t("Access ends by ","ينتهي الإذن في ")+until()+t(". You can revoke it sooner.",". يمكنك سحبه قبل ذلك."))}
  </div>`;
  function decision(){
    const pending = state === "pending";
    const active = state === "active";
    const revoke = button("revoke",t("Revoke access","سحب الإذن"),!active);
    const heading = pending ? t("Let support view your payments?","هل تسمح لفريق الدعم بالاطّلاع على دفعاتك؟") :
      active ? t("What you’re sharing","ما تشاركه الآن") : t("You approved access","وافقت على منح الإذن");
    const intro = pending ? t("An Aivo support specialist wants to check whether you were charged twice in December.","يريد أحد مختصي الدعم لدى آيفو التحقق مما إذا خُصم المبلغ مرتين في ديسمبر.") :
      active ? t("Support can only read these two entries. Your card details and your child’s records stay private.","يمكن لفريق الدعم الاطّلاع على هاتين الدفعتين فقط. تبقى بيانات بطاقتك وسجلات طفلك خاصة.") :
      t("Support hasn’t opened the view yet. You can still revoke access.","لم يفتح فريق الدعم العرض بعد. ما زال بإمكانك سحب الإذن.");
    const watch = active ? `<section class="watch" aria-label="${t("Active support access","صلاحية الدعم السارية")}">
      <div><strong class="state-line">${icon("eye")} ${t("Support is viewing your payments","فريق الدعم يطّلع على دفعاتك الآن")}</strong>
        <p>${t("Ends ","ينتهي العرض في ")}${until()}</p></div>${revoke}</section>` : "";
    return `${watch}<article class="card">
      <div class="decision-top"><div>${caseLine()}<h1 tabindex="-1">${heading}</h1><p>${intro}</p></div>${!active && surface==="web"?drawing:""}</div>
      <div class="decision-body">
        ${active ? `<dl class="ledger">${[4,5].map(day => {
          const date = new Intl.DateTimeFormat(t("en-US","ar-EG"),{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"}).format(Date.UTC(2026,11,day));
          const amount = new Intl.NumberFormat(t("en-US","ar-EG"),{style:"currency",currency:"USD",currencyDisplay:"code"}).format(119);
          return `<div><dt>${date}</dt><dd><bdi>${amount}</bdi></dd></div>`;
        }).join("")}</dl>` : scope()}
        <p class="detail">${pending ? t("You can decline. Your case will stay open either way.","يمكنك الرفض. ستبقى حالتك مفتوحة في الحالتين.") : t("You can end access without closing your case.","يمكنك إنهاء الإذن دون إغلاق حالتك.")}</p>
        ${active ? "" : `<div class="actions">${pending ?
          button("approve",t("Approve access","الموافقة على الوصول"))+button("decline",t("Decline","رفض")) : revoke}</div>`}
      </div>
    </article>`;
  }

  function outcome(){
    const safe = t("Support can’t view your payments through this request. Your case is still open.","لا يمكن لفريق الدعم الاطّلاع على دفعاتك من خلال هذا الطلب. حالتك ما زالت مفتوحة.");
    const [glyph,heading,description] = {
      expired:["clock",expiredRequest ? t("Request expired","انتهت مهلة الطلب") : t("Access expired","انتهت صلاحية الإذن"),safe],
      declined:["lock",t("You declined the request","رفضت الطلب"),safe],
      revoked:["lock",t("You revoked access","سحبت الإذن"),safe],
      denied:["lock",t("This request isn’t available to you","لا يمكنك فتح هذا الطلب"),t("Sign in with the parent account that received the request.","سجّل الدخول بحساب ولي الأمر الذي تلقّى الطلب.")],
      unavailable:["alert",t("We couldn’t check access","تعذّر التحقق من الإذن"),t("We can’t confirm whether support has access. Check again before making a decision.","لا يمكننا تأكيد ما إذا كان فريق الدعم يملك الإذن. تحقّق مرة أخرى قبل اتخاذ قرار.")],
      loading:["clock",t("Checking access…","جارٍ التحقق من الإذن…"),t("Wait while we check the request.","يرجى الانتظار بينما نتحقّق من الطلب.")]
    }[state];
    const own = ["expired","declined","revoked"].includes(state);
    return `<article class="card outcome">${own?caseLine():""}<span class="outcome-icon">${icon(glyph)}</span>
      <h1 tabindex="-1">${heading}</h1><p>${description}</p>
      ${state==="unavailable" ? button("retry",t("Check again","تحقّق مجددًا")) : ""}
      ${own?`<a class="btn" href="index.html?page=request&amp;lang=${t("en","ar")}">${t("View case","عرض الحالة")}</a>`:""}</article>`;
  }
  function render(focus=true){
    clearTimeout(timer);
    if(timed() && deadline <= Date.now()){
      expiredRequest = state==="pending";
      state = "expired";
    }
    const lang = t("en","ar");
    document.documentElement.lang=lang;
    document.documentElement.dir=t("ltr","rtl");
    document.body.dataset.surface=surface;
    document.title=t("Support access · Family preview","إذن الدعم · معاينة الأسرة");
    document.querySelector(".family-label").textContent=t("Family account","حساب الأسرة");
    document.querySelector(".skip").textContent=t("Skip to request","الانتقال إلى الطلب");
    language.innerHTML=icon("globe")+`<span lang="${t("ar","en")}">${t("العربية","English")}</span>`;
    main.dataset.state=state;
    main.dataset.surface=surface;
    main.innerHTML=timed()?decision():outcome();
    demo.innerHTML=`<p class="sub">${t("Design preview only. No account access is granted.","معاينة للتصميم فقط. لا يُمنح أي إذن فعلي للوصول إلى الحساب.")}</p>
      <div class="tools">
        <button type="button" class="btn" aria-pressed="${surface==="web"}" data-action="web">${t("Web","الويب")}</button>
        <button type="button" class="btn" aria-pressed="${surface==="mobile"}" data-action="mobile">${t("Mobile","الجوال")}</button>
        <label class="sr" for="stage">${t("Preview state","حالة المعاينة")}</label>
        <select id="stage">${Object.entries(states).map(([key,names])=>`<option value="${key}"${key===state?" selected":""}>${t(...names)}</option>`).join("")}</select>
        ${state==="approved" ? button("start",t("Preview session","معاينة الجلسة")) : ""}
        ${timed() ? button("expire",t("Preview expiry","معاينة انتهاء المهلة")):""}
        ${state!=="pending" ? button("reset",t("New example","مثال جديد")):""}
      </div>`;
    if (focus) {
      main.querySelector("h1").focus({preventScroll:true});
      window.scrollTo(0,0);
    }
    if (timed()) timer=setTimeout(()=>render(), Math.max(0,deadline-Date.now()));
  }
  function preview(next){
    state = next;
    expiredRequest=false;
    deadline=Date.now()+600000;
    render();
  }
  document.addEventListener("change",e=>{
    if(e.target.id==="stage" && Object.hasOwn(states,e.target.value)) preview(e.target.value);
  });
  language.addEventListener("click",()=>{arabic=!arabic;render()});
  document.addEventListener("click",e=>{
    const action=e.target.closest("button[data-action]")?.dataset.action;
    if(!action) return;
    if(timed() && Date.now()>=deadline) return render();
    if(action==="web" || action==="mobile") surface=action;
    else if(action==="reset") return preview("pending");
    else if(action==="retry" && state==="unavailable") return preview("pending");
    else if(action==="expire" && timed()) {expiredRequest=state==="pending";state="expired";}
    else if(action==="approve" && state==="pending") state="approved";
    else if(action==="decline" && state==="pending") state="declined";
    else if(action==="start" && state==="approved") state="active";
    else if(action==="revoke" && (state==="approved" || state==="active")) state="revoked";
    else return;
    render();
  });
  document.addEventListener("visibilitychange",()=>{if(!document.hidden && timed() && deadline<=Date.now()) render()});
  render(false);
})();