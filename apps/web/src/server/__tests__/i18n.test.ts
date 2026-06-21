import { describe, it, expect } from "vitest";
import { negotiateLocale, deepMerge, loadMessages, locales, defaultLocale } from "../../i18n/request";

describe("i18n — locale negotiation", () => {
  it("accepts supported locales (base code) and rejects the rest", () => {
    expect(negotiateLocale("de")).toBe("de");
    expect(negotiateLocale("de-DE")).toBe("de");
    expect(negotiateLocale("DE")).toBe("de");
    expect(negotiateLocale("fr")).toBe(defaultLocale); // no fr chrome yet → English
    expect(negotiateLocale(undefined)).toBe(defaultLocale);
    expect(negotiateLocale("")).toBe(defaultLocale);
  });

  it("ships en + de as the supported chrome locales", () => {
    expect([...locales]).toEqual(["en", "de"]);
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
    expect(stage.t.nova.prompt).toBe("Lösen wir das zusammen!");
    const common = (de as any).common;
    expect(common.actions.save).toBe("Speichern");
    // a namespace we did NOT translate still resolves (English fallback), not undefined
    expect(typeof (de as any).parent).toBe("object");
  });

  it("returns the English catalog unchanged for the default locale", async () => {
    const en = await loadMessages("en");
    expect((en as any).learner.stage.takeBreak).toBe("Take a break");
  });
});
