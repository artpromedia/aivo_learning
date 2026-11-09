import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  LOCALES,
  LOCALE_LIST,
  LOCALE_NATIVE_NAMES,
  LOCALE_ENGLISH_NAMES,
  isSupportedLocale,
  getLocaleDefinition,
  isRTL,
  dirForLocale,
  fallbackChain,
  normalizeToSupported,
  coerceToSupported,
  negotiateAcceptLanguage,
  resolveLocale,
  glossaryViolations,
  DO_NOT_TRANSLATE,
  IDENTICAL_ALLOWED,
  notificationLocaleFor,
  OG_LOCALE,
  HREFLANG,
  TTS_BCP47,
  locales,
  defaultLocale,
  localeNames,
  isLocalePublished,
  publishedLocales,
  publicLocaleOptions,
  NO_LANGUAGE_PREFERENCE_CAPABILITIES,
  LOCALE_DISABLED_REASONS,
  isLocaleDisabledReason,
} from "./index.js";

describe("registry shape", () => {
  it("ships exactly the ten brief locales in display order", () => {
    expect([...SUPPORTED_LOCALES]).toEqual([
      "en",
      "es",
      "fr",
      "de",
      "pt",
      "zh",
      "ja",
      "ko",
      "ar",
      "hi",
    ]);
  });

  it("every locale has a complete, self-consistent definition", () => {
    for (const id of SUPPORTED_LOCALES) {
      const d = LOCALES[id];
      expect(d.id).toBe(id);
      expect(d.nativeName.length).toBeGreaterThan(0);
      expect(d.englishName.length).toBeGreaterThan(0);
      expect(["ltr", "rtl"]).toContain(d.direction);
      expect(SUPPORTED_LOCALES).toContain(d.fallbackLocale);
      expect(d.dateLocale).toMatch(/^[a-z]{2}(-[A-Za-z]+)*$/);
      expect(d.numberLocale).toMatch(/^[a-z]{2}(-[A-Za-z]+)*$/);
      expect(d.translationStatus).toBe("active");
    }
  });

  it("English is the default and every locale falls back to it", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    for (const id of SUPPORTED_LOCALES) {
      if (id !== "en") expect(LOCALES[id].fallbackLocale).toBe("en");
    }
  });

  it("resolves zh explicitly as Simplified Chinese", () => {
    expect(LOCALES.zh.englishName).toBe("Chinese (Simplified)");
    expect(LOCALES.zh.dateLocale).toBe("zh-CN");
    expect(HREFLANG.zh).toBe("zh-Hans");
  });

  it("derived name maps stay in sync with the registry", () => {
    expect(LOCALE_LIST).toHaveLength(10);
    expect(LOCALE_NATIVE_NAMES.ar).toBe("العربية");
    expect(LOCALE_ENGLISH_NAMES.de).toBe("German");
    for (const id of SUPPORTED_LOCALES) {
      expect(LOCALE_NATIVE_NAMES[id]).toBe(LOCALES[id].nativeName);
      expect(LOCALE_ENGLISH_NAMES[id]).toBe(LOCALES[id].englishName);
    }
  });

  it("registry is frozen (shared truth is immutable)", () => {
    expect(Object.isFrozen(LOCALES)).toBe(true);
  });
});

describe("validation + direction", () => {
  it("isSupportedLocale guards correctly", () => {
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("zh")).toBe(true);
    expect(isSupportedLocale("zz")).toBe(false);
    expect(isSupportedLocale("EN")).toBe(false); // base codes are lowercase
    expect(isSupportedLocale(null)).toBe(false);
    expect(isSupportedLocale(123)).toBe(false);
  });

  it("getLocaleDefinition returns the def or undefined", () => {
    expect(getLocaleDefinition("fr")?.englishName).toBe("French");
    expect(getLocaleDefinition("xx")).toBeUndefined();
  });

  it("only Arabic is RTL among shipped locales", () => {
    for (const id of SUPPORTED_LOCALES) {
      expect(dirForLocale(id)).toBe(id === "ar" ? "rtl" : "ltr");
    }
  });

  it("isRTL tolerates region suffixes and recognizes future RTL scripts", () => {
    expect(isRTL("ar-SA")).toBe(true);
    expect(isRTL("AR_eg")).toBe(true);
    expect(isRTL("he")).toBe(true); // recognized, not shipped
    expect(isRTL("ur-PK")).toBe(true);
    expect(isRTL("en-GB")).toBe(false);
    expect(isRTL(null)).toBe(false);
  });
});

describe("fallback chain", () => {
  it("ends in the default and never loops", () => {
    expect(fallbackChain("fr")).toEqual(["fr", "en"]);
    expect(fallbackChain("en")).toEqual(["en"]);
    expect(fallbackChain("ar")).toEqual(["ar", "en"]);
  });
});

describe("BCP-47 normalization (regional variants resolved, not collapsed silently)", () => {
  it.each([
    ["zh-CN", "zh"],
    ["zh-Hans", "zh"],
    ["zh-TW", "zh"],
    ["zh-Hant", "zh"],
    ["pt-BR", "pt"],
    ["pt-PT", "pt"],
    ["es-MX", "es"],
    ["es-ES", "es"],
    ["es-419", "es"],
    ["EN_us", "en"],
    ["fr-CA", "fr"],
  ])("normalizes %s → %s", (raw, want) => {
    expect(normalizeToSupported(raw)).toBe(want);
  });

  it("returns null for unsupported and empty input", () => {
    expect(normalizeToSupported("sw")).toBeNull();
    expect(normalizeToSupported("")).toBeNull();
    expect(normalizeToSupported(null)).toBeNull();
  });

  it("coerceToSupported falls back to English", () => {
    expect(coerceToSupported("sw")).toBe("en");
    expect(coerceToSupported("ja-JP")).toBe("ja");
  });
});

describe("Accept-Language negotiation", () => {
  it("honors quality weights and picks the first supported", () => {
    expect(negotiateAcceptLanguage("sw, ar;q=0.9, en;q=0.8")).toBe("ar");
    expect(negotiateAcceptLanguage("fr-CA,fr;q=0.9,en;q=0.5")).toBe("fr");
    expect(negotiateAcceptLanguage("zh-TW;q=1.0")).toBe("zh");
  });

  it("returns null when nothing matches", () => {
    expect(negotiateAcceptLanguage("sw,sv,no")).toBeNull();
    expect(negotiateAcceptLanguage("")).toBeNull();
    expect(negotiateAcceptLanguage(null)).toBeNull();
  });
});

describe("locale resolution precedence", () => {
  it("explicit beats everything", () => {
    expect(
      resolveLocale({ explicit: "ja", userPreference: "fr", orgDefault: "de", cookie: "es" }),
    ).toEqual({ locale: "ja", source: "explicit" });
  });

  it("org default fills the gap but never overrides an explicit user preference", () => {
    expect(resolveLocale({ userPreference: "fr", orgDefault: "de" })).toEqual({
      locale: "fr",
      source: "userPreference",
    });
    expect(resolveLocale({ orgDefault: "de" })).toEqual({ locale: "de", source: "orgDefault" });
  });

  it("falls through cookie → Accept-Language → English", () => {
    expect(resolveLocale({ cookie: "ko" }).source).toBe("cookie");
    expect(resolveLocale({ acceptLanguage: "hi-IN,en;q=0.5" })).toEqual({
      locale: "hi",
      source: "acceptLanguage",
    });
    expect(resolveLocale({})).toEqual({ locale: "en", source: "default" });
  });

  it("ignores unsupported values at higher tiers and keeps resolving", () => {
    expect(resolveLocale({ explicit: "sw", userPreference: "es" })).toEqual({
      locale: "es",
      source: "userPreference",
    });
  });
});

describe("glossary / do-not-translate", () => {
  it("flags a dropped DNT term", () => {
    expect(glossaryViolations("Welcome to AIVO", "Bienvenido a Aivo")).toContain("AIVO");
    expect(glossaryViolations("Your IEP is ready", "Votre IEP est prêt")).toEqual([]);
  });

  it("is word-boundary aware (PIN ≠ shipping)", () => {
    expect(glossaryViolations("shipping", "envío")).toEqual([]);
    expect(glossaryViolations("Enter your PIN", "Entrez votre code")).toContain("PIN");
  });

  it("covers enterprise acronyms", () => {
    expect(DO_NOT_TRANSLATE).toEqual(expect.arrayContaining(["SCIM", "FERPA", "COPPA", "AAC"]));
  });
});

describe("language contexts", () => {
  it("notification locale defaults to UI locale", () => {
    expect(notificationLocaleFor({ uiLocale: "es" })).toBe("es");
    expect(notificationLocaleFor({ uiLocale: "es", notificationLocale: "en" })).toBe("en");
  });
});

describe("SEO + TTS maps cover every locale", () => {
  it("og:locale, hreflang, and TTS tags are total", () => {
    for (const id of SUPPORTED_LOCALES) {
      expect(OG_LOCALE[id]).toBeTruthy();
      expect(HREFLANG[id]).toBeTruthy();
      expect(TTS_BCP47[id]).toBeTruthy();
    }
  });
});

describe("legacy aliases preserve the pre-contract export shape", () => {
  it("locales / defaultLocale / localeNames map to the registry", () => {
    expect(locales).toBe(SUPPORTED_LOCALES);
    expect(defaultLocale).toBe("en");
    expect(localeNames.zh).toBe("中文");
  });
});

describe("locales.json cross-language mirror stays in sync (Python ai-svc consumes it)", () => {
  it("matches the TypeScript registry exactly — regenerate with `pnpm gen:json` if this fails", () => {
    const json = JSON.parse(
      readFileSync(fileURLToPath(new URL("../locales.json", import.meta.url)), "utf8"),
    );
    expect(json.defaultLocale).toBe(DEFAULT_LOCALE);
    expect(json.supportedLocales).toEqual([...SUPPORTED_LOCALES]);
    for (const id of SUPPORTED_LOCALES) {
      expect(json.locales[id]).toEqual(LOCALES[id]);
    }
    // DNT terms a Python prompt builder must respect verbatim.
    expect(json.doNotTranslate).toEqual(expect.arrayContaining([...DO_NOT_TRANSLATE]));
    // FULL equality, not a superset check: hand-editing the generated mirror used to leave
    // entries a `gen:json` run silently dropped. The source is the only place to add one.
    expect(json.identicalAllowed).toEqual([...IDENTICAL_ALLOWED]);
  });
});

describe("public option source (the anonymous switcher contract)", () => {
  it("publication truth derives from the registry's translationStatus — no second flag", () => {
    for (const id of SUPPORTED_LOCALES) {
      expect(isLocalePublished(id)).toBe(LOCALES[id].translationStatus === "active");
    }
    expect(publishedLocales()).toEqual(
      SUPPORTED_LOCALES.filter((id) => LOCALES[id].translationStatus === "active"),
    );
  });

  it("publicLocaleOptions is total, registry-ordered, and carries no org/account claims", () => {
    const rows = publicLocaleOptions("es");
    expect(rows.map((r) => r.tag)).toEqual([...SUPPORTED_LOCALES]);
    for (const row of rows) {
      expect(row.nativeName).toBe(LOCALES[row.tag].nativeName);
      expect(row.direction).toBe(LOCALES[row.tag].direction);
      // Anonymous rows may not assert an organization approved anything…
      expect(row.enabledForOrg).toBe(true);
      // …and the only disabled reason a public row can carry is "not published yet".
      expect([null, "released"]).toContain(row.disabledReason);
      expect(row.disabledReason).toBe(isLocalePublished(row.tag) ? null : "released");
    }
  });

  it("localizes the display (exonym) label to the reader's locale, never the native name", () => {
    const es = publicLocaleOptions("es").find((r) => r.tag === "de")!;
    expect(es.nativeName).toBe("Deutsch");
    expect(es.displayName.toLowerCase()).toContain("alem");
  });

  it("the deny-all capability default denies family management", () => {
    expect(NO_LANGUAGE_PREFERENCE_CAPABILITIES.canManageFamilyLanguage).toBe(false);
  });

  it("disabled reasons are a closed vocabulary", () => {
    expect(LOCALE_DISABLED_REASONS).toEqual(["released", "org", "account", "temp"]);
    expect(isLocaleDisabledReason("org")).toBe(true);
    expect(isLocaleDisabledReason("because")).toBe(false);
  });
});
