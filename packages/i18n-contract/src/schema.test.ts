import { describe, it, expect } from "vitest";
import {
  supportedLocaleSchema,
  coercibleLocaleSchema,
  userLanguagePreferencesSchema,
  organizationLanguagePolicySchema,
  localizedErrorSchema,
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
