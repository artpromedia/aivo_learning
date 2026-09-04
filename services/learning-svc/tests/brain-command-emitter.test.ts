/**
 * CC-08: learning-svc never writes brain_states — it enqueues typed owner
 * commands (transactional outbox). Pins the wire envelope brain-svc's inbox
 * validates, the stable idempotency keys (one scaffold command per session,
 * one fold per session+subject), the evidence-only payloads, and that
 * empty / impossible evidence is never sent.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MASTERY_EVIDENCE_SOURCES,
  enqueueMasteryProjectionFoldCommand,
  enqueueScaffoldEvidenceCommand,
  masteryFoldCommandKey,
  scaffoldCommandKey,
} from "../src/services/brain-command-emitter.js";

/** Recording fake of the outbox insert chain used by enqueueAdaptiveEvent. */
function fakeOutboxDb() {
  const rows: Array<Record<string, unknown>> = [];
  return {
    rows,
    db: {
      insert: () => ({
        values: (v: Record<string, unknown>) => {
          rows.push(v);
          return { onConflictDoNothing: () => ({ returning: async () => [{ id: "outbox-1" }] }) };
        },
      }),
      select: () => ({}),
      update: () => ({}),
    },
  };
}

const TENANT = "33333333-3333-4333-8333-333333333333";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const SESSION = "11111111-1111-4111-8111-111111111111";
const AT = new Date("2026-03-01T10:12:30Z");

test("scaffold evidence travels as a brain.scaffold.apply_evidence command to brain-svc", async () => {
  const fake = fakeOutboxDb();
  const receipt = await enqueueScaffoldEvidenceCommand(fake.db as never, {
    tenantId: TENANT,
    learnerId: LEARNER,
    sessionId: SESSION,
    difficultyBand: "on_grade",
    evidence: [
      { skillCode: "math.3.nf.1", attempted: 4, correct: 4, supports: 0 },
      { skillCode: "math.3.nf.2", attempted: 0, correct: 0, supports: 0 }, // dropped
    ],
    proposedNext: { "math.3.nf.1": { level: 1, streak: 1, updatedAt: AT.toISOString() } },
    observedAt: AT,
  });
  assert.equal(receipt.enqueued, true);
  assert.equal(receipt.idempotencyKey, scaffoldCommandKey(SESSION));
  assert.equal(fake.rows.length, 1);
  const row = fake.rows[0]!;
  assert.equal(row.eventType, "owner.command");
  assert.equal(row.audience, "brain-svc");
  assert.equal(row.targetPath, "/api/brain/inbox/commands");
  assert.equal(row.sourceService, "learning-svc");
  assert.equal(row.idempotencyKey, "brain-cmd:scaffold:" + SESSION);
  const envelope = row.payload as Record<string, unknown>;
  assert.equal(envelope.commandType, "brain.scaffold.apply_evidence");
  assert.equal(envelope.tenantId, TENANT);
  assert.equal(envelope.learnerId, LEARNER);
  assert.equal(envelope.observedAt, AT.toISOString());
  assert.deepEqual((envelope.payload as Record<string, unknown>).evidence, [
    { skillCode: "math.3.nf.1", attempted: 4, correct: 4, supports: 0 },
  ]);
  // The envelope carries EVIDENCE + a proposal — never a raw column patch.
  assert.equal("scaffoldLevels" in (envelope.payload as object), false);
});

test("empty scaffold evidence is not sent at all", async () => {
  const fake = fakeOutboxDb();
  const receipt = await enqueueScaffoldEvidenceCommand(fake.db as never, {
    tenantId: TENANT,
    learnerId: LEARNER,
    sessionId: SESSION,
    difficultyBand: "on_grade",
    evidence: [{ skillCode: "s", attempted: 0, correct: 0, supports: 0 }],
    observedAt: AT,
  });
  assert.equal(receipt.enqueued, false);
  assert.equal(fake.rows.length, 0);
});

test("session correctness travels as a brain.mastery_projection.fold command (keyed per session+subject)", async () => {
  const fake = fakeOutboxDb();
  const receipt = await enqueueMasteryProjectionFoldCommand(fake.db as never, {
    tenantId: TENANT,
    learnerId: LEARNER,
    sessionId: SESSION,
    subjectKey: "math",
    topic: "Fractions",
    correct: 3,
    attempted: 4,
    source: "server_verified",
    proposedSubjectAfter: 48.8,
    observedAt: AT,
  });
  assert.equal(receipt.enqueued, true);
  assert.equal(receipt.idempotencyKey, masteryFoldCommandKey(SESSION, "math"));
  const envelope = fake.rows[0]!.payload as Record<string, unknown>;
  assert.equal(envelope.commandType, "brain.mastery_projection.fold");
  assert.deepEqual(envelope.payload, {
    subjectKey: "math",
    // defaults to the projection key when the producer passes none
    canonicalSubjectKey: "math",
    topic: "Fractions",
    correct: 3,
    attempted: 4,
    source: "server_verified",
    proposedSubjectAfter: 48.8,
    sessionId: SESSION,
  });
});

test("the fold carries BOTH subject keys: the family projection key and mastery-svc's canonical key (ELA: ela / reading)", async () => {
  const fake = fakeOutboxDb();
  const receipt = await enqueueMasteryProjectionFoldCommand(fake.db as never, {
    tenantId: TENANT,
    learnerId: LEARNER,
    sessionId: SESSION,
    subjectKey: "ela",
    canonicalSubjectKey: "reading",
    correct: 2,
    attempted: 3,
    source: "server_verified",
    observedAt: AT,
  });
  assert.equal(receipt.enqueued, true);
  assert.equal(receipt.idempotencyKey, masteryFoldCommandKey(SESSION, "ela"));
  const payload = (fake.rows[0]!.payload as { payload: Record<string, unknown> }).payload;
  assert.equal(payload.subjectKey, "ela");
  assert.equal(payload.canonicalSubjectKey, "reading");
});

test("impossible correctness (attempted 0, correct > attempted) is never sent", async () => {
  const fake = fakeOutboxDb();
  for (const [correct, attempted] of [
    [0, 0],
    [5, 4],
    [-1, 4],
  ] as const) {
    const receipt = await enqueueMasteryProjectionFoldCommand(fake.db as never, {
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionId: SESSION,
      subjectKey: "math",
      correct,
      attempted,
      source: "server_verified",
      observedAt: AT,
    });
    assert.equal(receipt.enqueued, false);
  }
  assert.equal(fake.rows.length, 0);
});

test("client-claimed correctness sources are refused — nothing is enqueued (CC-08 P0 vector)", async () => {
  const fake = fakeOutboxDb();
  for (const source of ["body", "client_reported", "beat_progress", "session", "", undefined]) {
    const receipt = await enqueueMasteryProjectionFoldCommand(fake.db as never, {
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionId: SESSION,
      subjectKey: "math",
      correct: 100,
      attempted: 100,
      source: source as never,
      observedAt: AT,
    });
    assert.equal(receipt.enqueued, false, String(source));
    assert.equal(receipt.refusedReason, "client_claimed_source", String(source));
  }
  assert.equal(fake.rows.length, 0);
  // The two server-graded sources are the whole vocabulary.
  assert.deepEqual([...MASTERY_EVIDENCE_SOURCES], ["server_verified", "lesson_shell"]);
  for (const source of MASTERY_EVIDENCE_SOURCES) {
    const receipt = await enqueueMasteryProjectionFoldCommand(fake.db as never, {
      tenantId: TENANT,
      learnerId: LEARNER,
      sessionId: `${SESSION.slice(0, -1)}${source === "lesson_shell" ? "2" : "3"}`,
      subjectKey: "math",
      correct: 1,
      attempted: 2,
      source,
      observedAt: AT,
    });
    assert.equal(receipt.enqueued, true, source);
  }
  assert.equal(fake.rows.length, 2);
});
