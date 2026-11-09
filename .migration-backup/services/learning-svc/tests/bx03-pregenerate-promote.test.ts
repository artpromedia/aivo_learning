/**
 * BX03 items 2 + 5 — pre-generation + promotion CLI mechanics
 * (scripts/pregenerate-lessons.ts, scripts/promote-lesson-scripts.ts).
 *
 * Proves: cell enumeration (tier 1 = one cell per grade with skills, grade
 * filtering, delivery offsets clamped at K); spend-cap math (wall-clock pod
 * estimate); pregeneration writes status 'candidate' ONLY and is idempotent
 * (a second run is pure cache hits, no duplicate rows); candidates are
 * invisible to the serving lookup (loadActive binds to status 'active');
 * promotion REFUSES the committed uncertified example scorecard, a tampered
 * seal and a digest mismatch, and flips candidate→certified only under a
 * scorecard the boot verifier's own logic accepts, recording the scorecard
 * identity on each row while rows under a different promptVersion stay
 * candidate; a missing/non-production --certified-by is refused.
 *
 * The "sealed-shaped" scorecard below is VALID PER THE VERIFIER so the flip
 * mechanics can be tested; it does NOT and MUST NOT claim a real
 * certification — synthetic image digest, gates stamped by this test, test
 * DB only. No live eval ran and none is implied.
 *
 * DB cases skip without DATABASE_URL (house db-gate convention).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import {
  capReached,
  deliveryBandsFor,
  enumerateCells,
  estimatedSpendUsd,
  parseGrades,
  runPregeneration,
} from "../scripts/pregenerate-lessons.js";
import { certifiedByError, runPromotion } from "../scripts/promote-lesson-scripts.js";
import { makeFakeGenerator } from "../evals/fake-generator.js";
import { dbScriptStore, type LeveledCell } from "../src/services/lesson-script-generator.js";
import { REQUIRED_GATES, computeScorecardSha256 } from "../src/certification/verify-lesson-scorecard.js";
import {
  LESSON_PROMPT_VERSION,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
} from "../src/services/lesson-script-versions.js";
import { generateLessonContent } from "../src/services/content-generator.js";

const SKIP = dbSuiteSkip();
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let db: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let closeDb: any;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
});
after(async () => {
  if (SKIP) return;
  if (db && closeDb) await closeDb(db);
});

// ---------------------------------------------------------------- pure: enumeration

test("tier-1 enumeration yields exactly one cell per grade that has skills, with the synthetic job identity", () => {
  const cells = enumerateCells({ tutor: "nova", grades: parseGrades("K-12"), delivery: "0", tier: "1", functioning: "STANDARD" });
  assert.ok(cells.length > 0, "math graphs must yield at least one grade with skills");
  const grades = cells.map((c) => c.gradeTarget);
  assert.equal(new Set(grades).size, grades.length, "tier 1 is one cell per grade");
  for (const c of cells) {
    assert.equal(c.tutorSlug, "nova");
    assert.equal(c.deliveryLevel, c.gradeTarget);
    assert.equal(c.difficultyBand, "on_grade");
    assert.equal(c.locale, "en");
    assert.equal(c.accessPlanClass, "standard");
    assert.equal(c.brainContext.learner_id, "pregeneration-job");
    assert.equal(c.brainContext.access_plan, null);
  }
});

test("tier 1 + tier 2 partition tier all; --grades 3-5 filters the grade range", () => {
  const opts = { tutor: "nova", delivery: "0", functioning: "STANDARD" } as const;
  const grades = parseGrades("3-5");
  assert.deepEqual(grades, ["3", "4", "5"]);
  const t1 = enumerateCells({ ...opts, grades, tier: "1" });
  const t2 = enumerateCells({ ...opts, grades, tier: "2" });
  const all = enumerateCells({ ...opts, grades, tier: "all" });
  assert.equal(all.length, t1.length + t2.length);
  for (const c of [...t1, ...t2, ...all]) assert.ok(grades.includes(c.gradeTarget), `grade ${c.gradeTarget} outside 3-5`);
  const t1Codes = new Set(t1.map((c) => c.skillCode));
  for (const c of t2) assert.ok(!t1Codes.has(c.skillCode), "tier 2 excludes the tier-1 skill of each grade");
  assert.deepEqual(parseGrades("K-2"), ["K", "1", "2"]);
});

test("delivery offsets resolve below the grade and clamp at K; explicit bands never exceed the grade", () => {
  assert.deepEqual(deliveryBandsFor("4", "0,1"), ["4", "3"]);
  assert.deepEqual(deliveryBandsFor("1", "0,1,2"), ["1", "K"]);
  assert.deepEqual(deliveryBandsFor("K", "0,3"), ["K"]);
  assert.deepEqual(deliveryBandsFor("4", "g2,K"), ["2", "K"]);
  assert.deepEqual(deliveryBandsFor("3", "0,g7"), ["3"]);
  const kCells = enumerateCells({ tutor: "nova", grades: ["K"], delivery: "0,1,2", tier: "1", functioning: "STANDARD" });
  assert.equal(kCells.length, 1, "all offsets clamp to the single K band");
  assert.equal(kCells[0]!.deliveryLevel, "K");
});

// ---------------------------------------------------------------- pure: spend-cap math

test("spend cap is a wall-clock pod-rental estimate: elapsed-hours x hourly rate vs the cap", () => {
  assert.equal(estimatedSpendUsd(3_600_000, 2.5), 2.5);
  assert.equal(capReached(2 * 3_600_000, 1, 1.5), true);
  assert.equal(capReached(30 * 60_000, 1, 1.5), false);
  assert.equal(capReached(3_600_000, 1, 1), true, "estimate AT the cap stops");
  assert.equal(capReached(0, 100, 0.01), false);
});

// ---------------------------------------------------------------- DB: pregenerate + promote fixtures

const STAMP = `${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`;
const FAKE_MODEL = `bx03-fake-model-${STAMP}`;

function fixtureCell(n: number, gradeTarget: string, deliveryLevel: string): LeveledCell {
  return {
    tutorSlug: "nova",
    subject: "Math",
    skillCode: `bx03.${STAMP}.s${n}`,
    topic: "BX03 fixture skill",
    gradeTarget,
    deliveryLevel,
    functioningLevel: "STANDARD",
    difficultyBand: deliveryLevel === gradeTarget ? "on_grade" : "below_grade",
    locale: "en",
    accessPlanClass: "standard",
    brainContext: { learner_id: "pregeneration-job", tenant_id: null, access_plan: null },
  };
}

const CELLS: LeveledCell[] = [fixtureCell(1, "3", "3"), fixtureCell(2, "3", "2"), fixtureCell(3, "4", "4")];

// The eval harness's deterministic fake (schema-valid canned lesson), with a
// run-unique model name so promotion's modelsObserved binding scopes to
// exactly these rows.
const fakeBase = makeFakeGenerator();
const fakeGenerate: typeof generateLessonContent = async (params) => ({
  ...(await fakeBase(params)),
  model: FAKE_MODEL,
});

test("pregeneration writes 'candidate' rows; a second run is pure cache hits with no duplicate rows", { skip: SKIP }, async () => {
  const first = await runPregeneration(db, CELLS, fakeGenerate, { intervalMs: 0, log: () => {} });
  assert.equal(first.exitCode, 0);
  assert.equal(first.report.candidatesWritten, CELLS.length);
  assert.equal(first.report.cacheHits, 0);
  assert.equal(first.report.failed, 0);

  const second = await runPregeneration(db, CELLS, fakeGenerate, { intervalMs: 0, log: () => {} });
  assert.equal(second.exitCode, 0);
  assert.equal(second.report.cacheHits, CELLS.length, "every cell already holds a live row");
  assert.equal(second.report.candidatesWritten, 0);

  const { generatedLessonScripts } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const rows = await db
    .select({ id: generatedLessonScripts.id, status: generatedLessonScripts.status, model: generatedLessonScripts.model })
    .from(generatedLessonScripts)
    .where(inArray(generatedLessonScripts.skillCode, CELLS.map((c) => c.skillCode)));
  assert.equal(rows.length, CELLS.length, "the resumed run wrote no duplicate rows");
  for (const row of rows) {
    assert.equal(row.status, "candidate", "pregeneration never writes 'active' or 'certified'");
    assert.equal(row.model, FAKE_MODEL);
  }
});

test("candidates are invisible to the serving lookup: dbScriptStore.loadActive returns null", { skip: SKIP }, async () => {
  const servingStore = dbScriptStore(db);
  for (const cell of CELLS) {
    assert.equal(await servingStore.loadActive(cell), null, `candidate for ${cell.skillCode} must never serve`);
  }
});

// ---------------------------------------------------------------- DB: promotion

const SYNTHETIC_DIGEST = `sha256:${"a".repeat(64)}`;

/**
 * Sealed-SHAPED scorecard: valid per the verifier so the flip mechanics are
 * testable (status "certified", all 7 gates pass, THIS build's version pins,
 * self-hash via the verifier's own computeScorecardSha256). It is NOT a real
 * certification — the digest is synthetic and no eval ran.
 */
function syntheticScorecard(): Record<string, unknown> {
  const unsealed: Record<string, unknown> = {
    schemaVersion: 1,
    status: "certified",
    boundModelPolicy: MODEL_POLICY_VERSION,
    promptVersion: LESSON_PROMPT_VERSION,
    lessonSchemaVersion: LESSON_SCHEMA_VERSION,
    imageDigest: SYNTHETIC_DIGEST,
    evaluatorVersion: "lesson-eval/1.0.0",
    results: Object.fromEntries(REQUIRED_GATES.map((g) => [g, { pass: true, detail: "synthetic flip-mechanics fixture" }])),
    sealedAt: new Date().toISOString(),
    generation: { modelsObserved: [FAKE_MODEL] },
  };
  return { ...unsealed, sha256: computeScorecardSha256(unsealed) };
}

test("promotion refuses the committed uncertified example, a post-seal edit, and an image-digest mismatch", { skip: SKIP }, async () => {
  const uncertified = JSON.parse(
    readFileSync(resolve(REPO_ROOT, "docs/quality/generated-lesson-example.uncertified.json"), "utf8"),
  ) as Record<string, unknown>;
  const refusedLocal = await runPromotion(db, uncertified, {
    imageDigest: uncertified.imageDigest as string,
    certifiedBy: "qa-reviewer@aivo-review.io",
  });
  assert.equal(refusedLocal.ok, false);
  assert.ok(
    !refusedLocal.ok && refusedLocal.errors.some((e) => e.includes("uncertified-local")),
    "the refusal names the uncertified status",
  );

  const tampered = { ...syntheticScorecard(), sealedAt: "2020-01-01T00:00:00.000Z" };
  const refusedTamper = await runPromotion(db, tampered, { imageDigest: SYNTHETIC_DIGEST, certifiedBy: "qa-reviewer@aivo-review.io" });
  assert.equal(refusedTamper.ok, false);
  assert.ok(!refusedTamper.ok && refusedTamper.errors.some((e) => e.includes("self-hash")), "a post-seal edit breaks the self-hash");

  const refusedDigest = await runPromotion(db, syntheticScorecard(), {
    imageDigest: `sha256:${"b".repeat(64)}`,
    certifiedBy: "qa-reviewer@aivo-review.io",
  });
  assert.equal(refusedDigest.ok, false);
  assert.ok(!refusedDigest.ok && refusedDigest.errors.some((e) => e.includes("mismatch")), "a foreign image digest never promotes");

  // No refusal path may have flipped anything.
  const { generatedLessonScripts } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const rows = await db
    .select({ status: generatedLessonScripts.status })
    .from(generatedLessonScripts)
    .where(inArray(generatedLessonScripts.skillCode, CELLS.map((c) => c.skillCode)));
  for (const row of rows) assert.equal(row.status, "candidate");
});

test("promotion flips candidate rows to certified under a verifier-accepted scorecard; other promptVersions stay candidate", { skip: SKIP }, async () => {
  const { generatedLessonScripts } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");

  // Decoy: same model, different promptVersion — outside the scorecard's binding.
  const [decoy] = await db
    .insert(generatedLessonScripts)
    .values({
      tutorSlug: "nova",
      subjectKey: "math",
      skillCode: `bx03.${STAMP}.decoy`,
      gradeTarget: "3",
      deliveryLevel: "3",
      template: {},
      model: FAKE_MODEL,
      status: "candidate",
      locale: "en",
      accessPlanClass: "standard",
      promptVersion: "lesson-shell/0.0.0-other",
      modelPolicyVersion: MODEL_POLICY_VERSION,
    })
    .returning({ id: generatedLessonScripts.id });

  const card = syntheticScorecard();
  const dry = await runPromotion(db, card, {
    imageDigest: SYNTHETIC_DIGEST,
    certifiedBy: "qa-reviewer@aivo-review.io",
    tutor: "nova",
    dryRun: true,
  });
  assert.ok(dry.ok && dry.dryRun && dry.promoted === CELLS.length, "dry run reports the match without flipping");

  const result = await runPromotion(db, card, {
    imageDigest: SYNTHETIC_DIGEST,
    certifiedBy: "qa-reviewer@aivo-review.io",
    tutor: "nova",
  });
  assert.ok(result.ok);
  assert.equal(result.ok && result.promoted, CELLS.length);
  assert.equal(result.ok && result.scorecardSha256, card.sha256);
  assert.equal(result.ok && result.imageDigest, SYNTHETIC_DIGEST);

  const flipped = await db
    .select({
      status: generatedLessonScripts.status,
      scorecardSha256: generatedLessonScripts.scorecardSha256,
      scorecardImageDigest: generatedLessonScripts.scorecardImageDigest,
      certifiedAt: generatedLessonScripts.certifiedAt,
      certifiedBy: generatedLessonScripts.certifiedBy,
    })
    .from(generatedLessonScripts)
    .where(inArray(generatedLessonScripts.skillCode, CELLS.map((c) => c.skillCode)));
  assert.equal(flipped.length, CELLS.length);
  for (const row of flipped) {
    assert.equal(row.status, "certified");
    assert.equal(row.scorecardSha256, card.sha256);
    assert.equal(row.scorecardImageDigest, SYNTHETIC_DIGEST);
    assert.equal(row.certifiedBy, "qa-reviewer@aivo-review.io");
    assert.ok(row.certifiedAt instanceof Date);
  }

  const [decoyRow] = await db
    .select({ status: generatedLessonScripts.status })
    .from(generatedLessonScripts)
    .where(eq(generatedLessonScripts.id, decoy.id));
  assert.equal(decoyRow.status, "candidate", "a different promptVersion never flips under this scorecard");
});

// ---------------------------------------------------------------- pure: certifier identity

test("promotion refuses a missing or non-production --certified-by before touching anything", async () => {
  assert.ok(certifiedByError(undefined));
  assert.ok(certifiedByError(""));
  assert.ok(certifiedByError("not-an-email"));
  assert.ok(certifiedByError("qa@example.com"));
  assert.ok(certifiedByError("qa@foo.test"));
  assert.ok(certifiedByError("qa@dev.local"));
  assert.equal(certifiedByError("ops@aivo.io"), null);

  // Refused before any DB access — the handle is never used.
  const refused = await runPromotion({} as never, syntheticScorecard(), {
    imageDigest: SYNTHETIC_DIGEST,
    certifiedBy: "qa@example.com",
  });
  assert.equal(refused.ok, false);
  assert.ok(!refused.ok && refused.errors.some((e) => e.includes("--certified-by")));
});
