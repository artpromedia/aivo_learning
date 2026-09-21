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
 *      new trace, its own state untouched.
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

const SKIP = !process.env.DATABASE_URL;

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
  /** Test seams: crash before the finalize (via `now`) / inside it. */
  crash: { beforeFinalize: boolean; inTraceInsert: boolean };
  proposals: Array<{ idempotencyKey: string | undefined; body: Record<string, unknown> }>;
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

function deferred(): { promise: Promise<void>; release: () => void } {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
}

async function bootstrap(): Promise<Harness> {
  // The recommendation-svc URL is read at module load: a local fake must be
  // listening BEFORE the route module is imported.
  const proposals: Harness["proposals"] = [];
  const recSvc: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      proposals.push({
        idempotencyKey: req.headers["x-idempotency-key"] as string | undefined,
        body: JSON.parse(raw || "{}"),
      });
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ recommendation: { id: `rec-${proposals.length}` } }));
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
    crash: { beforeFinalize: false, inTraceInsert: false },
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
  opts: { lessonRunId?: string; withMemory?: boolean } = {},
): Promise<{ sessionId: string; lessonRunId: string }> {
  const { tutorSessions } = hz.tables;
  const { initialAgentState } = await import("../src/agent/orchestrator.js");
  const lessonRunId = opts.lessonRunId ?? crypto.randomUUID();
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
      agentState: initialAgentState({
        tutorKey: "nova",
        negotiatedLevel: "STANDARD",
        deliveryLevel: "3",
        lessonRunId,
        aiPersonalizationConsent: opts.withMemory ?? true,
      }),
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
    // Let the first claim land before the second delivery arrives.
    await new Promise((r) => setTimeout(r, 150));
    const p2 = postTurn(hz, sessionId, obs);
    const second = await p2;
    assert.equal(second.statusCode, 202, second.body);
    const inProgress = second.json() as Record<string, unknown>;
    assert.equal(inProgress.kind, "in_progress");
    assert.equal(typeof inProgress.decisionId, "string");
    hz.gate.release();
    hz.gate = null;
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
    // Both turns loaded seq 0 and both sit at the model call now.
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(hz.aiCalls.length, 2, "both turns reached the model concurrently");
    hz.gate.release();
    hz.gate = null;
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
