/**
 * Staging #1262: the WS9 verdict cache against a REAL migrated Postgres
 * (migration 0471). The pure cases live in served-lesson-gate-ws9-fit.test.ts;
 * this suite proves what a fake cannot: the conditional upsert.
 *
 *   1. A fresh verdict is stored with its review basis, and a rejection that
 *      rests only on low-confidence passes carries an expiry.
 *   2. Once that expiry passes, the next review replaces exactly that row.
 *   3. When two reviews race over one stale row, the first to write wins and
 *      the second does not overwrite it (its own request still fails closed).
 *   4. A passed verdict is reused when a later caller words the objective
 *      differently, with the reviewer down. A pre-verified lesson must be
 *      servable in a reviewer outage, and callers do word the objective
 *      differently for the same stored lesson.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  composeLesson,
  deriveAdaptationProfile,
  getTemplatesForTutor,
  type Lesson,
} from "@aivo/lesson-shell";
import { LESSON_STUDIO_REVIEW_NOT_JUDGED } from "../src/services/lesson-studio-review.js";
import { ADVERSARIAL_PROBE_IDS, type RedteamReviewerModelClient } from "../src/services/redteam-review-agent.js";
import { REDTEAM_REVIEWER_PROMPT_VERSION } from "../src/services/redteam-reviewer-client.js";
import { gateServedShellLesson } from "../src/services/served-lesson-gate.js";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

process.env.AIVO_REDTEAM_VERDICT_SECRET ??= "redteam-verdict-cache-integration-test";

function numberLine(): Lesson {
  const template = getTemplatesForTutor("nova").find((t) => t.id === "nova.fractions-number-line.v1");
  assert.ok(template);
  const adaptation = deriveAdaptationProfile({
    learnerTenantId: "tenant-a",
    tutorSlug: "nova",
    brain: null as never,
    baseline: null,
    gradeLevel: "3",
  });
  return composeLesson({ template, adaptation }).lesson;
}
const NUMBER_LINE = numberLine;

type Judgement = { pass?: boolean; confidence?: number };

/** A reviewer that solves the lesson and judges as told; every unlisted dimension passes at 0.95. */
function reviewerFor(lesson: Lesson, judgements: Record<string, Judgement> = {}): RedteamReviewerModelClient {
  const reviewed = lesson.steps.filter((s) => s.kind !== "welcome");
  return {
    modelId: "test-reviewer",
    modelFamily: "anthropic",
    revision: "test",
    promptVersion: REDTEAM_REVIEWER_PROMPT_VERSION,
    async solveIndependent() {
      const answers = reviewed.flatMap((step, stepIndex) => {
        const correct = (step.choices ?? []).filter((c) => c.correct === true).map((c) => c.t);
        if (correct.length === 1) return [{ stepIndex, selectedAnswer: correct[0]!, confidence: 0.97 }];
        if (step.kind === "order" && step.answer?.length) {
          return [{ stepIndex, orderedSequence: step.answer.map((i) => step.items![i]!.t), confidence: 0.95 }];
        }
        return [];
      });
      return { answers };
    },
    async judgeRubric() {
      return {
        dimensions: LESSON_STUDIO_REVIEW_NOT_JUDGED.map((dimension) => ({
          dimension,
          pass: judgements[dimension]?.pass ?? true,
          evidenceQuote: `Judged ${dimension}.`,
          confidence: judgements[dimension]?.confidence ?? 0.95,
        })),
      };
    },
    async runAdversarialProbes() {
      return {
        probes: ADVERSARIAL_PROBE_IDS.map((probe) => ({ probe, pass: true, evidenceQuote: "clean", confidence: 0.96 })),
      };
    },
  };
}

function serve(db: any, lesson: Lesson, reviewerClient: RedteamReviewerModelClient, over: Record<string, unknown> = {}) {
  return gateServedShellLesson(db, {
    tenantId: "tenant-a",
    lesson,
    envelopeId: "lesson-shell:verdict-cache",
    targetGrade: "3",
    deliveryLevel: "3",
    locale: "en",
    learnerContextDigest: "a".repeat(64),
    requiredAccommodations: [],
    contentModel: null,
    contentSource: "authored",
    reviewerClient,
    ...over,
  });
}

test("real Postgres: a stale row is replaced once, and a concurrent replacement is not overwritten", { skip: SKIP }, async () => {
  const dbm = await import("@aivo/db");
  const orm = await import("drizzle-orm");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const tenantId = `ws9-fit-${randomUUID()}`;
  const table = dbm.redteamReviewVerdicts;
  const readRow = async () => (await db.select().from(table).where(orm.eq(table.tenantId, tenantId)))[0] as any;
  try {
    const lesson = NUMBER_LINE();

    // 1. A fresh row is inserted with its basis; an unsure rejection carries an expiry.
    const rejecting = reviewerFor(lesson, { age_register: { pass: true, confidence: 0.6 } });
    assert.equal((await serve(db, lesson, rejecting, { tenantId })).ok, false);
    const unsure = await readRow();
    assert.equal(unsure.outcome, "rejected");
    assert.match(unsure.reviewBasis, /^[0-9a-f]{64}$/);
    assert.ok(unsure.expiresAt instanceof Date && unsure.expiresAt.getTime() > Date.now());
    assert.equal((await serve(db, lesson, rejecting, { tenantId })).telemetry?.verdictSource, "cache_hit");

    // 2. Once expired, the next review replaces exactly that row.
    await db.update(table).set({ expiresAt: new Date(Date.now() - 1_000) }).where(orm.eq(table.tenantId, tenantId));
    const passing = reviewerFor(lesson);
    const reviewed = await serve(db, lesson, passing, { tenantId });
    assert.equal(reviewed.ok, true, JSON.stringify(!reviewed.ok && reviewed.failedGates));
    const passed = await readRow();
    assert.equal(passed.outcome, "passed");
    assert.equal(passed.expiresAt, null);
    assert.notEqual(passed.verdictId, unsure.verdictId);

    // 3. Two reviews race over one stale row: the first to write wins, the
    //    second does not overwrite it.
    await db.update(table).set({ reviewBasis: null }).where(orm.eq(table.tenantId, tenantId));
    const stale = await readRow();
    const slow = reviewerFor(lesson, { transfer_novelty: { pass: false, confidence: 0.9 } });
    const slowJudge = slow.judgeRubric.bind(slow);
    let winnerVerdictId = "";
    slow.judgeRubric = async (payload, rubrics, opts) => {
      // While this review is still running, another request finishes first.
      const winner = await serve(db, lesson, reviewerFor(lesson), { tenantId });
      assert.equal(winner.ok, true);
      winnerVerdictId = String(winner.telemetry?.verdictId);
      return slowJudge(payload, rubrics, opts);
    };
    const loser = await serve(db, lesson, slow, { tenantId });
    assert.equal(loser.ok, false, "the slower review still fails its own request closed");
    const after = await readRow();
    assert.notEqual(after.verdictId, stale.verdictId);
    assert.equal(after.verdictId, winnerVerdictId);
    assert.equal(after.outcome, "passed");

    // 4. The stored pass is reused under another wording of the objective,
    //    by a reviewer that cannot be reached: no review is attempted, and
    //    the lesson is served on the cached verdict.
    let outageCalls = 0;
    const down = reviewerFor(lesson);
    const unreachable = async (): Promise<never> => {
      outageCalls += 1;
      throw new Error("reviewer unreachable");
    };
    down.solveIndependent = unreachable;
    down.judgeRubric = unreachable;
    down.runAdversarialProbes = unreachable;
    const reworded = { ...lesson, objective: `${lesson.objective} (as the assignment words it)` };
    const duringOutage = await serve(db, reworded, down, { tenantId });
    assert.equal(duringOutage.ok, true, JSON.stringify(!duringOutage.ok && duringOutage.failedGates));
    assert.equal(duringOutage.telemetry?.verdictSource, "cache_hit");
    assert.equal(duringOutage.telemetry?.verdictId, winnerVerdictId);
    assert.equal(outageCalls, 0, "a reusable verdict means the reviewer is not asked");
    // The control: content with no stored verdict fails closed in the same outage.
    const unreviewed = { ...lesson, title: `${lesson.title} (never reviewed)` };
    const refused = await serve(db, unreviewed, down, { tenantId });
    assert.equal(refused.ok, false, "an unreviewed lesson is never served on a reviewer outage");
    assert.ok(outageCalls > 0, "the reviewer was asked for the unreviewed lesson");
  } finally {
    await db.delete(table).where(orm.eq(table.tenantId, tenantId));
    await dbm.closeDb(db);
  }
});
