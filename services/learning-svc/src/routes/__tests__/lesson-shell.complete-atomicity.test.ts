/**
 * F05 — lesson-shell completion is ATOMIC: the status claim and every
 * same-DB learning effect (brain fold command, policy outcome, mastery
 * signals/observations outbox rows, scaffold command, engagement, summary)
 * share ONE transaction.
 *
 *   - CRASH BETWEEN WRITES: an outbox enqueue failure aborts the whole
 *     transaction — the session stays IN_PROGRESS, the route 500s, and
 *     NOTHING is committed (the pre-fix path returned 200 and silently
 *     lost the signals forever);
 *   - RETRY AFTER PARTIAL FAILURE: the client retry re-runs every effect
 *     and commits each exactly once under the deterministic idempotency
 *     keys (`brain-cmd:mastery-fold:<sessionId>:<subject>`,
 *     `brain-cmd:scaffold:<sessionId>`, `mastery-signals:<sessionId>`,
 *     `mastery-observations:<sessionId>:<learnerId>`);
 *   - DUPLICATE / OUT-OF-ORDER COMPLETION: an already-COMPLETED row replays
 *     the summary response with ZERO writes, and losing the claim race
 *     (concurrent completion) commits no effect rows from the loser.
 *
 * Table-dispatching fake-db harness (sessions.degraded.test.ts pattern)
 * with REAL transaction semantics: writes stage in the tx and only reach
 * the committed log when the callback resolves.
 */

process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
// Exercise the flag-gated BKT observation row too.
process.env.AIVO_MASTERY_MODEL_ENABLED = "1";

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  composeLesson,
  deriveAdaptationProfile,
  initShellState,
  selectLesson,
  type LessonShellState,
} from "@aivo/lesson-shell";

const LEARNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_ID = "00000000-0000-4000-8000-000000000000";
const SESSION_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const INTERNAL_HEADERS = {
  "x-internal-service": "learning-svc-test",
  "x-service-token": "test-internal-token",
  "content-type": "application/json",
} as const;

let registerLessonShellRoutes: (app: FastifyInstance, db: any) => void;
before(async () => {
  ({ registerLessonShellRoutes } = await import("../lesson-shell.js"));
});

const tableName = (t: unknown): string => {
  const sym = Object.getOwnPropertySymbols(t as object).find((s) => String(s).includes("Name"));
  return (sym ? (t as any)[sym] : (t as any)?._?.name ?? "") as string;
};

/** A real composed Nova lesson + a played-through state with graded outcomes. */
function buildShellSession() {
  const startedAt = new Date("2026-03-01T10:00:00Z");
  const adaptation = deriveAdaptationProfile({
    learnerTenantId: TENANT_ID,
    tutorSlug: "nova",
    brain: null as never,
    baseline: null,
    gradeLevel: "3",
  });
  const selection = selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson", recentTemplateIds: [] })!;
  const composed = composeLesson({ template: selection.template, adaptation, mode: "lesson" });
  const scored = composed.lesson.steps.filter((s) => ["mcq", "order", "speak", "draw", "type"].includes(s.kind));
  const state: LessonShellState = {
    ...initShellState({ now: startedAt, mode: "lesson", masteryStart: 50 }),
    stars: 2,
    outcomes: scored.slice(0, 2).map((step, i) => ({
      stepId: step.id,
      kind: step.kind,
      stage: step.stage,
      result: i === 0 ? ("correct" as const) : ("support" as const),
      attempts: i + 1,
      hintsUsed: i,
      masteryDelta: i === 0 ? 8 : 2,
      starsDelta: i === 0 ? 1 : 0,
      response: {},
      isCheck: false,
      skillCode: composed.lesson.skillCode,
      answeredAt: new Date(startedAt.getTime() + (i + 1) * 60_000).toISOString(),
    })),
  };
  return {
    lesson: composed.lesson,
    sessionData: {
      lessonShell: {
        lesson: composed.lesson,
        state,
        renderProfile: adaptation.renderProfile,
        adaptation,
        tutorSlug: "nova",
        mode: "lesson",
        templateId: composed.templateId,
        lessonVersion: composed.lessonVersion,
        composer: composed.composer,
        selectionRationale: "test",
      },
    },
    startedAt,
  };
}

interface RecordedWrite {
  kind: "insert" | "update";
  table: string;
  values?: any;
}

/**
 * Fake drizzle handle with REAL transaction semantics: writes made through
 * the tx handle stage into a buffer that reaches `committed` only when the
 * callback resolves; a throw discards the stage (rollback). The
 * lesson_sessions status flip is applied to the fake row only when a claim
 * that RETURNED a row commits.
 */
function makeDb(opts: {
  status?: string;
  failOutboxInserts?: number;
  claimReturnsEmpty?: boolean;
  failProfileReads?: boolean;
} = {}) {
  const shell = buildShellSession();
  const sessionRow: Record<string, any> = {
    id: SESSION_ID,
    tenantId: TENANT_ID,
    learnerId: LEARNER_ID,
    subject: "Mathematics",
    tutorSku: "ADDON_TUTOR_MATH",
    status: opts.status ?? "IN_PROGRESS",
    completedAt: opts.status === "COMPLETED" ? new Date("2026-03-01T10:02:00Z") : null,
    startedAt: shell.startedAt,
    sessionData: shell.sessionData,
    masteryAfter: {},
    contentSource: null,
    generationMode: null,
    fallbackReason: null,
    curriculumProvenance: null,
  };
  const brainRow = { id: "brain-1", masteryLevels: { math: 40 }, scaffoldLevels: {}, version: 1 };
  const committed: RecordedWrite[] = [];
  let failuresLeft = opts.failOutboxInserts ?? 0;
  let winnerRow: Record<string, any> | null = null;

  const rowsFor = (name: string): any[] => {
    if (name === "learner_adaptive_profiles" && opts.failProfileReads) {
      throw new Error("synthetic profile read failure");
    }
    if (name === "lesson_sessions") return [winnerRow ?? sessionRow];
    if (name === "learners")
      return [{ tenantId: TENANT_ID, name: "Maya Atomic", gradeLevel: "3", curriculumAlignment: {} }];
    if (name === "brain_states") return [brainRow];
    return [];
  };

  function makeHandle(sink: RecordedWrite[], isTx: boolean) {
    return {
      // The completion route reads the discovery release gate
      // (discovery_brain_gate via readDiscoveryRelease) before touching the
      // shell; this learner is not registry-managed, so the gate is open.
      execute: async () => [
        { managed: false, active_revision_id: null, active_profile_version: null, brain_id: null },
      ],
      select() {
        return {
          from: (table: unknown) => {
            const rows = rowsFor(tableName(table));
            const chain: any = {
              where: () => chain,
              leftJoin: () => chain,
              orderBy: () => chain,
              // C04: the completion claim re-reads the session row under
              // SELECT … FOR UPDATE inside the transaction.
              for: () => chain,
              limit: async () => rows,
              then: (resolve: (v: unknown) => void) => resolve(rows),
            };
            return chain;
          },
        };
      },
      insert(table: unknown) {
        const name = tableName(table);
        return {
          values(v: unknown) {
            if (name === "adaptive_event_outbox" && failuresLeft > 0) {
              failuresLeft -= 1;
              throw new Error("synthetic outbox failure");
            }
            sink.push({ kind: "insert", table: name, values: v });
            const done: any = {
              returning: async () => [{ id: "row-1" }],
              then: (resolve: (v: unknown) => void) => resolve(undefined),
            };
            return {
              ...done,
              onConflictDoNothing: () => done,
            };
          },
        };
      },
      update(table: unknown) {
        const name = tableName(table);
        return {
          set(v: any) {
            sink.push({ kind: "update", table: name, values: v });
            const claimHit =
              name === "lesson_sessions" &&
              v?.status === "COMPLETED" &&
              sessionRow.status !== "COMPLETED" &&
              !opts.claimReturnsEmpty;
            const chain: any = {
              returning: async () => (claimHit ? [{ id: SESSION_ID }] : name === "lesson_sessions" ? [] : [{ id: "row-1" }]),
              then: (resolve: (v: unknown) => void) => resolve(undefined),
            };
            if (claimHit && isTx) {
              // Applied on commit (see transaction()).
              (chain as any).__claim = true;
            }
            return { where: () => chain };
          },
        };
      },
      delete(table: unknown) {
        sink.push({ kind: "insert", table: tableName(table) });
        return { where: async () => undefined };
      },
    };
  }

  const db: any = makeHandle(committed, false);
  db.transaction = async (fn: (tx: unknown) => Promise<any>) => {
    const staged: RecordedWrite[] = [];
    const tx: any = makeHandle(staged, true);
    tx.transaction = db.transaction;
    const result = await fn(tx); // a throw discards `staged` (rollback)
    committed.push(...staged);
    const claim = staged.find(
      (w) => w.kind === "update" && w.table === "lesson_sessions" && w.values?.status === "COMPLETED",
    );
    if (claim && !opts.claimReturnsEmpty && result?.claimed !== false) {
      Object.assign(sessionRow, claim.values);
    } else if (opts.claimReturnsEmpty) {
      winnerRow = { ...sessionRow, status: "COMPLETED", completedAt: new Date("2026-03-01T10:02:00Z") };
    }
    return result;
  };
  return { db, committed, sessionRow, disarm: () => { failuresLeft = 0; } };
}

async function buildApp(db: any): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerLessonShellRoutes(app, db);
  await app.ready();
  return app;
}

const complete = (app: FastifyInstance) =>
  app.inject({
    method: "POST",
    url: `/api/learning/lesson-shell/${SESSION_ID}/complete`,
    headers: INTERNAL_HEADERS,
    payload: {},
  });

const outboxKeys = (writes: RecordedWrite[]) =>
  writes
    .filter((w) => w.kind === "insert" && w.table === "adaptive_event_outbox")
    .map((w) => w.values.idempotencyKey as string);

describe("F05: lesson-shell completion is one transaction", () => {
  it("returns a retryable 503 without claiming completion when profile authority is unavailable", async () => {
    const { db, committed, sessionRow } = makeDb({ failProfileReads: true });
    const app = await buildApp(db);
    try {
      const res = await complete(app);
      assert.equal(res.statusCode, 503, res.payload);
      assert.deepEqual(res.json(), {
        error: "profile_temporarily_unavailable",
        code: "profile_temporarily_unavailable",
        retryable: true,
      });
      assert.equal(sessionRow.status, "IN_PROGRESS");
      assert.equal(committed.length, 0);
    } finally {
      await app.close();
    }
  });

  it("CRASH BETWEEN WRITES: an outbox failure aborts the claim (500, still IN_PROGRESS, nothing committed) and the retry commits every effect exactly once", async () => {
    const { db, committed, sessionRow, disarm } = makeDb({ failOutboxInserts: 1 });
    const app = await buildApp(db);
    try {
      const crash = await complete(app);
      assert.equal(crash.statusCode, 500, crash.payload);
      assert.equal(sessionRow.status, "IN_PROGRESS", "the claim rolled back with the failed effect");
      assert.equal(
        committed.filter((w) => w.table === "lesson_sessions" && w.values?.status === "COMPLETED").length,
        0,
        "no COMPLETED update escaped the aborted transaction",
      );
      assert.equal(outboxKeys(committed).length, 0, "no partial outbox rows escaped");
      assert.equal(committed.filter((w) => w.table === "lesson_session_summaries").length, 0);
      assert.equal(committed.filter((w) => w.table === "adaptive_policy_outcomes").length, 0);

      // RETRY: same request, failure gone — everything lands exactly once.
      disarm();
      const retry = await complete(app);
      assert.equal(retry.statusCode, 200, retry.payload);
      assert.equal(retry.json().status, "COMPLETED");
      assert.equal(retry.json().learnerRecognition.receipt.completedAt, sessionRow.completedAt.toISOString());
      assert.ok(retry.json().summary, "summary present on the retry response");
      assert.equal(sessionRow.status, "COMPLETED");

      const keys = outboxKeys(committed);
      assert.deepEqual(
        [...keys].sort(),
        [
          `brain-cmd:mastery-fold:${SESSION_ID}:math`,
          `brain-cmd:scaffold:${SESSION_ID}`,
          // BX04: the one lesson-completion reward event, committed with the claim.
          `lesson-completed:${SESSION_ID}`,
          // IX04: the LMS activity event rides the same transaction.
          `lms:learning.lesson_completed:${SESSION_ID}`,
          `mastery-observations:${SESSION_ID}:${LEARNER_ID}`,
          `mastery-signals:${SESSION_ID}`,
          // IEP-01: the mastery event for iep-svc, one per moved skill that
          // sits in a serving graph (this lesson's one skill), in the same
          // transaction.
          `mastery-updated:${SESSION_ID}:ccss-math.3.NF.A.1`,
        ].sort(),
        "every deterministic effect key committed exactly once",
      );
      assert.equal(
        committed.filter((w) => w.table === "lesson_sessions" && w.values?.status === "COMPLETED").length,
        1,
        "exactly one committed claim",
      );
      assert.equal(committed.filter((w) => w.table === "lesson_session_summaries").length, 1);
      assert.equal(committed.filter((w) => w.table === "adaptive_policy_outcomes").length, 1);
      assert.equal(
        committed.filter((w) => w.table === "learner_milestones").length,
        1,
        "engagement milestone committed with the claim (was silently lost before)",
      );
      // The fold command carries the SERVER-graded evidence, source lesson_shell.
      const fold = committed.find(
        (w) => w.table === "adaptive_event_outbox" && w.values.idempotencyKey === `brain-cmd:mastery-fold:${SESSION_ID}:math`,
      )!;
      assert.equal(fold.values.payload.payload.source, "lesson_shell");
      assert.equal(fold.values.payload.payload.attempted, 2);
      assert.equal(fold.values.payload.payload.correct, 1);
    } finally {
      await app.close();
    }
  });

  it("DUPLICATE COMPLETION: an already-COMPLETED session replays the summary with ZERO writes", async () => {
    const { db, committed } = makeDb({ status: "COMPLETED" });
    const app = await buildApp(db);
    try {
      const res = await complete(app);
      assert.equal(res.statusCode, 200, res.payload);
      assert.equal(res.json().status, "COMPLETED");
      assert.ok(res.json().summary);
      assert.equal(committed.length, 0, "a replay performs no write at all");
    } finally {
      await app.close();
    }
  });

  it("OUT-OF-ORDER / CONCURRENT COMPLETION: losing the claim race commits no effect rows and still answers the replay shape", async () => {
    const { db, committed, sessionRow } = makeDb({ claimReturnsEmpty: true });
    const app = await buildApp(db);
    try {
      const res = await complete(app);
      assert.equal(res.statusCode, 200, res.payload);
      assert.equal(res.json().status, "COMPLETED");
      assert.equal(sessionRow.status, "IN_PROGRESS", "the fake winner owns the flip, not the loser");
      assert.equal(outboxKeys(committed).length, 0, "the losing branch enqueued nothing");
      assert.equal(committed.filter((w) => w.table === "lesson_session_summaries").length, 0);
      assert.equal(committed.filter((w) => w.table === "adaptive_policy_outcomes").length, 0);
      assert.equal(committed.filter((w) => w.table === "learner_milestones").length, 0);
    } finally {
      await app.close();
    }
  });
});
