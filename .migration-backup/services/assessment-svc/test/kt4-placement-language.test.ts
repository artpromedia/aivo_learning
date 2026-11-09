/**
 * K-T4 — placement in other languages (pure — no DB; the real v2 bank is
 * served through the bank-JSON fake).
 *
 * Pinned guarantees:
 *   - nothing but English is certified for placement by default, so every
 *     non-English request measures every subject in English and says why;
 *   - a subject is measured in the learner's language only when the gate
 *     certifies it AND every item drawn for it has a reviewed placement
 *     variant — never a machine draft, never a partly reviewed subject;
 *   - a translated item is a separate item (`<itemKey>@<locale>`) with the
 *     English item's skill, answer key and choice ids, uncalibrated for its
 *     locale until a calibration in that locale exists;
 *   - an English baseline is byte-identical (same snapshot, same hash);
 *   - difficulty statistics are never pooled across languages;
 *   - results carry the language each subject was measured in.
 *
 * Every "reviewed" record here is a synthetic test fixture, never data.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ESTIMATION_KERNEL_VERSION,
  SGD_ESTIMATOR_VERSION,
  type ItemResponse,
  type SubjectEstimate,
} from "@aivo/adaptive-baseline";
import { subjectMeasurementSchema } from "@aivo/aivo-intelligence-contracts/schema";
import {
  TARGET_LOCALES,
  initialPlacementState,
  type ContentUnit,
  type FieldVariant,
  type PlacementItemState,
  type UnitVariants,
} from "@aivo/content-variants";
import { DEFAULT_POLICY, extractItemUnit, type ExtractOptions } from "@aivo/content-variants/server";
import { validateScaleArtifact, type ValidatedScaleArtifact } from "@aivo/scoring";
import { clearBankCacheForTest } from "../src/services/assessment-bank-db.js";
import { makeSnapshot, type BankSnapshot, type ScoredBankItem } from "../src/services/baseline-bank.js";
import { resolveBaselineSnapshot } from "../src/services/baseline-bank-provider.js";
import { calibrationReportForSnapshot } from "../src/services/bank-calibration.js";
import { prepareItemServing } from "../src/services/baseline-item-presenter.js";
import { buildSubjectMeasurements } from "../src/services/subject-measurement.js";
import { instructionLanguageFrom, resolveLearnerInstructionLanguage } from "../src/services/learner-instruction-language.js";
import { PRE_KT4_MEASURED_LANGUAGE, measuredInLanguageOf } from "../src/services/measured-in-language.js";
import {
  PlacementLanguageDriftError,
  SOURCE_ONLY_PLACEMENT_GATE,
  applyPlacementLanguage,
  decidePlacementLanguage,
  defaultPlacementVariants,
  englishItemUnit,
  measuredInLanguageBySubject,
  placementLanguageResult,
  placementSubjectKey,
  setPlacementGateForTest,
  setPlacementVariantsForTest,
  type PlacementGate,
  type PlacementVariantSource,
} from "../src/services/placement-language.js";
import { bankRowsFromJson, fakeBankDb, readBankJson } from "./helpers/bank-json-db.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OPTIONS: ExtractOptions = { glossaryTerms: [], policy: DEFAULT_POLICY, markers: null };
const PARAMS = { learnerId: "kt4-synthetic-learner", gradeBand: "3", countPerSubject: 6 };
const SPANISH_ONLY: PlacementGate = { certified: (locale) => locale === "es" };

beforeEach(() => {
  clearBankCacheForTest();
  setPlacementGateForTest(null);
  setPlacementVariantsForTest(null);
});
afterEach(() => {
  setPlacementGateForTest(null);
  setPlacementVariantsForTest(null);
});

function v2Db() {
  const rows = bankRowsFromJson(readBankJson());
  return fakeBankDb([{ id: "v2id", version: "v2.0.0", reviewState: "approved" }], { v2id: rows }).db;
}

async function englishSnapshot(): Promise<BankSnapshot> {
  return resolveBaselineSnapshot(v2Db(), PARAMS);
}

/** A reviewed variant of every translatable field, and a reviewed placement block (synthetic). */
function reviewedVariants(unit: ContentUnit, locale = "es", fieldStatus: FieldVariant["status"] = "reviewed"): UnitVariants {
  const fields: Record<string, FieldVariant> = {};
  for (const f of unit.fields.filter((x) => x.role === "translatable")) {
    fields[f.path] = {
      text: `[${locale}] ${f.source}`,
      sourceHash: f.sourceHash,
      status: fieldStatus,
      origin: fieldStatus === "machine_draft" ? "machine" : "human",
      provider: fieldStatus === "machine_draft" ? "fake-gateway" : null,
      model: fieldStatus === "machine_draft" ? "fake-model" : null,
      draftedAt: "2026-11-06T10:00:00.000Z",
      reviewer: fieldStatus === "reviewed" ? "synthetic-reviewer@example.test" : null,
      reviewedAt: fieldStatus === "reviewed" ? "2026-11-06T12:00:00.000Z" : null,
    };
  }
  const placement: PlacementItemState = {
    ...initialPlacementState(locale),
    reviewState: "reviewed",
    reviewer: "synthetic-reviewer@example.test",
    reviewedAt: "2026-11-06T12:00:00.000Z",
    reviewedUnitHash: unit.unitSourceHash,
  };
  return { fields, placement };
}

/** An in-memory variant source: reviewed variants for the snapshot's items of `subjects`. */
function sourceFor(
  snapshot: BankSnapshot,
  subjects: readonly string[],
  tweak: (unitId: string, v: UnitVariants, unit: ContentUnit) => UnitVariants = (_, v) => v,
  locale = "es",
): PlacementVariantSource {
  const map = new Map<string, UnitVariants>();
  for (const item of snapshot.items) {
    if (!subjects.includes(placementSubjectKey(item))) continue;
    const unit = englishItemUnit(snapshot.bankId, item, OPTIONS);
    map.set(`${locale}\u0000${unit.unitId}`, tweak(unit.unitId, reviewedVariants(unit, locale), unit));
  }
  return { get: (l, unitId) => map.get(`${l}\u0000${unitId}`), extractOptions: OPTIONS };
}

test("by default nothing but English is certified: every non-English request measures every subject in English, and says why", async () => {
  const snapshot = await englishSnapshot();
  for (const locale of TARGET_LOCALES) {
    const pin = decidePlacementLanguage({ snapshot, requested: { locale, source: "learnerOverride" } });
    assert.equal(pin.requestedLocale, locale);
    assert.ok(Object.keys(pin.subjects).length >= 4, "the v2 selection spans several subjects");
    for (const [subject, s] of Object.entries(pin.subjects)) {
      assert.deepEqual(
        { language: s.language, reason: s.reason },
        { language: "en", reason: "locale_not_certified" },
        `${locale} ${subject}`,
      );
    }
    const result = placementLanguageResult(pin);
    assert.equal(result.fallbackApplied, true);
    assert.ok(Object.values(result.subjects).every((s) => s.measuredInLanguage === "en" && s.fallbackApplied));
    // Applying an all-English pin changes nothing: same object, same hash.
    assert.equal(applyPlacementLanguage(snapshot, pin), snapshot);
  }
  assert.equal(SOURCE_ONLY_PLACEMENT_GATE.certified("es", "math"), false);
});

test("even with a certifying gate, the committed variant data (none yet) keeps every subject English", async () => {
  const snapshot = await englishSnapshot();
  setPlacementGateForTest(SPANISH_ONLY);
  const pin = decidePlacementLanguage({ snapshot, requested: { locale: "es", source: "learnerOverride" } });
  for (const s of Object.values(pin.subjects)) {
    assert.equal(s.language, "en");
    assert.equal(s.reason, "items_not_reviewed");
    assert.equal(s.itemsReviewed, 0);
    assert.ok(s.itemReason === "missing" || s.itemReason === "marking_incomplete", String(s.itemReason));
  }
  // The committed scaffold ships no item variants in any locale.
  const committed = defaultPlacementVariants();
  for (const item of snapshot.items) {
    for (const locale of TARGET_LOCALES) assert.equal(committed.get(locale, `baseline-core/${item.baseline.id}`), undefined);
  }
});

test("English requested: no fallback, and an English pin rebuilds the identical snapshot", async () => {
  const snapshot = await englishSnapshot();
  const pin = decidePlacementLanguage({ snapshot, requested: { locale: "en", source: "default" }, gate: SPANISH_ONLY });
  assert.ok(Object.values(pin.subjects).every((s) => s.language === "en" && s.reason === null));
  assert.equal(placementLanguageResult(pin).fallbackApplied, false);
  clearBankCacheForTest();
  const rebuilt = await resolveBaselineSnapshot(v2Db(), { ...PARAMS, placementLanguage: pin });
  assert.equal(rebuilt.itemPoolSnapshotHash, snapshot.itemPoolSnapshotHash);
  assert.deepEqual(rebuilt.items, snapshot.items);
});

test("the unit rebuilt from a served DB item is the unit K-T2 drafted from the bank file (same hashes)", async () => {
  const snapshot = await englishSnapshot();
  const byKey = new Map(readBankJson().items.map((it) => [it.itemKey, it]));
  for (const item of snapshot.items) {
    const fromFile = extractItemUnit(byKey.get(item.baseline.id) as never, "baseline-core", OPTIONS);
    const fromServed = englishItemUnit(snapshot.bankId, item, OPTIONS);
    assert.equal(fromServed.unitId, fromFile.unitId);
    assert.equal(fromServed.unitSourceHash, fromFile.unitSourceHash, item.baseline.id);
  }
});

test("a subject whose every item is reviewed in es is measured in es; the others stay English with their reason", async () => {
  const snapshot = await englishSnapshot();
  const variants = sourceFor(snapshot, ["math", "reading"]);
  const pin = decidePlacementLanguage({ snapshot, requested: { locale: "es", source: "learnerOverride" }, gate: SPANISH_ONLY, variants });
  assert.equal(pin.subjects.math?.language, "es");
  assert.equal(pin.subjects.math?.reason, null);
  assert.equal(pin.subjects.math?.itemsReviewed, pin.subjects.math?.itemsTotal);
  // Reading is option A literacy: its units need a person's marking first (K-T1).
  assert.equal(pin.subjects.reading?.language, "en");
  assert.equal(pin.subjects.reading?.reason, "items_not_reviewed");
  assert.equal(pin.subjects.reading?.itemReason, "marking_incomplete");
  // No variants at all for science.
  assert.equal(pin.subjects.science?.itemReason, "missing");

  const localized = applyPlacementLanguage(snapshot, pin, variants);
  assert.notEqual(localized.itemPoolSnapshotHash, snapshot.itemPoolSnapshotHash);
  assert.equal(localized.contentLanguage, "en", "a mixed snapshot keeps its default; localized items state their own");
  const english = new Map(snapshot.items.map((it) => [it.baseline.id, it]));
  let translatedPrompts = 0;
  for (const item of localized.items) {
    if (placementSubjectKey(item) !== "math") {
      assert.equal(item, english.get(item.baseline.id), "other subjects are untouched");
      continue;
    }
    const source = english.get(item.variantOf!)!;
    assert.equal(item.baseline.id, `${source.baseline.id}@es`);
    assert.equal(item.contentLanguage, "es");
    // Same skill, same answer, same choice ids; the English parameters as the provisional prior.
    assert.equal(item.baseline.skillId, source.baseline.skillId);
    assert.equal(item.baseline.subjectId, source.baseline.subjectId);
    assert.equal(item.answerKey, source.answerKey);
    assert.deepEqual(item.choices.map((c) => c.id), source.choices.map((c) => c.id));
    assert.equal(item.baseline.difficulty, source.baseline.difficulty);
    assert.equal(item.calibrationVersion, "uncalibrated-for-es");
    // Only translatable copy changes: a letter-free prompt ("36 + 27 = ?") is
    // `fixed` (K-T1) and stays as authored.
    const roles = new Map(englishItemUnit(snapshot.bankId, source, OPTIONS).fields.map((f) => [f.path, f.role]));
    const promptTranslated = roles.get("prompt") === "translatable";
    assert.equal(item.prompt, promptTranslated ? `[es] ${source.prompt}` : source.prompt);
    if (promptTranslated) translatedPrompts += 1;
    item.choices.forEach((c, i) => {
      const role = roles.get(`choices[#${c.id}].label`);
      assert.equal(c.label, role === "translatable" ? `[es] ${source.choices[i]!.label}` : source.choices[i]!.label);
    });
  }
  assert.ok(translatedPrompts > 0, "the math selection includes worded prompts");
  assert.equal(measuredInLanguageBySubject(localized).math, "es");
  assert.equal(measuredInLanguageBySubject(localized).reading, "en");
  // Applying the same pin again is deterministic.
  assert.equal(applyPlacementLanguage(snapshot, pin, variants).itemPoolSnapshotHash, localized.itemPoolSnapshotHash);

  const result = placementLanguageResult(pin);
  assert.equal(result.fallbackApplied, true);
  assert.deepEqual(result.subjects.math, { measuredInLanguage: "es", fallbackApplied: false, reason: null });
  assert.deepEqual(result.subjects.reading, { measuredInLanguage: "en", fallbackApplied: true, reason: "items_not_reviewed" });
});

test("one machine-draft, unreviewed or stale-reviewed math item keeps the whole subject in English", async () => {
  const snapshot = await englishSnapshot();
  const first = snapshot.items.find((it) => placementSubjectKey(it) === "math")!;
  const firstId = `baseline-core/${first.baseline.id}`;
  const cases: Array<[string, (v: UnitVariants, unit: ContentUnit) => UnitVariants]> = [
    // Placement is reviewed-only whatever the L-2 setting: a machine draft never serves.
    ["machine_draft_not_allowed", (_v, unit) => ({ ...reviewedVariants(unit, "es", "machine_draft") })],
    ["placement_not_reviewed", (v) => ({ ...v, placement: initialPlacementState("es") })],
    ["placement_review_stale", (v) => ({ ...v, placement: { ...v.placement!, reviewedUnitHash: `sha256:${"0".repeat(64)}` } })],
  ];
  for (const [reason, tweak] of cases) {
    const variants = sourceFor(snapshot, ["math"], (unitId, v, unit) => (unitId === firstId ? tweak(v, unit) : v));
    const pin = decidePlacementLanguage({ snapshot, requested: { locale: "es", source: "learnerOverride" }, gate: SPANISH_ONLY, variants });
    assert.equal(pin.subjects.math?.language, "en", reason);
    assert.equal(pin.subjects.math?.itemReason, reason);
    assert.equal(pin.subjects.math?.itemsReviewed, (pin.subjects.math?.itemsTotal ?? 0) - 1);
    assert.equal(applyPlacementLanguage(snapshot, pin, variants), snapshot);
  }
});

test("a pinned subject whose variants are no longer servable fails closed (like bank drift), never half-switching", async () => {
  const snapshot = await englishSnapshot();
  const variants = sourceFor(snapshot, ["math"]);
  const pin = decidePlacementLanguage({ snapshot, requested: { locale: "es", source: "learnerOverride" }, gate: SPANISH_ONLY, variants });
  assert.equal(pin.subjects.math?.language, "es");
  // Mid-session, the review is withdrawn (here: the committed data, which has none).
  clearBankCacheForTest();
  await assert.rejects(resolveBaselineSnapshot(v2Db(), { ...PARAMS, placementLanguage: pin }), PlacementLanguageDriftError);
  // With the variants still served, every rebuild is identical.
  setPlacementVariantsForTest(variants);
  clearBankCacheForTest();
  const a = await resolveBaselineSnapshot(v2Db(), { ...PARAMS, placementLanguage: pin });
  clearBankCacheForTest();
  const b = await resolveBaselineSnapshot(v2Db(), { ...PARAMS, placementLanguage: pin });
  assert.equal(a.itemPoolSnapshotHash, b.itemPoolSnapshotHash);
  assert.ok(a.items.some((it) => it.baseline.id.endsWith("@es")));
});

test("a reviewed calibration in the item's own locale replaces the provisional prior", async () => {
  const snapshot = await englishSnapshot();
  const variants = sourceFor(snapshot, ["math"], (_id, v) => ({
    ...v,
    placement: {
      ...v.placement!,
      calibration: { status: "calibrated", locale: "es", label: "calibrated for es", difficulty: 0.42, sampleSize: 240, runId: "synthetic-run", calibratedAt: "2026-11-06T12:00:00.000Z" },
    },
  }));
  const pin = decidePlacementLanguage({ snapshot, requested: { locale: "es", source: "learnerOverride" }, gate: SPANISH_ONLY, variants });
  const math = applyPlacementLanguage(snapshot, pin, variants).items.filter((it) => placementSubjectKey(it) === "math");
  assert.ok(math.length > 0);
  for (const item of math) {
    assert.equal(item.baseline.difficulty, 0.42);
    assert.equal(item.calibrationVersion, "calibrated-for-es@synthetic-run");
  }
});

/* ------------------------------ statistics ------------------------------ */

function item(id: string, subject: string, extra: Partial<ScoredBankItem> = {}): ScoredBankItem {
  return {
    baseline: { id, skillId: `${subject}.skill`, difficulty: 0, modalities: ["visual"], lightReading: true, discrimination: 1, subjectId: subject },
    prompt: `Prompt ${id}`,
    choices: [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
    ],
    surface: "multiple_choice",
    answerKey: "a",
    ...extra,
  };
}

test("difficulty statistics are never pooled across languages: each report uses only its own language's responses", () => {
  const english = item("m1", "math");
  const spanish = item("m1@es", "math", { contentLanguage: "es", variantOf: "m1" });
  const snapshot = makeSnapshot({ bankId: "baseline-core", bankVersion: "v2.0.0", items: [english, spanish] });
  const session = (itemId: string, correct: boolean) => ({
    run: { administered: [{ itemId, correct, responseTimeMs: 1500 } satisfies ItemResponse] },
    bankRef: { itemPoolSnapshotHash: snapshot.itemPoolSnapshotHash },
  });
  // English learners find m1 easy; Spanish learners find its translation hard.
  const states = [
    ...Array.from({ length: 30 }, () => session("m1", true)),
    ...Array.from({ length: 30 }, () => session("m1@es", false)),
  ];
  const en = calibrationReportForSnapshot(snapshot, states, { maxShift: 5 });
  const es = calibrationReportForSnapshot(snapshot, states, { maxShift: 5 }, { language: "es" });
  assert.equal(en.language, "en");
  assert.equal(en.responsesUsed, 30);
  assert.equal(en.responsesOtherLanguage, 30);
  assert.deepEqual(en.updates.map((u) => [u.itemId, u.language, u.n]), [["m1", "en", 30]]);
  assert.ok(en.updates[0]!.newDifficulty < 0);
  assert.equal(es.responsesUsed, 30);
  assert.equal(es.responsesOtherLanguage, 30);
  assert.deepEqual(es.updates.map((u) => [u.itemId, u.language, u.n]), [["m1@es", "es", 30]]);
  assert.ok(es.updates[0]!.newDifficulty > 0);
  // An English-only bank, as before K-T4: the default report is unchanged.
  const legacy = makeSnapshot({ bankId: "baseline-core", bankVersion: "v2.0.0", items: [english] });
  const legacyStates = Array.from({ length: 30 }, () => ({
    run: { administered: [{ itemId: "m1", correct: true, responseTimeMs: 1500 }] },
    bankRef: { itemPoolSnapshotHash: legacy.itemPoolSnapshotHash },
  }));
  const r = calibrationReportForSnapshot(legacy, legacyStates, { maxShift: 5 });
  assert.equal(r.responsesOtherLanguage, 0);
  assert.equal(r.responsesUsed, 30);
});

/* -------------------------------- results ------------------------------- */

const FIXTURE = path.resolve(HERE, "../../../packages/scoring/src/__tests__/fixtures/math-grade-equivalent.test-only.json");
const sha256Hex = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const NOW = new Date("2026-06-01T00:00:00Z");

function tightEstimate(subjectKey: string): SubjectEstimate {
  return {
    subjectKey,
    basis: "estimated",
    mode: "sgd",
    theta: 0.55,
    standardError: 0.2,
    information: 25,
    independentCount: 12,
    supportedCount: 0,
    distinctSkills: 3,
    floorBound: false,
    ceilingBound: false,
    converged: true,
    kernelVersion: ESTIMATION_KERNEL_VERSION,
    estimatorVersion: SGD_ESTIMATOR_VERSION,
  };
}

test("each subject's record names the language it was measured in, and an English scale study never lends a claim to Spanish", () => {
  const validated = validateScaleArtifact(JSON.parse(readFileSync(FIXTURE, "utf8")), { now: NOW, production: false, sha256Hex });
  assert.equal(validated.ok, true);
  const artifact = (validated as { ok: true; artifact: ValidatedScaleArtifact }).artifact;
  const bank = { bankId: "fixture-bank", bankVersion: "v0.0.0-test", bankContentHash: "sha256:" + "ab".repeat(32), contentLanguage: "en" };
  const build = (measuredInLanguageBySubject?: Record<string, string>) =>
    buildSubjectMeasurements({
      estimates: { math: tightEstimate("math"), reading: tightEstimate("reading") },
      retestEvidence: {},
      enrolledBand: "5",
      artifacts: new Map([["math", artifact]]),
      bank: { ...bank, ...(measuredInLanguageBySubject ? { measuredInLanguageBySubject } : {}) },
      mode: "sgd",
      now: NOW,
    });
  const english = build();
  assert.equal(english.math!.record.lineage.measuredInLanguage, "en");
  assert.equal(english.math!.record.claim.kind, "point", "the English study applies to an English measurement");
  const mixed = build({ math: "es", reading: "en" });
  assert.equal(mixed.math!.record.lineage.measuredInLanguage, "es");
  assert.equal(mixed.reading!.record.lineage.measuredInLanguage, "en");
  assert.notEqual(mixed.math!.record.claim.kind, "point");
  assert.equal(mixed.math!.record.claim.reason, "artifact_not_applicable");
  for (const m of Object.values(mixed)) assert.equal(subjectMeasurementSchema.safeParse(m.record).success, true);
});

test("a session started before K-T4 reports no requested language and English for every measured subject", async () => {
  const snapshot = await englishSnapshot();
  const result = placementLanguageResult(undefined, measuredInLanguageBySubject(snapshot));
  assert.equal(result.requestedLocale, null);
  assert.equal(result.fallbackApplied, false);
  assert.ok(Object.keys(result.subjects).length > 0);
  assert.ok(Object.values(result.subjects).every((s) => s.measuredInLanguage === "en" && s.reason === null));
});

test("a stored record reads its language; a pre-K-T4 record reads English; nothing measured reads null", () => {
  assert.equal(measuredInLanguageOf({ lineage: { measuredInLanguage: "es" } }, true), "es");
  assert.equal(measuredInLanguageOf({ lineage: { bankId: "baseline-core" } }, true), PRE_KT4_MEASURED_LANGUAGE);
  assert.equal(measuredInLanguageOf(undefined, true), "en");
  assert.equal(measuredInLanguageOf(undefined, false), null);
});

test("the presenter asks for the translated item's own language", async () => {
  const bodies: Array<{ learner: { locale: string } }> = [];
  const fetchImpl = (async (_url: unknown, init?: { body?: string }) => {
    bodies.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response("{}", { status: 503 });
  }) as unknown as typeof fetch;
  const previous = process.env.AI_SVC_URL;
  process.env.AI_SVC_URL = "http://ai-svc.invalid";
  try {
    const spanish = item("m1@es", "math", { contentLanguage: "es", variantOf: "m1" });
    const english = item("r1", "reading");
    const snapshot = makeSnapshot({ bankId: "baseline-core", bankVersion: "v2.0.0", items: [spanish, english] });
    for (const it of [spanish, english]) {
      await prepareItemServing(null, {
        mode: "llm_preferred",
        learner: { id: "kt4-synthetic-learner", tenantId: null, gradeLevel: "3", functioningLevel: null, communicationMode: null },
        snapshot,
        item: it,
        renderItem: { servedActivityId: it.baseline.id, prompt: it.prompt, choices: it.choices, surface: it.surface, modalities: ["visual"], lightReading: true },
        sessionId: null,
        readingSupport: false,
        fetchImpl,
      } as never);
    }
  } finally {
    if (previous === undefined) delete process.env.AI_SVC_URL;
    else process.env.AI_SVC_URL = previous;
  }
  assert.deepEqual(bodies.map((b) => b.learner.locale), ["es", "en"]);
});

test("the learner's instruction language comes from the stored axes through the one resolver, never a device signal", async () => {
  const inherit = { instructionalLocale: null, communicationLocale: null, assessmentLocale: null, curriculumLocale: null };
  assert.deepEqual(instructionLanguageFrom({ learner: { ...inherit, instructionalLocale: "es" }, familyDefault: null, org: null }), {
    locale: "es",
    source: "learnerOverride",
  });
  assert.equal(instructionLanguageFrom({ learner: inherit, familyDefault: "fr", org: null }).locale, "fr");
  assert.deepEqual(instructionLanguageFrom({ learner: inherit, familyDefault: null, org: null }), { locale: "en", source: "default" });
  // A store that cannot answer degrades to English, never throws.
  const broken = { select() { throw new Error("db down"); } };
  assert.deepEqual(await resolveLearnerInstructionLanguage(broken, { learnerId: "x", tenantId: "t" }), { locale: "en", source: "default" });
  assert.deepEqual(await resolveLearnerInstructionLanguage(null, { learnerId: "x", tenantId: null }), { locale: "en", source: "default" });
});
