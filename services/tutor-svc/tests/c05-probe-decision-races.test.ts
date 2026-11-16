/**
 * C05 verification probes — the sharpest refutation attempts against the
 * decision-record / claim / locked-finalize design, through the MOUNTED
 * turn route on REAL Postgres (same harness shape as
 * agent-decision-concurrency.test.ts; kept as regression tests).
 *
 *  P1 close-during-turn: a turn that is at the model when the session is
 *     closed must not persist a decision (trace / seq / `decided`) on the
 *     closed session — the closed check must hold at the finalize, not
 *     only at the load.
 *  P2 true simultaneity: two same-receipt deliveries fired in the SAME tick
 *     (no head start for either) — exactly one decides, the other is an
 *     explicit 202 naming the same decisionId.
 *  P3 live loser after lease recovery: the original worker is still at the
 *     model when its lease elapses and a retry recovers the claim; the
 *     recoverer decides (its evidence effect is filed once), and the late
 *     original must NOT commit a second decision — its finalize is refused
 *     and its effect call replays the stored result.
 *  P4 two simultaneous recoverers of one expired claim: exactly one takes
 *     the claim (attempts 2, not 3); the other is 202.
 *
 * Skipped without DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { asc, eq } from "drizzle-orm";
import type { AiTurnResult } from "../src/agent/orchestrator.js";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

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
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

function deferred(): { promise: Promise<void>; release: () => void } {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Waits until exactly `n` turns are parked at the model and stays there: the
 * count is polled until it reaches `n` (a loaded runner can need far longer
 * than any fixed pause to get the first caller across the claim), then held
 * for a settle window so a competitor that should have been refused still
 * gets its chance to show up and break the assertion.
 */
async function settledAiCalls(hz: Harness, n: number, why: string): Promise<void> {
  const deadline = Date.now() + 30_000;
  while (hz.aiCalls.length < n && Date.now() < deadline) await sleep(10);
  await sleep(200);
  assert.equal(hz.aiCalls.length, n, why);
}

async function bootstrap(): Promise<Harness> {
  const tables = await import("@aivo/db");
  const { provisionTestDatabase } = tables;
  const { registerAgentSessionRoutes } = await import("../src/routes/agentSession.js");
  const { db, teardown } = await provisionTestDatabase();

  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tables.tenants)
    .values({ name: `c05p-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05P Parent", role: "PARENT", email: `c05p-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05P Learner", role: "LEARNER", email: `c05p-l-${stamp}@test.local` } as any)
    .returning();
  const [l] = await db
    .insert(tables.learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C05P Learner" } as any)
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
    teardown,
  };
  harness.app.addHook("onRequest", async (req) => {
    (req as any).auth = { sub: "service", role: "service", tenantId: t.id, serviceName: "web-bff" };
  });
  registerAgentSessionRoutes(
    harness.app,
    db,
    {
      async callAiTurn(payload) {
        harness.aiCalls.push(payload);
        // Snapshot the gate at call time: a later `gate = null` must not
        // release a call that was admitted under an earlier gate.
        const gate = harness.gate;
        if (gate) await gate.promise;
        const receipt = String((payload.observation as { skillId?: string }).skillId ?? "default");
        const script = harness.scripts.get(receipt) ?? [];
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
    },
    { composeParentNote: async () => null },
  );
  await harness.app.ready();
  return harness;
}

async function openSession(hz: Harness): Promise<{ sessionId: string; lessonRunId: string }> {
  const { tutorSessions } = hz.tables;
  const { initialAgentState } = await import("../src/agent/orchestrator.js");
  const lessonRunId = crypto.randomUUID();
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
        aiPersonalizationConsent: true,
      }),
    })
    .returning();
  return { sessionId: row.id as string, lessonRunId };
}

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
  return row.agentState as { seq: number; writes: { evidence: number }; consumedReceipts: string[] };
}
const traces = (hz: Harness, sessionId: string) =>
  hz.db
    .select()
    .from(hz.tables.tutorDecisionTraces)
    .where(eq(hz.tables.tutorDecisionTraces.sessionId, sessionId))
    .orderBy(asc(hz.tables.tutorDecisionTraces.seq)) as Promise<Array<{ seq: number }>>;
const decisions = (hz: Harness, sessionId: string) =>
  hz.db
    .select()
    .from(hz.tables.tutorAgentDecisions)
    .where(eq(hz.tables.tutorAgentDecisions.sessionId, sessionId)) as Promise<Array<Record<string, unknown>>>;
const evidenceRows = (hz: Harness, sessionId: string) =>
  hz.db
    .select()
    .from(hz.tables.tutorSessionEvidence)
    .where(eq(hz.tables.tutorSessionEvidence.sessionId, sessionId)) as Promise<Array<Record<string, unknown>>>;

describe("C05 probes — close-during-turn, true simultaneity, live loser, simultaneous recovery (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("P1 a turn at the model when the session closes persists NO decision on the closed session", async () => {
    const hz = h!;
    const { tutorSessions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "p1");
    hz.scripts.set("p1", [SCAFFOLD]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const pending = postTurn(hz, sessionId, observation(lessonRunId, "p1"));
    await settledAiCalls(hz, 1, "the turn is at the model");
    // The session closes underneath the in-flight turn (learner left; the
    // close route's F05 claim commits completed_at).
    await hz.db.update(tutorSessions).set({ completedAt: new Date() }).where(eq(tutorSessions.id, sessionId));
    hz.gate.release();
    hz.gate = null;
    const res = await pending;
    const body = res.json() as Record<string, unknown>;
    assert.ok(
      !(res.statusCode === 200 && body.kind === "action"),
      `a closed session must not be served a decision, got ${res.statusCode} ${res.body}`,
    );
    assert.equal((await traces(hz, sessionId)).length, 0, "no trace on a closed session");
    assert.equal((await loadState(hz, sessionId)).seq, 0, "seq not advanced on a closed session");
    const [rec] = await decisions(hz, sessionId);
    assert.notEqual(rec?.status, "decided", "the record must not be decided for a closed session");
  });

  it("P2 two same-receipt deliveries in the SAME tick: exactly one decides, the other is 202 naming the same id", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "p2");
    hz.scripts.set("p2", [SCAFFOLD, SCAFFOLD]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const obs = observation(lessonRunId, "p2");
    const both = Promise.all([postTurn(hz, sessionId, obs), postTurn(hz, sessionId, obs)]);
    await settledAiCalls(hz, 1, "only ONE delivery reached the model");
    hz.gate.release();
    hz.gate = null;
    const [a, b] = await both;
    const codes = [a.statusCode, b.statusCode].sort();
    assert.deepEqual(codes, [200, 202], `${a.body} | ${b.body}`);
    const won = a.statusCode === 200 ? a.json() : b.json();
    const lost = a.statusCode === 202 ? a.json() : b.json();
    assert.equal(lost.kind, "in_progress");
    assert.equal(lost.decisionId, won.decisionId);
    assert.equal((await traces(hz, sessionId)).length, 1);
    assert.equal((await decisions(hz, sessionId)).length, 1);
  });

  it("P3 live loser: the original worker outlives its lease, a retry recovers and decides; the late original commits nothing and replays its effect", async () => {
    const hz = h!;
    const { tutorAgentDecisions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "p3");
    // Both workers ask for the same evidence at position 0, then decide.
    hz.scripts.set("p3", [
      toolTurn("file_evidence", { kind: "observation", note: "Needed a number line." }),
      SCAFFOLD,
      toolTurn("file_evidence", { kind: "observation", note: "Needed a number line." }),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const obs = observation(lessonRunId, "p3");
    hz.gate = deferred();
    const originalGate = hz.gate;
    const original = postTurn(hz, sessionId, obs);
    await settledAiCalls(hz, 1, "the original is at the model");
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.status, "in_progress");
    // Its lease elapses while it is still waiting on the model.
    await hz.db
      .update(tutorAgentDecisions)
      .set({ leaseExpiresAt: new Date(Date.now() - 1_000) })
      .where(eq(tutorAgentDecisions.id, rec.id as string));
    // A retry arrives; it must NOT be gated (only the original is stuck).
    hz.gate = null;
    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    const decided = retry.json() as Record<string, unknown>;
    assert.equal(decided.kind, "action");
    assert.equal(decided.decisionId, rec.id);
    assert.equal(decided.seq, 1);
    assert.equal((await evidenceRows(hz, sessionId)).length, 1, "the recoverer filed the evidence once");

    // Now the original wakes up, asks for the same effect, and tries to finalize.
    originalGate.release();
    const late = await original;
    assert.equal(late.statusCode, 202, `the late original must not commit: ${late.body}`);
    assert.equal(late.json().kind, "in_progress");
    assert.equal(late.json().decisionId, rec.id);
    const fedBack = hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }> | undefined;
    assert.ok(fedBack && fedBack[0].result.idempotent_replay === true, "the original's effect call replayed the stored result");
    assert.equal((await evidenceRows(hz, sessionId)).length, 1, "still ONE evidence row");
    assert.deepEqual((await traces(hz, sessionId)).map((t) => t.seq), [1], "exactly one trace");
    const state = await loadState(hz, sessionId);
    assert.equal(state.seq, 1);
    assert.equal(state.writes.evidence, 1, "counted once");
    const [final] = await decisions(hz, sessionId);
    assert.equal(final.status, "decided");
    assert.equal(final.attempts, 2);
  });

  it("P4 two simultaneous recoverers of one expired claim: one takes it (attempts 2), the other is 202", async () => {
    const hz = h!;
    const { tutorAgentDecisions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    const verdictId = await seedMiss(hz, lessonRunId, "p4");
    hz.scripts.set("p4", [SCAFFOLD, SCAFFOLD]);
    hz.aiCalls = [];
    const [expired] = await hz.db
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
        leaseExpiresAt: new Date(Date.now() - 5_000),
      })
      .returning();
    hz.gate = deferred();
    const obs = observation(lessonRunId, "p4");
    const both = Promise.all([postTurn(hz, sessionId, obs), postTurn(hz, sessionId, obs)]);
    await settledAiCalls(hz, 1, "only ONE recoverer reached the model");
    hz.gate.release();
    hz.gate = null;
    const [a, b] = await both;
    assert.deepEqual([a.statusCode, b.statusCode].sort(), [200, 202], `${a.body} | ${b.body}`);
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.id, expired.id);
    assert.equal(rec.status, "decided");
    assert.equal(rec.attempts, 2, "one recovery, not two");
    assert.equal((await traces(hz, sessionId)).length, 1);
  });
});
