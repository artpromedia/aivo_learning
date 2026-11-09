/**
 * C03 verifier probe — every `learner.lesson.stage.*` key (the Stage / band
 * / code-grid / rhythm-pad copy, which apps/mobile reads from the same
 * catalog) must exist in all nine non-English catalogs.
 *
 * CI's `i18n:audit` release gate fails when a catalog is missing a key that
 * `en.json` has ("backlog may only shrink"). C03 added
 * `learner.lesson.stage.{checking,unverified,retrySend,editAnswer,revealedAnswer}`
 * and `learner.lesson.stage.band.{checking,unverified,unverifiedLabel,retrySend}`
 * to en.json; this pins their parity at unit-test speed so the gate cannot
 * be tripped again by a Stage copy change.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const MESSAGES = path.resolve(__dirname, "../../../../messages");
const LOCALES = ["es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;

function load(locale: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(MESSAGES, `${locale}.json`), "utf8")) as Record<string, unknown>;
}

function leafPaths(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => leafPaths(v, prefix ? `${prefix}.${k}` : k));
}

function get(obj: Record<string, unknown>, dotted: string): unknown {
  return dotted.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), obj);
}

describe("C03 probe: Stage copy keys exist in every locale catalog", () => {
  const en = load("en");
  const stage = get(en, "learner.lesson.stage") as Record<string, unknown>;
  const keys = leafPaths(stage, "learner.lesson.stage");

  it("en.json carries the C03 Stage keys", () => {
    for (const k of [
      "learner.lesson.stage.checking",
      "learner.lesson.stage.unverified",
      "learner.lesson.stage.retrySend",
      "learner.lesson.stage.editAnswer",
      "learner.lesson.stage.revealedAnswer",
      "learner.lesson.stage.band.checking",
      "learner.lesson.stage.band.unverified",
      "learner.lesson.stage.band.unverifiedLabel",
      "learner.lesson.stage.band.retrySend",
    ]) {
      expect(typeof get(en, k), k).toBe("string");
    }
  });

  for (const locale of LOCALES) {
    it(`${locale}.json has every learner.lesson.stage.* key that en.json has`, () => {
      const catalog = load(locale);
      const missing = keys.filter((k) => typeof get(catalog, k) !== "string");
      expect(missing, `${locale}: missing ${missing.length} key(s)`).toEqual([]);
    });
  }
});
