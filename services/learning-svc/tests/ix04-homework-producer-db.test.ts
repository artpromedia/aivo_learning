/**
 * IX04 — homework-svc's completion-only LMS producer, proven against REAL
 * Postgres (review finding: the homework-svc suite only exercised it on a
 * hand-written fake transaction handle, and homework-svc has no
 * DB-certification leg of its own). This file lives in learning-svc's
 * certified leg (same pattern as lx-a01-connected-journey, which imports a
 * sibling service's source) and drives homework-svc's own modules:
 *
 *   - `persistCompletedHomeworkSession` commits the session's completion
 *     write and its `homework.session.completed` outbox row in ONE real
 *     transaction; an outbox failure commits neither; a replay adds nothing
 *     (the onConflictDoNothing idempotency key, against the real unique
 *     index);
 *   - the payload is completion only and allowlisted — no score, no correct
 *     counts, no profile (functioning level, accommodations, sensory), no
 *     problem text or topic — even though the session record carries them;
 *   - a session completed with no work completes but enqueues nothing;
 *   - the homework drain retries an intake 500 durably (row stays `failed`,
 *     attempts 1) and delivers on the next pass.
 *
 * DB cases need DATABASE_URL (dbSuiteSkip).
 */
import { test, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let db: any;
let closeDb: any;
let hw: {
  persistCompletedHomeworkSession: (db: any, session: any, owner: { tenantId: string; learnerId: string }) => Promise<void>;
};
let drain: {
  drainHomeworkOutboxOnce: (db: any, options?: any) => Promise<{ claimed: number; delivered: number; retried: number; deadLettered: number }>;
};
const seeded = { tenantId: "", learnerId: "" };

const FORBIDDEN = [
  "masteryScore", "skillMastery", "masteryBasis", "masteryUpdates", "completionQuality",
  "problemsCorrect", "problemsAttempted", "correct", "xpEarned",
  "functioningLevel", "accommodations", "sensoryProfile", "profile", "adaptation",
  "problems", "prompt", "topic", "subject", "name", "email",
];

function allKeys(value: unknown, out: string[] = []): string[] {
  if (!value || typeof value !== "object") return out;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out.push(k);
    allKeys(v, out);
  }
  return out;
}

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const k of ["INTEGRATION_SVC_URL", "INTERNAL_SERVICE_TOKEN"]) {
    if (originalEnv[k] === undefined) delete process.env[k];
    else process.env[k] = originalEnv[k];
  }
});

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  hw = await import("../../homework-svc/src/lib/session-store.js");
  drain = await import("../../homework-svc/src/lib/outbox-drain.js");
  const { tenants, users, learners } = dbmod;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `ix04-hw-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "IX04 HW Parent", email: `ix04-hwp-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "IX04 HW Kid", email: `ix04-hwk-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "IX04 HW Kid", gradeLevel: "3" } as any).returning();
  seeded.tenantId = t.id;
  seeded.learnerId = learner.id;
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  if (seeded.learnerId) {
    await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${seeded.learnerId}`);
    await db.execute(sql`DELETE FROM homework_sessions WHERE learner_id = ${seeded.learnerId}`);
    await db.execute(sql`DELETE FROM homework_assignments WHERE learner_id = ${seeded.learnerId}`);
    await db.execute(sql`DELETE FROM learners WHERE id = ${seeded.learnerId}`);
    await db.execute(sql`DELETE FROM users WHERE tenant_id = ${seeded.tenantId}`);
    await db.execute(sql`DELETE FROM tenants WHERE id = ${seeded.tenantId}`);
  }
  if (db && closeDb) await closeDb(db);
});

/** A real homework_assignments + homework_sessions pair and its runtime record. */
async function seedSession(opts: { worked: boolean }) {
  const { homeworkAssignments, homeworkSessions } = await import("@aivo/db");
  const [assignment] = await db
    .insert(homeworkAssignments)
    .values({ learnerId: seeded.learnerId, subject: "math", homeworkMode: "STANDARD", status: "IN_PROGRESS" } as any)
    .returning();
  const [session] = await db
    .insert(homeworkSessions)
    .values({ homeworkAssignmentId: assignment.id, learnerId: seeded.learnerId } as any)
    .returning();
  const record = {
    id: session.id as string,
    assignmentId: assignment.id as string,
    learnerId: seeded.learnerId,
    tenantId: seeded.tenantId,
    subject: "math",
    topic: "Fractions worksheet for Maya",
    tutorSlug: "nova",
    lmsAssignmentId: randomUUID(),
    profile: { functioningLevel: "EMERGING", accommodations: ["extended_time"], sensoryProfile: { noise: "low" } },
    stepState: { currentStep: "complete", history: opts.worked ? ["understand", "plan"] : [] },
    events: [{ at: new Date().toISOString(), eventType: "session_complete" }],
    problems: opts.worked
      ? [
          { id: "p1", prompt: "What is 1/2 + 1/4?", skill: "math.frac", attempted: true, correct: true },
          { id: "p2", prompt: "What is 1/3 + 1/3?", skill: "math.frac", attempted: true, correct: false },
        ]
      : [{ id: "p1", prompt: "What is 1/2 + 1/4?", attempted: false }],
  };
  return record;
}

async function outboxFor(sessionId: string): Promise<any[]> {
  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db
    .select()
    .from(adaptiveEventOutbox)
    .where(eq(adaptiveEventOutbox.idempotencyKey, `lms:homework.session.completed:${sessionId}`));
}

async function sessionRow(sessionId: string): Promise<any> {
  const { homeworkSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId));
  return row;
}

/** The real db, except every transaction's outbox insert throws. */
async function outboxFailingDb(real: any): Promise<any> {
  const { getTableName } = await import("drizzle-orm");
  const wrapTx = (tx: any) =>
    new Proxy(tx, {
      get(target, prop) {
        if (prop === "insert") {
          return (table: any) => {
            if (getTableName(table) === "adaptive_event_outbox") throw new Error("synthetic outbox failure");
            return target.insert(table);
          };
        }
        const v = target[prop];
        return typeof v === "function" ? v.bind(target) : v;
      },
    });
  return new Proxy(real, {
    get(target, prop) {
      if (prop === "transaction") return (fn: (tx: any) => Promise<unknown>) => target.transaction((tx: any) => fn(wrapTx(tx)));
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}

test("IX04 homework DB: completion + completion-only LMS row commit together; an outbox failure commits neither; a replay adds nothing", { skip: SKIP }, async () => {
  const record = await seedSession({ worked: true });
  const owner = { tenantId: seeded.tenantId, learnerId: seeded.learnerId };

  await assert.rejects(hw.persistCompletedHomeworkSession(await outboxFailingDb(db), record, owner), /synthetic outbox failure/);
  assert.equal((await sessionRow(record.id)).endedAt, null, "no completed session without its LMS event");
  assert.equal((await outboxFor(record.id)).length, 0);

  await hw.persistCompletedHomeworkSession(db, record, owner);
  const done = await sessionRow(record.id);
  assert.ok(done.endedAt instanceof Date, "session completed");
  const rows = await outboxFor(record.id);
  assert.equal(rows.length, 1);
  const row = rows[0];
  assert.equal(row.audience, "integration-svc");
  assert.equal(row.targetPath, "/internal/lms/events");
  assert.equal(row.sourceService, "homework-svc");
  assert.equal(row.eventType, "homework.session.completed");
  assert.equal(row.aggregateType, "homework_session");
  assert.equal(row.tenantId, seeded.tenantId);
  assert.equal(row.learnerId, seeded.learnerId);
  assert.equal(row.status, "pending");
  const p = row.payload;
  assert.deepEqual(Object.keys(p).sort(), ["activity", "completion", "eventType", "learnerId", "occurredAt", "schema", "sourceEventId", "tenantId"]);
  assert.deepEqual(p.activity, { homeworkAssignmentId: record.assignmentId, tutorSlug: "nova", lmsAssignmentId: record.lmsAssignmentId });
  assert.equal(p.completion, "completed");
  const keys = allKeys(p);
  for (const k of FORBIDDEN) assert.ok(!keys.includes(k), `${k} must not reach an LMS: ${JSON.stringify(p)}`);
  assert.ok(!JSON.stringify(p).includes("Maya"), "no topic / problem text");

  // Replay (step → complete, then /complete) — the real unique key holds.
  await hw.persistCompletedHomeworkSession(db, record, owner);
  assert.equal((await outboxFor(record.id)).length, 1, "idempotent per session");
});

test("IX04 homework DB: a session completed with no work completes but enqueues no LMS row", { skip: SKIP }, async () => {
  const record = await seedSession({ worked: false });
  await hw.persistCompletedHomeworkSession(db, record, { tenantId: seeded.tenantId, learnerId: seeded.learnerId });
  assert.ok((await sessionRow(record.id)).endedAt instanceof Date, "the session still completes in AIVO");
  assert.equal((await outboxFor(record.id)).length, 0, "no work → nothing posts");
});

test("IX04 homework DB: the drain retries an intake 500 durably and delivers on the next pass", { skip: SKIP }, async () => {
  const record = await seedSession({ worked: true });
  await hw.persistCompletedHomeworkSession(db, record, { tenantId: seeded.tenantId, learnerId: seeded.learnerId });
  process.env.INTEGRATION_SVC_URL = "http://integration.test:3068";
  process.env.INTERNAL_SERVICE_TOKEN = "ix04-test-token";
  const key = `lms:homework.session.completed:${record.id}`;
  const bodies: unknown[] = [];
  let status = 500;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    if (headers["x-idempotency-key"] === key) bodies.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify(status === 200 ? { matched: 0, recorded: 0 } : { error: "boom" }), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  await drain.drainHomeworkOutboxOnce(db);
  let [row] = await outboxFor(record.id);
  assert.equal(row.status, "failed", "a 500 is retried, never dead-lettered");
  assert.equal(row.attempts, 1);

  const { adaptiveEventOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  await db.update(adaptiveEventOutbox).set({ nextAttemptAt: new Date(Date.now() - 1000) }).where(eq(adaptiveEventOutbox.id, row.id));
  status = 200;
  await drain.drainHomeworkOutboxOnce(db);
  [row] = await outboxFor(record.id);
  assert.equal(row.status, "delivered");
  assert.equal(row.attempts, 2);
  assert.ok(bodies.length >= 2);
  for (const body of bodies) assert.deepEqual(body, row.payload, "the body IS the allowlisted payload");
});
