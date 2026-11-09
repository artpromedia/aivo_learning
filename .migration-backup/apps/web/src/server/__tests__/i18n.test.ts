import { describe, it, expect } from "vitest";
import { negotiateLocale, deepMerge, loadMessages, localeDirection, locales, defaultLocale } from "../../i18n/request";

describe("i18n — locale negotiation", () => {
  it("accepts supported locales (base code) and rejects the rest", () => {
    expect(negotiateLocale("de")).toBe("de");
    expect(negotiateLocale("de-DE")).toBe("de");
    expect(negotiateLocale("ja-JP")).toBe("ja");
    expect(negotiateLocale("AR")).toBe("ar");
    expect(negotiateLocale("ru")).toBe(defaultLocale); // unsupported → English
    expect(negotiateLocale(undefined)).toBe(defaultLocale);
    expect(negotiateLocale("")).toBe(defaultLocale);
  });

  it("ships all 10 supported chrome locales", () => {
    expect([...locales].sort()).toEqual(["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"]);
  });

  it("reports RTL only for right-to-left scripts (Arabic today)", () => {
    expect(localeDirection("ar")).toBe("rtl");
    expect(localeDirection("ar-EG")).toBe("rtl");
    expect(localeDirection("en")).toBe("ltr");
    expect(localeDirection("ja")).toBe("ltr");
    expect(localeDirection(undefined)).toBe("ltr");
  });
});

describe("i18n — deep-merge fallback", () => {
  it("keeps the English source for untranslated keys", () => {
    const merged = deepMerge(
      { a: { x: "EN-x", y: "EN-y" }, b: "EN-b" },
      { a: { x: "DE-x" } },
    );
    expect(merged).toEqual({ a: { x: "DE-x", y: "EN-y" }, b: "EN-b" });
  });

  it("does not let empty overrides clobber the source", () => {
    expect(deepMerge({ a: "EN" }, { a: "" })).toEqual({ a: "EN" });
  });
});

describe("i18n — real German catalog", () => {
  it("translates high-traffic learner strings and falls back elsewhere", async () => {
    const de = await loadMessages("de");
    const stage = (de as any).learner.stage;
    expect(stage.takeBreak).toBe("Pause machen");           // translated
    // The legacy hardcoded demo block (learner.stage.t.*) was removed with
    // the adaptive lesson shell — lesson copy now lives in learner.lesson
    // and lesson CONTENT comes from the backend script, not the catalog.
    expect(stage.t).toBeUndefined();
    const common = (de as any).common;
    expect(common.actions.save).toBe("Speichern");
    // a namespace we did NOT translate still resolves (English fallback), not undefined
    expect(typeof (de as any).parent).toBe("object");
  });

  it("returns the English catalog unchanged for the default locale", async () => {
    const en = await loadMessages("en");
    expect((en as any).learner.stage.takeBreak).toBe("Take a break");
  });

  it("ships a real catalog for every supported language (core surfaces translated)", async () => {
    const takeBreak: Record<string, string> = {
      es: "Tomar un descanso", fr: "Faire une pause", pt: "Fazer uma pausa", zh: "休息一下",
      ja: "休憩する", ko: "쉬기", ar: "خذ استراحة", hi: "ब्रेक लें",
    };
    for (const [loc, expected] of Object.entries(takeBreak)) {
      const m = await loadMessages(loc as Parameters<typeof loadMessages>[0]);
      expect((m as any).learner.stage.takeBreak).toBe(expected);    // learner stage translated
      expect((m as any).common.actions.save).not.toBe("Save");      // common is localized
      expect((m as any).auth.signin.title).not.toBe("Welcome back"); // sign-in is localized
      expect((m as any).onboarding.steps.assessment).not.toBe("Assessment"); // onboarding is localized
      expect((m as any).parent.nav.home).not.toBe("Home");          // parent dashboard nav localized
      expect((m as any).teacher.nav.settings).not.toBe("Settings"); // teacher dashboard nav localized
      expect(typeof (m as any).parent.home).toBe("object");         // deeper body → English fallback
    }
  });
});
