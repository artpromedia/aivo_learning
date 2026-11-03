import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import { ROLES, type PlatformRole } from "../roles";
import { roleLabel, roleLabelKey } from "../role-labels";
import en from "../../../../messages/en.json";
import de from "../../../../messages/de.json";

const LOCALES = ["ar", "de", "en", "es", "fr", "hi", "ja", "ko", "pt", "zh"] as const;
const WIRE: Record<string, PlatformRole> = {
  PLATFORM_ADMIN: "super", DEVOPS: "devops", FINANCE: "finance", SALES: "sales", MARKETING: "marketing",
  SUPPORT: "support", ENGINEERING: "engineering", CUSTOMER_CARE: "care", SECURITY: "security",
};

describe("role labels", () => {
  it("maps every wire role to its PlatformRole label key", () => {
    for (const [wire, role] of Object.entries(WIRE)) expect(roleLabelKey(wire)).toBe(`profile.roles.${role}`);
    expect(new Set(Object.values(WIRE))).toEqual(new Set(Object.keys(ROLES)));
  });

  it("fails closed for unknown or missing wire roles", () => {
    expect(roleLabelKey("ROOT")).toBe("profile.roles.unknown");
    expect(roleLabelKey("")).toBe("profile.roles.unknown");
    expect(roleLabelKey(null)).toBe("profile.roles.unknown");
  });

  it("every locale has a humanised label for every role and the unknown fallback", async () => {
    for (const locale of LOCALES) {
      const messages = (await import(`../../../../messages/${locale}.json`)).default;
      const roles = messages.settings.profile.roles as Record<string, string>;
      for (const role of [...Object.keys(ROLES), "unknown"]) {
        expect(roles[role], `${locale}.${role}`).toBeTruthy();
        expect(roles[role]).not.toMatch(/^[A-Z_]+$/);
      }
      expect(roles.unknown).toContain("{code}");
    }
  });

  it("renders localized labels, never the raw wire code for a known role", () => {
    const tEn = createTranslator({ locale: "en", messages: en, namespace: "settings" });
    const tDe = createTranslator({ locale: "de", messages: de, namespace: "settings" });
    expect(roleLabel(tEn as never, "PLATFORM_ADMIN")).toBe("Platform Super Admin");
    expect(roleLabel(tDe as never, "PLATFORM_ADMIN")).toBe("Plattform-Superadministrator");
    expect(roleLabel(tEn as never, "customer_care")).toBe("Customer Care");
    expect(roleLabel(tEn as never, "ROOT")).toBe("Unrecognised role (ROOT)");
  });
});
