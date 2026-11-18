/**
 * CC-08 route-level proofs: the client cannot set mastery.
 *
 *   - POST /sessions/:id/complete with ANY client-mastery key → 400
 *     CLIENT_MASTERY_REJECTED before the session is even read (the fake DB
 *     throws on any select, proving the refusal precedes every read);
 *   - a v2 observation body with a tampered evidence hash → 400
 *     EVIDENCE_HASH_MISMATCH, no session write;
 *   - a v2 body built against different served content → 400
 *     STALE_CONTENT_VERSION;
 *   - POST /gradebook/update without a verified service identity → 403
 *     CLIENT_MASTERY_REJECTED, no gradebook write;
 *   - MALICIOUS-CLIENT correctness (CC-08 review P0): a legacy count-only
 *     body claiming 100/100, and a v2 body whose only item is unverifiable
 *     with an advisory `correct: true`, both complete for XP but produce NO
 *     fold command, NO mastery_after movement, NO gradebook / web-store
 *     write and NO recommendation signal; a v2 body with a server-gradable
 *     item is folded with the SERVER's verdict (client says right, key says
 *     wrong → 0/1, source server_verified); AIVO_LEGACY_COMPLETION_COUNTS=deny
 *     refuses the legacy body before any read;
 *   - the REAL WEB WIRE BODY (review-2 P0): the exact output of apps/web
 *     `buildCompletionRequestBody(stats, buildCompletionObservationPayload(…))`
 *     — the observation PLUS `beatsCompleted`/`beatsTotal` — is loaded from
 *     the web source tree and completes with 200 (the strict contract is
 *     applied to the split-off observation, never to the whole body);
 *   - the REAL STAGE PLAN (F05): server-keyed recall beats grade against
 *     the key this service holds (keys never on the wire —
 *     redactStagePlanForClient), the dignity-first self-rating stays
 *     ungraded, and a plan whose content yields no key completes with
 *     `servedGradableItems: 0` and derives NO mastery — honest even when
 *     the client claims `correct: true`.
 *
 * Same harness as sessions.degraded.test.ts (Fastify + a table-dispatching
 * fake db; the routes are registered directly). Every v2 body here carries
 * the beat counts exactly like the real client.
 */

process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "test-internal-token";
process.env.AIVO_FEATURE_PROBLEM_SESSION_LEDGER = "false";

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import {
  computeContentVersion,
  computeObservationEvidenceHash,
} from "@aivo/aivo-intelligence-contracts";
import { buildStagePlan, redactStagePlanForClient } from "../../services/stageplan-builder.js";

/**
 * The REAL web payload builder, loaded from the apps/web source tree (tsx
 * compiles it; it is React-free and imports only the contracts package).
 * A dynamic, computed import keeps it out of learning-svc's tsc program.
 */
type WebBuilder = {
  buildCompletionObservationPayload: (input: {
    sessionId: string;
    attemptId: string;
    contentVersion: string;
    curriculumVersionId?: string | null;
    startedAt: string;
    completedAt: string;
    activeMs: number;
    captures: Array<Record<string, unknown>>;
  }) => Record<string, unknown>;
  buildCompletionRequestBody: (
    stats: { beatsCompleted: number; beatsTotal: number; correctAnswers?: number; attemptedAnswers?: number },
    observation?: Record<string, unknown>,
  ) => Record<string, unknown>;
};
async function loadWebBuilder(): Promise<WebBuilder> {
  const url = new URL("../../../../../apps/web/src/lib/tutor-stage/completionObservation.ts", import.meta.url);
  return (await import(url.href)) as WebBuilder;
}

const LEARNER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TENANT_ID = "00000000-0000-4000-8000-000000000000";
const SESSION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const INTERNAL_HEADERS = {
  "x-internal-service": "learning-svc-test",
  "x-service-token": "test-internal-token",
  "content-type": "application/json",
} as const;

const SERVED_BEATS = [
  { id: "teach-1", type: "teach", surface: { type: "voice_response" } },
  { id: "check-1", type: "interaction", surface: { type: "choice_grid", choices: [{ id: "a", correct: false }, { id: "b", correct: true }] } },
];

let registerSessionRoutes: (app: FastifyInstance, db: any) => void;
before(async () => {
  ({ registerSessionRoutes } = await import("../sessions.js"));
});

/**
 * Table-dispatching fake: `lessonSessions` selects return the served session,
 * `learners` selects return the tenant row, everything else is empty. Every
 * write is recorded; `throwOnRead` proves a refusal happened before any read.
 */
const tableName = (t: unknown): string => {
  const sym = Object.getOwnPropertySymbols(t as object).find((s) => String(s).includes("Name"));
  return (sym ? (t as any)[sym] : (t as any)?._?.name ?? "") as string;
};

function makeDb(opts: { throwOnRead?: boolean; brainRow?: Record<string, unknown>; beats?: unknown[] } = {}) {
  const writes: Array<{ kind: string; table: unknown; values?: unknown }> = [];
  const session = {
    id: SESSION_ID,
    tenantId: TENANT_ID,
    learnerId: LEARNER_ID,
    subject: "Mathematics",
    tutorSku: "ADDON_TUTOR_MATH",
    status: "IN_PROGRESS",
    startedAt: new Date("2026-03-01T10:00:00Z"),
    functioningLevel: "STANDARD",
    masteryAfter: {},
    brainContextSnapshot: { mastery_levels: {} },
    sessionData: { stagePlan: { beats: opts.beats ?? SERVED_BEATS, title: "Fractions" } },
    curriculumVersionId: null,
    curriculumObjectiveIds: [],
  };
  const db = {
    select() {
      if (opts.throwOnRead) throw new Error("DB read attempted before refusal");
      return {
        from: (table: unknown) => {
          const name = tableName(table);
          const rows =
            name === "lesson_sessions"
              ? [session]
              : name === "learners"
                ? [{ tenantId: TENANT_ID }]
                : name === "brain_states" && opts.brainRow
                  ? [opts.brainRow]
                  : [];
          const chain: any = {
            where: () => chain,
            orderBy: () => chain,
            // Completion locks the bound plan-task occurrence row
            // (`.for("update")`); no occurrence is bound here.
            for: () => chain,
            limit: async () => rows,
            then: (resolve: (v: unknown) => void) => resolve(rows),
          };
          return chain;
        },
      };
    },
    insert(table: unknown) {
      return {
        values(v: unknown) {
          writes.push({ kind: "insert", table, values: v });
          const chain: any = {
            onConflictDoNothing: () => ({ returning: async () => [{ id: "row-1" }] }),
            returning: async () => [{ id: "row-1" }],
            then: (resolve: (v: unknown) => void) => resolve(undefined),
          };
          return chain;
        },
      };
    },
    update(table: unknown) {
      return {
        set(v: unknown) {
          writes.push({ kind: "update", table, values: v });
          // The completion claim chains `.where(...).returning(...)` (F05
          // atomic claim); a fake session is always claimable.
          const chain: any = {
            returning: async () => [{ id: SESSION_ID }],
            then: (resolve: (v: unknown) => void) => resolve(undefined),
          };
          return { where: () => chain };
        },
      };
    },
    delete(table: unknown) {
      writes.push({ kind: "delete", table });
      return { where: async () => undefined };
    },
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  } as any;
  return { db, writes };
}

async function buildApp(db: any): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerSessionRoutes(app, db);
  await app.ready();
  return app;
}

function v2Body(overrides: Record<string, unknown> = {}) {
  const base = {
    contractVersion: "2",
    attemptId: "attempt-route-0001-aaaaaaaa",
    sessionId: SESSION_ID,
    contentVersion: computeContentVersion(SERVED_BEATS),
    curriculumVersionId: null,
    timings: { startedAt: "2026-03-01T10:00:05Z", completedAt: "2026-03-01T10:10:00Z", activeMs: 300_000 },
    observations: [
      { itemId: "check-1", responseKind: "choice", responseKey: "b", correct: true, responseMs: 8_200, capturedAt: "2026-03-01T10:04:10Z" },
    ],
    ...overrides,
  };
  // Like the real client: the beat counts travel NEXT TO the observation
  // (they are not part of the hashed evidence body).
  return { beatsCompleted: 2, beatsTotal: 2, ...base, evidenceHash: computeObservationEvidenceHash(base as never) };
}

describe("CC-08: the client cannot set mastery (learning-svc routes)", () => {
  it("refuses masteryUpdates on /complete before any DB read (400 CLIENT_MASTERY_REJECTED)", async () => {
    const { db, writes } = makeDb({ throwOnRead: true });
    const app = await buildApp(db);
    try {
      for (const payload of [
        { masteryUpdates: { math: 1 } },
        { beatsCompleted: 3, beatsTotal: 3, masteryScore: 100 },
        { ...v2Body(), masteryLevels: { math: 1 } },
      ]) {
        const res = await app.inject({
          method: "POST",
          url: `/api/learning/sessions/${SESSION_ID}/complete`,
          headers: INTERNAL_HEADERS,
          payload,
        });
        assert.equal(res.statusCode, 400, res.payload);
        assert.equal(res.json().reasonCode, "CLIENT_MASTERY_REJECTED");
      }
      assert.equal(writes.length, 0);
    } finally {
      await app.close();
    }
  });

  it("refuses a tampered v2 body (400 EVIDENCE_HASH_MISMATCH) with no session write", async () => {
    const { db, writes } = makeDb();
    const app = await buildApp(db);
    try {
      const body = v2Body();
      (body.observations as Array<{ correct: boolean }>)[0]!.correct = false; // edited after hashing
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: body,
      });
      assert.equal(res.statusCode, 400, res.payload);
      assert.equal(res.json().reasonCode, "EVIDENCE_HASH_MISMATCH");
      assert.equal(writes.filter((w) => w.kind === "update").length, 0);
    } finally {
      await app.close();
    }
  });

  it("refuses a v2 body built against other content (400 STALE_CONTENT_VERSION)", async () => {
    const { db, writes } = makeDb();
    const app = await buildApp(db);
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: v2Body({ contentVersion: `cv1:${"f".repeat(64)}` }),
      });
      assert.equal(res.statusCode, 400, res.payload);
      assert.equal(res.json().reasonCode, "STALE_CONTENT_VERSION");
      assert.equal(writes.filter((w) => w.kind === "update").length, 0);
    } finally {
      await app.close();
    }
  });

  it("refuses an unknown served item (400 UNKNOWN_ITEM)", async () => {
    const { db } = makeDb();
    const app = await buildApp(db);
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: v2Body({
          observations: [{ itemId: "check-77", responseKind: "choice", responseKey: "b", correct: true, responseMs: 8_200, capturedAt: "2026-03-01T10:04:10Z" }],
        }),
      });
      assert.equal(res.statusCode, 400, res.payload);
      assert.equal(res.json().reasonCode, "UNKNOWN_ITEM");
    } finally {
      await app.close();
    }
  });

  /** Writes that would mean "mastery moved": fold command, gradebook, web store, signals. */
  function masteryWrites(writes: Array<{ kind: string; table: unknown; values?: unknown }>) {
    const owner = writes.filter((w) => {
      const v = w.values as { eventType?: string; payload?: { commandType?: string } } | undefined;
      return v?.eventType === "owner.command" && v.payload?.commandType === "brain.mastery_projection.fold";
    });
    const signals = writes.filter((w) => {
      const v = w.values as { eventType?: string } | undefined;
      return v?.eventType === "learning.mastery_signals" || v?.eventType === "learning.mastery_observations";
    });
    const projections = writes.filter((w) =>
      ["gradebook_entries", "web_skill_masteries", "web_mastery_maps"].includes(tableName(w.table)),
    );
    // The atomic claim (F05) splits the session write in two: the claim
    // (status flip) and the values update carrying masteryAfter/sessionData.
    const sessionUpdates = writes
      .filter((w) => w.kind === "update" && tableName(w.table) === "lesson_sessions")
      .map((w) => w.values as { masteryAfter?: unknown; status?: string; sessionData?: unknown })
      .filter((v) => v.masteryAfter !== undefined);
    return { owner, signals, projections, sessionUpdates };
  }

  it("MALICIOUS CLIENT: a legacy count-only body claiming 100/100 completes for XP but moves NO mastery", async () => {
    const { db, writes } = makeDb({ brainRow: { id: "brain-1", masteryLevels: { math: 40 } } });
    const app = await buildApp(db);
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: { beatsCompleted: 2, beatsTotal: 2, correctAnswers: 100, attemptedAnswers: 100 },
      });
      assert.equal(res.statusCode, 200, res.payload);
      assert.equal(res.json().status, "COMPLETED");
      assert.equal(res.json().observation, undefined); // legacy body: no observation receipt
      const w = masteryWrites(writes);
      assert.equal(w.owner.length, 0, "no brain.mastery_projection.fold command for client-claimed counts");
      assert.equal(w.projections.length, 0, "no gradebook / web-store write");
      assert.equal(w.signals.length, 0, "no recommendation / BKT signal");
      assert.equal(w.sessionUpdates.length, 1);
      assert.deepEqual(w.sessionUpdates[0]!.masteryAfter, {}, "mastery_after unchanged");
      // A second identical claim on the same (still IN_PROGRESS in the fake) session: still nothing.
      const again = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: { beatsCompleted: 2, beatsTotal: 2, correctAnswers: 100, attemptedAnswers: 100 },
      });
      assert.equal(again.statusCode, 200);
      assert.equal(masteryWrites(writes).owner.length, 0);
    } finally {
      await app.close();
    }
  });

  it("MALICIOUS CLIENT: a v2 body whose only item is unverifiable with correct:true moves NO mastery", async () => {
    const { db, writes } = makeDb({ brainRow: { id: "brain-1", masteryLevels: { math: 40 } } });
    const app = await buildApp(db);
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: v2Body({
          observations: [
            // teach-1 is a voice_response surface — no answer key → unverifiable
            { itemId: "teach-1", responseKind: "voice", correct: true, responseMs: 9_000, capturedAt: "2026-03-01T10:03:00Z" },
          ],
        }),
      });
      assert.equal(res.statusCode, 200, res.payload);
      const receipt = res.json().observation;
      assert.equal(receipt.accepted, true);
      assert.equal(receipt.verifiedItems, 0);
      assert.equal(receipt.unverifiableItems, 1);
      assert.equal(receipt.masteryDerived, false);
      const w = masteryWrites(writes);
      assert.equal(w.owner.length, 0, "no fold for client_reported evidence");
      assert.equal(w.projections.length, 0);
      assert.equal(w.signals.length, 0);
      assert.deepEqual(w.sessionUpdates[0]!.masteryAfter, {});
      // The accepted observation records that mastery was NOT derived from it.
      const sessionData = (w.sessionUpdates[0] as { sessionData: { completionObservation: Record<string, unknown> } }).sessionData;
      assert.equal(sessionData.completionObservation.masteryDerived, false);
      assert.equal(sessionData.completionObservation.correctnessSource, null);
      assert.equal(sessionData.completionObservation.engagementCountsSource, "client_reported");
    } finally {
      await app.close();
    }
  });

  it("SERVER VERDICT WINS: a v2 item the server can grade is folded with the server's answer, never the client's", async () => {
    const { db, writes } = makeDb({ brainRow: { id: "brain-1", masteryLevels: { math: 40 } } });
    const app = await buildApp(db);
    try {
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: v2Body({
          observations: [
            // client claims correct, but "a" is the WRONG choice on the served key
            { itemId: "check-1", responseKind: "choice", responseKey: "a", correct: true, responseMs: 8_200, capturedAt: "2026-03-01T10:04:10Z" },
          ],
        }),
      });
      assert.equal(res.statusCode, 200, res.payload);
      const receipt = res.json().observation;
      assert.equal(receipt.verifiedItems, 1);
      assert.equal(receipt.clientDisagreements, 1);
      assert.equal(receipt.masteryDerived, true);
      const w = masteryWrites(writes);
      assert.equal(w.owner.length, 1, "exactly one fold command");
      const payload = (w.owner[0]!.values as { payload: { payload: Record<string, unknown> } }).payload.payload;
      assert.equal(payload.correct, 0);
      assert.equal(payload.attempted, 1);
      assert.equal(payload.source, "server_verified");
      assert.equal(payload.subjectKey, "math");
      // The derived aggregate moved DOWN from the prior (40 → 30 on a 0/1 session), never up on the client's claim.
      assert.deepEqual(w.sessionUpdates[0]!.masteryAfter, { math: 30 });
      assert.ok(w.projections.length > 0, "server-derived movement reaches the projections");
    } finally {
      await app.close();
    }
  });

  it("AIVO_LEGACY_COMPLETION_COUNTS=deny refuses the count-only body before any read (400)", async () => {
    process.env.AIVO_LEGACY_COMPLETION_COUNTS = "deny";
    try {
      const { db, writes } = makeDb({ throwOnRead: true });
      const app = await buildApp(db);
      try {
        const res = await app.inject({
          method: "POST",
          url: `/api/learning/sessions/${SESSION_ID}/complete`,
          headers: INTERNAL_HEADERS,
          payload: { beatsCompleted: 2, beatsTotal: 2, correctAnswers: 2, attemptedAnswers: 2 },
        });
        assert.equal(res.statusCode, 400, res.payload);
        assert.equal(res.json().reasonCode, "OBSERVATION_CONTRACT_VERSION_UNSUPPORTED");
        assert.equal(writes.length, 0);
      } finally {
        await app.close();
      }
    } finally {
      delete process.env.AIVO_LEGACY_COMPLETION_COUNTS;
    }
  });

  it("REAL WEB WIRE BODY: the exact apps/web request body (observation + beat counts) completes with 200 and folds the server verdict", async () => {
    const web = await loadWebBuilder();
    const { db, writes } = makeDb({ brainRow: { id: "brain-1", masteryLevels: { math: 40 } } });
    const app = await buildApp(db);
    try {
      const observation = web.buildCompletionObservationPayload({
        sessionId: SESSION_ID,
        attemptId: "attempt-web-0001-aaaaaaaa",
        contentVersion: computeContentVersion(SERVED_BEATS),
        curriculumVersionId: null,
        startedAt: "2026-03-01T10:00:05.000Z",
        completedAt: "2026-03-01T10:10:00.000Z",
        activeMs: 300_000,
        captures: [
          { beatId: "teach-1", responseKind: "voice", responseMs: 9_000, capturedAt: "2026-03-01T10:03:00.000Z" },
          { beatId: "check-1", responseKind: "choice", responseKey: "b", correct: true, responseMs: 8_200, capturedAt: "2026-03-01T10:04:10.000Z" },
        ],
      });
      // useBeatRunner passes the runtime's own tally; the builder STRIPS it when an observation is present.
      const body = web.buildCompletionRequestBody(
        { beatsCompleted: 2, beatsTotal: 2, correctAnswers: 1, attemptedAnswers: 1 },
        observation,
      );
      assert.equal(body.beatsCompleted, 2);
      assert.equal(body.beatsTotal, 2);
      assert.equal("correctAnswers" in body, false, "client tally never travels next to an observation");
      assert.equal(body.contractVersion, "2");
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: body,
      });
      assert.equal(res.statusCode, 200, res.payload);
      const receipt = res.json().observation;
      assert.equal(receipt.accepted, true);
      assert.equal(receipt.servedGradableItems, 1);
      assert.equal(receipt.verifiedItems, 1);
      assert.equal(receipt.unverifiableItems, 1);
      assert.equal(receipt.masteryDerived, true);
      const w = masteryWrites(writes);
      assert.equal(w.owner.length, 1, "server-verified evidence reaches the owner as ONE fold command");
      const payload = (w.owner[0]!.values as { payload: { payload: Record<string, unknown> } }).payload.payload;
      assert.equal(payload.source, "server_verified");
      assert.equal(payload.subjectKey, "math");
      assert.equal(payload.canonicalSubjectKey, "math");
      // The beat counts fed the XP/quality signals, not mastery.
      const scoring = (w.sessionUpdates[0] as { sessionData: { scoringSignals: Record<string, unknown> } }).sessionData.scoringSignals;
      assert.equal(scoring.beatsCompleted, 2);
      assert.equal(scoring.beatsTotal, 2);
      // A byte-identical retry of the same wire body is an idempotent replay.
      const again = await app.inject({ method: "POST", url: `/api/learning/sessions/${SESSION_ID}/complete`, headers: INTERNAL_HEADERS, payload: body });
      assert.equal(again.statusCode, 200, again.payload);
      // (The fake session stays IN_PROGRESS with no prior completion, so the route re-adjudicates —
      // the point here is that the real body is never refused as an unrecognized-key violation.)
      assert.equal(again.json().observation.accepted, true);
    } finally {
      await app.close();
    }
  });

  it("REAL STAGE PLAN (keyed): recall items grade against the SERVER key, the self-rating stays ungraded, keys never reach the wire", async () => {
    const web = await loadWebBuilder();
    const plan = buildStagePlan(
      "# Fractions\n\nA fraction names equal parts of a whole.\n\nThe top number counts the parts you have.",
      { subject: "math", topic: "Fractions" },
    );
    // The generated content yields server-keyed recall beats…
    assert.ok(plan.grading.gradableBeatIds.length > 0, "recall beats carry server-held keys");
    assert.equal(plan.grading.rubricVersion, "recall-cloze/1");
    // …the dignity-first self-rating stays ungraded…
    const selfRating = plan.beats.find((b) => b.id === "check-1")!;
    assert.equal(selfRating.surface.choices!.every((c) => c.correct === undefined), true);
    // …and the WIRE projection carries no key anywhere.
    assert.doesNotMatch(JSON.stringify(redactStagePlanForClient(plan)), /"correct(Answer)?"|"gradingKey"|"grading"/);

    const beats = plan.beats as unknown[];
    const recallAnswer = (beat: (typeof plan.beats)[number], right: boolean) => {
      const choices = beat.surface.choices!;
      return (right ? choices.find((c) => c.correct === true) : choices.find((c) => c.correct === false))!.id;
    };
    const captureFor = (recallRight: boolean) =>
      plan.beats.map((b, i) => {
        const capturedAt = new Date(Date.parse("2026-03-01T10:01:00.000Z") + i * 60_000).toISOString();
        if (b.surface.type === "voice_response") return { beatId: b.id, responseKind: "voice", responseMs: 9_000, capturedAt };
        if (b.surface.type === "scratchpad") return { beatId: b.id, responseKind: "scratch_pad", responseMs: 20_000, capturedAt };
        if (b.id.startsWith("recall-")) {
          // The malicious client CLAIMS correct on a wrong pick — the key decides.
          return { beatId: b.id, responseKind: "choice", responseKey: recallAnswer(b, recallRight), correct: true, responseMs: 4_000, capturedAt };
        }
        // choice_grid self-rating: no key exists; a claimed correct:true must change nothing.
        return { beatId: b.id, responseKind: "choice", responseKey: "got_it", correct: true, responseMs: 3_000, capturedAt };
      });
    for (const recallRight of [true, false]) {
      const { db, writes } = makeDb({ beats, brainRow: { id: "brain-1", masteryLevels: { math: 40 } } });
      const app = await buildApp(db);
      try {
        const observation = web.buildCompletionObservationPayload({
          sessionId: SESSION_ID,
          attemptId: `attempt-stage-${recallRight ? "right" : "wrong"}-aaaaaaaa`,
          contentVersion: computeContentVersion(beats),
          curriculumVersionId: null,
          startedAt: "2026-03-01T10:00:05.000Z",
          completedAt: "2026-03-01T10:20:00.000Z",
          activeMs: 600_000,
          captures: captureFor(recallRight),
        });
        const body = web.buildCompletionRequestBody(
          { beatsCompleted: beats.length, beatsTotal: beats.length },
          observation,
        );
        const res = await app.inject({
          method: "POST",
          url: `/api/learning/sessions/${SESSION_ID}/complete`,
          headers: INTERNAL_HEADERS,
          payload: body,
        });
        assert.equal(res.statusCode, 200, res.payload);
        const receipt = res.json().observation;
        assert.equal(receipt.accepted, true);
        assert.equal(receipt.servedGradableItems, plan.grading.gradableBeatIds.length);
        assert.equal(receipt.verifiedItems, plan.grading.gradableBeatIds.length);
        assert.equal(receipt.masteryDerived, true, "server-keyed recall items derive mastery");
        const w = masteryWrites(writes);
        assert.equal(w.owner.length, 1, "exactly one fold command");
        const payload = (w.owner[0]!.values as { payload: { payload: Record<string, unknown> } }).payload.payload;
        assert.equal(payload.source, "server_verified");
        assert.equal(payload.attempted, plan.grading.gradableBeatIds.length);
        // The SERVER's verdict, never the claim: right picks fold up, wrong picks fold to 0.
        assert.equal(payload.correct, recallRight ? plan.grading.gradableBeatIds.length : 0);
        const masteryAfter = w.sessionUpdates[0]!.masteryAfter as Record<string, number>;
        if (recallRight) {
          assert.ok(masteryAfter.math! > 40, `mastery moved up on verified recall (${masteryAfter.math})`);
        } else {
          assert.ok(masteryAfter.math! < 40, `claimed-correct wrong picks fold DOWN (${masteryAfter.math})`);
        }
      } finally {
        await app.close();
      }
    }
  });

  it("UNGRADABLE STAGE PLAN: content yielding no key completes with ZERO gradable items and moves NO mastery (honest, never fabricated)", async () => {
    const web = await loadWebBuilder();
    // Too thin for a verifiable recall item — and a reduced profile never
    // gets text-recognition items at all (same ungraded outcome).
    const plan = buildStagePlan("Let's explore fractions.", { subject: "math", topic: "Fractions" });
    assert.deepEqual(plan.grading, { rubricVersion: null, gradableBeatIds: [] });
    assert.doesNotMatch(JSON.stringify(plan.beats), /"correct(Answer)?"/);
    assert.ok(plan.beats.some((b) => b.id === "check-1"));
    const beats = plan.beats as unknown[];
    const captures = plan.beats.map((b, i) => {
      const capturedAt = new Date(Date.parse("2026-03-01T10:01:00.000Z") + i * 60_000).toISOString();
      if (b.surface.type === "voice_response") return { beatId: b.id, responseKind: "voice", responseMs: 9_000, capturedAt };
      if (b.surface.type === "scratchpad") return { beatId: b.id, responseKind: "scratch_pad", responseMs: 20_000, capturedAt };
      // A malicious client may still CLAIM correct:true — it must change nothing.
      return { beatId: b.id, responseKind: "choice", responseKey: "got_it", correct: true, responseMs: 3_000, capturedAt };
    });
    const { db, writes } = makeDb({ beats, brainRow: { id: "brain-1", masteryLevels: { math: 40 } } });
    const app = await buildApp(db);
    try {
      const observation = web.buildCompletionObservationPayload({
        sessionId: SESSION_ID,
        attemptId: "attempt-stage-thin-aaaaaaaa",
        contentVersion: computeContentVersion(beats),
        curriculumVersionId: null,
        startedAt: "2026-03-01T10:00:05.000Z",
        completedAt: "2026-03-01T10:20:00.000Z",
        activeMs: 600_000,
        captures,
      });
      const body = web.buildCompletionRequestBody(
        { beatsCompleted: beats.length, beatsTotal: beats.length, correctAnswers: 1, attemptedAnswers: 1 },
        observation,
      );
      const res = await app.inject({
        method: "POST",
        url: `/api/learning/sessions/${SESSION_ID}/complete`,
        headers: INTERNAL_HEADERS,
        payload: body,
      });
      assert.equal(res.statusCode, 200, res.payload);
      const receipt = res.json().observation;
      assert.equal(receipt.accepted, true);
      assert.equal(receipt.servedGradableItems, 0, "nothing the server can grade was served");
      assert.equal(receipt.verifiedItems, 0);
      assert.equal(receipt.unverifiableItems, beats.length);
      assert.equal(receipt.masteryDerived, false);
      const w = masteryWrites(writes);
      assert.equal(w.owner.length, 0, "no fold command from client claims");
      assert.equal(w.projections.length, 0);
      assert.equal(w.signals.length, 0);
      assert.deepEqual(w.sessionUpdates[0]!.masteryAfter, {});
      const recorded = (w.sessionUpdates[0] as { sessionData: { completionObservation: Record<string, unknown> } }).sessionData.completionObservation;
      assert.equal(recorded.servedGradableItems, 0);
      assert.equal(recorded.masteryDerived, false);
      assert.equal(recorded.correctnessSource, null);
    } finally {
      await app.close();
    }
  });

  it("refuses gradebook/update from a non-service caller (403 CLIENT_MASTERY_REJECTED), no write", async () => {
    const { db, writes } = makeDb();
    const app = await buildApp(db);
    try {
      const res = await app.inject({
        method: "POST",
        url: "/api/learning/gradebook/update",
        headers: { "content-type": "application/json", authorization: "Bearer not-a-service" },
        payload: { learnerId: LEARNER_ID, skill: "math", masteryScore: 100 },
      });
      assert.equal(res.statusCode, 403, res.payload);
      assert.equal(res.json().reasonCode, "CLIENT_MASTERY_REJECTED");
      assert.equal(writes.length, 0);
    } finally {
      await app.close();
    }
  });
});
