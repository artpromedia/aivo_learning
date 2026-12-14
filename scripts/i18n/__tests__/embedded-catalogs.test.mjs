// Pins the embedded-catalogue half of the i18n audit (D15, finding MT-7): the
// public site's gate3 message files are held to ten-locale parity, and their
// recorded counts equal the real ones in both directions.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  EMBEDDED_CATALOGS,
  analyzeEmbeddedCatalog,
  flatten,
  icuVars,
  judgeEmbeddedBaseline,
} from "../embedded-catalogs.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const registry = JSON.parse(fs.readFileSync(path.join(repoRoot, "packages/i18n-contract/locales.json"), "utf8"));
const SUPPORTED = registry.supportedLocales;
const options = { source: "en", supported: ["en", "es", "ar"], allowedIdentical: (v) => v === "Aivo" };

const whole = () => ({
  en: { title: "Your plan", items: ["Read with {name}", "Aivo"], count: "{n, plural, one {# goal} other {# goals}}" },
  es: { title: "Tu plan", items: ["Lee con {name}", "Aivo"], count: "{n, plural, one {# meta} other {# metas}}" },
  ar: { title: "خطتك", items: ["اقرأ مع {name}", "Aivo"], count: "{n, plural, one {# هدف} other {# أهداف}}" },
});

test("a whole catalogue has no problems, and an allowed identical value is not counted", () => {
  const result = analyzeEmbeddedCatalog(whole(), options);
  assert.deepEqual(result.problems, []);
  assert.equal(result.totalKeys, 4);
  for (const loc of ["es", "ar"]) {
    assert.deepEqual(
      { ...result.locales[loc], translatedPct: undefined, classification: undefined },
      { present: true, totalKeys: 4, missingKeys: 0, extraKeys: 0, emptyValues: 0, englishIdentical: 0, placeholderMismatch: 0, translatedPct: undefined, classification: undefined },
    );
    assert.equal(result.locales[loc].classification, "fully localized");
  }
});

test("a missing locale, a missing key, an extra key, an empty value and a changed placeholder each fail", () => {
  const noArabic = whole();
  delete noArabic.ar;
  const a = analyzeEmbeddedCatalog(noArabic, options);
  assert.ok(a.problems.some((p) => /^ar: no block/.test(p)));
  assert.equal(a.locales.ar.present, false);

  const missingKey = whole();
  delete missingKey.es.title;
  const b = analyzeEmbeddedCatalog(missingKey, options);
  assert.ok(b.problems.some((p) => /^es: 1 missing key\(s\) \(title\)/.test(p)));
  assert.equal(b.locales.es.missingKeys, 1);

  const extraKey = whole();
  extraKey.ar.retired = "قديم";
  const c = analyzeEmbeddedCatalog(extraKey, options);
  assert.ok(c.problems.some((p) => /^ar: 1 key\(s\) the en block does not have \(retired\)/.test(p)));
  assert.equal(c.locales.ar.extraKeys, 1);

  const emptyValue = whole();
  emptyValue.es.items[0] = "  ";
  const d = analyzeEmbeddedCatalog(emptyValue, options);
  assert.ok(d.problems.some((p) => /^es: 1 empty value\(s\) \(items\[0\]\)/.test(p)));

  const placeholder = whole();
  placeholder.es.items[0] = "Lee con {nombre}";
  const e = analyzeEmbeddedCatalog(placeholder, options);
  assert.ok(e.problems.some((p) => /^es: 1 message\(s\) with mismatched ICU placeholders \(items\[0\]\)/.test(p)));

  const unknownLocale = { ...whole(), it: whole().es };
  assert.ok(analyzeEmbeddedCatalog(unknownLocale, options).problems.some((p) => /^it: not a supported locale/.test(p)));

  assert.deepEqual(analyzeEmbeddedCatalog([], options).problems, ["the file is not an object keyed by locale"]);
  assert.match(analyzeEmbeddedCatalog({ es: {} }, options).problems[0], /no en block/);
});

test("a value copied from English is counted, not failed: the baseline holds it", () => {
  const copied = whole();
  copied.es.title = "Your plan";
  const result = analyzeEmbeddedCatalog(copied, options);
  assert.deepEqual(result.problems, []);
  assert.equal(result.locales.es.englishIdentical, 1);
  assert.equal(result.locales.es.classification, "partially localized");
});

test("a translated plural branch is not a placeholder mismatch; a renamed argument is", () => {
  assert.deepEqual([...icuVars("{n, plural, one {# goal} other {# goals from {name}}}")].sort(), ["n", "name"]);
  assert.deepEqual([...flatten({ a: { b: ["x", "y"] }, _meta: "note" }, "", new Map()).keys()], ["a.b[0]", "a.b[1]"]);
});

test("baseline: the record equals the count — a rise fails, a fall without lowering the record fails, no record fails", () => {
  const zero = { present: true, missing: 0, empty: 0, identical: 0, placeholder: 0, seeded: 0 };
  const one = { ...zero, identical: 1 };
  assert.deepEqual(judgeEmbeddedBaseline("f.json:es", one, one), []);
  assert.deepEqual(judgeEmbeddedBaseline("f.json:es", zero, zero), []);
  assert.match(judgeEmbeddedBaseline("f.json:es", one, zero)[0], /REGRESSION f\.json:es: identical rose 0 → 1/);
  assert.match(judgeEmbeddedBaseline("f.json:es", zero, one)[0], /identical fell 1 → 0 and the baseline still records 1\. Lower it/);
  assert.match(judgeEmbeddedBaseline("f.json:es", zero, undefined)[0], /no baseline entry/);
  assert.match(judgeEmbeddedBaseline("f.json:es", { ...zero, missing: 2 }, zero)[0], /missing rose 0 → 2/);
});

test("the repository's embedded catalogues are whole in all ten locales, and the baseline records them", () => {
  const baseline = JSON.parse(fs.readFileSync(path.join(repoRoot, "scripts/i18n-audit-baseline.json"), "utf8")).counts;
  assert.ok(EMBEDDED_CATALOGS.includes("apps/web/src/components/gate3/familyMessages.json"));
  assert.ok(EMBEDDED_CATALOGS.includes("apps/web/src/components/gate3/pilotMessages.json"));
  assert.equal(SUPPORTED.length, 10);
  for (const file of EMBEDDED_CATALOGS) {
    const catalog = JSON.parse(fs.readFileSync(path.join(repoRoot, file), "utf8"));
    // The identical count is the audit's to judge (it knows the glossary); shape parity is judged here.
    const result = analyzeEmbeddedCatalog(catalog, { source: registry.defaultLocale, supported: SUPPORTED, allowedIdentical: () => true });
    assert.deepEqual(result.problems, [], file);
    for (const loc of SUPPORTED.filter((l) => l !== registry.defaultLocale)) {
      assert.ok(baseline[`${file}:${loc}`], `${file}:${loc} has no baseline entry`);
      assert.equal(baseline[`${file}:${loc}`].missing, 0, `${file}:${loc}`);
    }
  }
});

test("the audit itself fails when a gate3 catalogue loses a key or its baseline entry", () => {
  // The real audit against a disposable copy of the files it reads.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "i18n-embedded-"));
  try {
    const copy = (rel) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.copyFileSync(path.join(repoRoot, rel), path.join(root, rel));
    };
    for (const rel of [
      "scripts/i18n-audit.mjs",
      "scripts/i18n/embedded-catalogs.mjs",
      "scripts/i18n-audit-baseline.json",
      "packages/i18n-contract/locales.json",
      ...EMBEDDED_CATALOGS,
    ]) copy(rel);
    const run = () => {
      try {
        return { status: 0, out: execFileSync("node", ["scripts/i18n-audit.mjs"], { cwd: root, encoding: "utf8", stdio: "pipe" }) };
      } catch (error) {
        return { status: error.status, out: `${error.stdout}${error.stderr}` };
      }
    };
    const clean = run();
    assert.equal(clean.status, 0, clean.out);

    const file = path.join(root, EMBEDDED_CATALOGS[0]);
    const original = fs.readFileSync(file, "utf8");
    const catalog = JSON.parse(original);
    const firstKey = Object.keys(catalog.ar)[0];
    delete catalog.ar[firstKey];
    fs.writeFileSync(file, JSON.stringify(catalog, null, 2));
    const lost = run();
    assert.equal(lost.status, 1);
    assert.match(lost.out, /familyMessages\.json: ar: \d+ missing key\(s\)/);
    fs.writeFileSync(file, original);

    const baselineFile = path.join(root, "scripts/i18n-audit-baseline.json");
    const baseline = JSON.parse(fs.readFileSync(baselineFile, "utf8"));
    delete baseline.counts[`${EMBEDDED_CATALOGS[1]}:es`];
    fs.writeFileSync(baselineFile, JSON.stringify(baseline, null, 2));
    const unrecorded = run();
    assert.equal(unrecorded.status, 1);
    assert.match(unrecorded.out, /pilotMessages\.json:es: no baseline entry/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
