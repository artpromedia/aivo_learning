// Pins the hard-coded copy ratchet for the adult and public folders of D15
// (scripts/check-language-surface-copy.mjs, scripts/i18n/adult-copy-ratchet.mjs,
// scripts/adult-surface-copy-ratchet.json): a count per folder that may only
// fall, a record that is lowered with it, and strict folders at zero.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  ADULT_COPY_FOLDERS,
  isRatchetSource,
  judgeRatchet,
  lowerRatchet,
  scanCopy,
} from "../adult-copy-ratchet.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FOLDERS = ["a", "b"];
const record = (a, b, strictB = false) => ({ folders: { a: { count: a, strict: false }, b: { count: b, strict: strictB } } });

test("detector: literal props and JSX sentences are found, translated and single-word text is not", () => {
  const source = [
    'export function Card() {',
    '  // <p>Old copy in a comment</p>',
    '  return (',
    '    <section aria-label="Plan summary" title={t("title")}>',
    '      <h2>AIVO Learning</h2>',
    '      <p>Add learners to begin</p>',
    '      <p>{t("body")}</p>',
    '      <span>Save</span>',
    '      <img alt="Aivo Learning" src="/logo.png" />',
    '      <input placeholder="Search learners" />',
    '    </section>',
    '  );',
    '}',
  ].join("\n");
  assert.deepEqual(scanCopy(source), [
    { line: 4, message: 'hard-coded aria-label="Plan summary" on a language surface — use a catalog key' },
    { line: 10, message: 'hard-coded placeholder="Search learners" on a language surface — use a catalog key' },
    { line: 5, message: 'hard-coded JSX copy "AIVO Learning" on a language surface — use a catalog key' },
    { line: 6, message: 'hard-coded JSX copy "Add learners to begin" on a language surface — use a catalog key' },
  ]);
  assert.match(scanCopy(source, "an adult or public surface")[0].message, /on an adult or public surface/);
  assert.deepEqual(scanCopy('<p>{t("a")}</p>\n<Trans i18nKey="x" />'), []);
});

test("files: TypeScript sources are read; tests, specs and stories are not", () => {
  assert.equal(isRatchetSource("apps/web/src/components/iep/LivingIEP.tsx"), true);
  assert.equal(isRatchetSource("apps/web/src/components/gate3/pilotData.ts"), true);
  assert.equal(isRatchetSource("apps/web/src/components/gate3/Pilot.test.tsx"), false);
  assert.equal(isRatchetSource("apps/web/src/components/shell/__tests__/nav.tsx"), false);
  assert.equal(isRatchetSource("apps/web/src/components/iep/Goal.stories.tsx"), false);
  assert.equal(isRatchetSource("apps/web/src/components/gate3/Pilot.module.css"), false);
  assert.equal(isRatchetSource("apps/web/src/components/gate3/familyMessages.json"), false);
});

test("ratchet: counts equal to the record pass", () => {
  const judged = judgeRatchet({ a: 3, b: 0 }, record(3, 0), FOLDERS);
  assert.deepEqual(judged.failures, []);
  assert.deepEqual(judged.rows, [
    { folder: "a", count: 3, recorded: 3, strict: false },
    { folder: "b", count: 0, recorded: 0, strict: false },
  ]);
});

test("ratchet: a rise fails", () => {
  const judged = judgeRatchet({ a: 4, b: 0 }, record(3, 0), FOLDERS);
  assert.equal(judged.failures.length, 1);
  assert.match(judged.failures[0], /^a: hard-coded strings rose 3 → 4\. The count may only fall/);
});

test("ratchet: a fall without lowering the record fails", () => {
  const judged = judgeRatchet({ a: 1, b: 0 }, record(3, 0), FOLDERS);
  assert.equal(judged.failures.length, 1);
  assert.match(judged.failures[0], /^a: hard-coded strings fell 3 → 1 and the record still says 3\. Lower it in the same commit/);
});

test("ratchet: a strict folder with one literal fails, and a strict folder records 0", () => {
  const one = judgeRatchet({ a: 3, b: 1 }, record(3, 0, true), FOLDERS);
  assert.equal(one.failures.length, 1);
  assert.match(one.failures[0], /^b: strict, and it holds 1 hard-coded string\(s\)/);
  // Raising the record does not make room in a strict folder.
  const raised = judgeRatchet({ a: 3, b: 1 }, record(3, 1, true), FOLDERS);
  assert.ok(raised.failures.some((f) => /^b: marked strict and records 1; a strict folder records 0/.test(f)));
  assert.ok(raised.failures.some((f) => /^b: strict, and it holds 1/.test(f)));
  assert.deepEqual(judgeRatchet({ a: 3, b: 0 }, record(3, 0, true), FOLDERS).failures, []);
});

test("ratchet: a held folder with no record, a record for an unheld folder and a malformed count fail", () => {
  assert.match(judgeRatchet({ a: 0, b: 0 }, { folders: { a: { count: 0 } } }, FOLDERS).failures[0], /^b: no recorded count/);
  assert.match(judgeRatchet({ a: 0, b: 0 }, {}, FOLDERS).failures[0], /^a: no recorded count/);
  const stale = judgeRatchet({ a: 0, b: 0 }, { folders: { ...record(0, 0).folders, c: { count: 9 } } }, FOLDERS);
  assert.match(stale.failures[0], /^c: recorded in the ratchet file and not a held folder/);
  for (const bad of [-1, 1.5, "3", null]) {
    const judged = judgeRatchet({ a: 0, b: 0 }, { folders: { a: { count: bad }, b: { count: 0 } } }, FOLDERS);
    assert.match(judged.failures[0], /^a: the recorded count is /, String(bad));
  }
});

test("update: records are lowered, never raised, and strict is never cleared", () => {
  const lowered = lowerRatchet({ a: 1, b: 0 }, record(3, 0, true), FOLDERS);
  assert.deepEqual(lowered.refused, []);
  assert.deepEqual(lowered.ratchet.folders, { a: { count: 1, strict: false }, b: { count: 0, strict: true } });

  const rose = lowerRatchet({ a: 5, b: 2 }, record(3, 0, true), FOLDERS);
  assert.deepEqual(rose.refused, ["a: 3 → 5", "b: 0 → 2"]);
  assert.deepEqual(rose.ratchet.folders, { a: { count: 3, strict: false }, b: { count: 0, strict: true } });

  // A folder held for the first time is recorded at today's count.
  assert.deepEqual(lowerRatchet({ a: 2, b: 7 }, { folders: { a: { count: 2, strict: false } } }, FOLDERS).ratchet.folders.b, {
    count: 7,
    strict: false,
  });
});

test("the committed ratchet records every held folder, and every held folder exists", () => {
  const ratchet = JSON.parse(fs.readFileSync(path.join(repoRoot, "scripts/adult-surface-copy-ratchet.json"), "utf8"));
  assert.deepEqual(Object.keys(ratchet.folders).sort(), [...ADULT_COPY_FOLDERS].sort());
  assert.equal(new Set(ADULT_COPY_FOLDERS).size, ADULT_COPY_FOLDERS.length);
  for (const folder of ADULT_COPY_FOLDERS) {
    assert.ok(fs.existsSync(path.join(repoRoot, folder)), folder);
    const entry = ratchet.folders[folder];
    assert.ok(Number.isInteger(entry.count) && entry.count >= 0, folder);
    if (entry.strict) assert.equal(entry.count, 0, folder);
  }
});

test("the gate itself: a rise fails, a fall fails until the record is lowered, a strict folder holds zero", () => {
  // The real script against a disposable tree with two held folders.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "adult-copy-"));
  try {
    const copy = (rel) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.copyFileSync(path.join(repoRoot, rel), path.join(root, rel));
    };
    copy("scripts/check-language-surface-copy.mjs");
    copy("scripts/i18n/adult-copy-ratchet.mjs");
    copy("scripts/ci/listed-files.mjs");
    const auth = "apps/web/src/components/auth";
    const iep = "apps/web/src/components/iep";
    const write = (rel, text) => {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text);
    };
    write(`${auth}/Form.tsx`, 'export const F = () => <label>{t("email")}</label>;\n');
    write(`${iep}/Plan.tsx`, "export const P = () => <p>Updates in real time</p>;\n");
    write(`${iep}/Plan.test.tsx`, "export const T = () => <p>Only a test fixture</p>;\n");
    const ratchetFile = path.join(root, "scripts/adult-surface-copy-ratchet.json");
    const folders = Object.fromEntries(ADULT_COPY_FOLDERS.map((folder) => [folder, { count: 0, strict: false }]));
    const setRatchet = (over) => fs.writeFileSync(ratchetFile, JSON.stringify({ folders: { ...folders, ...over } }, null, 2));
    const run = (...args) => {
      try {
        return { status: 0, out: execFileSync("node", ["scripts/check-language-surface-copy.mjs", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" }) };
      } catch (error) {
        return { status: error.status, out: `${error.stdout}${error.stderr}` };
      }
    };

    setRatchet({ [iep]: { count: 1, strict: false } });
    const clean = run();
    assert.equal(clean.status, 0, clean.out);
    assert.match(clean.out, /adult and public copy ratchet: 1 hard-coded string\(s\) in \d+ folder\(s\), 0 strict, 0 failure\(s\)/);

    // A rise: one more literal in a held folder.
    write(`${iep}/Consent.tsx`, 'export const C = () => <button aria-label="Approve the plan">{t("approve")}</button>;\n');
    const rose = run();
    assert.equal(rose.status, 1);
    assert.match(rose.out, /components\/iep: hard-coded strings rose 1 → 2/);
    assert.match(rose.out, /components\/iep\/Consent\.tsx/);
    // --update-ratchet does not raise the record.
    const refused = run("--update-ratchet");
    assert.equal(refused.status, 1);
    assert.match(refused.out, /not raised: apps\/web\/src\/components\/iep: 1 → 2/);
    assert.equal(JSON.parse(fs.readFileSync(ratchetFile, "utf8")).folders[iep].count, 1);

    // A fall: both strings move to the catalogue and the record is left behind.
    write(`${iep}/Consent.tsx`, 'export const C = () => <button aria-label={t("approveLabel")}>{t("approve")}</button>;\n');
    write(`${iep}/Plan.tsx`, 'export const P = () => <p>{t("updated")}</p>;\n');
    const fell = run();
    assert.equal(fell.status, 1);
    assert.match(fell.out, /components\/iep: hard-coded strings fell 1 → 0 and the record still says 1/);
    const lowered = run("--update-ratchet");
    assert.equal(lowered.status, 0, lowered.out);
    assert.equal(JSON.parse(fs.readFileSync(ratchetFile, "utf8")).folders[iep].count, 0);

    // Strict: one literal in a converted folder fails, whatever the record says.
    setRatchet({ [auth]: { count: 0, strict: true } });
    assert.equal(run().status, 0);
    write(`${auth}/Form.tsx`, "export const F = () => <label>Email address</label>;\n");
    const strict = run();
    assert.equal(strict.status, 1);
    assert.match(strict.out, /components\/auth: strict, and it holds 1 hard-coded string\(s\)/);
    const stillStrict = run("--update-ratchet");
    assert.equal(stillStrict.status, 1);
    assert.deepEqual(JSON.parse(fs.readFileSync(ratchetFile, "utf8")).folders[auth], { count: 0, strict: true });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the repository passes, and the language-surface scope still holds zero", () => {
  const out = execFileSync("node", ["scripts/check-language-surface-copy.mjs", "--quiet"], { cwd: repoRoot, encoding: "utf8" });
  assert.match(out, /^language-surface copy: 0 finding\(s\), 0 blocking, 0 baselined\./);
  assert.match(out, /adult and public copy ratchet: \d+ hard-coded string\(s\) in 33 folder\(s\), \d+ strict, 0 failure\(s\)\./);
  const baseline = JSON.parse(fs.readFileSync(path.join(repoRoot, "scripts/language-surface-copy-baseline.json"), "utf8"));
  assert.deepEqual(baseline, { known: [] });
});
