/**
 * C05 — tutor decisions are serialized and their effects deduplicated,
 * proven against REAL Postgres through the MOUNTED turn route.
 *
 * The defect: the orchestrator read an in-memory consumed-receipt list,
 * executed model/tool effects, and only consumed the receipt at a blind
 * final save — so two concurrent deliveries of one receipt both acted, a
 * different-receipt overlap overwrote counters, and a crash after an
 * evidence/memory/proposal write repeated it on retry.
 *
 * What this suite pins (every case through `POST /agent/session/:id/turn`
 * with the real drizzle store, the real writers and real tables):
 *   1. two SIMULTANEOUS same-receipt turns: one decides, the other gets an
 *      explicit 202 in-progress; a later retry replays the decision under
 *      the SAME decisionId; exactly one trace, one decision record, one
 *      model call;
 *   2. different-receipt OVERLAP: both decide, seq 1 and 2 (monotonic and
 *      unique), and NEITHER loses the other's token usage or consumed
 *      receipt;
 *   3. a CRASH after each effect (evidence / memory / recommendation) —
 *      once before the finalize, once INSIDE it (interrupted trace insert)
 *      — followed by a retry: exactly ONE durable row / ONE outbound
 *      proposal per identity, one trace, counters counted once;
 *   4. claim EXPIRY and recovery: a live lease refuses with 202 and no
 *      side effects; an expired one is recovered under the same id;
 *   5. a SECOND agent session on the same lesson run presenting the same
 *      receipt replays the first session's decision — no new effect, no
 *      new trace, its own state untouched;
 *   7. (fix round 1) an effect whose LEDGER completion is lost after the
 *      writer filed the row: the turn still counts it (the model is not
 *      told "nothing happened"), and if the worker then dies the retry
 *      re-takes its own pending effect AT ONCE under the recovered claim
 *      — one row, counted once, no wait for the lease.
 *   8. (fix round 2) a RECOVERED claim reads its decision's ledger before
 *      the model runs: the crashed run's durable effects are counted
 *      against the caps exactly once and handed to the model as already
 *      applied, whatever the retry's model plans (no re-request, a
 *      re-ordered re-request, or a repeated one); effect identities are
 *      positioned PER TOOL so a re-ordered retry meets the same key.
 *   9. (fix round 3) the effect ledger and the writers are FENCED on the
 *      decision claim: a database effect's row insert and its ledger
 *      completion commit in one short transaction (a lost completion
 *      rolls the row back — 7a), a claim recovered between the ledger
 *      mint and the writer runs NO writer and the turn stops with 202
 *      (9a), a slow-but-alive turn heartbeats its lease between model
 *      roundtrips (9b); the external proposal (7b) re-POSTs a re-taken
 *      identity under the same idempotency key and the service answers
 *      with the record it already holds — one proposal, counted once.
 *
 * Skipped without DATABASE_URL (CI's DB-backed job provides the migrated
 * Postgres). Nothing here is a process-local mutex: the guarantees come
 * from the unique index, the lease columns and the session row lock.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import Fastify, { type FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import type { AiTurnResult } from "../src/agent/orchestrator.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

/** Deterministic, self-contained scoring for the fake ai-svc: one script
 *  per receipt, consumed in order, with an optional gate that holds every
 *  model call until the test releases it (true simultaneity). */
type Script = Array<AiTurnResult | Error>;

interface Harness {
  app: FastifyInstance;
  db: any;
  tables: any;
  tenantId: string;
  learnerId: string;
  aiCalls: Array<Record<string, unknown>>;
  scripts: Map<string, Script>;
  gate: { promise: Promise<void>; release: () => void } | null;
  /** Test seams: crash before the finalize (via `now`) / inside it / at
   *  the effect ledger completion (the writer already filed the row). */
  crash: { beforeFinalize: boolean; inTraceInsert: boolean; inEffectComplete: boolean };
  /** Test seam (fix round 3): runs after the ledger mint, before the writer
   *  fence — where a competitor may recover this worker's lease. */
  beforeEffectApply: ((effectKey: string) => Promise<void>) | null;
  /** Every outbound proposal, with the status the fake service answered. The
   *  fake honours `x-idempotency-key` the way recommendation-svc does since
   *  fix round 3: a repeated key returns the record it already holds (200). */
  proposals: Array<{ idempotencyKey: string | undefined; body: Record<string, unknown>; status: number }>;
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

function deferred(): { promise: Promise<void>; release: () => void } {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
}

/** Poll until `done()` holds or the deadline passes. A loaded CI runner can
 *  take far longer than a fixed sleep to reach the gated model call; a
 *  deadline keeps the assertion honest without racing the scheduler. */
async function waitFor(done: () => boolean, deadlineMs = 10_000): Promise<void> {
  const until = Date.now() + deadlineMs;
  while (!done() && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
}

async function bootstrap(): Promise<Harness> {
  // The recommendation-svc URL is read at module load: a local fake must be
  // listening BEFORE the route module is imported.
  const proposals: Harness["proposals"] = [];
  const recordByKey = new Map<string, string>();
  const recSvc: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const idempotencyKey = req.headers["x-idempotency-key"] as string | undefined;
      const body = JSON.parse(raw || "{}") as Record<string, unknown>;
      const existing = idempotencyKey ? recordByKey.get(idempotencyKey) : undefined;
      if (existing) {
        proposals.push({ idempotencyKey, body, status: 200 });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ recommendation: { id: existing }, idempotentReplay: true }));
        return;
      }
      const id = `rec-${proposals.length + 1}`;
      if (idempotencyKey) recordByKey.set(idempotencyKey, id);
      proposals.push({ idempotencyKey, body, status: 201 });
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ recommendation: { id } }));
    });
  });
  await new Promise<void>((r) => recSvc.listen(0, "127.0.0.1", r));
  const port = (recSvc.address() as { port: number }).port;
  process.env.RECOMMENDATION_SVC_URL = `http://127.0.0.1:${port}`;

  const tables = await import("@aivo/db");
  const { provisionTestDatabase } = tables;
  const { registerAgentSessionRoutes } = await import("../src/routes/agentSession.js");
  const { makePgAgentStore } = await import("../src/agent/decision-store.js");
  const { db, teardown } = await provisionTestDatabase();

  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tables.tenants)
    .values({ name: `c05-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05-l-${stamp}@test.local` } as any)
    .returning();
  const [l] = await db
    .insert(tables.learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C05 Learner" } as any)
    .returning();

  const harness: Harness = {
    app: Fastify({ logger: false }),
    db,
    tables,
    tenantId: t.id,
    learnerId: l.id,
    aiCalls: [],
    scripts: new Map(),
    gate: null,
    crash: { beforeFinalize: false, inTraceInsert: false, inEffectComplete: false },
    beforeEffectApply: null,
    proposals,
    teardown: async () => {
      await new Promise<void>((r) => recSvc.close(() => r()));
      await teardown();
    },
  };
  harness.app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: t.id, serviceName: "web-bff" };
  });
  registerAgentSessionRoutes(
    harness.app,
    db,
    {
      store: makePgAgentStore(db, {
        beforeTraceInsert: () => {
          if (harness.crash.inTraceInsert) {
            harness.crash.inTraceInsert = false;
            throw new Error("synthetic crash: trace insert interrupted");
          }
        },
        beforeEffectComplete: () => {
          if (harness.crash.inEffectComplete) {
            harness.crash.inEffectComplete = false;
            throw new Error("synthetic crash: effect ledger completion lost");
          }
        },
        beforeEffectApply: async (effectKey) => {
          const seam = harness.beforeEffectApply;
          if (seam) {
            harness.beforeEffectApply = null;
            await seam(effectKey);
          }
        },
      }),
      async callAiTurn(payload) {
        harness.aiCalls.push(payload);
        if (harness.gate) await harness.gate.promise;
        const receipt = String(
          (payload.observation as { skillId?: string }).skillId ?? "default",
        );
        const script = harness.scripts.get(receipt) ?? harness.scripts.get("default") ?? [];
        const next = script.shift();
        if (!next) throw new Error(`ai script exhausted for ${receipt}`);
        if (next instanceof Error) throw next;
        return next;
      },
      async fetchBrainContext() {
        return { functioning_level_profile: { level: "STANDARD" }, grade_band: "3" };
      },
      async getCurriculumFocus() {
        return null;
      },
      async resolveMemoryConsent() {
        return { allowed: true };
      },
      now: () => {
        if (harness.crash.beforeFinalize && harness.aiCalls.length > 0) {
          // Fires on the finalize's latency read — AFTER every tool effect
          // of the turn ran and BEFORE anything was persisted.
          harness.crash.beforeFinalize = false;
          throw new Error("synthetic crash: worker died before the final save");
        }
        return Date.now();
      },
    },
    { composeParentNote: async () => null },
  );
  await harness.app.ready();
  return harness;
}

/** One agent session bound to a fresh lesson run; returns ids. */
async function openSession(
  hz: Harness,
  opts: {
    lessonRunId?: string;
    withMemory?: boolean;
    /** Fix round 4: seed the merged per-session write counters (cap tests). */
    writes?: { evidence: number; proposals: number; memories: number };
  } = {},
): Promise<{ sessionId: string; lessonRunId: string }> {
  const { tutorSessions } = hz.tables;
  const { initialAgentState } = await import("../src/agent/orchestrator.js");
  const lessonRunId = opts.lessonRunId ?? crypto.randomUUID();
  const initial = initialAgentState({
    tutorKey: "nova",
    negotiatedLevel: "STANDARD",
    deliveryLevel: "3",
    lessonRunId,
    aiPersonalizationConsent: opts.withMemory ?? true,
  });
  const [row] = await hz.db
    .insert(tutorSessions)
    .values({
      tenantId: hz.tenantId,
      learnerId: hz.learnerId,
      tutorSku: "ADDON_TUTOR_MATH",
      tutorName: "Nova",
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: { grade_band: "3" },
      messages: [],
      agentState: opts.writes ? { ...initial, writes: opts.writes } : initial,
    })
    .returning();
  return { sessionId: row.id as string, lessonRunId };
}

/** A miss on `stepId` in the shell's log: the submission, then its verdict
 *  row (the receipt the turn spends). Returns the verdict row id. */
async function seedMiss(hz: Harness, lessonRunId: string, stepId: string): Promise<string> {
  const { lessonShellEvents } = hz.tables;
  const base = {
    lessonSessionId: lessonRunId,
    tenantId: hz.tenantId,
    learnerId: hz.learnerId,
    tutorSlug: "nova",
    stepId,
    payload: {},
  };
  await hz.db.insert(lessonShellEvents).values({
    ...base,
    eventType: "response_submitted",
    clientEventId: `${stepId}-evt`,
    createdAt: new Date(Date.now() - 200),
  });
  const [verdict] = await hz.db
    .insert(lessonShellEvents)
    .values({
      ...base,
      eventType: "answer_incorrect",
      clientEventId: `${stepId}-evt:verdict`,
      createdAt: new Date(Date.now() - 100),
    })
    .returning();
  return verdict.id as string;
}

function observation(lessonRunId: string, stepId: string, beatIndex = 4) {
  return {
    beatIndex,
    totalBeats: 7,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "check", "celebrate"],
    prompt: "What is 3 + 4?",
    learnerResponse: "6",
    // The script router keys on skillId, so each receipt gets its own script.
    skillId: stepId,
    receipt: {
      kind: "lesson_shell_step",
      lessonSessionId: lessonRunId,
      stepId,
      clientEventId: `${stepId}-evt:verdict`,
    },
  };
}

const postTurn = (hz: Harness, sessionId: string, obs: Record<string, unknown>) =>
  hz.app.inject({
    method: "POST",
    url: `/api/tutor/agent/session/${sessionId}/turn`,
    payload: { learnerId: hz.learnerId, observation: obs },
  });

const SCAFFOLD: AiTurnResult = {
  kind: "action",
  action: { kind: "insert_scaffold", scaffold: "Count up from 3." },
  rationale: "miss on the same skill",
  usage: { prompt_tokens: 200, completion_tokens: 20 },
};

const toolTurn = (name: string, args: Record<string, unknown>): AiTurnResult => ({
  kind: "tool_request",
  tool_calls: [{ name, arguments: args }],
  usage: { prompt_tokens: 50, completion_tokens: 5 },
});

async function loadState(hz: Harness, sessionId: string) {
  const [row] = await hz.db.select().from(hz.tables.tutorSessions).where(eq(hz.tables.tutorSessions.id, sessionId));
  return row.agentState as {
    seq: number;
    envelope: { used: number };
    writes: { evidence: number; proposals: number; memories: number };
    consumedReceipts: string[];
  };
}

async function traces(hz: Harness, sessionId: string): Promise<Array<{ seq: number; decision: string }>> {
  return hz.db
    .select()
    .from(hz.tables.tutorDecisionTraces)
    .where(eq(hz.tables.tutorDecisionTraces.sessionId, sessionId))
    .orderBy(asc(hz.tables.tutorDecisionTraces.seq));
}

async function decisions(hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> {
  return hz.db
    .select()
    .from(hz.tables.tutorAgentDecisions)
    .where(eq(hz.tables.tutorAgentDecisions.sessionId, sessionId))
    .orderBy(asc(hz.tables.tutorAgentDecisions.createdAt));
}

async function evidenceRows(hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> {
  return hz.db.select().from(hz.tables.tutorSessionEvidence).where(eq(hz.tables.tutorSessionEvidence.sessionId, sessionId));
}

async function memoryRows(hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> {
  return hz.db.select().from(hz.tables.tutorMemories).where(eq(hz.tables.tutorMemories.sourceSessionId, sessionId));
}

async function effectRows(hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> {
  return hz.db.select().from(hz.tables.tutorAgentEffects).where(eq(hz.tables.tutorAgentEffects.sessionId, sessionId));
}

describe("C05 — decision records, atomic claims and effect identities (real Postgres, mounted route)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("(1) two simultaneous same-receipt turns: one decision, one explicit in-progress, then a stable replay", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    const verdictId = await seedMiss(hz, lessonRunId, "s1");
    hz.scripts.set("s1", [SCAFFOLD]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const obs = observation(lessonRunId, "s1");
    // Both requests are in flight together: the first holds the claim at
    // the model call (gated); the second must NOT wait, act, or persist.
    const p1 = postTurn(hz, sessionId, obs);
    // Let the first claim land (its turn is at the gated model call) before
    // the second delivery arrives. The gate is released in finally, so a
    // failed assertion reports instead of leaving p1 blocked forever.
    const gate = hz.gate;
    let inProgress!: Record<string, unknown>;
    try {
      await waitFor(() => hz.aiCalls.length >= 1);
      assert.equal(hz.aiCalls.length, 1, "the first turn reached the model and holds the claim");
      const second = await postTurn(hz, sessionId, obs);
      assert.equal(second.statusCode, 202, second.body);
      inProgress = second.json() as Record<string, unknown>;
      assert.equal(inProgress.kind, "in_progress");
      assert.equal(typeof inProgress.decisionId, "string");
    } finally {
      hz.gate = null;
      gate.release();
    }
    const first = await p1;
    assert.equal(first.statusCode, 200, first.body);
    const decided = first.json() as Record<string, unknown>;
    assert.equal(decided.kind, "action");
    assert.equal(decided.seq, 1);
    assert.equal(decided.replayed, false);
    assert.equal(decided.decisionId, inProgress.decisionId, "both deliveries name ONE decision record");

    // A later retry (lost response) replays the SAME decision verbatim.
    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    assert.deepEqual(retry.json(), { ...decided, replayed: true });

    assert.equal(hz.aiCalls.length, 1, "exactly one model call across three deliveries");
    const tr = await traces(hz, sessionId);
    assert.deepEqual(tr.map((t) => t.seq), [1]);
    const recs = await decisions(hz, sessionId);
    assert.equal(recs.length, 1);
    assert.equal(recs[0].status, "decided");
    assert.equal(recs[0].receiptEventId, verdictId);
    assert.equal(recs[0].attemptId, lessonRunId, "bound to the authorized attempt");
    const state = await loadState(hz, sessionId);
    assert.equal(state.seq, 1);
    assert.deepEqual(state.consumedReceipts, [verdictId]);
  });

  it("(2) different-receipt overlap: both decide, seq is monotonic, no counter or consumed receipt is lost", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    const vA = await seedMiss(hz, lessonRunId, "sA");
    const vB = await seedMiss(hz, lessonRunId, "sB");
    hz.scripts.set("sA", [SCAFFOLD]);
    hz.scripts.set("sB", [{ ...SCAFFOLD, usage: { prompt_tokens: 100, completion_tokens: 10 } }]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const pA = postTurn(hz, sessionId, observation(lessonRunId, "sA", 4));
    const pB = postTurn(hz, sessionId, observation(lessonRunId, "sB", 5));
    // Both turns loaded seq 0 and both sit at the model call now. The gate
    // is released in finally, so a failed assertion never hangs the file.
    const gate = hz.gate;
    try {
      await waitFor(() => hz.aiCalls.length >= 2);
      assert.equal(hz.aiCalls.length, 2, "both turns reached the model concurrently");
    } finally {
      hz.gate = null;
      gate.release();
    }
    const [rA, rB] = await Promise.all([pA, pB]);
    assert.equal(rA.statusCode, 200, rA.body);
    assert.equal(rB.statusCode, 200, rB.body);
    const seqs = [rA.json().seq, rB.json().seq].sort();
    assert.deepEqual(seqs, [1, 2], "each turn got its own monotonic seq under the row lock");
    const state = await loadState(hz, sessionId);
    assert.equal(state.seq, 2);
    assert.equal(state.envelope.used, 220 + 110, "token usage of BOTH turns survived");
    assert.deepEqual([...state.consumedReceipts].sort(), [vA, vB].sort());
    const tr = await traces(hz, sessionId);
    assert.deepEqual(tr.map((t) => t.seq), [1, 2]);
    const recs = await decisions(hz, sessionId);
    assert.deepEqual(recs.map((r) => r.seq).sort(), [1, 2]);
    assert.ok(recs.every((r) => r.status === "decided"));
  });

  for (const crashPoint of ["before the finalize", "inside the finalize (interrupted trace insert)"] as const) {
    it(`(3a) evidence: a crash ${crashPoint} then a retry files ONE evidence row and counts it once`, async () => {
      const hz = h!;
      const { sessionId, lessonRunId } = await openSession(hz);
      await seedMiss(hz, lessonRunId, "sE");
      const script = () => [toolTurn("file_evidence", { kind: "observation", note: "Counted on fingers to reach the answer." }), SCAFFOLD];
      hz.scripts.set("sE", [...script(), ...script()]);
      hz.aiCalls = [];
      if (crashPoint === "before the finalize") hz.crash.beforeFinalize = true;
      else hz.crash.inTraceInsert = true;
      const obs = observation(lessonRunId, "sE");
      const crashed = await postTurn(hz, sessionId, obs);
      assert.equal(crashed.statusCode, 500, "the worker died: no decision was served");
      // The effect landed durably before the crash …
      assert.equal((await evidenceRows(hz, sessionId)).length, 1);
      // … but nothing else did: no trace, state untouched, record recoverable.
      assert.equal((await traces(hz, sessionId)).length, 0);
      assert.equal((await loadState(hz, sessionId)).seq, 0);
      const [rec] = await decisions(hz, sessionId);
      assert.equal(rec.status, "failed");

      const retry = await postTurn(hz, sessionId, obs);
      assert.equal(retry.statusCode, 200, retry.body);
      const body = retry.json() as Record<string, unknown>;
      assert.equal(body.kind, "action");
      assert.equal(body.decisionId, rec.id, "the recovered record keeps its id");
      assert.equal(body.seq, 1);
      const rows = await evidenceRows(hz, sessionId);
      assert.equal(rows.length, 1, "ONE durable evidence row per identity across crash + retry");
      const effects = await effectRows(hz, sessionId);
      assert.equal(effects.length, 1);
      assert.equal(effects[0].status, "done");
      assert.equal(rows[0].effectKey, effects[0].effectKey);
      // The model on the retry saw the stored result, flagged as a replay.
      const fedBack = hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>;
      assert.equal(fedBack[0].result.idempotent_replay, true);
      assert.equal(fedBack[0].result.filed, true);
      const state = await loadState(hz, sessionId);
      assert.equal(state.writes.evidence, 1, "counted exactly once");
      assert.equal(state.seq, 1);
      assert.equal((await traces(hz, sessionId)).length, 1);
      assert.equal((await decisions(hz, sessionId))[0].status, "decided");
    });

    it(`(3b) memory: a crash ${crashPoint} then a retry writes ONE memory row`, async () => {
      const hz = h!;
      const { sessionId, lessonRunId } = await openSession(hz, { withMemory: true });
      await seedMiss(hz, lessonRunId, "sM");
      const script = () => [toolTurn("remember", { kind: "strategy_preference", content: "Counting up from the bigger number helps." }), SCAFFOLD];
      hz.scripts.set("sM", [...script(), ...script()]);
      hz.aiCalls = [];
      if (crashPoint === "before the finalize") hz.crash.beforeFinalize = true;
      else hz.crash.inTraceInsert = true;
      const obs = observation(lessonRunId, "sM");
      assert.equal((await postTurn(hz, sessionId, obs)).statusCode, 500);
      assert.equal((await memoryRows(hz, sessionId)).length, 1);
      const retry = await postTurn(hz, sessionId, obs);
      assert.equal(retry.statusCode, 200, retry.body);
      assert.equal((await memoryRows(hz, sessionId)).length, 1, "ONE memory row per identity");
      const state = await loadState(hz, sessionId);
      assert.equal(state.writes.memories, 1);
      assert.equal(state.seq, 1);
      assert.equal((await traces(hz, sessionId)).length, 1);
    });

    it(`(3c) recommendation: a crash ${crashPoint} then a retry proposes ONCE, under the effect identity`, async () => {
      const hz = h!;
      const { sessionId, lessonRunId } = await openSession(hz);
      await seedMiss(hz, lessonRunId, "sR");
      const script = () => [
        toolTurn("propose_recommendation", {
          type: "tutor_strategy_change",
          title: "Use counting-on strategy",
          parent_summary: "Nova noticed counting up from the larger number helps this learner.",
          proposed_value: { strategy: "count_on" },
        }),
        SCAFFOLD,
      ];
      hz.scripts.set("sR", [...script(), ...script()]);
      hz.aiCalls = [];
      const before = hz.proposals.length;
      if (crashPoint === "before the finalize") hz.crash.beforeFinalize = true;
      else hz.crash.inTraceInsert = true;
      const obs = observation(lessonRunId, "sR");
      assert.equal((await postTurn(hz, sessionId, obs)).statusCode, 500);
      assert.equal(hz.proposals.length, before + 1, "the proposal left before the crash");
      const retry = await postTurn(hz, sessionId, obs);
      assert.equal(retry.statusCode, 200, retry.body);
      assert.equal(hz.proposals.length, before + 1, "ONE outbound proposal per identity across crash + retry");
      const effects = await effectRows(hz, sessionId);
      assert.equal(effects.length, 1);
      assert.equal(hz.proposals[before].idempotencyKey, `tutor-propose:${effects[0].effectKey}`);
      const state = await loadState(hz, sessionId);
      assert.equal(state.writes.proposals, 1);
      assert.equal(state.seq, 1);
    });
  }

  it("(4) claim expiry: a live lease refuses with 202 and no side effects; an expired lease is recovered under the same id", async () => {
    const hz = h!;
    const { tutorAgentDecisions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    const verdictId = await seedMiss(hz, lessonRunId, "sL");
    hz.scripts.set("sL", [toolTurn("file_evidence", { kind: "observation", note: "Needed a visual." }), SCAFFOLD]);
    hz.aiCalls = [];
    const [claimed] = await hz.db
      .insert(tutorAgentDecisions)
      .values({
        tenantId: hz.tenantId,
        learnerId: hz.learnerId,
        sessionId,
        attemptId: lessonRunId,
        receiptSource: "lesson_shell_step",
        receiptEventId: verdictId,
        status: "in_progress",
        claimToken: crypto.randomUUID(),
        leaseExpiresAt: new Date(Date.now() + 30_000),
      })
      .returning();
    const obs = observation(lessonRunId, "sL");
    const refused = await postTurn(hz, sessionId, obs);
    assert.equal(refused.statusCode, 202, refused.body);
    assert.equal(refused.json().decisionId, claimed.id);
    assert.equal(hz.aiCalls.length, 0, "no model call while another worker holds the lease");
    assert.equal((await evidenceRows(hz, sessionId)).length, 0, "no side effects from the refused delivery");
    assert.equal((await traces(hz, sessionId)).length, 0);

    // The owner died: its lease runs out.
    await hz.db
      .update(tutorAgentDecisions)
      .set({ leaseExpiresAt: new Date(Date.now() - 1_000) })
      .where(eq(tutorAgentDecisions.id, claimed.id));
    const recovered = await postTurn(hz, sessionId, obs);
    assert.equal(recovered.statusCode, 200, recovered.body);
    const body = recovered.json() as Record<string, unknown>;
    assert.equal(body.decisionId, claimed.id);
    assert.equal(body.seq, 1);
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.status, "decided");
    assert.equal(rec.attempts, 2);
    assert.equal((await evidenceRows(hz, sessionId)).length, 1);
    assert.equal((await traces(hz, sessionId)).length, 1);
  });

  it("(5) a second agent session on the same lesson run replays the first session's decision for the same receipt — no second effect", async () => {
    const hz = h!;
    const first = await openSession(hz);
    await seedMiss(hz, first.lessonRunId, "sX");
    hz.scripts.set("sX", [toolTurn("file_evidence", { kind: "observation", note: "Solved with a number line." }), SCAFFOLD]);
    hz.aiCalls = [];
    const obs = observation(first.lessonRunId, "sX");
    const decided = await postTurn(hz, first.sessionId, obs);
    assert.equal(decided.statusCode, 200, decided.body);
    const original = decided.json() as Record<string, unknown>;
    const modelCallsAfterFirst = hz.aiCalls.length; // tool roundtrip + action

    const second = await openSession(hz, { lessonRunId: first.lessonRunId });
    const replay = await postTurn(hz, second.sessionId, obs);
    assert.equal(replay.statusCode, 200, replay.body);
    assert.deepEqual(replay.json(), { ...original, replayed: true });
    assert.equal(hz.aiCalls.length, modelCallsAfterFirst, "the second session never consulted the model for a spent receipt");
    assert.equal((await evidenceRows(hz, first.sessionId)).length, 1);
    assert.equal((await evidenceRows(hz, second.sessionId)).length, 0, "no canonical effect minted under the new session");
    assert.equal((await traces(hz, second.sessionId)).length, 0);
    assert.equal((await decisions(hz, second.sessionId)).length, 0, "the record stays bound to the attempt that decided");
    assert.equal((await loadState(hz, second.sessionId)).seq, 0);

    // A fresh receipt on the second session is its own decision (seq 1
    // there), so the policy blocks only the DUPLICATE effect, not the run.
    await seedMiss(hz, first.lessonRunId, "sY");
    hz.scripts.set("sY", [SCAFFOLD]);
    const fresh = await postTurn(hz, second.sessionId, observation(first.lessonRunId, "sY", 5));
    assert.equal(fresh.statusCode, 200, fresh.body);
    assert.equal(fresh.json().seq, 1);
    assert.equal(fresh.json().replayed, false);
  });

  it("(7a) a lost ledger completion inside the evidence writer's transaction rolls the row back: nothing durable, nothing counted, the model is told and its re-request files once", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "sL");
    const evidence = () => toolTurn("file_evidence", { kind: "observation", note: "Needed the number line." });
    hz.scripts.set("sL", [evidence(), evidence(), SCAFFOLD]);
    hz.aiCalls = [];
    hz.crash.inEffectComplete = true;
    const res = await postTurn(hz, sessionId, observation(lessonRunId, "sL"));
    assert.equal(res.statusCode, 200, res.body);
    // Fix round 3: the row insert and the ledger completion are ONE short
    // transaction — losing the completion rolls the row back, so the
    // model is told the truth (nothing landed) instead of "filed".
    const firstFedBack = hz.aiCalls[1]!.tool_results as Array<{ result: Record<string, unknown> }>;
    assert.equal(firstFedBack[0].result.filed, undefined, "the rolled-back effect is not reported as filed");
    assert.match(String(firstFedBack[0].result.error), /ledger completion lost/);
    // Its re-request is the next identity of this tool (position 1) and lands once.
    const secondFedBack = hz.aiCalls[2]!.tool_results as Array<{ result: Record<string, unknown> }>;
    assert.equal(secondFedBack[0].result.filed, true);
    assert.equal(secondFedBack[0].result.idempotent_replay, undefined);
    assert.equal((await evidenceRows(hz, sessionId)).length, 1, "exactly the re-requested row is durable");
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.evidence, 1, "the rolled-back effect was not counted; the landed one once");
    assert.equal(state.seq, 1);
    const effects = (await effectRows(hz, sessionId)).sort((a, b) => Number(a.position) - Number(b.position));
    assert.deepEqual(
      effects.map((e) => [e.position, e.status]),
      [
        [0, "failed"],
        [1, "done"],
      ],
    );
  });

  it("(7b) external effect: proposal POSTed, ledger completion lost, worker died before the finalize — the retry re-takes its OWN pending effect at once, re-POSTs under the same key, the service replays its record: ONE proposal, counted once", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "sP");
    const propose = () =>
      toolTurn("propose_recommendation", {
        type: "tutor_strategy_change",
        title: "Use counting-on strategy",
        parent_summary: "Nova noticed counting up from the larger number helps this learner.",
        proposed_value: { strategy: "count_on" },
      });
    hz.scripts.set("sP", [propose(), SCAFFOLD, propose(), SCAFFOLD]);
    hz.aiCalls = [];
    const before = hz.proposals.length;
    hz.crash.inEffectComplete = true;
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "sP");
    const crashed = await postTurn(hz, sessionId, obs);
    assert.equal(crashed.statusCode, 500, "the worker died: no decision was served");
    assert.equal(hz.proposals.length, before + 1, "the proposal left (201) before the crash");
    assert.equal(hz.proposals[before].status, 201);
    const [pendingEffect] = await effectRows(hz, sessionId);
    assert.equal(pendingEffect.status, "pending", "its ledger row was never completed");
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.status, "failed");
    assert.equal(pendingEffect.claimToken, rec.claimToken, "the pending effect names the dead claim");
    assert.equal((await traces(hz, sessionId)).length, 0);

    // The retry arrives INSIDE the effect lease (no waiting it out): the
    // recovered claim owns the decision, so it re-takes the pending effect
    // and re-runs the writer under the SAME idempotency key; the service
    // answers with the record it already holds (200) — no second proposal.
    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    const body = retry.json() as Record<string, unknown>;
    assert.equal(body.kind, "action");
    assert.equal(body.decisionId, rec.id);
    assert.equal(body.seq, 1);
    const outbound = hz.proposals.slice(before);
    assert.deepEqual(outbound.map((p) => p.status), [201, 200], "one created, the re-POST replayed");
    assert.ok(outbound.every((p) => p.idempotencyKey === `tutor-propose:${pendingEffect.effectKey}`));
    const [effect] = await effectRows(hz, sessionId);
    assert.equal(effect.status, "done");
    const [after] = await decisions(hz, sessionId);
    assert.equal(after.status, "decided");
    assert.equal(effect.claimToken, after.claimToken, "re-taken under the recovered claim");
    assert.notEqual(effect.claimToken, pendingEffect.claimToken);
    const fedBack = hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>;
    assert.equal(fedBack[0].result.proposed, true);
    assert.equal(fedBack[0].result.idempotent_replay, true, "the model learns its proposal already landed");
    assert.equal(fedBack[0].result.recommendation_id, "rec-1".replace("1", String(before + 1)));
    assert.equal(fedBack[0].result.error, undefined, "the model was NOT told the effect is 'already being applied'");
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.proposals, 1, "counted exactly once");
    assert.equal(state.seq, 1);
    assert.equal((await traces(hz, sessionId)).length, 1);
  });

  it("(9a) claim recovered between the ledger mint and the writer: the writer never runs, nothing durable, the turn stops with 202; the recoverer settles the interrupted identity once", async () => {
    const hz = h!;
    const { tutorAgentDecisions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "s9a");
    const evidence = () => toolTurn("file_evidence", { kind: "observation", note: "Counted on fingers to reach the answer." });
    hz.scripts.set("s9a", [evidence(), evidence(), SCAFFOLD]);
    hz.aiCalls = [];
    let originalToken = "";
    let recoveredToken = "";
    // In the window between `beginEffect` and the writer fence, a
    // competitor recovers the lease (exactly what claimDecision does).
    hz.beforeEffectApply = async () => {
      const [rec] = await decisions(hz, sessionId);
      originalToken = String(rec.claimToken);
      recoveredToken = crypto.randomUUID();
      await hz.db
        .update(tutorAgentDecisions)
        .set({ claimToken: recoveredToken, attempts: 2, leaseExpiresAt: new Date(Date.now() + 30_000) })
        .where(eq(tutorAgentDecisions.id, rec.id as string));
    };
    const obs = observation(lessonRunId, "s9a");
    const lost = await postTurn(hz, sessionId, obs);
    assert.equal(lost.statusCode, 202, `a worker whose claim was lost must not decide: ${lost.body}`);
    assert.equal(lost.json().kind, "in_progress");
    assert.equal(hz.aiCalls.length, 1, "the tool loop stopped: no further model call");
    assert.equal((await evidenceRows(hz, sessionId)).length, 0, "the writer never ran — nothing durable");
    const [minted] = await effectRows(hz, sessionId);
    assert.equal(minted.status, "pending", "the mint stays pending under the stale token for the recoverer");
    assert.equal(minted.claimToken, originalToken);
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.status, "in_progress");
    assert.equal(rec.claimToken, recoveredToken, "the record belongs to the recoverer");
    assert.equal((await traces(hz, sessionId)).length, 0);
    assert.equal((await loadState(hz, sessionId)).seq, 0);

    // The recoverer's own worker never finished either (its lease lapses);
    // the next delivery recovers again, sees the interrupted identity,
    // re-takes it when its model asks, files it ONCE and counts it once.
    await hz.db
      .update(tutorAgentDecisions)
      .set({ leaseExpiresAt: new Date(Date.now() - 1_000) })
      .where(eq(tutorAgentDecisions.id, rec.id as string));
    const decided = await postTurn(hz, sessionId, obs);
    assert.equal(decided.statusCode, 200, decided.body);
    assert.equal(decided.json().seq, 1);
    assert.equal((await evidenceRows(hz, sessionId)).length, 1);
    const [settled] = await effectRows(hz, sessionId);
    assert.equal(settled.status, "done");
    assert.notEqual(settled.claimToken, originalToken);
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.evidence, 1);
    assert.deepEqual((await traces(hz, sessionId)).map((t) => t.seq), [1]);
    const [final] = await decisions(hz, sessionId);
    assert.equal(final.status, "decided");
    assert.equal(final.attempts, 3);
  });

  it("(9b) a slow-but-alive turn heartbeats its lease between model roundtrips (fenced on its claim)", async () => {
    const hz = h!;
    const { tutorAgentDecisions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "s9b");
    hz.scripts.set("s9b", [toolTurn("file_evidence", { kind: "observation", note: "Needed the number line." }), SCAFFOLD]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const gate = hz.gate;
    const turn = postTurn(hz, sessionId, observation(lessonRunId, "s9b"));
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(hz.aiCalls.length, 1, "at the model (roundtrip 0)");
    const [claimed] = await decisions(hz, sessionId);
    const leaseAtClaim = (claimed.leaseExpiresAt as Date).getTime();
    await new Promise((r) => setTimeout(r, 200));
    hz.gate = null;
    gate.release();
    const res = await turn;
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 2, "one tool roundtrip followed");
    const [after] = await decisions(hz, sessionId);
    assert.equal(after.status, "decided");
    const leaseAfter = (after.leaseExpiresAt as Date).getTime();
    assert.ok(
      leaseAfter - leaseAtClaim >= 300,
      `the lease was extended before roundtrip 1 (claim +${leaseAfter - leaseAtClaim}ms)`,
    );
    // The heartbeat is fenced: a claim this worker no longer holds is not extended.
    const { makePgAgentStore } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(hz.db);
    assert.equal(await store.touchDecision(String(after.id), crypto.randomUUID(), 30_000), false);
    const [untouched] = await decisions(hz, sessionId);
    assert.equal((untouched.leaseExpiresAt as Date).getTime(), leaseAfter);
    void tutorAgentDecisions;
  });

  it("(8a) recovered claim whose model decides WITHOUT re-requesting: the crashed run's effects are counted once and shown to the model as already applied", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz, { withMemory: true });
    await seedMiss(hz, lessonRunId, "s8a");
    // Crashed run: evidence, then memory, then died before the finalize.
    // Retry: the model answers at once (no tool calls at all).
    hz.scripts.set("s8a", [
      toolTurn("file_evidence", { kind: "observation", note: "Counted on fingers to reach the answer." }),
      toolTurn("remember", { kind: "strategy_preference", content: "Counting up from the bigger number helps." }),
      SCAFFOLD,
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "s8a");
    assert.equal((await postTurn(hz, sessionId, obs)).statusCode, 500, "the worker died before the final save");
    assert.equal((await evidenceRows(hz, sessionId)).length, 1);
    assert.equal((await memoryRows(hz, sessionId)).length, 1);
    assert.deepEqual(
      (await loadState(hz, sessionId)).writes,
      { evidence: 0, proposals: 0, memories: 0 },
      "nothing was counted: the crashed run never finalized",
    );
    const modelCallsBefore = hz.aiCalls.length;

    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().seq, 1);
    assert.equal(hz.aiCalls.length, modelCallsBefore + 1, "the retry decided in one model call");
    // The recovered turn's FIRST model call carried the applied effects as
    // replayed tool results plus a context block naming them.
    const recoveredCall = hz.aiCalls.at(-1)!;
    const seeded = recoveredCall.tool_results as Array<{ name: string; result: Record<string, unknown> }>;
    assert.deepEqual(
      seeded.map((r) => [r.name, r.result.idempotent_replay, r.result.applied_before_recovery]),
      [
        ["file_evidence", true, true],
        ["remember", true, true],
      ],
    );
    assert.equal(seeded[0].result.filed, true);
    assert.equal(seeded[1].result.remembered, true);
    const persona = String(recoveredCall.persona_context);
    assert.ok(persona.includes("EFFECTS ALREADY APPLIED FOR THIS STEP"), persona.slice(-400));
    assert.ok(persona.includes("file_evidence, remember"), persona.slice(-400));
    // The recovery block is the LAST block: it names tools and counts only.
    // (The memory's content does reach the context — through the consented
    // S12 retrieval block, exactly as on any turn — never through this one.)
    const recoveryBlock = persona.slice(persona.indexOf("EFFECTS ALREADY APPLIED FOR THIS STEP"));
    assert.ok(!recoveryBlock.includes("Counting up from the bigger number"), "no learner memory text in the recovery block");
    // Durable rows unchanged; the counters now equal them.
    assert.equal((await evidenceRows(hz, sessionId)).length, 1);
    assert.equal((await memoryRows(hz, sessionId)).length, 1);
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.evidence, 1, "the crashed run's evidence row is counted against the cap");
    assert.equal(state.writes.memories, 1, "the crashed run's memory row is counted against the cap");
    assert.equal(state.seq, 1);
    assert.equal((await traces(hz, sessionId)).length, 1);
    const ledger = (await effectRows(hz, sessionId)).map((e) => [e.tool, e.position, e.status]).sort();
    assert.deepEqual(ledger, [
      ["file_evidence", 0, "done"],
      ["remember", 0, "done"],
    ]);
  });

  it("(8b) per-tool positions: the same tool twice around another tool in ONE turn is two identities of that tool (0, 1) and one of the other (0)", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz, { withMemory: true });
    await seedMiss(hz, lessonRunId, "s8b");
    hz.scripts.set("s8b", [
      toolTurn("file_evidence", { kind: "observation", note: "First observation." }),
      toolTurn("remember", { kind: "strategy_preference", content: "Counting up from the bigger number helps." }),
      toolTurn("file_evidence", { kind: "observation", note: "Second, different observation." }),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const obs = observation(lessonRunId, "s8b");
    const res = await postTurn(hz, sessionId, obs);
    assert.equal(res.statusCode, 200, res.body);
    const ledger = (await effectRows(hz, sessionId)).map((e) => [e.tool, e.position, e.status]).sort();
    assert.deepEqual(ledger, [
      ["file_evidence", 0, "done"],
      ["file_evidence", 1, "done"],
      ["remember", 0, "done"],
    ]);
    assert.equal((await evidenceRows(hz, sessionId)).length, 2, "two distinct evidence effects in one turn");
    assert.equal((await memoryRows(hz, sessionId)).length, 1);
    const state = await loadState(hz, sessionId);
    assert.deepEqual(state.writes, { evidence: 2, proposals: 0, memories: 1 });
    const keys = new Set((await effectRows(hz, sessionId)).map((e) => e.effectKey));
    assert.equal(keys.size, 3, "three distinct identities");
  });

  it("(8c) recovered claim whose model re-requests the crashed tool TWICE: the first meets the crashed identity (replayed, not re-counted), the second is a genuinely new effect", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "s8c");
    hz.scripts.set("s8c", [
      toolTurn("file_evidence", { kind: "observation", note: "Counted on fingers to reach the answer." }),
      SCAFFOLD,
      // retry: memory-less session, so only evidence — twice, interleaved with a read tool.
      toolTurn("get_skill_position", {}),
      toolTurn("file_evidence", { kind: "observation", note: "Counted on fingers to reach the answer." }),
      toolTurn("file_evidence", { kind: "observation", note: "Then tried the number line." }),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "s8c");
    assert.equal((await postTurn(hz, sessionId, obs)).statusCode, 500);
    assert.equal((await evidenceRows(hz, sessionId)).length, 1);

    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    const calls = hz.aiCalls.slice(-4);
    const fed = (i: number) => (calls[i].tool_results as Array<{ name: string; result: Record<string, unknown> }>)[0];
    assert.equal(fed(0).name, "file_evidence", "the recovered turn's first call was pre-seeded with the applied effect");
    assert.equal(fed(0).result.applied_before_recovery, true);
    assert.equal(fed(2).name, "file_evidence");
    assert.equal(fed(2).result.idempotent_replay, true, "the first re-request met the crashed run's identity");
    assert.equal(fed(3).name, "file_evidence");
    assert.equal(fed(3).result.idempotent_replay, undefined, "the second is a new identity");
    assert.equal(fed(3).result.filed, true);
    const rows = await evidenceRows(hz, sessionId);
    assert.equal(rows.length, 2, "one replayed + one new evidence row");
    const ledger = (await effectRows(hz, sessionId)).map((e) => [e.tool, e.position, e.status]).sort();
    assert.deepEqual(ledger, [
      ["file_evidence", 0, "done"],
      ["file_evidence", 1, "done"],
    ]);
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.evidence, rows.length, "the cap counter equals the durable rows: seeded once, replay not re-counted, new call counted");
    assert.equal(state.seq, 1);
    assert.equal((await traces(hz, sessionId)).length, 1);
  });

  /** Fix round 4 (verify-3 F2): the per-session write caps hold under a
   *  different-receipt OVERLAP — enforced where the effect commits, under
   *  the session row lock, not only on the counter as loaded. The
   *  verifier's evidence probe is tests/c05-probe-verify6-cap-overlap.test.ts;
   *  these cover the other two counters, including the EXTERNAL proposal
   *  path whose POST cannot run inside a transaction. */
  it("(10a) proposal cap 1 under overlap: two turns at proposals = 0 both propose DIFFERENT types — exactly ONE outbound proposal, the counter is 1, the other model is told the cap was reached", async () => {
    const hz = h!;
    const { WRITE_CAPS } = await import("../src/agent/orchestrator.js");
    const { sessionId, lessonRunId } = await openSession(hz, { writes: { evidence: 0, proposals: WRITE_CAPS.proposals - 1, memories: 0 } });
    await seedMiss(hz, lessonRunId, "s10a");
    await seedMiss(hz, lessonRunId, "s10b");
    const propose = (type: string, title: string) =>
      toolTurn("propose_recommendation", {
        type,
        title,
        parent_summary: "Nova noticed a change would help this learner in the next session.",
        proposed_value: { note: title },
      });
    hz.scripts.set("s10a", [propose("tutor_strategy_change", "Use counting-on strategy"), SCAFFOLD]);
    hz.scripts.set("s10b", [propose("preferred_surface_change", "Prefer the number line surface"), SCAFFOLD]);
    hz.aiCalls = [];
    const before = hz.proposals.length;
    hz.gate = deferred();
    const pA = postTurn(hz, sessionId, observation(lessonRunId, "s10a", 4));
    const pB = postTurn(hz, sessionId, observation(lessonRunId, "s10b", 5));
    const gate = hz.gate;
    try {
      await waitFor(() => hz.aiCalls.length >= 2);
      assert.equal(hz.aiCalls.length, 2, "both turns at the model concurrently (overlap established)");
    } finally {
      hz.gate = null;
      gate.release();
    }
    const [rA, rB] = await Promise.all([pA, pB]);
    assert.equal(rA.statusCode, 200, rA.body);
    assert.equal(rB.statusCode, 200, rB.body);
    assert.deepEqual([rA.json().seq, rB.json().seq].sort(), [1, 2]);
    assert.equal(hz.proposals.length - before, 1, `exactly ONE outbound proposal (cap ${WRITE_CAPS.proposals}) under overlap`);
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.proposals, WRITE_CAPS.proposals, "the merged counter is exactly the cap");
    const secondCalls = hz.aiCalls.filter((c) => c.roundtrip === 1);
    assert.equal(secondCalls.length, 2);
    const results = secondCalls.map(
      (c) => (c.tool_results as Array<{ name: string; result: Record<string, unknown> }>).find((r) => r.name === "propose_recommendation")!.result,
    );
    assert.equal(results.filter((r) => r.proposed === true).length, 1, "one turn's proposal landed");
    assert.equal(
      results.filter((r) => typeof r.error === "string" && /proposal cap reached/.test(r.error)).length,
      1,
      "the other turn's model was told the cap was reached",
    );
    const effects = await effectRows(hz, sessionId);
    assert.deepEqual(effects.map((e) => e.status).sort(), ["done", "failed"], "one settled effect, one refused (never two done)");
  });

  it("(10b) memory cap 2 under overlap: two turns at memories = 1 both remember — ONE memory row, the counter is exactly 2, the other model is told", async () => {
    const hz = h!;
    const { WRITE_CAPS } = await import("../src/agent/orchestrator.js");
    const { sessionId, lessonRunId } = await openSession(hz, { withMemory: true, writes: { evidence: 0, proposals: 0, memories: WRITE_CAPS.memories - 1 } });
    await seedMiss(hz, lessonRunId, "s10c");
    await seedMiss(hz, lessonRunId, "s10d");
    hz.scripts.set("s10c", [toolTurn("remember", { kind: "strategy_preference", content: "Counting up from the bigger number helps." }), SCAFFOLD]);
    hz.scripts.set("s10d", [toolTurn("remember", { kind: "strategy_preference", content: "A number line helps this learner settle." }), SCAFFOLD]);
    hz.aiCalls = [];
    const before = (await memoryRows(hz, sessionId)).length;
    hz.gate = deferred();
    const pA = postTurn(hz, sessionId, observation(lessonRunId, "s10c", 4));
    const pB = postTurn(hz, sessionId, observation(lessonRunId, "s10d", 5));
    const gate = hz.gate;
    try {
      await waitFor(() => hz.aiCalls.length >= 2);
      assert.equal(hz.aiCalls.length, 2, "both turns at the model concurrently (overlap established)");
    } finally {
      hz.gate = null;
      gate.release();
    }
    const [rA, rB] = await Promise.all([pA, pB]);
    assert.equal(rA.statusCode, 200, rA.body);
    assert.equal(rB.statusCode, 200, rB.body);
    assert.equal((await memoryRows(hz, sessionId)).length - before, 1, `ONE memory row under overlap (cap ${WRITE_CAPS.memories})`);
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.memories, WRITE_CAPS.memories, "the merged counter is exactly the cap");
    const results = hz.aiCalls
      .filter((c) => c.roundtrip === 1)
      .map((c) => (c.tool_results as Array<{ name: string; result: Record<string, unknown> }>).find((r) => r.name === "remember")!.result);
    assert.equal(results.filter((r) => r.remembered === true).length, 1);
    assert.equal(results.filter((r) => typeof r.error === "string" && /memory cap reached/.test(r.error)).length, 1);
  });

  it("(6) closed session: a replayable receipt on a closed session is refused, nothing is applied or persisted", async () => {
    const hz = h!;
    const { tutorSessions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "sC");
    hz.scripts.set("sC", [SCAFFOLD]);
    const obs = observation(lessonRunId, "sC");
    assert.equal((await postTurn(hz, sessionId, obs)).statusCode, 200);
    await hz.db.update(tutorSessions).set({ completedAt: new Date() }).where(eq(tutorSessions.id, sessionId));
    const after = await postTurn(hz, sessionId, obs);
    assert.equal(after.statusCode, 409);
    assert.equal((await traces(hz, sessionId)).length, 1);
    assert.equal(
      (await hz.db.select().from(hz.tables.tutorAgentDecisions).where(and(eq(hz.tables.tutorAgentDecisions.sessionId, sessionId)))).length,
      1,
    );
  });
});
