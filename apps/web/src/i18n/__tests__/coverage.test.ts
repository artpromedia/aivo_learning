import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { locales, defaultLocale } from "../config";
import { extractIcuTokens } from "../../../scripts/i18n/icu";

/**
 * i18n quality gate (continuous-localization). Locale catalogs are intentionally PARTIAL —
 * untranslated keys fall back to English at runtime — so we do NOT require completeness.
 * We DO require: valid JSON, no orphan/typo'd keys (every key is a subset of en), and
 * placeholder parity (a translated string must keep the same {vars} as its English source).
 */
const dir = path.join(process.cwd(), "messages");
const read = (loc: string) => {
  const obj = JSON.parse(fs.readFileSync(path.join(dir, `${loc}.json`), "utf8"));
  // `_meta` is per-catalog bookkeeping (note/locale/status), not translatable UI keys.
  // Each locale declares its own `_meta`, so exclude it from the coverage/orphan gate.
  delete obj._meta;
  return obj;
};

type Json = unknown;
function flatten(obj: Json, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (typeof obj === "string") out[prefix] = obj;
  else if (Array.isArray(obj)) obj.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  else if (obj && typeof obj === "object") for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
/** ICU argument + tag tokens, parsed with the same parser next-intl uses, so plural/select
 *  option literals (e.g. `{Parent}`) and `#` are correctly ignored — only real {vars}/<tags>
 *  count toward parity. */
const tokens = (s: string) => [...extractIcuTokens(s)].sort();

const en = flatten(read(defaultLocale));
const targets = locales.filter((l) => l !== defaultLocale);

describe("i18n catalog coverage", () => {
  it("ships a catalog file for every configured locale", () => {
    for (const loc of locales) expect(fs.existsSync(path.join(dir, `${loc}.json`)), `messages/${loc}.json`).toBe(true);
  });

  for (const loc of targets) {
    const t = flatten(read(loc));

    it(`${loc}: every key exists in en (no orphan/renamed keys)`, () => {
      const orphans = Object.keys(t).filter((k) => !(k in en));
      expect(orphans, `orphan keys in ${loc}`).toEqual([]);
    });

    it(`${loc}: placeholder parity with the English source`, () => {
      const mismatches = Object.keys(t)
        .filter((k) => k in en)
        .filter((k) => JSON.stringify(tokens(t[k])) !== JSON.stringify(tokens(en[k])))
        .slice(0, 10);
      expect(mismatches, `placeholder mismatch in ${loc}`).toEqual([]);
    });
  }
});
