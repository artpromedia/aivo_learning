/**
 * C07 ↔ D01 §3 contract pin — the family consent surfaces render a consent
 * refusal "verbatim by catalog": the audit UI-STR-04 gate forbids rendering
 * `Result.error.message`, so `apps/web/src/lib/errors/presentation.ts` maps
 * each `CONSENT_REFUSALS` code to an `errors.*` key whose `en` value must BE
 * the service's sentence. Nothing else asserted that coupling: a reworded
 * refusal here would leave the page saying the old sentence under the new
 * code (D01-iep-verify-0 F5). This test reads both sides and fails the
 * moment they drift, naming the code and the key to update.
 *
 * Pure file/constant comparison — no database, no network.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONSENT_REFUSALS, type ConsentRefusalCode } from "./consent-binding";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..", "..", "..");
const webMessagesDir = path.join(repoRoot, "apps", "web", "messages");
const presentationPath = path.join(repoRoot, "apps", "web", "src", "lib", "errors", "presentation.ts");

/** code → `errors.*` key, exactly as `presentation.ts` CODE_TO_KEY declares it. */
const EXPECTED_KEY: Record<ConsentRefusalCode, string> = {
  CONSENT_DECISION_DENIED: "consentDecisionDenied",
  CONSENT_BINDING_STALE: "consentBindingStale",
  CONSENT_REFERENCE_INVALID: "consentReferenceInvalid",
};

const LOCALES = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;

function readCatalog(locale: string): { errors: Record<string, unknown> } {
  return JSON.parse(readFileSync(path.join(webMessagesDir, `${locale}.json`), "utf8")) as { errors: Record<string, unknown> };
}

describe("CONSENT_REFUSALS ↔ apps/web catalog parity (verbatim-by-catalog refusal copy)", () => {
  const en = readCatalog("en");
  const presentation = readFileSync(presentationPath, "utf8");

  for (const code of Object.keys(CONSENT_REFUSALS) as ConsentRefusalCode[]) {
    const key = EXPECTED_KEY[code];

    it(`${code}: presentation.ts maps the code to errors.${key}`, () => {
      expect(key, `no expected key registered for ${code} — add it to EXPECTED_KEY and presentation.ts`).toBeTruthy();
      expect(presentation).toMatch(new RegExp(`^\\s*${code}:\\s*"${key}",?\\s*$`, "m"));
    });

    it(`${code}: en.json errors.${key} equals the service sentence byte for byte`, () => {
      expect(en.errors[key]).toBe(CONSENT_REFUSALS[code].message);
    });

    it(`${code}: every other locale carries a translated errors.${key} (present, non-empty, not English)`, () => {
      for (const locale of LOCALES) {
        if (locale === "en") continue;
        const value = readCatalog(locale).errors[key];
        expect(typeof value, `${locale}.json errors.${key} missing`).toBe("string");
        expect((value as string).trim().length, `${locale}.json errors.${key} empty`).toBeGreaterThan(0);
        expect(value, `${locale}.json errors.${key} is EN-identical`).not.toBe(CONSENT_REFUSALS[code].message);
      }
    });
  }

  it("every refusal sentence is guardian-facing prose (no code, id or engineer vocabulary leaks into the page)", () => {
    for (const { message } of Object.values(CONSENT_REFUSALS)) {
      expect(message).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i); // no ids
      expect(message).not.toMatch(/\b(tenant|uuid|null|undefined|sql|row|FK|constraint)\b/i);
      expect(message.endsWith(".")).toBe(true);
    }
  });
});
