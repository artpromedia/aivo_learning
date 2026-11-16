/**
 * Operational bank inventory (contract §6; review P01 "inventory the winning
 * approved deployed bank … without learner records").
 *
 *   - File mode over the checked-in v2 JSON pins the recorded content facts:
 *     321 items, speech 0, SEL K-6 only, 74 items outside the |b| ≤ 3
 *     serving clamp, science / social studies out of blueprint, the
 *     importer's content hash reproduced exactly.
 *   - The importer's hash rule is the import guard's own
 *     (packages/db/scripts/lib/assessment-bank-import-guard.mjs, imported
 *     here, never transcribed): hash-neutral values, served language, and a
 *     rubric hashed by content whatever its key order.
 *   - DB mode runs on a real database (unique bank id, cleaned up) and proves
 *     the report reads ONLY assessment_bank_versions / assessment_bank_items
 *     — every statement it issues is captured and its tables checked — that
 *     the winner is the loader's semver rule, that the DB-imported rows
 *     digest identically to the file, and that a bank the REAL importer
 *     froze verifies after its rubric went through jsonb.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { stableStringify } from "@aivo/aivo-intelligence-contracts";
import {
  DIFFICULTY_BANDS,
  HASH_NEUTRAL_VALUES,
  NO_DIFFICULTY_BAND,
  bankInventoryFromFile,
  bankInventoryReport,
  compressGrades,
  difficultyBandOf,
  inventoryItemsFromBankJson,
  preSemverServingVersion,
  recomputeImportContentHash,
  renderBankInventory,
  tabulateInventory,
  type InventoryItem,
} from "../src/services/bank-inventory.js";
import { SERVED_CONTENT_LANGUAGE, selectServingBankVersion } from "../src/services/assessment-bank-db.js";
import { readBankJson } from "./helpers/bank-json-db.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const DB_ROOT = path.resolve(here, "../../../packages/db");
/** The import guard both bank importers hash with (plain node, no build). */
const guard: any = await import(pathToFileURL(path.join(DB_ROOT, "scripts/lib/assessment-bank-import-guard.mjs")).href);

const V2 = readBankJson();
/** The content hash `pnpm assessment:bank:import:v2` stores for the v2 JSON. */
const V2_IMPORTED_CONTENT_HASH = "sha256:3e29d98d49f1f03414f16fdaac48ee54c3e510c64b787052c167b6b2b23d94aa";

test("file mode: the v2 bank's recorded content facts", () => {
  const r = bankInventoryFromFile(V2 as any, "packages/item-bank/data/assessment-bank-v2.json");
  assert.equal(r.inventoryVersion, "bank-inventory/1");
  assert.equal(r.items.total, 321);
  assert.deepEqual(r.items.bySubject, { math: 82, reading: 81, writing: 45, science: 50, social_studies: 41, sel: 22 });
  const total = (cells: Record<string, number>) => Object.values(cells).reduce((a, b) => a + b, 0);
  assert.equal(total(r.items.bySectionGrade.speech), 0, "no speech task exists");
  assert.deepEqual(Object.keys(r.items.bySectionGrade.sel).sort(), ["1", "2", "3", "4", "5", "6", "K"], "SEL is authored K-6 only");
  assert.equal(total(r.items.bySectionGrade.sel), 22);
  assert.equal(r.items.bySectionGrade["ela.writing"].K, undefined, "writing starts at Grade 2");
  assert.deepEqual(
    Object.fromEntries(Object.entries(r.items.excludedBySubjectGrade).map(([s, cells]) => [s, total(cells)])),
    { science: 50, social_studies: 41 },
  );
  assert.equal(r.servingClamp.maxAbsDifficulty, 3);
  assert.equal(r.servingClamp.outside, 74);
  assert.deepEqual(r.surfaces, { multiple_choice: 321 });
  // No v2 item records a migration-0297 content column: every one is served as today's item.
  assert.deepEqual(r.contentColumns, {
    measure: { unrecorded: 321 },
    contentLanguage: { unrecorded: 321 },
    responseModes: { unrecorded: 321 },
    withRubric: 0,
    notServedAsScoredAcademic: 0,
  });
  assert.equal(r.calibration.byMethod.authored_provisional.items, 309);
  assert.equal(r.calibration.byMethod.authored_provisional.sampleSizeMax, 0);
  assert.equal(r.calibration.byMethod.field_calibrated_2pl.items, 12);
  assert.equal(r.accessPaths.modalities.auditory, 50);
  // The importer's hash is reproduced from the file.
  assert.equal(r.integrity?.recomputedContentHash, V2_IMPORTED_CONTENT_HASH);
  assert.equal(r.integrity?.contentHashMatches, null, "a file has no stored hash to compare");
  assert.match(r.integrity!.servingDigest, /^sha256:[0-9a-f]{64}$/);
  // Per-grade blueprint coverage + the gap list.
  assert.equal(r.gradeCoverage.length, 13);
  assert.ok(r.gradeCoverage.every((g) => g.adequate), "math + reading floors hold K-12");
  assert.ok(r.gradeCoverage.every((g) => g.sections.speech.availability === "unsupported"));
  assert.deepEqual(
    r.gradeCoverage.filter((g) => g.sections.sel.availability === "unsupported").map((g) => g.grade),
    ["10", "11", "12"],
  );
  const gaps = r.gaps.join("\n");
  assert.match(gaps, /speech: unsupported at grade\(s\) K-12 \(no_reviewed_speech_tasks/);
  assert.match(gaps, /sel: unsupported at grade\(s\) 10-12 \(no_age_appropriate_sel_tasks/);
  assert.match(gaps, /ela\.writing: thin at grade\(s\) 1-5/);
  assert.match(gaps, /serving clamp: 74 item\(s\)/);
  assert.match(gaps, /309 of 321 item\(s\) are authored_provisional with sample size 0/);
  // The text rendering carries the key numbers.
  const text = renderBankInventory(r);
  assert.match(text, /items: 321 /);
  assert.match(text, /serving clamp \|b\| <= 3: 74 item\(s\) outside/);
});

/**
 * packages/db/scripts/import-assessment-bank.ts `contentHashOf` over the raw
 * bank JSON: the base fields (transcribed), then the migration-0297 fields
 * exactly as the guard's own `discoveryHashMaterial` hashes them.
 */
function importerContentHash(bank: typeof V2): string {
  const items = [...bank.items]
    .sort((l, r) => l.itemKey.localeCompare(r.itemKey))
    .map((i) => ({
      itemKey: i.itemKey,
      subject: i.subject,
      skillId: i.skillId,
      prompt: i.prompt,
      choices: i.choices,
      answerKey: i.answerKey,
      irt: i.irt,
      ...guard.discoveryHashMaterial(i),
    }));
  return `sha256:${createHash("sha256").update(JSON.stringify({ bankId: bank.bankId, version: bank.version, items })).digest("hex")}`;
}

/**
 * A reviewed multiple-choice Speech task the tables can hold. Its rubric is
 * validate-bank's `{criteria: [{id, description, weight}]}`, keys in authored
 * order — which jsonb does not keep (it stores shorter keys first:
 * `{id, weight, description}`).
 */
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
  ],
  answerKey: "b",
  rubric: {
    criteria: [
      { id: "receptive_match", description: "Selects the named picture", weight: 1 },
      { id: "response_latency", description: "Responds without a repeated prompt", weight: 0.5 },
    ],
  },
  irt: { a: 1, b: 0, c: 0.25 },
  review: { status: "approved", reviewedBy: "Test Reviewer" },
});

/** `value` with every object's keys reversed, at every depth: the same JSON content in another key order. */
function reversedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(reversedKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .reverse()
      .map((k) => [k, reversedKeys((value as Record<string, unknown>)[k])]),
  );
}

test("the inventory's hash rule is the import guard's: neutral values, served language, a rubric hashed by content", () => {
  // Twins: the values the importer never hashes, and the language serving reads NULL as.
  assert.deepEqual({ ...HASH_NEUTRAL_VALUES }, { ...guard.HASH_NEUTRAL_VALUES });
  assert.equal(SERVED_CONTENT_LANGUAGE, guard.SERVED_CONTENT_LANGUAGE);
  // The guard's canonical text is the contracts' stableStringify.
  for (const value of [
    speechChoiceTask().rubric,
    reversedKeys(speechChoiceTask().rubric),
    { b: [3, { z: null, a: "x" }], a: { "10": 1, "2": 2 }, skipped: undefined },
    ["a", 1, true, null],
  ]) {
    assert.equal(guard.canonicalJson(value), stableStringify(value), JSON.stringify(value));
  }
  // The importer hashes the file; the inventory recomputes from the stored
  // columns, whose rubric can come back in another key order (jsonb keeps none).
  const bank = { ...V2, items: [...V2.items.slice(0, 5), speechChoiceTask()] };
  const stored = inventoryItemsFromBankJson(bank as any).map((it) =>
    it.rubric ? { ...it, rubric: reversedKeys(it.rubric) as Record<string, unknown> } : it,
  );
  assert.notEqual(JSON.stringify(stored[5].rubric), JSON.stringify(speechChoiceTask().rubric), "the stored key order differs");
  assert.equal(recomputeImportContentHash(bank.bankId, bank.version, stored), importerContentHash(bank as typeof V2));
  // Reordering never changes the importer's hash either; changing the content does.
  const reordered = { ...bank, items: bank.items.map((i) => (i.rubric ? { ...i, rubric: reversedKeys(i.rubric) } : i)) };
  assert.equal(importerContentHash(reordered as typeof V2), importerContentHash(bank as typeof V2));
  const edited = { ...bank, items: bank.items.map((i) => (i.rubric ? { ...i, rubric: { criteria: i.rubric.criteria.slice(0, 1) } } : i)) };
  assert.notEqual(importerContentHash(edited as typeof V2), importerContentHash(bank as typeof V2));
});

test("file mode survives a non-academic task with no IRT (which validate-bank accepts): reported, never crashed on", () => {
  assert.equal(importerContentHash(V2), V2_IMPORTED_CONTENT_HASH, "the transcription is the importer's rule");
  // The reviewed Speech task shape validate-bank accepts (packages/item-bank validate-bank.test.ts): no irt.
  const speechTask = {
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
  };
  const bank = { ...V2, items: [...V2.items, speechTask] };
  const r = bankInventoryFromFile(bank as any, "speech-bank.json");
  assert.equal(r.items.total, 322);
  assert.equal(r.items.withoutIrt, 1);
  assert.equal(r.items.bySectionGrade.speech["3"], 1);
  assert.equal(r.surfaces.voice_response, 1);
  assert.deepEqual(r.contentColumns, {
    measure: { unrecorded: 321, communication_measure: 1 },
    contentLanguage: { unrecorded: 321, en: 1 },
    responseModes: { unrecorded: 321, voice: 1, aac: 1, touch: 1 },
    withRubric: 1,
    notServedAsScoredAcademic: 1,
  });
  assert.match(r.gaps.join("\n"), /not served as scored academic items: 1 item\(s\) record a non-academic measure/);
  // Never scored on the academic scale, so never counted against the serving clamp.
  assert.equal(r.servingClamp.outside, 74);
  assert.match(r.gaps.join("\n"), /no IRT: 1 item\(s\) carry no IRT parameters/);
  // The importer's hash drops an undefined irt; the recomputation does the same.
  assert.equal(r.integrity?.recomputedContentHash, importerContentHash(bank as typeof V2));
  assert.match(renderBankInventory(r), /items: 322 .*; 1 without IRT parameters \(non-academic\)/);
  // The v2 report is unchanged by the new field.
  assert.equal(bankInventoryFromFile(V2 as any, "v2.json").items.withoutIrt, 0);
});

test("grade coverage counts only what discovery-v1 may serve: items in another language never make a section look covered", () => {
  const writing = V2.items.find((i) => i.subject === "writing")!;
  const added = (extra: Record<string, unknown>) =>
    Array.from({ length: 8 }, (_, n) =>
      ["1", "2", "3", "4", "5"].map((gradeBand) => ({
        ...writing,
        itemKey: `writing-${gradeBand}-extra-${n}`,
        skillId: `writing.extra-${n}`,
        gradeBand,
        ...extra,
      })),
    ).flat();
  const baseline = bankInventoryFromFile(V2 as any, "v2.json").gradeCoverage;
  // Control: the same items in the served language DO change writing's coverage at grades 1-5.
  const english = bankInventoryFromFile({ ...V2, items: [...V2.items, ...added({ content_language: "en" })] } as any, "en.json");
  assert.notDeepEqual(english.gradeCoverage, baseline, "the added items are enough to move writing coverage");
  // Recorded in es-MX: stored and counted per subject, never counted as coverage.
  const spanish = bankInventoryFromFile({ ...V2, items: [...V2.items, ...added({ content_language: "es-MX" })] } as any, "es.json");
  assert.equal(spanish.items.bySectionGrade["ela.writing"]["3"], english.items.bySectionGrade["ela.writing"]["3"]);
  assert.equal(spanish.contentColumns.notServedAsScoredAcademic, 40);
  assert.deepEqual(spanish.gradeCoverage, baseline);
  assert.match(spanish.gaps.join("\n"), /ela\.writing: thin at grade\(s\) 1-5/);
});

test("the academic measure / served language (and measure null) are hash-neutral, as in the importer: a restated bank still matches", () => {
  for (const stated of [{ measure: "academic_irt", content_language: "en" }, { measure: null }]) {
    const restated = { ...V2, items: V2.items.map((i) => ({ ...i, ...stated })) };
    assert.equal(importerContentHash(restated as typeof V2), V2_IMPORTED_CONTENT_HASH, JSON.stringify(stated));
    // File mode, and the columns a fresh import stores ('academic_irt' / 'en' as stated; null as NULL).
    const r = bankInventoryFromFile(restated as any, "restated.json");
    assert.equal(r.integrity?.recomputedContentHash, V2_IMPORTED_CONTENT_HASH, JSON.stringify(stated));
    const stored = inventoryItemsFromBankJson(restated as any);
    assert.equal(recomputeImportContentHash(V2.bankId, V2.version, stored), V2_IMPORTED_CONTENT_HASH, JSON.stringify(stated));
  }
  // Any other recorded value is content: it moves the hash.
  const spanish = inventoryItemsFromBankJson(V2 as any).map((it, i) => (i === 0 ? { ...it, contentLanguage: "es-MX" } : it));
  assert.notEqual(recomputeImportContentHash(V2.bankId, V2.version, spanish), V2_IMPORTED_CONTENT_HASH);
});

test("the recomputed content hash is the importer's and moves with any hashed content change", () => {
  const items = inventoryItemsFromBankJson(V2 as any);
  assert.equal(recomputeImportContentHash(V2.bankId, V2.version, items), V2_IMPORTED_CONTENT_HASH);
  const edited = items.map((it, i) => (i === 0 ? { ...it, answerKey: it.answerKey === "a" ? "b" : "a" } : it));
  assert.notEqual(recomputeImportContentHash(V2.bankId, V2.version, edited), V2_IMPORTED_CONTENT_HASH);
  assert.equal(compressGrades(["K", "1", "2", "5", "6", "9"]), "K-2, 5-6, 9");
});

/* ---------------------------- real Postgres ------------------------------ */

test("K12-7 file mode: eligible v2 items per selection — by subject, grade, difficulty band, language, response and support mode", () => {
  const r = bankInventoryFromFile(V2 as any, "packages/item-bank/data/assessment-bank-v2.json");
  assert.equal(r.selection, null, "a file has no versions to choose between");
  const sum = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);

  // Legacy selection may serve every v2 item (none records a non-academic measure or another language).
  const legacy = r.eligibility.legacy;
  assert.equal(legacy.eligible, 321);
  assert.deepEqual(legacy.excluded, { total: 0, byReason: {}, byReasonSubject: {} });
  assert.deepEqual(legacy.bySubject, r.items.bySubject);
  assert.equal(sum(legacy.byGrade), 321);
  assert.deepEqual(Object.keys(legacy.byGrade).sort(), ["1", "10", "11", "12", "2", "3", "4", "5", "6", "7", "8", "9", "K"]);
  for (const [subject, cells] of Object.entries(legacy.bySubjectGrade)) assert.equal(sum(cells), legacy.bySubject[subject], subject);
  // Every item is in exactly one difficulty band; the two clamp bands hold what the serving clamp flattens.
  assert.equal(sum(legacy.byDifficultyBand), 321);
  assert.ok(Object.keys(legacy.byDifficultyBand).every((band) => (DIFFICULTY_BANDS as readonly string[]).includes(band)));
  assert.equal(
    (legacy.byDifficultyBand[DIFFICULTY_BANDS[0]] ?? 0) + (legacy.byDifficultyBand[DIFFICULTY_BANDS[DIFFICULTY_BANDS.length - 1]] ?? 0),
    r.servingClamp.outside,
  );
  assert.deepEqual(legacy.byContentLanguage, { unrecorded: 321 });
  assert.deepEqual(legacy.byResponseMode, { unrecorded: 321 });
  assert.equal((legacy.bySupportMode["support_prompt:hint"] ?? 0) + (legacy.bySupportMode["support_prompt:worked_example"] ?? 0), 321);
  assert.equal(legacy.bySupportMode.auditory_path, r.accessPaths.modalities.auditory);
  assert.equal(legacy.bySupportMode.light_reading, r.accessPaths.lightReading);
  assert.deepEqual(legacy.byCalibrationMethod, { authored_provisional: 309, field_calibrated_2pl: 12 });

  // discovery-v1 never administers science or social studies: excluded, by name, with their counts.
  const discovery = r.eligibility["discovery-v1"];
  assert.equal(discovery.eligible, 230);
  assert.deepEqual(discovery.bySubject, { math: 82, reading: 81, writing: 45, sel: 22 });
  assert.deepEqual(discovery.excluded, {
    total: 91,
    byReason: { out_of_blueprint: 91 },
    byReasonSubject: { out_of_blueprint: { science: 50, social_studies: 41 } },
  });
  assert.equal(discovery.eligible + discovery.excluded.total, r.items.total);

  const text = renderBankInventory(r);
  assert.match(text, /eligible items, legacy selection: 321 of 321/);
  assert.match(text, /eligible items, discovery-v1 selection: 230 of 321/);
  assert.match(text, /excluded: 91 — out_of_blueprint 91 \(science 50, social_studies 41\)/);
  assert.match(text, /uncalibrated policy: frozen-bank rows always carry IRT parameters/);
});

test("K12-7: every exclusion reason is counted by name — wrong language, measure mismatch, no learner tasks, no IRT", () => {
  assert.deepEqual(
    [-3.5, -3, -2.5, -2, -0.01, 0, 1, 2, 3, 3.01].map(difficultyBandOf),
    [0, 1, 1, 2, 3, 4, 5, 6, 6, 7].map((i) => DIFFICULTY_BANDS[i]),
  );
  assert.equal(difficultyBandOf(null), NO_DIFFICULTY_BAND);
  const base = inventoryItemsFromBankJson(V2 as any);
  const math = base.find((it) => it.subject === "math")!;
  const reading = base.find((it) => it.subject === "reading")!;
  const sel = base.find((it) => it.subject === "sel")!;
  const items: InventoryItem[] = [
    math,
    { ...math, itemKey: "fixture.math.es", contentLanguage: "es-MX" },
    { ...reading, itemKey: "fixture.reading.as-sel", measure: "sel_task" },
    { ...sel, itemKey: "fixture.sel.task", measure: "sel_task", responseModes: ["touch", "speech"] },
    { ...reading, itemKey: "fixture.speech.task", subject: "speech", measure: "communication_measure" },
    { ...math, itemKey: "fixture.math.no-irt", irtA: null, irtB: null, irtC: null },
    { ...math, itemKey: "fixture.science", subject: "science" },
  ];
  const r = tabulateInventory(items);
  // Legacy scores what it serves: only academic-measure items in the served language, with IRT.
  assert.equal(r.eligibility.legacy.eligible, 2);
  assert.deepEqual(r.eligibility.legacy.bySubject, { math: 1, science: 1 });
  assert.deepEqual(r.eligibility.legacy.excluded.byReason, { wrong_language: 1, measure_mismatch: 3, uncalibrated_no_irt: 1 });
  // discovery-v1: an SEL task serves in the SEL section only; Speech has no learner tasks; science is out of blueprint.
  const d = r.eligibility["discovery-v1"];
  assert.deepEqual(d.bySubject, { math: 1, sel: 1 });
  assert.deepEqual(d.byResponseMode, { unrecorded: 1, touch: 1, speech: 1 });
  assert.deepEqual(d.excluded.byReason, {
    wrong_language: 1,
    measure_mismatch: 1,
    section_without_learner_tasks: 1,
    uncalibrated_no_irt: 1,
    out_of_blueprint: 1,
  });
  assert.deepEqual(d.excluded.byReasonSubject.section_without_learner_tasks, { speech: 1 });
  assert.equal(d.eligible + d.excluded.total, items.length);
  assert.equal(r.eligibility.legacy.eligible + r.eligibility.legacy.excluded.total, items.length);
});

test("the pre-semver winner is the database order's first approved row; it can differ from the semver winner", () => {
  const row = (version: string, reviewState = "approved") => ({ version, reviewState });
  // What `ORDER BY version DESC` returns for these labels (varchar collation order).
  const cases: Array<[string, Array<ReturnType<typeof row>>, string | null, string | null]> = [
    // [name, frozen rows in DB order, pre-semver prod winner, semver prod winner]
    ["v10 sorts below v2 lexically", [row("v2.0.0"), row("v10.0.0")], "v2.0.0", "v10.0.0"],
    ["a prerelease sorts above its release lexically", [row("v2.0.0-hotfix"), row("v2.0.0")], "v2.0.0-hotfix", "v2.0.0"],
    ["the checked-in labels agree", [row("v2.0.0"), row("v1.0.0")], "v2.0.0", "v2.0.0"],
    ["pending rows never win in production", [row("v3.0.0", "pending_review"), row("v2.0.0")], "v2.0.0", "v2.0.0"],
    ["nothing approved", [row("v3.0.0", "pending_review")], null, null],
  ];
  for (const [name, dbOrder, before, now] of cases) {
    assert.equal(preSemverServingVersion(dbOrder, { prodLike: true })?.version ?? null, before, name);
    assert.equal(selectServingBankVersion(dbOrder, { prodLike: true })?.row.version ?? null, now, name);
  }
  // Dev/test with nothing approved: the first row in database order (pre-semver) vs the semver-highest.
  const pending = [row("v2.0.0", "pending_review"), row("v10.0.0", "pending_review")];
  assert.equal(preSemverServingVersion(pending, { prodLike: false })?.version, "v2.0.0");
  assert.equal(selectServingBankVersion(pending, { prodLike: false })?.row.version, "v10.0.0");
});

const SKIP = dbSuiteSkip();
const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
let db: any;
let teardown: (() => Promise<void>) | null = null;
const BANK_ID = `inventory-test-${randomUUID().slice(0, 8)}`;
/** A second bank whose labels (the checked-in v1.0.0 / v2.0.0 pair) order the same under both rules. */
const SAME_ORDER_BANK_ID = `${BANK_ID}-same-order`;
/** K12-7: a bank whose newest approved version is narrower than its default (held), beside pending / unfrozen / older ones. */
const HELD_BANK_ID = `${BANK_ID}-held`;
/** A bank the REAL importer writes (its non-academic item would make the 0297 rollback refuse: always deleted). */
const IMPORTED_BANK_ID = `${BANK_ID}-imported`;
const versionIds: string[] = [];

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, assessmentBankVersions, assessmentBankItems } = await import("@aivo/db");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  const rows = inventoryItemsFromBankJson(V2 as any);
  const insert = async (
    version: string,
    reviewState: string,
    items: typeof rows,
    contentHash: string,
    bankId = BANK_ID,
    frozen = true,
  ) => {
    const [v] = await db
      .insert(assessmentBankVersions)
      .values({
        bankId,
        version,
        contentHash,
        reviewedBy: "bank-inventory test",
        reviewedAt: new Date(),
        reviewState,
        frozen,
        frozenAt: frozen ? new Date() : null,
      })
      .returning();
    versionIds.push(v.id);
    if (items.length > 0) await db.insert(assessmentBankItems).values(items.map((it) => ({ ...it, bankVersionId: v.id })));
  };
  // The v2 content under this test's bank id, stored with the hash the
  // importer computes for it (the hash covers bankId + version), a
  // semver-higher approved v10 (the same full content, deliberately wrong
  // stored hash) and a pending v11. v10 used to be a 5-item slice — a newer
  // version narrower than v2, which the K12-7 reach rule holds instead of
  // serving; HELD_BANK_ID below carries that case.
  await insert("v2.0.0", "approved", rows, recomputeImportContentHash(BANK_ID, "v2.0.0", rows));
  await insert("v10.0.0", "approved", rows, `sha256:${"1".repeat(64)}`);
  await insert("v11.0.0", "pending_review", rows.slice(0, 2), `sha256:${"2".repeat(64)}`);
  // K12-7: an approved full v2, a NEWER approved version holding five math
  // items only (held), a newer pending version, and one never frozen.
  await insert("v2.0.0", "approved", rows, recomputeImportContentHash(HELD_BANK_ID, "v2.0.0", rows), HELD_BANK_ID);
  await insert("v3.0.0", "approved", rows.filter((r) => r.subject === "math").slice(0, 5), `sha256:${"5".repeat(64)}`, HELD_BANK_ID);
  await insert("v4.0.0", "pending_review", rows.slice(0, 2), `sha256:${"6".repeat(64)}`, HELD_BANK_ID);
  await insert("v5.0.0", "approved", rows.slice(0, 3), `sha256:${"7".repeat(64)}`, HELD_BANK_ID, false);
  await insert("v1.0.0", "approved", rows.slice(0, 4), `sha256:${"8".repeat(64)}`, HELD_BANK_ID);
  await insert("v1.0.0", "approved", rows.slice(0, 2), `sha256:${"3".repeat(64)}`, SAME_ORDER_BANK_ID);
  await insert("v2.0.0", "approved", rows.slice(0, 3), `sha256:${"4".repeat(64)}`, SAME_ORDER_BANK_ID);
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  for (const id of versionIds) {
    await db.execute(sql`DELETE FROM assessment_bank_items WHERE bank_version_id = ${id}`);
    await db.execute(sql`DELETE FROM assessment_bank_versions WHERE id = ${id}`);
  }
  // Whatever the importer wrote, even when a case failed half-way.
  await db.execute(sql`
    DELETE FROM assessment_bank_items
     WHERE bank_version_id IN (SELECT id FROM assessment_bank_versions WHERE bank_id = ${IMPORTED_BANK_ID})`);
  await db.execute(sql`DELETE FROM assessment_bank_versions WHERE bank_id = ${IMPORTED_BANK_ID}`);
  await teardown?.();
});

/** A db on the same pool that records every statement issued through it. */
function recordingDb(statements: string[]) {
  return drizzle(db.$client, { logger: { logQuery: (query: string) => void statements.push(query) } });
}

test("DB mode reads ONLY the two bank tables (every statement captured and checked)", { skip: SKIP }, async () => {
  const statements: string[] = [];
  const r = await bankInventoryReport(recordingDb(statements), { bankId: BANK_ID, version: "v2.0.0" });
  assert.ok(statements.length >= 3, "versions, per-version counts and the inspected items were read");
  const tables = new Set<string>();
  for (const s of statements) {
    assert.match(s, /^\s*select\b/i, `read-only: ${s}`);
    for (const m of s.matchAll(/\b(?:from|join)\s+"?([a-z_][a-z0-9_]*)"?/gi)) tables.add(m[1]);
  }
  assert.deepEqual([...tables].sort(), ["assessment_bank_items", "assessment_bank_versions"]);
  assert.equal(r.items.total, 321);
});

test("DB mode: loader's semver winner, versions + review state, stored vs recomputed hash, file ⇔ DB digest parity", { skip: SKIP }, async () => {
  const winner = await bankInventoryReport(db, { bankId: BANK_ID });
  assert.deepEqual(
    winner.versions.map((v) => [v.version, v.reviewState, v.itemCount]),
    [
      ["v11.0.0", "pending_review", 2],
      ["v10.0.0", "approved", 321],
      ["v2.0.0", "approved", 321],
    ],
  );
  assert.deepEqual(winner.winning, { production: "v10.0.0", nonProduction: "v10.0.0" });
  assert.equal(winner.inspected?.version, "v10.0.0");
  assert.equal(winner.inspected?.selectedBy, "winning_production");
  assert.equal(winner.integrity?.contentHashMatches, false);
  assert.match(winner.gaps[0], /integrity: stored content hash sha256:1{64} != recomputed/);

  const v2 = await bankInventoryReport(db, { bankId: BANK_ID, version: "v2.0.0" });
  assert.equal(v2.inspected?.selectedBy, "requested");
  assert.equal(v2.integrity?.contentHashMatches, true);
  // The same v2 JSON under this bank id, inventoried offline: every serving
  // column (and the importer hash) survived the database unchanged.
  const file = bankInventoryFromFile({ ...V2, bankId: BANK_ID } as any, "v2.json");
  assert.equal(v2.integrity?.storedContentHash, file.integrity?.recomputedContentHash);
  assert.equal(v2.integrity?.recomputedContentHash, file.integrity?.recomputedContentHash);
  assert.equal(v2.integrity?.servingDigest, file.integrity?.servingDigest);
  assert.deepEqual(v2.items, file.items);
  assert.equal(v2.servingClamp.outside, 74);
  assert.deepEqual(v2.gradeCoverage, file.gradeCoverage);

  await assert.rejects(() => bankInventoryReport(db, { bankId: BANK_ID, version: "v9.9.9" }), /does not exist/);
  const none = await bankInventoryReport(db, { bankId: `${BANK_ID}-absent` });
  assert.equal(none.inspected, null);
  assert.match(none.gaps[0], /no versions of bank/);
});

test("DB mode flags a winner the semver rule moves (pre-semver lexical winner, from the database's own order)", { skip: SKIP }, async () => {
  // v2.0.0 / v10.0.0 approved, v11.0.0 pending: the database orders v2.0.0 first,
  // so the pre-change loader served v2.0.0 in every environment; this build serves v10.0.0.
  const flipped = await bankInventoryReport(db, { bankId: BANK_ID });
  assert.deepEqual(flipped.versionOrdering, {
    preSemverWinning: { production: "v2.0.0", nonProduction: "v2.0.0" },
    differs: true,
  });
  const orderGaps = flipped.gaps.filter((g) => g.startsWith("version order"));
  assert.deepEqual(orderGaps, [
    "version order (production/staging rule): this build serves v10.0.0; the pre-semver (lexical) rule served v2.0.0. " +
      "Sessions persist no bankVersion until Phase 3, so after deploy an unpinned in-flight session started on v2.0.0 " +
      "rebuilds on v10.0.0 and fails snapshot verification (bank_snapshot_mismatch)",
    "version order (dev/test rule): this build serves v10.0.0; the pre-semver (lexical) rule served v2.0.0. " +
      "Sessions persist no bankVersion until Phase 3, so after deploy an unpinned in-flight session started on v2.0.0 " +
      "rebuilds on v10.0.0 and fails snapshot verification (bank_snapshot_mismatch)",
  ]);
  // Integrity stays the most severe gap; the ordering flip comes right after it.
  assert.match(flipped.gaps[0], /^integrity:/);
  assert.match(flipped.gaps[1], /^version order \(production\/staging rule\)/);
  assert.match(renderBankInventory(flipped), /winning before the semver rule \(lexical order\): v2\.0\.0; \(dev\/test rule\): v2\.0\.0 — DIFFERS/);

  // The checked-in label pair orders the same under both rules: reported, not flagged.
  const same = await bankInventoryReport(db, { bankId: SAME_ORDER_BANK_ID });
  assert.deepEqual(same.winning, { production: "v2.0.0", nonProduction: "v2.0.0" });
  assert.deepEqual(same.versionOrdering, {
    preSemverWinning: { production: "v2.0.0", nonProduction: "v2.0.0" },
    differs: false,
  });
  assert.equal(same.gaps.filter((g) => g.startsWith("version order")).length, 0);
  assert.match(renderBankInventory(same), /winning before the semver rule \(lexical order\): v2\.0\.0; \(dev\/test rule\): v2\.0\.0 — same/);
  // File mode has no versions to order.
  assert.equal(bankInventoryFromFile(V2 as any, "v2.json").versionOrdering, null);
});

test("DB mode: a bank the real importer froze verifies, its rubric re-keyed by jsonb (never a false integrity alarm)", { skip: SKIP }, async () => {
  const { sql } = await import("drizzle-orm");
  const bank = {
    bankId: IMPORTED_BANK_ID,
    version: "v1.0.0",
    reviewedBy: (V2 as any).reviewedBy,
    reviewedAt: (V2 as any).reviewedAt,
    calibration: V2.calibration,
    items: [...V2.items.slice(0, 5), speechChoiceTask()],
  };
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bank-inventory-import-")), `${IMPORTED_BANK_ID}.json`);
  fs.writeFileSync(file, JSON.stringify(bank));
  // packages/db/scripts/import-assessment-bank.ts, exactly as `pnpm assessment:bank:import:v2` runs it
  // (a 1 s pool idle timeout lets the process exit promptly).
  const run = spawnSync(path.join(DB_ROOT, "node_modules/.bin/tsx"), ["scripts/import-assessment-bank.ts", file], {
    cwd: DB_ROOT,
    env: { ...process.env, DATABASE_URL: URL, PG_POOL_IDLE_TIMEOUT_SEC: "1" },
    encoding: "utf8",
    timeout: 120_000,
  });
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /Imported and froze .*-imported@v1\.0\.0: 6 authored items/);

  // The case under test: jsonb stored the rubric in its own key order, not the file's.
  const stored = await db.execute(sql`
    SELECT i.rubric::text AS rubric
      FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id
     WHERE v.bank_id = ${IMPORTED_BANK_ID} AND i.item_key = 'speech-3-listen-01'`);
  const storedRubric = ((stored.rows ?? stored) as Array<{ rubric: string }>)[0].rubric;
  assert.match(storedRubric, /"id": "receptive_match", "weight": 1, "description"/);

  const r = await bankInventoryReport(db, { bankId: IMPORTED_BANK_ID, version: "v1.0.0" });
  assert.equal(r.integrity?.contentHashMatches, true, r.gaps.join("\n"));
  assert.equal(r.integrity?.storedContentHash, importerContentHash(bank as typeof V2));
  assert.equal(r.gaps.filter((g) => g.startsWith("integrity")).length, 0);
  // The offline inventory over the same file agrees with the database, digest included.
  const offline = bankInventoryFromFile(bank as any, file);
  assert.equal(offline.integrity?.recomputedContentHash, r.integrity?.storedContentHash);
  assert.equal(offline.integrity?.servingDigest, r.integrity?.servingDigest);
  assert.deepEqual(r.contentColumns, offline.contentColumns);
});

test("K12-7 DB mode: the inventory names the version a new baseline is served from and every version left out, with its typed reason", { skip: SKIP }, async () => {
  const statements: string[] = [];
  const r = await bankInventoryReport(recordingDb(statements), { bankId: HELD_BANK_ID });
  for (const s of statements) assert.match(s, /^\s*select\b/i, `read-only: ${s}`);
  // The loader's own winner: the full v2, although v3 (approved, frozen) and v4 / v5 are newer.
  const { loadFrozenBank, clearBankCacheForTest } = await import("../src/services/assessment-bank-db.js");
  const nodeEnv = process.env.NODE_ENV;
  try {
    for (const env of ["production", "test"]) {
      process.env.NODE_ENV = env;
      clearBankCacheForTest();
      assert.equal((await loadFrozenBank(db, HELD_BANK_ID))!.version, "v2.0.0", env);
    }
  } finally {
    process.env.NODE_ENV = nodeEnv;
    clearBankCacheForTest();
  }
  assert.deepEqual(r.winning, { production: "v2.0.0", nonProduction: "v2.0.0" });
  assert.deepEqual(r.inspected, { version: "v2.0.0", reviewState: "approved", frozen: true, selectedBy: "winning_production" });
  assert.equal(r.integrity?.contentHashMatches, true);
  assert.equal(r.selection?.rule, "coverage-monotonic/1");
  assert.deepEqual(
    r.selection?.excludedVersions.map((v) => [v.version, v.reason, v.items, v.keeps ?? null]),
    [
      ["v5.0.0", "unfrozen", 3, null],
      ["v4.0.0", "unapproved", 2, null],
      ["v3.0.0", "narrower_than_serving_default", 5, "v2.0.0"],
      ["v1.0.0", "superseded", 4, null],
    ],
  );
  assert.deepEqual(r.selection?.excludedItemsByReason, { unfrozen: 3, unapproved: 2, narrower_than_serving_default: 5, superseded: 4 });
  const held = r.selection!.excludedVersions.find((v) => v.version === "v3.0.0")!;
  assert.ok(held.lostScopes!.includes("legacy/pool/reading@7"));
  assert.ok(held.lostSummary!.some((line) => line.startsWith("legacy/start at grade(s) K-12")));
  assert.deepEqual(r.selection?.acceptedNarrowing, []);
  // The eligible counts describe the SERVED version (v2), never the held one.
  assert.equal(r.eligibility.legacy.eligible, 321);
  assert.equal(r.eligibility["discovery-v1"].eligible, 230);
  assert.match(r.gaps.join("\n"), /default rule \(coverage-monotonic\/1\): v3\.0\.0 is approved and frozen but is NOT served \(narrower_than_serving_default\)/);
  const text = renderBankInventory(r);
  assert.match(text, /winning \(production\/staging rule\): v2\.0\.0; \(dev\/test rule\): v2\.0\.0/);
  assert.match(
    text,
    /versions NOT served to a new baseline \(production\/staging\): v5\.0\.0 \[unfrozen, 3 items\]; v4\.0\.0 \[unapproved, 2 items\]; v3\.0\.0 \[narrower_than_serving_default, 5 items, v2\.0\.0 keeps serving\]; v1\.0\.0 \[superseded, 4 items\]/,
  );
  // An empty bank: nothing selected, nothing eligible, said plainly.
  const none = await bankInventoryReport(db, { bankId: `${HELD_BANK_ID}-absent` });
  assert.deepEqual(none.selection, { rule: "coverage-monotonic/1", excludedVersions: [], excludedItemsByReason: {}, acceptedNarrowing: [] });
  assert.equal(none.eligibility.legacy.eligible, 0);
  assert.equal(none.eligibility["discovery-v1"].eligible, 0);
});
