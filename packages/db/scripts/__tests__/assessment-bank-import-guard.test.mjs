/**
 * The assessment-bank import guard (implementation contract §9 P01a-6).
 * Since migration 0297 the bank tables store `measure`, `response_modes`,
 * `content_language` and `rubric`, so reviewed Speech / SEL content imports
 * with them. What the tables still cannot hold faithfully — or an academic
 * item relabelled as Speech — is refused by BOTH importers before any
 * database access; v1 / v2 import, and re-import as a no-op, exactly as
 * before (their content hashes are pinned below).
 *
 * Run: node --test "packages/db/scripts/__tests__/*.test.mjs"
 * CI runs exactly that in the migration-cycle job (.github/workflows/migrations.yml,
 * "Cycle machinery unit tests"), which ci.yml triggers on packages/db/** changes.
 * (Not picked up by vitest: packages/db/vitest.config.ts includes src/__tests__ only.
 * The importer runs need packages/db/node_modules/.bin/tsx and a built packages/db/dist;
 * that job's full `pnpm install` builds dist through @aivo/db's `prepare`.)
 * The persisted columns themselves are proven against real Postgres by
 * packages/db/src/__tests__/assessment-bank-import.db.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  HASH_NEUTRAL_VALUES,
  IMPORTABLE_SUBJECTS,
  MEASURES,
  RESPONSE_MODES,
  assertImportableBank,
  canonicalJson,
  discoveryColumns,
  discoveryHashMaterial,
  unimportableItemProblems,
} from "../lib/assessment-bank-import-guard.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbRoot = path.resolve(here, "../..");
const repoRoot = path.resolve(dbRoot, "../..");
const readBank = (name) => JSON.parse(fs.readFileSync(path.join(repoRoot, "packages/item-bank/data", name), "utf8"));

/**
 * The content hashes the pre-0297 importers stored for the shipped banks
 * (contentHashOf at 9a4ea163e). A frozen version re-imports as a no-op only
 * while the importers still compute exactly these.
 */
const SHIPPED_CONTENT_HASHES = {
  "assessment-bank-v1.json": "sha256:1af80d398bd5c141d974abd5161c1ef09f30df407f98eb2e42bb677c7ef1e52c",
  "assessment-bank-v2.json": "sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa",
};

/** Both importers' `contentHashOf`, transcribed (base fields, then the 0297 fields the item carries). */
function importerContentHash(bank) {
  const items = [...bank.items]
    .sort((a, b) => a.itemKey.localeCompare(b.itemKey))
    .map((i) => ({
      itemKey: i.itemKey,
      subject: i.subject,
      skillId: i.skillId,
      prompt: i.prompt,
      choices: i.choices,
      answerKey: i.answerKey,
      irt: i.irt,
      ...discoveryHashMaterial(i),
    }));
  return `sha256:${createHash("sha256").update(JSON.stringify({ bankId: bank.bankId, version: bank.version, items })).digest("hex")}`;
}

/** The reviewed voice-response Speech task shape validate-bank accepts (packages/item-bank validate-bank.test.ts). */
const speechVoiceTask = () => ({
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

/** A reviewed multiple-choice Speech task the tables CAN hold: communication measure, speech skill, choices, key and IRT. */
const speechChoiceTask = () => ({
  itemKey: "speech-3-listen-01",
  subject: "speech",
  skillId: "speech.receptive.3",
  gradeBand: "3",
  measure: "communication_measure",
  response_modes: ["touch", "aac"],
  content_language: "es-MX",
  prompt: "Escucha y elige el dibujo que muestra la palabra.",
  choices: [
    { id: "a", label: "perro" },
    { id: "b", label: "gato" },
    { id: "c", label: "pez" },
    { id: "d", label: "pájaro" },
  ],
  answerKey: "b",
  rubric: { criteria: [{ id: "receptive_match", description: "Selects the named picture", weight: 1 }] },
  irt: { a: 1, b: 0, c: 0.25 },
  review: { status: "approved", reviewedBy: "Test Reviewer" },
});

test("the shipped v1 and v2 banks import unchanged and still hash to their frozen content hashes", () => {
  for (const [name, frozenHash] of Object.entries(SHIPPED_CONTENT_HASHES)) {
    const bank = readBank(name);
    assert.deepEqual(unimportableItemProblems(bank), [], name);
    assert.doesNotThrow(() => assertImportableBank(bank), name);
    for (const item of bank.items) {
      assert.deepEqual(discoveryHashMaterial(item), {}, `${name} ${item.itemKey}`);
      assert.deepEqual(
        discoveryColumns(item),
        { measure: null, responseModes: null, contentLanguage: null, rubric: null },
        `${name} ${item.itemKey}: not recorded is NULL, never a claimed default`,
      );
    }
    assert.equal(importerContentHash(bank), frozenHash, `${name}: re-import must stay a no-op`);
  }
});

test("a bank frozen before 0297 that states the academic measure / served language (or measure null) still re-imports as a no-op", () => {
  // The pre-0297 guard accepted `measure: "academic_irt"` and `content_language: "en"` as-is and
  // left them out of the hash; an explicit `measure: null` is read as academic_irt. None of the
  // three may move a frozen version's hash.
  for (const [name, frozenHash] of Object.entries(SHIPPED_CONTENT_HASHES)) {
    const bank = readBank(name);
    for (const stated of [{ measure: "academic_irt", content_language: "en" }, { measure: null }, { content_language: "en" }]) {
      const restated = { ...bank, items: bank.items.map((i) => ({ ...i, ...stated })) };
      assert.deepEqual(unimportableItemProblems(restated), [], `${name} ${JSON.stringify(stated)}`);
      for (const item of restated.items) assert.deepEqual(discoveryHashMaterial(item), {}, JSON.stringify(stated));
      assert.equal(importerContentHash(restated), frozenHash, `${name} ${JSON.stringify(stated)}: re-import must stay a no-op`);
    }
  }
  assert.deepEqual(HASH_NEUTRAL_VALUES, { measure: "academic_irt", content_language: "en" });
  // A stated value is still stored as stated (only the hash treats it as the NULL it means); null stays NULL.
  assert.deepEqual(discoveryColumns({ measure: "academic_irt", content_language: "en" }), {
    measure: "academic_irt",
    responseModes: null,
    contentLanguage: "en",
    rubric: null,
  });
  assert.equal(discoveryColumns({ measure: null }).measure, null);
});

test("reviewed Speech / SEL content the tables can hold imports with its measure, modes, language and rubric", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const sel = v2.items.find((i) => i.subject === "sel");
  const selTask = { ...sel, itemKey: "sel-task-01", measure: "sel_task", response_modes: ["touch"] };
  const speech = speechChoiceTask();
  assert.deepEqual(unimportableItemProblems({ items: [speech, selTask] }), []);
  assert.deepEqual(discoveryColumns(speech), {
    measure: "communication_measure",
    responseModes: ["touch", "aac"],
    contentLanguage: "es-MX",
    rubric: speech.rubric,
  });
  assert.deepEqual(Object.keys(discoveryHashMaterial(speech)), ["measure", "response_modes", "content_language", "rubric"]);
  // Any change to those fields is a content change: a frozen version refuses it (different hash).
  const bank = { bankId: "b", version: "v1.0.0", items: [speech] };
  for (const edit of [
    { measure: undefined },
    { response_modes: ["touch"] },
    { content_language: "en" },
    { rubric: { criteria: [{ id: "other", description: "d", weight: 1 }] } },
  ]) {
    assert.notEqual(importerContentHash({ ...bank, items: [{ ...speech, ...edit }] }), importerContentHash(bank), JSON.stringify(edit));
  }
});

test("a rubric is hashed by its content, never its key order (the column is jsonb, which keeps none)", () => {
  const speech = speechChoiceTask();
  // The stored order jsonb hands back (shorter keys first), not the file's.
  const rekeyed = { ...speech, rubric: { criteria: speech.rubric.criteria.map(({ id, weight, description }) => ({ id, weight, description })) } };
  assert.notEqual(JSON.stringify(rekeyed.rubric), JSON.stringify(speech.rubric));
  const bank = (item) => ({ bankId: "b", version: "v1.0.0", items: [item] });
  assert.equal(importerContentHash(bank(rekeyed)), importerContentHash(bank(speech)));
  // Canonical JSON text: keys sorted at every depth; the other fields as recorded.
  assert.equal(
    discoveryHashMaterial(speech).rubric,
    '{"criteria":[{"description":"Selects the named picture","id":"receptive_match","weight":1}]}',
  );
  assert.equal(canonicalJson(rekeyed.rubric), discoveryHashMaterial(speech).rubric);
  assert.deepEqual(discoveryHashMaterial(speech).response_modes, ["touch", "aac"]);
  assert.equal(discoveryHashMaterial(speech).content_language, "es-MX");
});

test("academic items are never relabelled as Speech", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const reading = v2.items.find((i) => i.subject === "reading");
  const cases = [
    // A reading MCQ relabelled as speech: no measure, then the academic measure, then a reading skill.
    [{ ...reading, itemKey: "relabelled-1", subject: "speech" }, [/relabelled-1: subject "speech" requires measure "communication_measure" \(got null\)/, /requires a "speech\." skillId/]],
    [{ ...reading, itemKey: "relabelled-2", subject: "speech", measure: "academic_irt" }, [/relabelled-2: subject "speech" requires measure "communication_measure" \(got "academic_irt"\)/, /requires a "speech\." skillId/]],
    [{ ...reading, itemKey: "relabelled-3", subject: "speech", measure: "communication_measure" }, [/relabelled-3: subject "speech" requires a "speech\." skillId \(got "reading\./]],
    // ...or the communication measure put on the reading subject.
    [{ ...reading, itemKey: "relabelled-4", measure: "communication_measure" }, [/relabelled-4: measure "communication_measure" is only for subject "speech" \(got "reading"\)/]],
  ];
  for (const [item, expected] of cases) {
    const problems = unimportableItemProblems({ items: [item] });
    assert.equal(problems.length, expected.length, `${item.itemKey}: ${problems.join(" | ")}`);
    for (const re of expected) assert.ok(problems.some((p) => re.test(p)), `${item.itemKey}: ${re} in ${problems.join(" | ")}`);
  }
});

test("every field the tables cannot hold is named, per item", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const reading = v2.items.find((i) => i.subject === "reading");
  const sel = v2.items.find((i) => i.subject === "sel");
  const cases = [
    // The voice-response Speech task: no choices / key / IRT until a later migration.
    [speechVoiceTask(), [/speech-3-describe-01: no IRT parameters/, /speech-3-describe-01: no answer choices \/ answer key/]],
    [{ ...sel, itemKey: "sel-x", measure: "sel_observation" }, [/sel-x: measure "sel_observation" is not one of academic_irt, sel_task, communication_measure/]],
    [{ ...v2.items.find((i) => i.subject === "math"), itemKey: "math-x", measure: "sel_task" }, [/math-x: measure "sel_task" is only for subject "sel" \(got "math"\)/]],
    [{ ...reading, itemKey: "reading-modes-empty", response_modes: [] }, [/reading-modes-empty: response_modes must be a non-empty array/]],
    [{ ...reading, itemKey: "reading-modes-bad", response_modes: ["voice", "telepathy", "voice"] }, [/unknown response mode\(s\) "telepathy"/, /duplicate response modes/]],
    [{ ...reading, itemKey: "reading-lang", content_language: "English" }, [/reading-lang: content_language must be a language tag/]],
    [{ ...reading, itemKey: "reading-lang-long", content_language: `en-${"abcdefgh-".repeat(4)}x1` }, [/reading-lang-long: content_language must be a language tag .*at most 35/]],
    [{ ...reading, itemKey: "reading-rubric", rubric: ["criteria"] }, [/reading-rubric: rubric must be an object/]],
    [{ ...reading, itemKey: "reading-noirt", irt: undefined }, [/reading-noirt: no IRT parameters/]],
    [{ ...reading, itemKey: "reading-nokey", answerKey: undefined }, [/reading-nokey: no answer choices \/ answer key/]],
  ];
  for (const [item, expected] of cases) {
    const problems = unimportableItemProblems({ items: [item] });
    assert.equal(problems.length, expected.length, `${item.itemKey}: ${problems.join(" | ")}`);
    for (const re of expected) assert.ok(problems.some((p) => re.test(p)), `${item.itemKey}: ${re} in ${problems.join(" | ")}`);
  }
  // What serving reads as today's item anyway is accepted as-is.
  assert.deepEqual(unimportableItemProblems({ items: [{ ...reading, measure: "academic_irt", content_language: "en" }] }), []);
});

test("every other Speech spelling, and any other non-exact subject, is refused (legacy selection buckets by the raw string)", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const speech = speechChoiceTask();
  // assessment-svc sectionForBankSubject (contracts resolveDiscoverySubject) maps each of these to "speech".
  for (const subject of ["Speech", "SPEECH", " speech ", "speech_language", "speech-language", "Speech & Language", "Speech & Language Therapy", "speech and language therapy"]) {
    const problems = unimportableItemProblems({ items: [{ ...speech, itemKey: "respelled", subject }] });
    assert.ok(problems.length >= 1, `${JSON.stringify(subject)}: ${problems.join(" | ")}`);
    assert.match(problems[0], /^respelled: subject .* is not one of .* \(spelled exactly; .*, and Speech content is subject "speech"\)$/);
  }
  const reading = v2.items.find((i) => i.subject === "reading");
  for (const subject of ["ela", "Math", "Reading", "social studies", "Social Emotional Learning", "", null, undefined, 7]) {
    const problems = unimportableItemProblems({ items: [{ ...reading, itemKey: "aliased", subject }] });
    assert.equal(problems.length, 1, `${JSON.stringify(subject)}: ${problems.join(" | ")}`);
    // BX02 item 2: the importable set grew to every academic placement subject
    // (the nine formerly empty ones included) — the refusal names them all.
    assert.match(problems[0], /^aliased: subject .* is not one of math, reading, writing, science, social_studies, sel, speech, geography, coding, world_languages, stem_engineering, executive_function, life_skills, creative_arts, music, physical_education \(spelled exactly;/);
  }
  for (const subject of IMPORTABLE_SUBJECTS.filter((s) => s !== "speech")) {
    assert.deepEqual(unimportableItemProblems({ items: [{ ...reading, subject }] }), [], subject);
  }
});

test("the subjects, measures and response modes are validate-bank's (twins)", async () => {
  const lib = await import(pathToFileURL(path.join(repoRoot, "packages/item-bank/scripts/validate-bank-lib.mjs")).href);
  assert.deepEqual([...IMPORTABLE_SUBJECTS].sort(), [...lib.SUBJECTS].sort());
  assert.deepEqual([...MEASURES], [...lib.MEASURES]);
  assert.deepEqual([...RESPONSE_MODES], [...lib.RESPONSE_MODES]);
});

test("assertImportableBank refuses the whole bank, naming the items", () => {
  const v2 = readBank("assessment-bank-v2.json");
  const bank = { ...v2, items: [...v2.items, speechVoiceTask()] };
  assert.throws(
    () => assertImportableBank(bank),
    /refusing to import baseline-core@v2\.0\.0: 2 problem\(s\)[\s\S]*nothing was written[\s\S]*speech-3-describe-01: no IRT parameters/,
  );
});

test("both importers refuse such a bank BEFORE connecting to the database", () => {
  // Preconditions, stated rather than discovered through a confusing mismatch:
  // the root importer exits 2 before parsing when @aivo/db is not built.
  const tsxBin = path.join(dbRoot, "node_modules/.bin/tsx");
  const dbDist = path.join(dbRoot, "dist/index.js");
  assert.ok(fs.existsSync(tsxBin), `${tsxBin} is missing: run \`pnpm install\` (tsx is a @aivo/db devDependency)`);
  assert.ok(fs.existsSync(dbDist), `${dbDist} is missing: build @aivo/db first (\`pnpm --filter @aivo/db build\`)`);
  const v2 = readBank("assessment-bank-v2.json");
  const reading = v2.items.find((i) => i.subject === "reading");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bank-import-guard-"));
  const file = path.join(dir, "speech-bank.json");
  const relabelled = { ...reading, itemKey: "speech-relabelled-01", subject: "speech" };
  fs.writeFileSync(file, JSON.stringify({ ...v2, version: "v2.0.1-guard", items: [...v2.items, speechVoiceTask(), relabelled] }));
  // Nothing listens on port 1: an importer that reached the database would fail with a connection error instead.
  const env = { ...process.env, DATABASE_URL: "postgres://import-guard@127.0.0.1:1/none" };
  const runs = [
    { name: "packages/db importer (tsx)", cmd: tsxBin, args: ["scripts/import-assessment-bank.ts", file], cwd: dbRoot },
    { name: "root importer (node)", cmd: process.execPath, args: ["scripts/import-assessment-bank.mjs", file], cwd: repoRoot },
  ];
  for (const run of runs) {
    const res = spawnSync(run.cmd, run.args, { cwd: run.cwd, env, encoding: "utf8", timeout: 60_000 });
    assert.notEqual(res.status, 0, `${run.name} must fail`);
    assert.match(res.stderr, /refusing to import baseline-core@v2\.0\.1-guard: 4 problem\(s\)/, `${run.name}: ${res.stderr}`);
    assert.match(res.stderr, /speech-relabelled-01: subject "speech" requires measure "communication_measure"/, `${run.name}: ${res.stderr}`);
    assert.doesNotMatch(res.stderr, /ECONNREFUSED|connect/i, `${run.name} never reached the database`);
  }
});
