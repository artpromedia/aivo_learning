/* D17 adult review. All examples stay in memory. Only the review router can navigate. */
(() => {
  const states = [];
  function register(group, groupAr, fd, choice, rows) {
    for (const [id,en,ar,os="web",decision=choice] of rows)
      states.push({id,en,ar,os,group,groupAr,fd,choice:decision});
  }
  register("School and care","المدرسة والرعاية","FD-15, FD-23, FF-04","4, 5",[
    ["class","My class","صفّي"],
    ["teacher-confirm","Class release review","مراجعة إنهاء الجلسة في الصف"],
    ["teacher-answer","Class release status","حالة إنهاء جلسة الصف"],
    ["caregiver","Caregiver home","الرئيسية لمقدّم الرعاية","web","8"],
    ["caregiver-session","One delegated session","جلسة واحدة بتفويض","web","4, 8"],
    ["caregiver-confirm","Caregiver review","مراجعة مقدّم الرعاية","web","4, 8"],
    ["caregiver-answer","Caregiver response","ردّ مقدّم الرعاية","web","4, 8"],
  ]);
  register("Billing","الفوترة","FD-16, FD-30","14, 15",[
    ["billing","Focus add-on","إضافة التركيز"],
    ["purchase","Review purchase","مراجعة الشراء"],
    ["store","Buy in the store","الشراء من المتجر","ios"],
    ["store-pending","Store confirmation pending","بانتظار تأكيد المتجر","ios"],
    ["store-active","Managed by the store","يديره المتجر","android"],
    ["store-empty","No purchase to restore","لا مشتريات لاستعادتها","android"],
    ["pending","Payment pending","الدفعة معلّقة"],
    ["failure","Checkout unavailable","تعذّر إتمام الدفع"],
    ["active","Subscription active","اشتراك نشط"],
    ["cancel","Confirm cancellation","تأكيد الإلغاء"],
    ["cancelled","Scheduled to end","تم تحديد موعد الانتهاء"],
    ["payment","Payment retry","إعادة محاولة الدفع"],
    ["included","Included on the Pad","مضمّن على جهاز باد"],
    ["billing-unavailable","Billing status unavailable","حالة الفوترة غير متاحة"]
  ]);
  register("Email","البريد الإلكتروني","FD-02, FD-22","11, 14",[
    ["email-alert","Release request","طلب إنهاء الجلسة"],
    ["email-billing","Purchase receipt","إيصال الشراء"],
    ["email-cancel","Cancellation receipt","إشعار الإلغاء"],
    ["email-payment","Payment reminder","تذكير بالدفع"]
  ]);
  register("District","المنطقة التعليمية","FD-19, FD-21","4, 6",[
    ["fleet","District fleet","أجهزة المنطقة التعليمية"],
    ["policy","District policy","سياسة المنطقة"],
    ["policy-review","Review changes","مراجعة التعديلات"],
    ["policy-saved","Saved district policy","سياسة المنطقة المحفوظة"]
  ]);
  register("Platform","المنصة","FD-21, FF-12","4, 11",[
    ["ops","Focus Ops","عمليات التركيز"],
    ["browsers","Browser sessions","جلسات المتصفّح"],
    ["devices","Registered devices","الأجهزة المسجّلة"],
    ["releases","Release history","سجلّ الإنهاء"],
    ["subscriptions","Access records","سجلّات الوصول"],
    ["ops-confirm","Release confirmation","تأكيد إنهاء الجلسة"],
    ["step-up","Verify identity","التحقّق من الهوية"],
    ["ops-queued","Awaiting a device","بانتظار ردّ الجهاز"],
    ["quarantine","Restrict a device","تقييد جهاز"],
    ["verify-quarantine","Verify restriction","التحقّق قبل التقييد"],
    ["isolated","Device restricted","تم تقييد الجهاز"],
    ["ops-refused","Verification failed","تعذّر التحقّق"],
    ["ops-unavailable","Missing service data","بيانات الخدمة غير متاحة"]
  ]);
  register("Public site","الموقع العام","FD-05, FD-17, FD-18, FD-29","6, 10, 14",[
    ["available","Focus available","التركيز متاح"],
    ["unavailable","Focus unavailable","التركيز غير متاح"],
    ["pricing","Pricing card","بطاقة السعر"],
    ["help","Help centre","مركز المساعدة"],
    ["help-setup","Set up Focus","إعداد التركيز"],
    ["help-release","Help someone leave","المساعدة على الخروج"]
  ]);

  // A simulated permission check always starts with a new choice. No credentials are requested.
  let districtLimit=30;
  let operatorReason="";
  const table = (title,heads,rows) => `<table class="mf-table" role="table" aria-label="${title}">
    <thead role="rowgroup"><tr role="row">${heads.map(h=>`<th scope="col" role="columnheader">${h}</th>`).join("")}</tr></thead>
    <tbody role="rowgroup">${rows.map(cells=>`<tr role="row">${cells.map((c,n)=>`<td role="cell"><span class="mf-label" aria-hidden="true">${heads[n]}</span><div>${c}</div></td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const card = (body, extra="") => `<section class="mf-card ${extra}">${body}</section>`;
  const rows = list => `<dl class="mf-spec">${list.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
  const title = (where,heading,sub="") => `<header class="mf-title"><div class="mf-context">${where}</div><h1>${heading}</h1>${sub?`<p>${sub}</p>`:""}</header>`;
  const action = (...buttons) => `<div class="mf-actions">${buttons.join("")}</div>`;
  const split = (main,side) => `<div class="mf-split">${main}${side}</div>`;
  const stack = (...blocks) => `<div class="mf-stack">${blocks.join("")}</div>`;
  const escape = value => value.replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&#39;"}[c]));
  function parts(ctx) {
    const {t,icon,ar,logo}=ctx;
    const i = (name,size=20) => icon(name,size);
    const button = (dest,txt,style="",symbol="",attr="") => `<button type="button" class="mf-btn ${style}" data-go="${dest}" ${attr}>${symbol?i(symbol):""}${txt}${style.includes("mf-forward")?i(ar?"ArrowLeft":"ArrowRight"):""}</button>`;
    const primary=(dest,txt,attr="")=>button(dest,txt,"mf-ink mf-forward","",attr);
    const tag=(txt,kind="")=>`<span class="mf-tag ${kind}">${txt}</span>`;
    const mark=(s)=>`<div class="mf-mark">${i(s,26)}</div>`;
    const badge=(s,h,n="")=>`<div class="mf-lead">${mark(s)}<div><h2>${h}</h2>${n?`<p>${n}</p>`:""}</div></div>`;
    const note=(txt,s="Info")=>`<div class="mf-note">${i(s,21)}<span>${txt}</span></div>`;
    const number=n=>new Intl.NumberFormat(ar?"ar":"en").format(n);
    const snap=t("14 Dec 2026 · 9:30 am CST","١٤ ديسمبر ٢٠٢٦ · ٩:٣٠ ص بتوقيت شيكاغو");
    const stamp=(source)=>`<p class="mf-source">${source} · ${snap}</p>`;
    const brand=`<span class="mf-logo" dir="ltr">${logo}</span>`;
    const sam=t("Sam R.","سام ر.");
    const sample=t("Sample data","بيانات تجريبية");
    const price=new Intl.NumberFormat(ar?"ar":"en-US",{style:"currency",currency:"USD"}).format(999/100);
    const renew=t("14 January 2027","١٤ يناير ٢٠٢٧");
    const school=t("Maple Grove School","مدرسة مابل غروف");
    const district=t("Lakeview District","منطقة ليكفيو التعليمية");
    return {...ctx,i,button,primary,tag,mark,badge,note,number,snap,stamp,brand,sam,sample,price,renew,school,district};
  }

  function educator(p) {
    const {t,id,sam,school,brand,i,sample,button,primary,stamp,badge,tag,note}=p;
    const teacher=id==="class"||id.startsWith("teacher");
    const request=teacher?"class":"caregiver-session";
    const device=t("Classroom tablet 04","جهاز الصف اللوحي ٠٤");
    const review=id.endsWith("-confirm");
    const answered=id.endsWith("-answer");
    const person=t("Noor A.","نور أ.");
    const state=teacher?t("My class","صفّي"):t("Home","الرئيسية");
    const scope=teacher?t("Grade 4 · Math","الصف الرابع · الرياضيات"):t("Caregiver","مقدّم الرعاية");
    const intro=teacher?t("Proposed school access · Only a teacher assigned to this class during school hours could end a session.","صلاحية مدرسية مقترحة · يمكن فقط لمعلّم هذا الصف إنهاء الجلسة أثناء الدوام المدرسي."):
      t("Proposed access · A parent has allowed you to respond to this session only.","صلاحية مقترحة · سمح لك أحد الوالدين بالردّ على هذه الجلسة فقط.");
    const requestInfo=rows([
      [t("Learner","المتعلم"),sam],
      [t("Device","الجهاز"),teacher?device:t("Home laptop · Browser","حاسوب المنزل · المتصفّح")],
      [t("Activity","النشاط"),t("Math · Fractions","الرياضيات · الكسور")],
      [t("Requested","وقت الطلب"),t("9:28 am CST","٩:٢٨ ص بتوقيت شيكاغو")],
    ]);
    let body;
    if(review || answered) {
      const ready=answered?t("The request has reached the device. Check with the learner before moving on.","وصل الطلب إلى الجهاز. تأكّد من المتعلم قبل المتابعة."):t("Ending Focus lets Sam leave this lesson. The learning plan stays the same.","يتيح إنهاء التركيز لسام مغادرة هذا الدرس. لن تتغيّر خطّة التعلّم.");
      body=card(stack(
        badge(answered?"CheckCircle2":"Shield",answered?t("Focus ended","انتهت جلسة التركيز"):t("End Focus for Sam?","هل تريد إنهاء جلسة التركيز لسام؟"),ready),
        requestInfo,
        answered?tag(t("Confirmed by device · 9:30 am CST","أكّد الجهاز الإنهاء · ٩:٣٠ ص بتوقيت شيكاغو"),"mf-ok"):note(intro),
        answered?action(button(teacher?"class":"caregiver",t("Back to overview","العودة إلى النظرة العامة"))):
          action(primary(teacher?"teacher-answer":"caregiver-answer",t("End this session","إنهاء هذه الجلسة")),button(request,t("Keep Focus on","إبقاء التركيز مفعّلًا")))
      ),"mf-narrow");
    } else if(teacher) {
      body=stack(
        split(card(stack(
          badge("Inbox",t("Sam asked to leave","طلب سام المغادرة"),t("Math · Fractions · 9:28 am CST","الرياضيات · الكسور · ٩:٢٨ ص بتوقيت شيكاغو")),
          action(primary("teacher-confirm",t("Review request","مراجعة الطلب")))
        )),card(stack(
          badge("Clock",t("Class access","صلاحيات الصف"),t("Today · 8:30 am to 3 pm CST","اليوم · من ٨:٣٠ ص حتى ٣ م بتوقيت شيكاغو")),
          `<p>${t("A session begins when a learner opens the lesson. Teachers cannot start it remotely.","تبدأ الجلسة عندما يفتح المتعلم الدرس. لا يمكن للمعلّمين بدء الجلسة عن بُعد.")}</p>`
        ))),
        card(`<h2>${t("Focus in this class","التركيز في هذا الصف")}</h2>${stamp(t("Class sessions","جلسات الصف"))}`+
          table(state,[t("Learner","المتعلم"),t("Session","الجلسة"),t("Request","الطلب"),t("Last confirmed","آخر تأكيد")],[
            [sam,device,tag(t("Asked to leave","طلب المغادرة"),"mf-wait"),t("9:30 am","٩:٣٠ ص")],
            [person,t("Browser · Strict","المتصفّح · صارم"),t("No request","لا يوجد طلب"),t("9:29 am","٩:٢٩ ص")],
            [t("Lee P.","لي ب."),t("Guard only","حماية داخل التطبيق فقط"),t("No request","لا يوجد طلب"),t("9:30 am","٩:٣٠ ص")],
          ])),
        note(intro));
    } else if(id==="caregiver") {
      body=split(card(stack(badge("BookOpen",t("Today with Sam","اليوم مع سام"),t("Math · Fractions","الرياضيات · الكسور")),
        `<p>${t("Sam is working on placing fractions on a number line. You can help by reading the instructions together.","يتدرّب سام على تمثيل الكسور على خط الأعداد. يمكنكما قراءة التعليمات معًا.")}</p>`,
        stamp(t("Shared activities","الأنشطة المشتركة")))),card(stack(
          badge("Shield",t("What you can see","ما يمكنك رؤيته")),
          `<p>${t("The parent shared today’s activities. You have no permission to end a session.","شارك ولي الأمر أنشطة اليوم. ليس لديك إذن بإنهاء أي جلسة.")}</p>`
        )));
    } else {
      body=split(card(stack(badge("Inbox",t("Sam asked to leave","طلب سام المغادرة")),requestInfo,
        action(primary("caregiver-confirm",t("Review request","مراجعة الطلب"))))),
        card(stack(badge("ShieldCheck",t("Only for this lesson","لهذا الدرس فقط")),
          `<p>${intro}</p>`,stamp(t("Parent permission","إذن ولي الأمر")))));
    }
    const pageTitle=teacher?t("Class Focus","التركيز في الصف"):id==="caregiver"?t("Today","اليوم"):t("One session to review","جلسة واحدة للمراجعة");
    return `<div class="mf"><div class="mf-wrap"><header class="mf-top">${brand}<strong>${i(teacher?"School":"Home")} ${state}</strong><span>${teacher?school:scope}</span></header>
      ${title([teacher?scope:t("Caregiver","مقدّم الرعاية"),sample,t("Proposed","مقترح")].join(" · "),pageTitle)}
      ${body}</div></div>`;
  }
  // The example web amount comes from ADDON_CATALOG.focus (2026-08-01.1).
  // A store offer must use its own localized price. No web price is reused there.
  function billing(p) {
    const {id,os,t,button,primary,stamp,tag,badge,note,sample,sam,renew,price}=p;
    const mobile=os==="ios"||os==="android";
    const store=os==="android"?"Google Play":"App Store";
    const webPrice=`<div class="mf-price"><bdi>${price}</bdi><span>${t("per learner each month","شهريًا لكل متعلم")}</span></div>`;
    const month=t("Monthly · No trial","شهري · دون فترة تجريبية");
    const back=button("billing",t("Back to billing","العودة إلى الفوترة"));
    const plan=t("Your learning plan, subjects and minutes stay the same.","لا تتغيّر خطة التعلّم أو المواد أو الدقائق.");
    const preview=note(t("Purchase preview only. No charge or change to an account.","معاينة للشراء فقط. لا رسوم أو تغيير على أي حساب."),"CreditCard");
    const independent=t("This add-on and the learning plan renew separately. Cancelling either one leaves the other in place.","يتجدد اشتراك الإضافة وخطة التعلّم كلٌّ على حدة. لا يؤثر إلغاء أحدهما في الآخر.");
    const info=card(stack(badge("Shield",t("What this covers","ما الذي يشمله الاشتراك؟")),
      `<p>${t("One subscription covers a learner’s linked personal devices. Focus can help them stay in the lesson. Protection varies by device.","يشمل اشتراك واحد الأجهزة الشخصية المرتبطة بالمتعلم. يساعد التركيز على البقاء في الدرس، وتختلف الحماية حسب الجهاز.")}</p>`,
      `<p>${plan}</p>`,button("help-setup",t("Compare devices","مقارنة الأجهزة"),"mf-plain","Tablet")));
    const manage=button("family/settings",t("Open Focus settings","فتح إعدادات التركيز"),"","Settings");
    const checkout=tag(t("Optional add-on","إضافة اختيارية"));
    const check=`<label class="mf-agree"><input type="checkbox" data-mf-consent><span>${t(`I agree to pay ${price} each month for Sam until I cancel. There is no free trial.`,`أوافق على دفع ${price} شهريًا لسام حتى ألغي الاشتراك. لا توجد فترة تجريبية مجانية.`)}</span></label>`;
    const status=(symbol,heading,sub,...slots)=>card(stack(badge(symbol,heading,sub),...slots));
    let box;
    switch(id){
      case "billing":
        box=card(stack(checkout,`<h2 class="mf-large">${t("Aivo Focus","التركيز من أيفو")}</h2>`,
          mobile?`<strong>${t("See your local price in","راجع السعر المحلي في")} <bdi>${store}</bdi></strong>`:webPrice,
          `<p>${independent}</p>`,action(primary(mobile?"store":"purchase",t("Review add-on","مراجعة الإضافة"))),
          stamp(t("Add-on catalogue","دليل الإضافات"))));
        break;
      case "purchase":
        box=status("Receipt",t("Review your purchase","مراجعة الشراء"),month,
          rows([[t("For","المستفيد"),sam],[t("Due today","المستحق اليوم"),price],[t("Next renewal","التجديد التالي"),renew]]),
          check,action(primary("pending",t("Continue to checkout","متابعة الدفع"),'data-mf-submit disabled'),back));
        break;
      case "store":
        box=status("Smartphone",t("Subscribe in","الاشتراك عبر")+" <bdi>"+store+"</bdi>",month,
          `<p>${t("Review the local price, renewal and payment in the store. You can also restore a previous purchase for this learner.","راجع السعر المحلي والتجديد والدفع في المتجر. يمكنك أيضًا استعادة شراء سابق لهذا المتعلم.")}</p>`,
          action(primary("store-pending",t("Open store review","مراجعة الطلب في المتجر")),button("store-empty",t("Restore purchase","استعادة الشراء"))));
        break;
      case "store-empty":
        box=status("Receipt",t("No purchase found","لم يتم العثور على شراء"),t("Check that this is the store account used to subscribe. No access changed.","تحقّق من حساب المتجر المستخدم للاشتراك. لم تتغيّر صلاحيات الوصول."),action(primary("store",t("Review store options","مراجعة خيارات المتجر")),back));
        break;
      case "store-pending":
      case "pending":
        box=status("Clock",t("Waiting for confirmation","بانتظار التأكيد"),t("Focus will stay off until the payment provider confirms the subscription. You can leave this page without buying again.","يبقى التركيز متوقفًا حتى يؤكد مزوّد الدفع الاشتراك. يمكنك مغادرة الصفحة دون تكرار عملية الشراء."),
          tag(id==="pending"?t("Web checkout","الدفع على الويب"):store,"mf-wait"),
          action(primary(id==="pending"?"active":"store-active",t("Check status","التحقق من الحالة")),button("family/home",t("Return home","الرئيسية"))));
        break;
      case "failure":
        box=status("CircleAlert",t("Checkout didn’t open","تعذّر فتح صفحة الدفع"),t("No purchase was submitted. Review your connection and try again.","لم يُرسَل طلب شراء. تحقّق من الاتصال وأعد المحاولة."),action(primary(mobile?"store":"purchase",t("Try again","إعادة المحاولة")),back));
        break;
      case "store-active":
        box=status("CheckCircle2",t("Store purchase verified","تم التحقّق من الشراء"),t("Manage renewal or cancellation in the account that made the purchase.","يمكنك إدارة التجديد والإلغاء من الحساب الذي تم الشراء عبره."),
          rows([[t("Provider","جهة الدفع"),store],[t("Access","الوصول"),t("Active","نشط")]]),
          `<details><summary>${t("How to manage the subscription","كيفية إدارة الاشتراك")}</summary><p>${os==="android"?t("Open Google Play, choose your profile, then Payments and subscriptions. Select Subscriptions and open Aivo Focus.","افتح Google Play ثم ملفك الشخصي واختر الدفعات والاشتراكات، ثم الاشتراكات، ثم التركيز من أيفو."):t("On your device, open Settings, choose your account, then Subscriptions. Select Aivo Focus.","افتح إعدادات جهازك واختر حسابك، ثم الاشتراكات، ثم التركيز من أيفو.")}</p></details>`,action(manage));
        break;
      case "active":
        box=status("CheckCircle2",t("Your add-on is active","الإضافة نشطة"),t("Payment verified on the web. A lesson starts Focus only if your policy allows it.","تم التحقّق من الدفع عبر الويب. لا يبدأ التركيز مع الدرس إلا إذا سمحت به سياستك."),
          rows([[t("Renewal","التجديد"),renew],[t("Monthly price","السعر الشهري"),price]]),
          action(manage,button("cancel",t("Cancel add-on","إلغاء الإضافة"),"mf-plain")));
        break;
      case "cancel":
        box=status("CalendarDays",t("Cancel Focus for Sam?","هل تريد إلغاء إضافة التركيز لسام؟"),independent,
          rows([[t("Access through","الوصول حتى"),renew]]),
          action(primary("cancelled",t("Confirm cancellation","تأكيد الإلغاء")),button("active",t("Keep subscription","الاحتفاظ بالاشتراك"))));
        break;
      case "cancelled":
        box=status("CalendarDays",t("Cancellation scheduled","تمت جدولة الإلغاء"),plan,rows([[t("Access through","الوصول حتى"),renew]]),action(manage,button("email-cancel",t("View confirmation","عرض التأكيد"),"mf-plain")));
        break;
      case "payment":
        box=status("CreditCard",t("Payment needs attention","تتطلّب الدفعة مراجعتك"),t("Your renewal payment failed. Your add-on stays active during the retry period. Check the payment method on the web before the next attempt.","تعذّر دفع رسوم التجديد. تبقى الإضافة نشطة في فترة إعادة المحاولة. راجع وسيلة الدفع على الويب قبل المحاولة التالية."),
          action(button("email-payment",t("View payment notice","عرض إشعار الدفع")),manage));
        break;
      case "included":
        box=status("Tablet",t("Included on Aivo Pad","مضمّن على جهاز أيفو باد"),t("This device includes Focus at no additional cost. That access applies to this Pad only.","يتوفّر التركيز على هذا الجهاز من دون رسوم إضافية. يقتصر هذا الوصول على جهاز باد هذا."),action(manage));
        break;
      default:
        box=status("CircleAlert",t("We couldn’t check your subscription","تعذّر التحقّق من اشتراكك"),t("Check again before you make a purchase. You can still review existing sessions.","تحقّق مجددًا قبل الشراء. يمكنك متابعة الجلسات الحالية."),action(primary("billing",t("Try again","إعادة المحاولة")),manage));
    }
    const content=`<div class="mf">${title(t("Account","الحساب")+" · "+sam+" · "+sample,t("Billing and plan","الفوترة والخطة"))}${stack(split(box,info),preview)}</div>`;
    return window.FocusFamily.wrap(p,content,"account");
  }

  function letter(p) {
    const {t,id,sample,brand,i,primary,renew,price}=p;
    const messages={
      "email-alert":[t("A Focus request is waiting","لديك طلب تركيز بانتظارك"),t("Someone has asked to leave a lesson. Sign in to review the current request before you decide.","طلب متعلم مغادرة الدرس. سجّل الدخول لمراجعة الطلب الحالي قبل أن تقرر."),t("Review request","مراجعة الطلب"),"family/requests"],
      "email-billing":[t("Your Focus add-on is active","إضافة التركيز نشطة الآن"),t(`We confirmed your web subscription at ${price} a month. It renews on ${renew}. You can cancel this add-on without changing your learning plan.`,`تم تأكيد اشتراكك عبر الويب مقابل ${price} شهريًا. موعد التجديد هو ${renew}. يمكنك إلغاء الإضافة دون تغيير خطة التعلّم.`),t("Manage Focus","إدارة التركيز"),"active"],
      "email-cancel":[t("Your Focus cancellation is scheduled","تم تحديد موعد إلغاء التركيز"),t(`Focus remains available through ${renew}. It won’t renew. Your learning plan is unchanged.`,`يظل التركيز متاحًا حتى ${renew}، ولن يتجدد. تبقى خطة التعلّم كما هي.`),t("See cancellation details","عرض تفاصيل الإلغاء"),"cancelled"],
      "email-payment":[t("Please review your payment method","يُرجى مراجعة وسيلة الدفع"),t("Your renewal payment did not go through. Focus stays on during the retry period. Review the details in your account.","تعذّر دفع رسوم التجديد. يظل التركيز مفعّلًا أثناء إعادة المحاولة. راجع التفاصيل في حسابك."),t("Review billing","مراجعة الفوترة"),"payment"]
    };
    const [subject,body,cta,dest]=messages[id];
    return `<div class="mf"><div class="mf-letter">
      <header>${i("Mail",22)} <b>${t("Email preview","معاينة البريد")}</b><span>${sample}</span></header>
      <article class="mf-card">${brand}<div class="mf-letterbody"><h1>${subject}</h1><p>${body}</p>${action(primary(dest,cta))}</div>
      <div class="mf-mailfoot">${i("LockKeyhole")}<p>${t("For privacy, open your account to see learner details. If this message is unexpected, go directly to your account.","حفاظًا على الخصوصية، افتح حسابك لعرض تفاصيل المتعلم. إذا لم تتوقّع هذه الرسالة، انتقل مباشرة إلى حسابك.")}</p></div></article>
      <p class="mf-source">${t("This sample opens a local preview. No email was sent.","يفتح هذا المثال معاينة محلية. لم تُرسَل أي رسالة.")}</p></div></div>`;
  }

  function administration(p) {
    const {id,t,i,ar,brand,school,district,snap,sample,number,tag,button,primary,badge,note}=p;
    const fleet=id==="fleet"||id.startsWith("policy");
    const device=t("Tablet 04","جهاز لوحي ٠٤");
    const pad=t("Pad 07","باد ٠٧");
    const site=t("Lakeview","ليكفيو");
    const ops=t("Focus Ops","عمليات التركيز");
    const heading=fleet?t("District devices","أجهزة المنطقة"):ops;
    const source=(x)=>`<p class="mf-source">${x} · ${snap}</p>`;
    const unavailable=t("Unavailable","غير متاح");
    const noData=id==="ops-unavailable";
    const labels=fleet?[
      ["fleet",t("Device fleet","الأجهزة"),"Tablet"],
      ["policy",t("Focus policy","سياسة التركيز"),"Settings"]
    ]:[
      ["ops",t("Device sessions","جلسات الأجهزة"),"Tablet"],
      ["browsers",t("Browser sessions","جلسات المتصفّح"),"Monitor"],
      ["devices",t("Devices","الأجهزة"),"Smartphone"],
      ["releases",t("Release history","سجلّ الإنهاء"),"ListChecks"],
      ["subscriptions",t("Subscriptions","الاشتراكات"),"CreditCard"]
    ];
    const active=labels.some(([k])=>k===id)?id:(
      id.startsWith("policy")?"policy":["quarantine","verify-quarantine","isolated"].includes(id)?"devices":id==="ops-queued"?"releases":"ops");
    const currentLabel=labels.find(([k])=>k===active)[1];
    const entries=labels.map(([k,label,symbol])=>button(k,label,"mf-navitem",symbol,k===active?'aria-current="page"':"")).join("");
    const mgmt=fleet?district:t("Platform support","دعم المنصة");
    const col=[
      t("Device","الجهاز"),t("Mode","الوضع"),t("Status","الحالة"),t("Last seen","آخر ظهور"),t("Action","الإجراء")
    ];
    const proof=t("Protection test","اختبار الحماية");
    const field=t("Reason for the audit log","سبب الإجراء في سجل التدقيق");
    const values=fleet?[
      [t("Enrolled","مسجّلة"),48,t("District devices","أجهزة المنطقة")],
      [t("Verified","تم التحقّق"),43,t("Protection tests","اختبارات الحماية")],
      [t("Sessions","الجلسات"),12,t("Active now","نشطة الآن")],
      [t("Policy drift","اختلاف السياسة"),2,t("Need a sync","تحتاج للمزامنة")]
    ]:[
      [t("Active","نشطة"),12,t("Device sessions","جلسات الأجهزة")],
      [t("Release issues","تعثّر الإنهاء"),2,t("Last 7 days","آخر ٧ أيام")],
      [t("Subscriptions","الاشتراكات"),37,t("Live access","وصول ساري")],
      [t("95th percentile","المئين ٩٥"),840,t("Release time · ms","زمن الإنهاء · مللي ثانية")]
    ];
    const stats=`<div class="mf-stats">${values.map(([label,v,foot])=>`<div class="mf-kpi"><b>${label}</b><strong class="${noData?"mf-small":""}">${noData?unavailable:number(v)}</strong><small>${foot}</small></div>`).join("")}</div>`;
    const tag1=tag(t("Verified lock","قفل مؤكّد"),"mf-ok");
    const tag2=tag(t("Guard only","حماية داخل التطبيق فقط"));
    const tag3=tag(t("Pinned","مثبّت"));
    const latest=t("9:29 am","٩:٢٩ ص");
    const tab=(heads,data)=>table(currentLabel,heads,data);
    const period=t("minutes","دقائق");
    const sessionTime=n=>number(n)+" "+t("min","د");
    const proofLine=t("Device reports · 9:30 am CST","تقارير الأجهزة · ٩:٣٠ ص بتوقيت شيكاغو");
    const home=button("ops",t("Back to sessions","العودة إلى الجلسات"));
    const inReview=id==="ops-confirm"||id==="quarantine";
    let body="",summary="";
    switch(id) {
      case "fleet":
        summary=stats;
        body=card(stack(
          `<div class="mf-between"><div><h2>${t("Protection by device","الحماية حسب الجهاز")}</h2><p>${t("Maple Grove School · 3 recent devices","مدرسة مابل غروف · آخر ٣ أجهزة")}</p></div>${button("policy",t("Review policy","مراجعة السياسة"),"","Settings")}</div>`,
          tab([col[0],proof,t("Current session","الجلسة الحالية"),t("Policy","السياسة"),col[3]],[
            [device,t("Passed","ناجح"),tag1,t("In sync","متزامنة"),latest],
            [t("Tablet 08","جهاز لوحي ٠٨"),t("Failed","لم ينجح"),tag2,t("Update pending","بانتظار التحديث"),t("9:27 am","٩:٢٧ ص")],
            [pad,unavailable,t("No active session","لا جلسة نشطة"),t("Update pending","بانتظار التحديث"),t("8:42 am","٨:٤٢ ص")]
          ]),note(t("District administrators manage device policy. Individual release requests go to parents.","يتولّى مسؤولو المنطقة إدارة سياسة الأجهزة. تذهب طلبات الإنهاء الفردية إلى أولياء الأمور."))));
        break;
      case "policy":
      case "policy-review":
      case "policy-saved": {
        const edit=id==="policy";
        const saved=id==="policy-saved";
        const who=t("Parent","ولي الأمر");
        const minutes=number(districtLimit);
        const select=`<label class="mf-field">${t("Session limit","الحد الأقصى للجلسة")}<select data-mf-limit>${[20,30,45,60].map(n=>`<option value="${n}" ${n===districtLimit?"selected":""}>${sessionTime(n)}</option>`).join("")}</select></label>`;
        body=split(card(stack(badge("Shield",edit?t("Lesson policy","سياسة الدروس"):saved?t("Policy saved","تم حفظ السياسة"):t("Review the change","مراجعة التغيير"),school),
          rows([[t("Protection","الحماية"),t("Managed Android","أندرويد مُدار")],[t("Fallback","الوضع البديل"),t("Ask before reducing protection","اطلب تأكيدًا قبل خفض الحماية")],
            [t("Release by","الإذن بالإنهاء"),who], [t("Breaks","فترات الراحة"),t("2 breaks · 5 min each","فترتان · ٥ دقائق لكل منهما")]]),
          edit?select:rows([[t("Session limit","الحد الأقصى للجلسة"),sessionTime(districtLimit)]]),
          action(edit?primary("policy-review",t("Review changes","مراجعة التعديلات")):saved?primary("fleet",t("Check fleet","مراجعة الأجهزة")):primary("policy-saved",t("Save policy","حفظ السياسة")),
            saved||!edit?button("policy",t("Edit policy","تعديل السياسة")):button("fleet",t("Cancel","إلغاء")))
        )),card(stack(badge("Clock",t("Next session","الجلسة التالية")),
          `<p>${t("Each device must sync before a new limit takes effect. Current sessions keep their original deadline.","يجب مزامنة كل جهاز قبل تطبيق الحد الجديد. تحتفظ الجلسات الحالية بموعد انتهائها الأصلي.")}</p>`,
          note(t("A saved policy alone cannot verify a device lock.","حفظ السياسة وحده لا يؤكّد قفل الجهاز.")))));
        break;
      }
      case "ops":
        summary=stats;
        body=card(stack(
          `<h2>${t("Sessions to review","جلسات للمراجعة")}</h2>`,
          tab([col[0],col[1],t("Deadline","موعد الانتهاء"),col[2],col[4]],[
            [device,tag1,t("9:25 am","٩:٢٥ ص"),tag(t("Past deadline","تجاوزت الموعد"),"mf-wait"),button("ops-confirm",t("Review release","مراجعة الإنهاء"))],
            [t("Tablet 08","جهاز لوحي ٠٨"),tag2,t("9:36 am","٩:٣٦ ص"),t("Reduced protection","حماية محدودة"),button("devices",t("See devices","عرض الأجهزة"),"mf-plain")],
          ]),note(t("A queued release requires confirmation from the device. Device sessions and browser tabs are counted separately.","يتطلب طلب الإنهاء تأكيد الجهاز. تُحسب جلسات الأجهزة وعلامات تبويب المتصفّح كلٌّ على حدة."))));
        break;
      case "browsers":
        body=card(stack(badge("Monitor",t("Browser activity","نشاط المتصفّح"),t("Proposed read-only view · Browser data connection pending","عرض مقترح للقراءة فقط · بانتظار ربط بيانات المتصفّح")),
          tab([t("Browser","المتصفّح"),col[1],col[3],t("Parent request","طلب لولي الأمر")],[
            [t("Tab 03","علامة تبويب ٠٣"),t("Strict","صارم"),latest,tag(t("Requested at 9:28 am","طُلب الساعة ٩:٢٨ ص"),"mf-wait")],
            [t("Tab 05","علامة تبويب ٠٥"),t("Standard","عادي"),t("9:19 am · Stale","٩:١٩ ص · بيانات قديمة"),t("No request","لا يوجد طلب")],
            [t("Tab 11","علامة تبويب ١١"),t("Strict","صارم"),t("9:30 am","٩:٣٠ ص"),t("No request","لا يوجد طلب")]
          ]),note(t("A missed update cannot establish that the learner left. A browser guard covers one tab only.","لا يؤكد انقطاع التحديث أن المتعلم غادر. تقتصر حماية المتصفّح على علامة تبويب واحدة."))));
        break;
      case "devices":
        body=card(stack(`<h2>${t("Recent device reports","تقارير الأجهزة الأخيرة")}</h2>`,tab([col[0],col[1],proof,col[3],col[4]],[
          [device,tag1,t("Passed","ناجح"),latest,button("ops-confirm",t("Review release","مراجعة الإنهاء"))],
          [pad,t("Unverified","غير مؤكّد"),unavailable,t("8:42 am","٨:٤٢ ص"),button("quarantine",t("Restrict device","تقييد الجهاز"))],
          [t("Tablet 12","جهاز لوحي ١٢"),tag3,t("Passed","ناجح"),latest,t("No active session","لا جلسة نشطة")]
        ]),note(t("Screen pinning ends with the device’s unpin gesture. The device may ask the user to unlock it.","ينتهي تثبيت الشاشة بإيماءة إلغاء التثبيت. قد يطلب الجهاز من المستخدم فتح القفل."))));
        break;
      case "releases":
        body=card(stack(`<h2>${t("Recent requests","الطلبات الأخيرة")}</h2>`,tab([col[0],t("Requested by","مقدّم الطلب"),t("Sent","وقت الطلب"),col[2]],[
          [device,mgmt,t("9:30 am","٩:٣٠ ص"),tag(t("Waiting for device","بانتظار الجهاز"),"mf-wait")],
          [t("Tablet 06","جهاز لوحي ٠٦"),t("Parent","ولي الأمر"),t("9:02 am","٩:٠٢ ص"),tag(t("Release verified","تم تأكيد الإنهاء"),"mf-ok")],
          [t("Tablet 09","جهاز لوحي ٠٩"),t("Parent","ولي الأمر"),t("8:50 am","٨:٥٠ ص"),t("Timed out","انتهت المهلة")]
        ]),note(t("Only the device can verify that Focus ended.","الجهاز وحده يؤكّد انتهاء جلسة التركيز."))));
        break;
      case "subscriptions":
        body=card(stack(badge("Receipt",t("Recent access records","آخر سجلّات الوصول"),t("Read only","للقراءة فقط")),
          tab([t("Record","السجل"),t("Source","المصدر"),col[2],t("Last update","آخر تحديث")],[
            ["<bdi>31</bdi>",t("School contract","عقد المدرسة"),tag(t("Active","نشط"),"mf-ok"),latest],
            ["<bdi>32</bdi>",t("Web","الويب"),t("Payment retry","إعادة محاولة الدفع"),t("9:26 am","٩:٢٦ ص")],
            ["<bdi>33</bdi>","Google Play",t("Reconciliation pending","بانتظار المطابقة"),t("9:18 am","٩:١٨ ص")]])));
        break;
      case "quarantine":
      case "ops-confirm":
      case "step-up":
      case "verify-quarantine": {
        const isolate=id==="quarantine"||id==="verify-quarantine";
        const prev=isolate?"devices":"ops";
        const label=isolate?t("Restrict Pad 07?","هل تريد تقييد باد ٠٧؟"):t("Request release for Tablet 04?","هل تريد طلب إنهاء الجلسة على الجهاز اللوحي ٠٤؟");
        const desc=isolate?t("This records a restriction on the device. It does not end a lesson.","يسجّل هذا تقييدًا على الجهاز. لن ينتهي أي درس بذلك."):t("The tablet must confirm the request before this session shows as ended.","يجب أن يؤكد الجهاز اللوحي الطلب قبل ظهور الجلسة كمنتهية.");
        const reason=operatorReason||t("Example support case 24","مثال لطلب دعم ٢٤");
        body=card(stack(badge(inReview?"ShieldAlert":"KeyRound",inReview?label:t("Verify your identity","تأكيد هويتك"),inReview?desc:label),
          rows([[t("Scope","النطاق"),district],[col[0],isolate?pad:device]]),
          inReview?`<label class="mf-field">${field}<textarea data-mf-reason minlength="3" maxlength="500" rows="2" placeholder="${t("Use a fictional ticket reference","استخدم مرجعًا تجريبيًا للتذكرة")}" required></textarea><small>${t("3 to 500 characters. Omit learner details.","من ٣ إلى ٥٠٠ حرف. لا تذكر تفاصيل المتعلم.")}</small></label>`:
            `<div class="mf-reason"><strong>${field}</strong><p>${escape(reason)}</p></div>`,
          note(inReview?t("Your action and reason require a second identity check and will appear in the audit log.","يتطلّب الإجراء وسببه تحقّقًا إضافيًا من الهوية، وسيظهران في سجل التدقيق."):t("Identity check preview. No sign-in details are collected and no command leaves this page.","معاينة للتحقّق من الهوية. لا تُجمَع بيانات دخول ولا يُرسل أي أمر خارج الصفحة.")),
          inReview?action(primary(isolate?"verify-quarantine":"step-up",t("Confirm and verify","تأكيد وتحقّق"),"data-mf-submit disabled"),button(prev,t("Cancel","إلغاء"))):
            action(primary(isolate?"isolated":"ops-queued",t("Preview successful check","معاينة نجاح التحقّق")),button("ops-refused",t("Preview failed check","معاينة تعذّر التحقّق")),button(prev,t("Cancel","إلغاء"),"mf-plain"))
        ),"mf-narrow");
        break;
      }
      case "isolated":
      case "ops-queued":
      case "ops-refused":
      case "ops-unavailable": {
        const failed=id==="ops-refused";
        const blocked=id==="isolated";
        if(noData)summary=stats;
        const result=noData?[t("Focus data is unavailable","بيانات التركيز غير متاحة"),t("We could not read the summary or session list. Release controls are unavailable until a current session is verified.","تعذّرت قراءة الملخّص وقائمة الجلسات. لا تتاح أدوات الإنهاء حتى يتم تأكيد جلسة حالية.")]:
          failed?[t("Identity check failed","تعذّر تأكيد الهوية"),t("No command was submitted. Return to the list and review the device before trying again.","لم يُرسَل أي أمر. ارجع إلى القائمة وراجع الجهاز قبل المحاولة مجددًا.")]:
          blocked?[t("Pad 07 restricted","تم تقييد باد ٠٧"),t("The restriction and its reason are in the sample audit log.","يظهر التقييد وسببه في سجل التدقيق التجريبي.")]:
          [t("Waiting for Tablet 04","بانتظار الجهاز اللوحي ٠٤"),t("The release request was recorded. The device has not yet confirmed that Focus ended.","سُجّل طلب الإنهاء. لم يؤكّد الجهاز انتهاء جلسة التركيز بعد.")];
        body=card(stack(badge(noData||failed?"CircleAlert":blocked?"Shield":"Clock",...result),
          action(noData?button("ops",t("Try again","حاول مجددًا"),"mf-ink","RefreshCw"):
            failed?home:blocked?button("devices",t("Back to devices","العودة إلى الأجهزة")):primary("releases",t("Track release","تتبّع طلب الإنهاء")))));
        break;
      }
    }
    return `<div class="mf mf-admin">
      <aside><div>${brand}</div><h2>${heading}</h2><nav aria-label="${heading}">${entries}</nav></aside>
      <div class="mf-canvas"><header class="mf-bar"><span>${i("Building2")} ${district}</span><b>${fleet?t("District admin","مسؤول المنطقة"):mgmt}</b></header>
        <div class="mf-dashboard">${title(heading+" · "+sample,currentLabel)}
        ${source(fleet?t("Device fleet","أجهزة المنطقة"):id==="browsers"?t("Browser sessions preview","معاينة جلسات المتصفّح"):ops)}${summary}${body}</div>
      </div></div>`;
  }

  function marketing(p){
    const {id,t,brand,button,primary,badge,tag,price,note,sample,i,stamp}=p;
    const off=id==="unavailable";
    const web=t("On the web","على الويب");
    const platforms=[
      ["Monitor",web,t("The guard covers this lesson tab. Other tabs and apps remain available. In strict mode, leaving through the lesson requires permission. The browser can still close.","تحمي الميزة علامة تبويب الدرس فقط. تبقى التطبيقات وعلامات التبويب الأخرى متاحة. في الوضع الصارم تتطلّب المغادرة من داخل الدرس إذنًا، ويظلّ إغلاق المتصفّح ممكنًا.")],
      ["Tablet","iPhone / iPad",t("Planned support. Screen Time can shield only the apps you select. The Home screen and other apps remain available.","دعم مقترح. يمكن لميزة مدة استخدام الجهاز حجب التطبيقات التي تختارها فقط. تبقى الشاشة الرئيسية والتطبيقات الأخرى متاحة.")],
      ["Smartphone","Android",t("Planned support. A managed tablet may restrict app switching. Screen pinning on a personal device ends with the unpin gesture.","دعم مقترح. قد يقيّد الجهاز اللوحي المُدار التنقّل بين التطبيقات. ينتهي تثبيت الشاشة على الجهاز الشخصي بإيماءة إلغاء التثبيت.")]
    ];
    const deviceGrid=`<div class="mf-devices">${platforms.map(([symbol,name,desc])=>card(stack(badge(symbol,name),`<p>${desc}</p>`))).join("")}</div>`;
    const list=items=>`<ol class="mf-steps">${items.map(([h,d])=>`<li><h3>${h}</h3><p>${d}</p></li>`).join("")}</ol>`;
    const help=t("Focus help","المساعدة في التركيز");
    const helpLink=button("help",help,"mf-plain","CircleHelp");
    const faq=[
      [t("What if my child needs help?","ماذا لو احتاج طفلي إلى مساعدة؟"),t("Get help now opens the Calm corner. Get my adult lets your child ask for help. A request is separate from ending a session. If it cannot be sent, ask an adult nearby.","يفتح «المساعدة الآن» ركن الهدوء. يتيح «طلب شخص بالغ» لطفلك طلب المساعدة. لا ينهي الطلب الجلسة. إن تعذّر إرساله فليطلب الطفل المساعدة من شخص بالغ قريب.")],
      [t("Does Focus change the learning plan?","هل يغيّر التركيز خطة التعلّم؟"),t("No. Your child keeps the same subjects and learning time.","لا، تبقى المواد ومدة التعلّم كما هي.")],
      [t("How can I tell whether Focus is on?","كيف أتأكّد من عمل التركيز؟"),t("Check the last confirmed time and mode in Focus Center. An old update cannot tell you whether a learner has left.","راجع وقت آخر تأكيد والوضع في مركز التركيز. لا يمكن الجزم بأن المتعلم غادر عند تأخّر التحديث.")],
    ];
    let content;
    if(id==="available"||off) {
      const hero=off?t("Focus is unavailable right now","التركيز غير متاح حاليًا"):t("Help your child stay with one lesson.","ساعد طفلك على التركيز في درس واحد.");
      const desc=off?t("You can keep using your learning plan. New Focus sessions and purchases are paused.","يمكنك متابعة استخدام خطة التعلّم. شراء الإضافة وبدء جلسات تركيز جديدة متوقّفان مؤقتًا."):t("Choose what happens when your child wants to leave a lesson. See requests in Focus Center and decide together when to stop.","حدّد ما يحدث عندما يرغب طفلك في مغادرة الدرس. راجع الطلبات في مركز التركيز وقرّرا معًا متى تتوقّفان.");
      const drawing=`<div class="mf-scene" aria-hidden="true"><div class="mf-tab"><div><span></span><span></span><span></span></div>
        <svg viewBox="0 0 300 160" width="100%" fill="none" stroke="currentColor" stroke-width="2">
           <path fill="#eeedf5" d="M0 80C50-10 205-12 275 70C342 165 89 151 0 80Z" stroke="none"/>
           <ellipse cx="141" cy="81" rx="137" ry="52" transform="rotate(17 141 81)" stroke-dasharray="6 5" stroke="#817D94"/>
           <g transform="rotate(-14 133 79)"><path d="M134 26V79h53A53 53 0 1 1 134 26Z" fill="white"/>
           <path d="M134 79V132M134 79H81"/><path d="M144 69V16a53 53 0 0 1 53 53Z" fill="#554d70"/>
           <path d="M21 60H42M32 49V71M204 116H221M213 108V125" stroke-linecap="round"/></g>
        </svg><b>${t("Math · Fractions","الرياضيات · الكسور")}</b></div>
        <span>${i(off?"Clock":"ShieldCheck",32)}</span></div>`;
      content=stack(`<section class="mf-hero"><div>${title(off?t("Aivo Focus","التركيز من أيفو"):t("Aivo Focus · Availability preview","التركيز من أيفو · معاينة الإتاحة"),hero,desc)}
      ${action(off?primary("help",help):primary("pricing",t("See pricing","عرض السعر")),off?button("help-release",t("End an existing session","إنهاء جلسة قائمة")):helpLink)}</div>${drawing}</section>`,
      off?card(badge("Clock",t("Already have a session?","هل لديك جلسة قائمة؟"),t("Open Focus Center from your account to release a current session or review its history.","افتح مركز التركيز من حسابك لإنهاء جلسة قائمة أو لمراجعة سجلها."))):
        stack(`<h2>${t("What changes on each device","ما الذي يتغيّر على كل جهاز؟")}</h2>`,deviceGrid),
        card(stack(`<h2>${t("Questions from families","أسئلة الأُسر")}</h2>`,`<div>${faq.map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>`)));
    } else if(id==="pricing") {
      content=stack(title(t("Family pricing · Preview","أسعار العائلات · معاينة"),t("An optional add-on","إضافة اختيارية"),t("Focus is separate from your learning plan.","اشتراك التركيز مستقل عن خطة التعلّم.")),
        card(`<div class="mf-offer">${stack(tag(t("Web subscription","اشتراك الويب")),`<h2 class="mf-large">${t("Aivo Focus","التركيز من أيفو")}</h2>`,
          `<div class="mf-price"><bdi>${price}</bdi><span>${t("per learner each month","شهريًا لكل متعلم")}</span></div>`,
          action(primary("billing",t("Review in billing","مراجعة الفوترة")),button("available",t("Learn more","معرفة المزيد"))))}
          ${stack(...[
            t("Covers one learner’s eligible personal devices.","يشمل الأجهزة الشخصية المؤهلة لمتعلم واحد."),
            t("No free trial. Cancel separately from your plan.","دون فترة تجريبية. يمكن الإلغاء بمعزل عن الخطة."),
            t("The Aivo Pad already includes Focus on the Pad itself.","يتضمّن جهاز أيفو باد التركيز على الجهاز نفسه."),
          ].map(line=>`<div class="mf-check">${i("Check")}<span>${line}</span></div>`))}</div>`),
          stamp(t("Web add-on catalogue · US","دليل إضافات الويب · الولايات المتحدة")));
    } else if(id==="help"){
      content=stack(title(help,t("What would you like to do?","ماذا تريد أن تفعل؟")),
        `<div class="mf-two">${card(stack(badge("Settings",t("Set up Focus","إعداد التركيز"),t("Choose the right settings for this learner and device.","اختر الإعدادات المناسبة للمتعلم وجهازه.")),action(primary("help-setup",t("Read setup guide","قراءة دليل الإعداد")))))}
          ${card(stack(badge("KeyRound",t("End a session","إنهاء الجلسة"),t("Review an open request or check a release that is waiting.","راجع طلبًا مفتوحًا أو تحقّق من إنهاء معلّق.")),action(button("help-release",t("Read release guide","قراءة دليل الإنهاء")))))}</div>`,
          note(t("If Focus is paused, you can still end a current session and check the history.","في حال إيقاف التركيز مؤقتًا، ما زال بإمكانك إنهاء جلسة قائمة ومراجعة السجل.")));
    } else {
      const setup=id==="help-setup";
      const instructions=setup?[
        [t("Start with your account","ابدأ بحسابك"),t("When Focus is available, open Focus settings in your account and select the learner.","عند إتاحة التركيز، افتح إعدادات التركيز في حسابك واختر المتعلم.")],
        [t("Choose a policy","اختر سياسة"),t("Pick a session length. For the browser, choose whether leaving from the lesson requires an adult. Save for the next lesson.","حدّد طول الجلسة. على المتصفّح، قرّر ما إذا كانت مغادرة الدرس تتطلّب إذن شخص بالغ. احفظ الإعداد للدرس المقبل.")],
        [t("Check the device","تحقّق من الجهاز"),t("For an eligible device, follow the pairing instructions. Read the protection test result before starting a lesson.","على جهاز مؤهّل، اتبع تعليمات الاقتران واقرأ نتيجة اختبار الحماية قبل بدء الدرس.")]
      ]:[
        [t("Find the request","ابحث عن الطلب"),t("Open Focus Center. Check the learner, the device and the last confirmed time.","افتح مركز التركيز. تحقّق من المتعلم والجهاز ووقت آخر تأكيد.")],
        [t("Review and confirm","راجع ثم أكّد"),t("Select the matching browser tab or device. Confirm only the session you intend to end.","اختر علامة تبويب المتصفّح أو الجهاز المطابق. أكّد الجلسة التي تنوي إنهاءها فقط.")],
        [t("Wait for verification","انتظر التأكيد"),t("A pending command doesn’t mean the device has unlocked. If confirmation fails, check on the learner and follow the recovery instructions for that device.","لا يعني الأمر المعلّق أن الجهاز فُتح. إذا تعذّر التأكيد، اطمئن على المتعلم واتبع تعليمات الاستعادة الخاصة بالجهاز.")]
      ];
      content=stack(title(help,setup?t("Set up Focus","إعداد التركيز"):t("Help a learner leave a lesson","مساعدة المتعلم على مغادرة الدرس")),
        card(stack(list(instructions),note(setup?t("Strict mode applies only to a browser tab. On phones and tablets, Save and exit can end Focus.","يقتصر الوضع الصارم على علامة تبويب المتصفّح. على الهاتف أو الجهاز اللوحي يمكن إنهاء التركيز بالحفظ والخروج."):faq[0][1]),action(helpLink))),
        setup?deviceGrid:"");
    }
    return `<div class="mf"><div class="mf-wrap"><header class="mf-top">${brand}<strong>${t("Families","العائلات")}</strong><nav aria-label="${t("Guides","الأدلة")}">${helpLink}${off||id.startsWith("help")?"":button(id==="pricing"?"available":"pricing",id==="pricing"?t("About Focus","عن التركيز"):t("Pricing","الأسعار"),"mf-plain")}</nav></header>${content}
    <p class="mf-source">${sample} · ${t("Design preview. No purchase is available here.","معاينة تصميمية. الشراء غير متاح هنا.")}</p></div></div>`;
  }

  function render(ctx){
    const p=parts(ctx);
    const group=states.find(s=>s.id===ctx.id).group;
    switch(group){
      case "School and care":return educator(p);
      case "Billing":return billing(p);
      case "Email":return letter(p);
      case "Public site":return marketing(p);
      default:return administration(p);
    }
  }
  function afterRender(ctx,root){
    const controller=new AbortController();
    const on=(element,event,fn)=>element?.addEventListener(event,fn,{signal:controller.signal});
    const consent=root.querySelector("[data-mf-consent]");
    const submit=root.querySelector("[data-mf-submit]");
    const reason=root.querySelector("[data-mf-reason]");
    const limit=root.querySelector("[data-mf-limit]");
    on(consent,"change",()=>submit.disabled=!consent.checked);
    on(reason,"input",()=>submit.disabled=reason.value.trim().length<3);
    on(submit,"click",()=>{if (reason)operatorReason=reason.value.trim();});
    on(limit,"change",()=>districtLimit=Number(limit.value));
    return ()=>controller.abort();
  }
  window.FocusMore={states,render,afterRender};
})();
