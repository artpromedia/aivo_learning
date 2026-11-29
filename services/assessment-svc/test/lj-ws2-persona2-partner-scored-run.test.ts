/**
 * LJ WS2, finding B-01 (P0): Persona 2 through the real routes.
 *
 * Persona 2 is a grade-4 learner with a physical disability who reads on
 * grade level and uses a device with a partner's help. Before the fix, the
 * parent's motor-access answer ("With a partner's help") set
 * `learners.functioning_level = PRE_SYMBOLIC`, and `/start` then took the
 * observational path: zero scored items, every academic subject recorded as
 * not measured.
 *
 * This suite drives:
 *   POST /api/assessments/parent      (the parent's intake, as submitted)
 *   POST /api/baseline/:id/start      (partner response mode requested)
 *   POST /api/baseline/:id/respond    (every served item)
 *   POST /api/baseline/:id/finalize
 *   GET  /api/baseline/:id/placements
 * against Postgres, with synthetic people only.
 *
 * It also pins the other side of the rule: `communicationMode: pre_symbolic`
 * still takes the observational path, whatever the device interaction says.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture, type StartBody } from "./helpers/baseline-run.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let fx: BaselineRunFixture;

before(async () => {
  if (SKIP) return;
  fx = await createBaselineRunFixture(URL, "LJ WS2 Persona 2 (synthetic)");
});

after(async () => {
  if (SKIP) return;
  // The intake route writes one access-compat history row per submission,
  // which the shared fixture does not know about.
  await fx.db.execute(sql`
    DELETE FROM learner_functioning_levels
     WHERE learner_id IN (SELECT id FROM learners WHERE tenant_id = ${fx.tenantId})`);
  await fx.cleanup();
});

function submitIntake(learnerId: string, answers: { communicationMode: string; deviceInteraction: string; responseMethod: string }) {
  return fx.app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: { authorization: `Bearer ${fx.parentToken}` },
    payload: { learnerId, ...answers },
  });
}

test(
  "B-01: a partner-assisted intake leaves the learner off the observational path and discovery measures reading",
  { skip: SKIP },
  async () => {
    const learner = await fx.seedLearner({ gradeLevel: "4", parentAssessment: false });

    const intake = await submitIntake(learner.learnerId, {
      communicationMode: "verbal",
      deviceInteraction: "partner_assisted",
      responseMethod: "partner_response",
    });
    assert.equal(intake.statusCode, 200, intake.body);
    assert.notEqual(
      (intake.json() as { functioningLevel: { level: string } }).functioningLevel.level,
      "PRE_SYMBOLIC",
      "a motor-access answer is not a communication level",
    );
    const [row] = await fx.rows<{ functioning_level: string; communication_mode: string }>(
      sql`SELECT functioning_level, communication_mode FROM learners WHERE id = ${learner.learnerId}`,
    );
    assert.equal(row.functioning_level, "SUPPORTED");
    assert.equal(row.communication_mode, "verbal");

    // The scored run, in partner presentation. The mode is admitted because
    // the same intake answer is adult-recorded partner evidence.
    const start = await fx.start(learner.learnerId, fx.parentToken, {
      accessPreferences: { responseMode: "partner" },
    });
    assert.equal(start.statusCode, 200, start.body);
    const started = start.json() as StartBody & { mode?: string; placement?: unknown };
    assert.equal(started.done, false, "the run is not completed as observational");
    assert.notEqual(started.mode, "pre_symbolic_observational_v1");
    assert.ok(started.item?.servedItemId, "a scored item is served");

    const answers = await fx.answer(learner.learnerId, fx.parentToken, started);
    assert.ok(answers.length >= 6, `at least 6 scored items were answered (got ${answers.length})`);
    assert.equal(answers.at(-1)?.body.done, true);

    const finalized = await fx.finalize(learner.learnerId, fx.parentToken, started.sessionId);
    assert.equal(finalized.statusCode, 200, finalized.body);

    const session = await fx.session(started.sessionId);
    assert.equal(session.status, "completed");
    assert.equal((session.state as { observational?: string }).observational, undefined);
    assert.equal(
      (session.state as { accessContext?: { responseMode?: string } }).accessContext?.responseMode ?? null,
      "partner",
      "the run records the partner response mode it was taken in",
    );

    const placements = await fx.get(`/api/baseline/${learner.learnerId}/placements`, fx.parentToken);
    assert.equal(placements.statusCode, 200, placements.body);
    const body = placements.json() as {
      placements: Array<{ subjectKey: string; status: string; deliveryBand: string | null; itemsSeen?: number }>;
    };
    const reading = body.placements.find((p) => p.subjectKey === "reading");
    assert.ok(reading, `a reading placement is reported: ${JSON.stringify(body.placements)}`);
    assert.ok(
      ["sufficient", "provisional"].includes(reading.status),
      `reading is measured, not "${reading.status}"`,
    );
    assert.ok(reading.deliveryBand, "reading has a measured band");
    assert.ok((reading.itemsSeen ?? 0) > 0, "reading items were administered");
  },
);

test(
  "B-01: pre-symbolic communication still takes the observational path",
  { skip: SKIP },
  async () => {
    const learner = await fx.seedLearner({ gradeLevel: "4", parentAssessment: false });
    const intake = await submitIntake(learner.learnerId, {
      communicationMode: "pre_symbolic",
      deviceInteraction: "partner_assisted",
      responseMethod: "partner_response",
    });
    assert.equal(intake.statusCode, 200, intake.body);
    const [row] = await fx.rows<{ functioning_level: string }>(
      sql`SELECT functioning_level FROM learners WHERE id = ${learner.learnerId}`,
    );
    assert.equal(row.functioning_level, "PRE_SYMBOLIC");

    const start = await fx.start(learner.learnerId, fx.parentToken, {});
    assert.equal(start.statusCode, 200, start.body);
    const started = start.json() as { done: boolean; mode?: string; item?: unknown };
    assert.equal(started.done, true);
    assert.equal(started.mode, "pre_symbolic_observational_v1");
    assert.equal(started.item, undefined, "no scored item is served");
  },
);

test("B-01: hand-under-hand device access is supported presentation, not pre-symbolic", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner({ gradeLevel: "4", parentAssessment: false });
  const intake = await submitIntake(learner.learnerId, {
    communicationMode: "verbal",
    deviceInteraction: "hand_over_hand",
    responseMethod: "partner_response",
  });
  assert.equal(intake.statusCode, 200, intake.body);
  const [row] = await fx.rows<{ functioning_level: string }>(
    sql`SELECT functioning_level FROM learners WHERE id = ${learner.learnerId}`,
  );
  assert.equal(row.functioning_level, "SUPPORTED");
  const start = await fx.start(learner.learnerId, fx.parentToken, {});
  assert.equal(start.statusCode, 200, start.body);
  assert.equal((start.json() as { done: boolean }).done, false);
});
