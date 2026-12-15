// The hash is local to the review file. Changing audiences creates a new, isolated scene.
(() => {
  const screens = {
    district: ["District", "المنطقة"],
    school: ["School", "المدرسة"],
    teacher: ["Teacher", "المعلّم"],
    lesson: ["Lesson", "الدرس"],
    family: ["Family", "الأسرة"],
    signin: ["Sign in", "تسجيل الدخول"]
  };
  const byId = id => document.getElementById(id);
  const translated = ["district", "school", "teacher"];
  const href = (page, ar) => "#" + page + (ar && translated.includes(page) ? "-ar" : "");
  function draw(initial) {
    const raw = location.hash.slice(1);
    const name = raw.replace(/-ar$/, "");
    const screen = Object.hasOwn(screens, name) ? name : "district";
    const ar = raw.endsWith("-ar") && translated.includes(screen);
    const t = (en, arabic) => ar ? arabic : en;
    document.documentElement.lang = t("en", "ar");
    document.documentElement.dir = t("ltr", "rtl");
    document.title = screens[screen][Number(ar)] + " · Aivo Learning";
    byId("skip").textContent = t("Skip to the sample", "انتقل إلى النموذج");
    byId("skip").onclick = e => { e.preventDefault(); byId("sample").focus(); };
    byId("pages").ariaLabel = byId("compact").ariaLabel = t("Sample screens", "شاشات العرض");
    byId("pages").innerHTML = Object.entries(screens).map(([key, title]) =>
      `<a href="${href(key, ar)}" ${screen === key ? 'aria-current="page"' : ''}>${t(...title)}</a>`).join("");
    byId("compact").innerHTML = Object.entries(screens).map(([key, title]) =>
      `<option value="${href(key, ar)}" ${screen === key ? 'selected' : ''}>${t(...title)}</option>`).join("");
    byId("compact").onchange = e => { location.hash = e.target.value; };
    byId("language").hidden = !translated.includes(screen);
    byId("language").textContent = t("العربية", "English");
    byId("language").lang = t("ar", "en");
    byId("language").onclick = () => { location.hash = href(screen, !ar); };
    byId("scope").textContent = t("Design preview · Fictional school records · No accounts or services connected",
      "نموذج للتصميم · سجلات مدرسية افتراضية · لا توجد اتصالات بحسابات أو خدمات حقيقية");
    const old = byId("sample");
    for (const d of old.querySelectorAll("dialog[open]")) d.close();
    const main = old.cloneNode(false);
    old.replaceWith(main);
    if (screen === "district" || screen === "school") window.districtSample(main, ar, screen === "school");
    if (screen === "teacher") window.teacherSample(main, ar);
    if (screen === "lesson") window.learnerSample(main);
    if (screen === "signin" || screen === "family") window.accessSample(main, screen);
    if (!initial) {
      main.focus({ preventScroll:true });
      window.scrollTo(0, 0);
    }
  }
  window.addEventListener("hashchange", () => draw(false));
  draw(true);
})();
