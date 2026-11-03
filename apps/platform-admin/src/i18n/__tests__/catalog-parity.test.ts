import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "@aivo/i18n-contract";

/**
 * Catalog integrity gate for apps/platform-admin/messages:
 *   · every key in en.json exists in ALL ten catalogs (no partial locales);
 *   · no locale ships a key English lacks (no orphans);
 *   · non-English values are NOT English-identical, except a justified
 *     allowlist (proper nouns / orthographically identical homographs);
 *   · ICU placeholder sets match the English source per key (a mismatched
 *     {var} breaks formatting at runtime).
 */

const MESSAGES_DIR = path.resolve(__dirname, "../../../messages");

type Flat = Map<string, string>;
function flatten(node: unknown, prefix: string, out: Flat): Flat {
  if (typeof node === "string") out.set(prefix, node);
  else if (Array.isArray(node)) node.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      flatten(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

function load(locale: string): Flat {
  const raw = readFileSync(path.join(MESSAGES_DIR, `${locale}.json`), "utf8");
  return flatten(JSON.parse(raw), "", new Map());
}

/** Whole values that may legitimately equal English in SOME locale. */
const IDENTICAL_ALLOWED = new Set<string>([
  // Logo alt text — the product's registered name, identical in every locale.
  "Aivo Learning",
  // Example address in the email field placeholder — machine-shaped, locale-invariant.
  "you@aivolearning.com",
  // "Webhooks": the industry term. German capitalizes nouns, so de's correct
  // form is orthographically identical to English (es/fr/pt use the lowercase
  // loanword, zh/ja the singular, ko/ar/hi transliterations).
  "Webhooks",
  // French/German homographs — spelled identically to English by orthography,
  // and already sanctioned as whole-value identicals by the contract registry's
  // identicalAllowed list (packages/i18n-contract/locales.json): fr Menu /
  // Action / Notifications / OK; de Name (the German word) and Compliance
  // (the established German loanword).
  "Menu",
  "Action",
  "Notifications",
  "OK",
  "Name",
  "Compliance",
  // Intel-console ops loanwords (UI-string remediation round): es/fr/de/pt
  // genuinely use the English words for a model-serving worker process and an
  // operations runbook, so their correct forms are identical to English.
  // zh/ja/ko/ar/hi carry their own terms in the catalogs and do not rely on
  // this entry. Sanctioned in the contract registry's identicalAllowed list
  // (packages/i18n-contract/locales.json) with the same rationale.
  "Worker",
  "Runbook",
  // French homographs of the English word (intel-console filter/column labels)
  // — same footing as fr Menu/Action/Notifications above, and sanctioned in
  // the contract registry's identicalAllowed list.
  "Surface",
  "Locale",
  "Source",
  // Spanish “No” is the standard negative label and is orthographically
  // identical to English in the shared availability and tutor-evidence keys.
  "No",
  // Compliance framework and statute names are identifiers, not translatable copy.
  "SOC 2 · FERPA · COPPA",
]);

/** ICU argument names, brace-depth aware (plural/select branch text is literal). */
function icuVars(message: string): Set<string> {
  const vars = new Set<string>();
  collect(message, vars);
  return vars;
}
function matchBrace(str: string, open: number): number {
  let depth = 0;
  for (let k = open; k < str.length; k++) {
    if (str[k] === "{") depth++;
    else if (str[k] === "}" && --depth === 0) return k;
  }
  return -1;
}
function collect(str: string, vars: Set<string>) {
  let i = 0;
  while (i < str.length) {
    if (str[i] !== "{") { i++; continue; }
    const close = matchBrace(str, i);
    if (close === -1) break;
    const inner = str.slice(i + 1, close);
    const m = /^\s*([a-zA-Z0-9_]+)\s*(,?)([\s\S]*)$/.exec(inner);
    if (m) {
      vars.add(m[1]);
      if (m[2] === ",") {
        const tm = /^\s*([a-zA-Z]+)\s*,?([\s\S]*)$/.exec(m[3]);
        if (tm && ["plural", "select", "selectordinal"].includes(tm[1])) {
          const body = tm[2];
          let j = 0;
          while (j < body.length) {
            if (body[j] === "{") {
              const c2 = matchBrace(body, j);
              if (c2 === -1) break;
              collect(body.slice(j + 1, c2), vars);
              j = c2 + 1;
            } else j++;
          }
        }
      }
    }
    i = close + 1;
  }
}

const en = load(DEFAULT_LOCALE);
const targets = SUPPORTED_LOCALES.filter((l) => l !== DEFAULT_LOCALE);

describe("platform-admin catalog parity", () => {
  it("every English key exists in all ten locales, and no locale carries orphans", () => {
    for (const locale of targets) {
      const t = load(locale);
      const missing = [...en.keys()].filter((k) => !t.has(k));
      const orphans = [...t.keys()].filter((k) => !en.has(k));
      expect(missing, `${locale} missing`).toEqual([]);
      expect(orphans, `${locale} orphans`).toEqual([]);
    }
  });

  it("no empty values anywhere", () => {
    for (const locale of SUPPORTED_LOCALES) {
      const t = load(locale);
      const empty = [...t.entries()].filter(([, v]) => v.trim() === "").map(([k]) => k);
      expect(empty, locale).toEqual([]);
    }
  });

  it("non-English values are translated (EN-identical only on the justified allowlist)", () => {
    for (const locale of targets) {
      const t = load(locale);
      const identical = [...en.entries()]
        .filter(([k, v]) => t.get(k) === v)
        .filter(([, v]) => /\p{L}/u.test(v)) // values with no letters are locale-invariant
        .filter(([, v]) => !IDENTICAL_ALLOWED.has(v))
        .map(([k]) => k);
      expect(identical, `${locale} EN-identical`).toEqual([]);
    }
  });

  it("ICU placeholder sets match the English source in every locale", () => {
    for (const locale of targets) {
      const t = load(locale);
      const mismatched: string[] = [];
      for (const [k, v] of en) {
        const tv = t.get(k);
        if (tv === undefined) continue; // covered by the parity assertion
        const a = icuVars(v);
        const b = icuVars(tv);
        // Every English arg must appear in the translation; plural categories
        // may differ (ar adds zero/two/few/many), args may not.
        const missingArgs = [...a].filter((x) => !b.has(x));
        const extraArgs = [...b].filter((x) => !a.has(x));
        if (missingArgs.length > 0 || extraArgs.length > 0) mismatched.push(`${k} (${locale})`);
      }
      expect(mismatched).toEqual([]);
    }
  });
});
