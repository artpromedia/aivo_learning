import { createTranslator, type AbstractIntlMessages } from "next-intl";
import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { loadCatalog } from "@/i18n/catalog";
import { pickAuthClientMessages } from "../client-namespaces";

describe("Guardian PIN reset and invitation labels on auth-only pages", () => {
  it.each(SUPPORTED_LOCALES)("preserves translated labels in %s without sending unrelated catalogs", async (locale) => {
    const catalog = await loadCatalog(locale);
    const messages = pickAuthClientMessages(catalog) as AbstractIntlMessages;
    for (const section of ["onboarding", "parent", "caregiver"]) {
      expect(messages).not.toHaveProperty(section);
    }
    const full = createTranslator({ locale, messages: catalog });
    const access = createTranslator({ locale, messages, namespace: "auth.access" });
    expect(access("invitedBy")).toBe(full("caregiver.access.invitedBy"));
    expect(access("invitationRole")).toBe(full("parent.settings.account.profile.role"));
    const name = access("pinChild");
    expect(name).toBe(full("onboarding.yourChild"));
    expect(access("pinSet", { name })).toBe(full("auth.access.pinSet", { name }));
  });
});
