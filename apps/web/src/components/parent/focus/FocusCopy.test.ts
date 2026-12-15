import { readFileSync } from "node:fs";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

// Read each actual catalogue in isolation. A fallback to English can hide missing copy.
describe.each(SUPPORTED_LOCALES)("Focus copy in %s", (locale) => {
  const { parent, learner, marketing } = JSON.parse(
    readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), "utf8"),
  );
  const { browser, release, policy, privacy, devices, session } = parent.focus;
  const { emergency, guard } = learner.focus;
  const adult = learner.calm.tools.getMyAdult.label;
  const { faq, features, band } = marketing.focus;
  const browserWord = /browser|navegador|navigateur|المتصفح|ब्राउज़र|浏览器|ブラウザ|브라우저/i;
  const t = createTranslator({
    locale, messages: { browser, release },
    onError(error) { throw error; },
  });

  it("can describe a browser session without a request", () => {
    expect(browser.row).not.toContain("{ago}");
    expect(t("browser.title")).toMatch(/\S/);
    const mode = t("browser.mode.strict");
    expect(mode).not.toBe(t("browser.mode.save_and_exit"));
    const row = t("browser.row", { learner: "Sam", mode, minutes: 5 });
    expect(row).toContain("Sam");
    expect(row).toContain(mode);
    expect(row).not.toMatch(/[{}]/);
    if (locale === "en") expect(row).not.toMatch(/asked|unlock/i);
  });

  it("formats a real request separately for just now, one, two and more minutes", () => {
    const times = [0, 1, 2, 5, 12, 100].map((minutes) => t("browser.requested", { minutes }));
    expect(new Set(times).size).toBe(times.length);
    for (const line of times) expect(line).not.toMatch(/[{}#]/);
    expect(times[0]).not.toMatch(/\p{N}/u);
    expect(times[3]).toContain(new Intl.NumberFormat(locale).format(5));
    if (locale === "en") {
      expect(times.slice(0, 3)).toEqual([
        "Asked to unlock just now", "Asked to unlock 1 minute ago", "Asked to unlock 2 minutes ago",
      ]);
    }
    if (locale === "ar") expect(times[2]).toContain("دقيقتين");
  });

  it("names a parent and identifies the separate device passcode", () => {
    expect(policy.releaseRolesHint).toMatch(/parent|padre|Elternteil|pai|家长|保護者|부모|وليّ? أمر|अभिभावक/i);
    expect(privacy.identityRelease).toContain(parent.focus.title);
    expect(privacy.identityRelease).toContain("Aivo Pad");
    expect(policy.releaseRolesHint + privacy.identityRelease).not.toMatch(/master passcode/i);
  });

  it("distinguishes an in-app request from an alert or instructions for leaving the browser", () => {
    expect(policy.browserLock.strict).toContain(parent.focus.title);
    expect(guard.unlockRequested).toContain("Aivo");
    expect(guard.strictBody).not.toMatch(/tab|pestaña|onglet|aba\b|标签页|タブ|탭|علامة التبويب|टैब/i);
    expect(guard.strictBody + guard.unlockRequested + policy.browserLock.strict).not.toMatch(
      /alerts you|we let your|is told|te avisa|vous avertit|benachrichtigt|avisa você|通知|알림|تنبيهك|सूचित/i,
    );
  });

  it("names the actual help actions and separates an in-person hint from a message", () => {
    expect(guard.title).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(guard.unlockFailed).toContain(emergency);
    expect(guard.askAdult).not.toBe(adult);
    expect(guard.askAdultHint).not.toContain("Aivo");
    for (const help of [privacy.neverBlocked, band.items[2].body]) {
      expect(help).toContain(emergency);
      expect(help).toContain(learner.home.calmCorner);
      expect(help).toContain(adult);
    }
  });

  it("limits promises about access to help and breaks to browser lessons", () => {
    for (const copy of [features.items[4].body, band.items[2].body, privacy.neverBlocked, faq.items[5].a]) {
      expect(copy).toMatch(browserWord);
    }
    expect(features.items[4].body).toContain(learner.home.calmCorner);
    if (locale === "en") {
      expect(features.items[4].body).toMatch(/break.*read-aloud.*accessibility/);
      expect(features.items[4].body).not.toMatch(/device|lock|exit/i);
    }
  });

  it("explains the browser tab limit without promising a verified device lock", () => {
    const scope = band.items[1].body;
    expect(scope).toMatch(browserWord);
    expect(scope).toMatch(/tab|pestaña|onglet|aba\b|标签页|タブ|탭|علامة تبويب|टैब/i);
    expect(scope).toContain("Aivo");
    if (locale === "en") {
      expect(scope).toContain("closing the tab");
      expect(scope).not.toMatch(/verif|locked/i);
    }
  });

  it("describes the same unpin gesture on all pinning surfaces", () => {
    expect(policy.pinningHint).toContain("Aivo");
    expect(devices.android.pinnedHonest).toBe(policy.pinningHint);
    expect(session.claim.pinned).toContain(policy.pinningHint);
    expect(faq.items[0].a).toContain(policy.pinningHint);
    if (locale === "en") {
      expect(policy.pinningHint).toMatch(/unpin gesture/i);
      expect(policy.pinningHint).not.toMatch(/you|adult|child|password/i);
    }
  });

  it("describes a help request without promising a device exit or guaranteed delivery", () => {
    expect(faq.items[5].a).toContain(adult);
    expect(faq.items[5].a).toContain("Aivo");
    if (locale === "en") {
      expect(faq.items[5].a).toContain("does not unlock");
      expect(faq.items[5].a).toContain("whether the request was sent");
      expect(JSON.stringify(marketing.focus)).not.toMatch(/never blocked|needs no adult approval/i);
    }
  });

  it("requires an internet connection to verify a recovery code and shows its expiry", () => {
    const expires = "14:25";
    const body = t("release.recoveryBody", { minutes: 10, expires });
    const copy = [t("release.recoveryCta"), t("release.recoveryTitle"), body].join(" ");
    expect(copy).not.toMatch(
      /offline|without internet|ohne Internet|sin (conexión|internet)|hors ligne|sans internet|sem internet|دون (اتصال|إنترنت)|ऑफ़?लाइन|इंटरनेट के बिना|オフライン|インターネットなし|오프라인|인터넷 없이|离线|无网络/i,
    );
    expect(body).toMatch(/internet|بالإنترنت|इंटरनेट|インターネット|인터넷|联网/i);
    expect(body).toContain("10");
    expect(body).toContain(expires);
    expect(body).not.toMatch(/[{}]/);
  });

  it("identifies both learner and device before requesting release", () => {
    const text = t("release.deviceBody", { learner: "Sam", device: "Tablet A" });
    expect(text).toContain("Sam");
    expect(text).toContain("Tablet A");
    expect(text).not.toMatch(/[{}]/);
    if (locale === "en") expect(text).toContain("Wait for the device to confirm");
  });
});
