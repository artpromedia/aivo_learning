/**
 * The assessment-bank import guard: until migration 0297 adds the columns,
 * a bank carrying Speech / non-academic fields (which validate-bank accepts)
 * is refused by BOTH importers before any database access, so a Speech task
 * can never be imported as — and served as — a scored academic item.
 *
 * Run: node --test packages/db/scripts/__tests__/*.test.mjs
 * (Not picked up by vitest: packages/db/vitest.config.ts includes src/__tests__ only.
 * The importer runs need packages/db/node_modules/.bin/tsx and a built packages/db/dist.)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertImportableBank, unimportableItemProblems } from "../lib/assessment-bank-import-guard.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbRoot = path.resolve(here, "../..");
const repoRoot = path.resolve(dbRoot, "../..");
const readBank = (name) => JSON.parse(fs.readFileSync(path.join(repoRoot, "packages/item-bank/data", name), "utf8"));

/** The reviewed Speech task shape validate-bank accepts (packages/item-bank validate-bank.test.ts). */
const speechTask = () => ({
  itemKey: "speech-3-describe-01",
  subject: "speech",
  skillId: "speech.expressive.3",
  gradeBand: "3",
  measure: "communication_measure",
  surface: "voice_response",
  response_modes: ["voice", "aac", "touch"],
  content_language: "en",
  prompt: "Tell me about the picture: what is happening?",
  rubric: { criteria: [{ id: "expressive_content", description: "Describes the main event", weight: 1 }] },
  review: { status: "approved", reviewedBy: "Test Reviewer" },
});

test("the shipped v1 and v2 banks import unchanged", () => {
  for (const name of ["assessment-bank-v1.json", "assessment-bank-v2.json"]) {
    assert.deepEqual(unimportableItemProblems(readBank(name)), [], name);
    assert.doesNotThrow(() => assertImportableBank(readBank(name)), name);
  }
});

test("every field the tables cannot store yet is named, per item", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const reading = v2.items.find((i) => i.subject === "reading");
  const cases = [
    [speechTask(), [/subject "speech"/, /measure "communication_measure" has no column/, /response_modes has no column/, /rubric has no column/, /no IRT parameters/]],
    // A reading MCQ relabelled as speech is refused on the subject alone.
    [{ ...reading, itemKey: "speech-relabelled-01", subject: "speech" }, [/speech-relabelled-01: subject "speech"/]],
    // An SEL task declaring its measure would lose it (and be scored) — refused.
    [{ ...v2.items.find((i) => i.subject === "sel"), itemKey: "sel-x", measure: "sel_task" }, [/sel-x: measure "sel_task" has no column/]],
    [{ ...reading, itemKey: "reading-es", content_language: "es-MX" }, [/reading-es: content_language "es-MX" has no column/]],
    [{ ...reading, itemKey: "reading-modes", response_modes: ["voice"] }, [/reading-modes: response_modes has no column/]],
    [{ ...reading, itemKey: "reading-noirt", irt: undefined }, [/reading-noirt: no IRT parameters/]],
  ];
  for (const [item, expected] of cases) {
    const problems = unimportableItemProblems({ items: [item] });
    assert.equal(problems.length, expected.length, `${item.itemKey}: ${problems.join(" | ")}`);
    for (const re of expected) assert.ok(problems.some((p) => re.test(p)), `${item.itemKey}: ${re}`);
  }
  // What is stored or served today anyway is accepted as-is.
  assert.deepEqual(
    unimportableItemProblems({ items: [{ ...reading, measure: "academic_irt", content_language: "en" }] }),
    [],
  );
});

test("assertImportableBank refuses the whole bank, naming the items", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const bank = { ...v2, items: [...v2.items, speechTask()] };
  assert.throws(
    () => assertImportableBank(bank),
    /refusing to import baseline-core@v2\.0\.0: 5 problem\(s\)[\s\S]*nothing was written[\s\S]*speech-3-describe-01: subject "speech"/,
  );
});

test("both importers refuse such a bank BEFORE connecting to the database", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bank-import-guard-"));
  const file = path.join(dir, "speech-bank.json");
  fs.writeFileSync(file, JSON.stringify({ ...v2, version: "v2.0.1-guard", items: [...v2.items, speechTask()] }));
  // Nothing listens on port 1: an importer that reached the database would fail with a connection error instead.
  const env = { ...process.env, DATABASE_URL: "postgres://import-guard@127.0.0.1:1/none" };
  const runs = [
    { name: "packages/db importer (tsx)", cmd: path.join(dbRoot, "node_modules/.bin/tsx"), args: ["scripts/import-assessment-bank.ts", file], cwd: dbRoot },
    { name: "root importer (node)", cmd: process.execPath, args: ["scripts/import-assessment-bank.mjs", file], cwd: repoRoot },
  ];
  for (const run of runs) {
    const res = spawnSync(run.cmd, run.args, { cwd: run.cwd, env, encoding: "utf8", timeout: 60_000 });
    assert.notEqual(res.status, 0, `${run.name} must fail`);
    assert.match(res.stderr, /refusing to import baseline-core@v2\.0\.1-guard: 5 problem\(s\)/, `${run.name}: ${res.stderr}`);
    assert.doesNotMatch(res.stderr, /ECONNREFUSED|connect/i, `${run.name} never reached the database`);
  }
});
