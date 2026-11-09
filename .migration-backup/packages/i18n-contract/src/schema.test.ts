import { describe, it, expect } from "vitest";
import {
  supportedLocaleSchema,
  coercibleLocaleSchema,
  userLanguagePreferencesSchema,
  organizationLanguagePolicySchema,
  localizedErrorSchema,
  userLanguagePreferencesPatchSchema,
  learnerLanguageAxesPatchSchema,
  familyCascadePreviewSchema,
  familyCascadeApplySchema,
  organizationLanguagePolicyPatchSchema,
} from "./schema.js";

describe("supportedLocaleSchema", () => {
  it("accepts supported, rejects unsupported", () => {
    expect(supportedLocaleSchema.parse("ar")).toBe("ar");
    expect(supportedLocaleSchema.safeParse("zh-TW").success).toBe(false);
    expect(supportedLocaleSchema.safeParse("sw").success).toBe(false);
  });
});

describe("coercibleLocaleSchema", () => {
  it("normalizes region-qualified tags to a base code", () => {
    expect(coercibleLocaleSchema.parse("zh-TW")).toBe("zh");
    expect(coercibleLocaleSchema.parse("pt-PT")).toBe("pt");
  });
  it("fails on unmappable tags", () => {
    expect(coercibleLocaleSchema.safeParse("sw").success).toBe(false);
  });
});

describe("userLanguagePreferencesSchema", () => {
  it("requires a UI locale, allows optional notification/content locales", () => {
    expect(userLanguagePreferencesSchema.parse({ uiLocale: "es" }).uiLocale).toBe("es");
    const full = userLanguagePreferencesSchema.parse({
      uiLocale: "es",
      notificationLocale: "es",
      preferredContentLocale: "en",
    });
    expect(full.preferredContentLocale).toBe("en");
    expect(userLanguagePreferencesSchema.safeParse({}).success).toBe(false);
  });
});

describe("organizationLanguagePolicySchema", () => {
  it("enforces defaultLocale ∈ allowedLocales", () => {
    expect(
      organizationLanguagePolicySchema.safeParse({
        defaultLocale: "en",
        allowedLocales: ["en", "es"],
        fallbackLocale: "en",
      }).success,
    ).toBe(true);
    expect(
      organizationLanguagePolicySchema.safeParse({
        defaultLocale: "fr",
        allowedLocales: ["en", "es"],
        fallbackLocale: "en",
      }).success,
    ).toBe(false);
  });
});

describe("localizedErrorSchema (stable code + localized message envelope)", () => {
  it("requires a SCREAMING_SNAKE_CASE code", () => {
    expect(
      localizedErrorSchema.parse({ code: "INVITATION_EXPIRED", message: "La invitación expiró" })
        .code,
    ).toBe("INVITATION_EXPIRED");
    expect(localizedErrorSchema.safeParse({ code: "bad code", message: "x" }).success).toBe(false);
  });
});

describe("language-preference write schemas", () => {
  it("normalizes region-qualified tags to the supported base code before persistence", () => {
    const parsed = userLanguagePreferencesPatchSchema.parse({ uiLocale: "es-MX" });
    expect(parsed.uiLocale).toBe("es");
  });

  it("rejects an unsupported locale instead of coercing it to English", () => {
    // A write that silently became English would look identical to a successful save.
    expect(userLanguagePreferencesPatchSchema.safeParse({ uiLocale: "klingon" }).success).toBe(
      false,
    );
    expect(userLanguagePreferencesPatchSchema.safeParse({ uiLocale: "" }).success).toBe(false);
  });

  it("rejects an empty PATCH — a 200 on a no-op write is indistinguishable from a save", () => {
    expect(userLanguagePreferencesPatchSchema.safeParse({}).success).toBe(false);
  });

  it("distinguishes null (follow uiLocale) from absent (leave alone)", () => {
    const cleared = userLanguagePreferencesPatchSchema.parse({ notificationLocale: null });
    expect(cleared.notificationLocale).toBeNull();
    expect("preferredContentLocale" in cleared).toBe(false);
  });

  it("keeps uiLocale non-nullable — a user always has chrome to read", () => {
    expect(userLanguagePreferencesPatchSchema.safeParse({ uiLocale: null }).success).toBe(false);
  });

  it("accepts null on a learner axis, meaning inherit", () => {
    const parsed = learnerLanguageAxesPatchSchema.parse({ instructionalLocale: null });
    expect(parsed.instructionalLocale).toBeNull();
  });

  it("refuses followFamilyDefault:true alongside axis values", () => {
    // The two say opposite things about the same four columns; accepting both would make
    // the resulting stored state depend on write order.
    expect(
      learnerLanguageAxesPatchSchema.safeParse({
        followFamilyDefault: true,
        instructionalLocale: "es",
      }).success,
    ).toBe(false);
    expect(
      learnerLanguageAxesPatchSchema.safeParse({
        followFamilyDefault: false,
        instructionalLocale: "es",
      }).success,
    ).toBe(true);
  });

  it("requires an idempotency key on a cascade apply but not on a preview", () => {
    expect(
      familyCascadePreviewSchema.safeParse({ locale: "es", scopes: ["instructional"] }).success,
    ).toBe(true);
    expect(
      familyCascadeApplySchema.safeParse({ locale: "es", scopes: ["instructional"] }).success,
    ).toBe(false);
  });

  it("requires at least one scope on a cascade — an empty cascade is a mistake, not a no-op", () => {
    expect(familyCascadePreviewSchema.safeParse({ locale: "es", scopes: [] }).success).toBe(false);
  });

  it("requires the org fallback to be an allowed locale", () => {
    expect(
      organizationLanguagePolicyPatchSchema.safeParse({
        defaultLocale: "es",
        allowedLocales: ["es", "en"],
        fallbackLocale: "en",
      }).success,
    ).toBe(true);
    expect(
      organizationLanguagePolicyPatchSchema.safeParse({
        defaultLocale: "es",
        allowedLocales: ["es"],
        fallbackLocale: "fr",
      }).success,
    ).toBe(false);
  });
});
