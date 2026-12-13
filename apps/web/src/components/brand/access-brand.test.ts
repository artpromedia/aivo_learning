import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { describe, expect, it } from "vitest";

const readCatalog = (file: string) =>
  JSON.parse(readFileSync(resolve(__dirname, "../../../../", file), "utf8"));

const nativeAccess = readCatalog("mobile/src/messages/account-entry/catalog.json");

describe("Aivo spelling in account entry and consent", () => {
  it.each(SUPPORTED_LOCALES)("uses the brand consistently in %s", (locale) => {
    const web = readCatalog(`web/messages/access/${locale}.json`);
    const mobile = readCatalog(`mobile/src/messages/${locale}.json`);
    const native = nativeAccess[locale];
    const messages = [
      web.signIn, web.privacy, native.signIn, native.privacy, native.mfaHelpBody,
      native.inviter, native.phoneDescription, mobile.mobilePreparation.respondent.consentBody,
    ];
    for (const message of messages) {
      expect(message).toContain("Aivo");
      expect(message).not.toContain("AIVO");
    }
  });
});
