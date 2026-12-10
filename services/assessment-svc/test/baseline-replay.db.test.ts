import assert from "node:assert/strict";
import { test } from "node:test";
import { sql } from "drizzle-orm";
import { createBaselineRunFixture } from "./helpers/baseline-run.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const url = dbSuiteDatabaseUrl();
test("finish A, finish B, replay A twice without rewriting either round or its effects", { skip: !url }, async (t) => {
  const fx = await createBaselineRunFixture(url!, "Baseline replay");
  t.after(() => fx.cleanup());
  const { learnerId } = await fx.seedLearner();
  const complete = async (id: string) => {
    const res = await fx.finalize(learnerId, fx.parentToken, id);
    assert.equal(res.statusCode, 200, res.body);
    return res.json() as Record<string, unknown>;
  };
  const first = await fx.runToLastAnswer(learnerId, fx.parentToken);
  const a = await complete(first.sessionId);
  const savedA = await fx.session(first.sessionId);
  const second = await fx.runToLastAnswer(learnerId, fx.parentToken);
  const b = await complete(second.sessionId);
  const savedB = await fx.session(second.sessionId);
  assert.notEqual(a.adaptiveProfileId, b.adaptiveProfileId);
  const effects = async () => ({
    revisions: await fx.rows(sql`SELECT id, profile_version, source_baseline_session_id, academic_placements,
                                   evidence_provenance, measurement_lineage FROM learner_adaptive_profiles
                                   WHERE learner_id = ${learnerId} ORDER BY profile_version`),
    jobs: await fx.rows(sql`SELECT id, profile_revision, source_snapshot_hash, assessment_versions
                              FROM brain_clone_jobs WHERE learner_id = ${learnerId} ORDER BY id`),
    events: await fx.rows(sql`SELECT idempotency_key, payload FROM adaptive_event_outbox
                               WHERE aggregate_id IN (${first.sessionId}, ${second.sessionId})
                               ORDER BY idempotency_key`),
  });
  const before = await effects();
  assert.deepEqual(before.revisions.map(r => r.source_baseline_session_id), [first.sessionId, second.sessionId]);
  assert.equal(before.jobs.length, 1);
  assert.equal(before.jobs[0]!.profile_revision, b.adaptiveProfileVersion);
  assert.equal(before.jobs[0]!.assessment_versions.adaptiveProfileVersion, b.adaptiveProfileVersion);
  assert.equal(before.events.filter(e => e.idempotency_key === `baseline_finalized:${first.sessionId}`).length, 1);
  for (let retry = 0; retry < 2; retry++) {
    assert.deepEqual(await complete(first.sessionId), { ...a, alreadyFinalized: true });
    assert.deepEqual(await fx.session(first.sessionId), savedA, "A's opening state, responses and report are frozen");
    assert.deepEqual(await fx.session(second.sessionId), savedB);
    assert.deepEqual(await effects(), before);
  }
});
