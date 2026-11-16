/**
 * C05 verification probes (round 5) — attempt-bound deduplication across
 * agent sessions, recovery ordering behind an in-flight fenced effect, and
 * counters under a different-receipt overlap WITH effects. Real Postgres,
 * the MOUNTED turn route (harness shape of agent-decision-concurrency.test.ts).
 *
 *  Y1 a receipt whose first turn (session 1) filed evidence and was then
 *     refused because the session closed while it sat at the model (record
 *     `failed`, nothing persisted on session 1) is presented by a SECOND
 *     agent session on the SAME lesson run: the second session recovers the
 *     record, its model re-requests the same evidence, and the identity —
 *     bound to the AUTHORIZED ATTEMPT, not the session — replays session
 *     1's row instead of minting a second canonical effect. One evidence
 *     row for the learner, counted once on session 2, one trace (seq 1 on
 *     session 2), nothing on session 1.
 *  Y2 (store level) a recovery of an expired claim must SERIALIZE behind an
 *     in-flight fenced effect of the still-current holder: while worker A's
 *     transactional evidence effect is open (decision row locked), B's
 *     claimDecision must not resolve; once A's effect commits, B recovers,
 *     reads A's effect as `done`, and A's finalize is refused (claim_lost).
 *     Pins the lock ordering the store comments promise.
 *  Y3 different-receipt overlap where BOTH turns file evidence: both effect
 *     identities are distinct, both rows are durable, the persisted counter
 *     equals the durable rows (no lost counter), seq is [1, 2].
 *
 * Skipped without DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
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
  /** Hold every model call while set. */
  gate: { promise: Promise<void>; release: () => void } | null;
  /** Hold only the N-th model call (1-based, counted across the harness). */
  holdCall: { at: number; gate: { promise: Promise<void>; release: () => void } } | null;
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

function deferred(): { promise: Promise<void>; release: () => void } {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
}

async function bootstrap(): Promise<Harness> {
  const recSvc: Server = createServer((req, res) => {
    req.on("data", () => {});
    req.on("end", () => {
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ recommendation: { id: "rec-probe" } }));
    });
  });
  await new Promise<void>((r) => recSvc.listen(0, "127.0.0.1", r));
  process.env.RECOMMENDATION_SVC_URL = `http://127.0.0.1:${(recSvc.address() as { port: number }).port}`;

  const tables = await import("@aivo/db");
  const { provisionTestDatabase } = tables;
  const { registerAgentSessionRoutes } = await import("../src/routes/agentSession.js");
  const { makePgAgentStore } = await import("../src/agent/decision-store.js");
  const { db, teardown } = await provisionTestDatabase();

  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tables.tenants).values({ name: `c05v5-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05v5-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05v5-l-${stamp}@test.local` } as any)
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
    holdCall: null,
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
      store: makePgAgentStore(db),
      async callAiTurn(payload) {
        harness.aiCalls.push(payload);
        const n = harness.aiCalls.length;
        if (harness.gate) await harness.gate.promise;
        if (harness.holdCall && harness.holdCall.at === n) await harness.holdCall.gate.promise;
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

async function openSession(hz: Harness, opts: { lessonRunId?: string } = {}): Promise<{ sessionId: string; lessonRunId: string }> {
  const { initialAgentState } = await import("../src/agent/orchestrator.js");
  const lessonRunId = opts.lessonRunId ?? crypto.randomUUID();
  const [row] = await hz.db
    .insert(hz.tables.tutorSessions)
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
  const base = { lessonSessionId: lessonRunId, tenantId: hz.tenantId, learnerId: hz.learnerId, tutorSlug: "nova", stepId, payload: {} };
  await hz.db.insert(hz.tables.lessonShellEvents).values({
    ...base,
    eventType: "response_submitted",
    clientEventId: `${stepId}-evt`,
    createdAt: new Date(Date.now() - 200),
  });
  const [verdict] = await hz.db
    .insert(hz.tables.lessonShellEvents)
    .values({ ...base, eventType: "answer_incorrect", clientEventId: `${stepId}-evt:verdict`, createdAt: new Date(Date.now() - 100) })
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
    receipt: { kind: "lesson_shell_step", lessonSessionId: lessonRunId, stepId, clientEventId: `${stepId}-evt:verdict` },
  };
}

const postTurn = (hz: Harness, sessionId: string, obs: Record<string, unknown>) =>
  hz.app.inject({ method: "POST", url: `/api/tutor/agent/session/${sessionId}/turn`, payload: { learnerId: hz.learnerId, observation: obs } });

const SCAFFOLD: AiTurnResult = {
  kind: "action",
  action: { kind: "insert_scaffold", scaffold: "Count up from 3." },
  rationale: "miss on the same skill",
  usage: { prompt_tokens: 200, completion_tokens: 20 },
};
const evidenceTurn = (): AiTurnResult => ({
  kind: "tool_request",
  tool_calls: [{ name: "file_evidence", arguments: { kind: "observation", note: "Counted on fingers to reach the answer." } }],
  usage: { prompt_tokens: 50, completion_tokens: 5 },
});

const loadState = async (hz: Harness, sessionId: string) => {
  const [row] = await hz.db.select().from(hz.tables.tutorSessions).where(eq(hz.tables.tutorSessions.id, sessionId));
  return row.agentState as { seq: number; writes: { evidence: number; proposals: number; memories: number } };
};
const traces = (hz: Harness, sessionId: string): Promise<Array<{ seq: number }>> =>
  hz.db.select().from(hz.tables.tutorDecisionTraces).where(eq(hz.tables.tutorDecisionTraces.sessionId, sessionId)).orderBy(asc(hz.tables.tutorDecisionTraces.seq));
const decisionsOf = (hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> =>
  hz.db.select().from(hz.tables.tutorAgentDecisions).where(eq(hz.tables.tutorAgentDecisions.sessionId, sessionId));
const evidenceOfLearner = (hz: Harness): Promise<Array<Record<string, unknown>>> =>
  hz.db.select().from(hz.tables.tutorSessionEvidence).where(eq(hz.tables.tutorSessionEvidence.learnerId, hz.learnerId));
const effectsOfDecision = (hz: Harness, decisionId: string): Promise<Array<Record<string, unknown>>> =>
  hz.db.select().from(hz.tables.tutorAgentEffects).where(eq(hz.tables.tutorAgentEffects.decisionId, decisionId));

describe("C05 verify-5 probes — attempt-bound dedup across sessions, recovery behind a fenced effect, overlap with effects (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("Y1 a second agent session on the same lesson run recovers a receipt the first session filed evidence for and was refused on (closed mid-turn): the evidence identity replays, no second canonical effect", async () => {
    const hz = h!;
    const { tutorSessions } = hz.tables;
    const first = await openSession(hz);
    const verdictId = await seedMiss(hz, first.lessonRunId, "sZ");
    const evidenceBefore = (await evidenceOfLearner(hz)).length;
    hz.scripts.set("sZ", [evidenceTurn(), SCAFFOLD, evidenceTurn(), SCAFFOLD]);
    hz.aiCalls = [];
    const obs = observation(first.lessonRunId, "sZ");

    // Session 1: the evidence lands (tool roundtrip), then the turn sits at
    // its second model call while the session is closed underneath it.
    const hold = deferred();
    hz.holdCall = { at: 2, gate: hold };
    const p1 = postTurn(hz, first.sessionId, obs);
    for (let i = 0; i < 50 && hz.aiCalls.length < 2; i += 1) await new Promise((r) => setTimeout(r, 20));
    assert.equal(hz.aiCalls.length, 2, "session 1 is at its second model call (after the evidence effect)");
    assert.equal((await evidenceOfLearner(hz)).length, evidenceBefore + 1, "session 1's evidence row is durable");
    await hz.db.update(tutorSessions).set({ completedAt: new Date() }).where(eq(tutorSessions.id, first.sessionId));
    hold.release();
    hz.holdCall = null;
    const refused = await p1;
    assert.equal(refused.statusCode, 409, refused.body);
    assert.equal((await traces(hz, first.sessionId)).length, 0, "nothing persisted on the closed session");
    assert.equal((await loadState(hz, first.sessionId)).seq, 0);
    const [rec] = await decisionsOf(hz, first.sessionId);
    assert.equal(rec.status, "failed", "the record is released for recovery");
    assert.equal(rec.receiptEventId, verdictId);

    // Session 2 on the SAME lesson run presents the same receipt.
    const second = await openSession(hz, { lessonRunId: first.lessonRunId });
    const callsBefore = hz.aiCalls.length;
    const recovered = await postTurn(hz, second.sessionId, obs);
    assert.equal(recovered.statusCode, 200, recovered.body);
    const body = recovered.json() as Record<string, unknown>;
    assert.equal(body.kind, "action");
    assert.equal(body.decisionId, rec.id, "the SAME decision record, recovered by the second session");
    assert.equal(body.replayed, false);
    assert.equal(body.seq, 1);
    assert.equal(hz.aiCalls.length, callsBefore + 2, "session 2 ran its own model loop (tool roundtrip + action)");
    // Its model re-requested the evidence: the identity is bound to the
    // attempt, so it REPLAYED session 1's row — nothing minted twice.
    const fedBack = hz.aiCalls.at(-1)!.tool_results as Array<{ name: string; result: Record<string, unknown> }>;
    assert.equal(fedBack[0].name, "file_evidence");
    assert.equal(fedBack[0].result.idempotent_replay, true, "the second session's evidence call met session 1's identity");
    assert.equal((await evidenceOfLearner(hz)).length, evidenceBefore + 1, "ONE canonical evidence row for the receipt across both sessions");
    const ledger = await effectsOfDecision(hz, String(rec.id));
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].status, "done");
    assert.equal(ledger[0].attemptId, first.lessonRunId, "the identity names the authorized attempt");
    const state2 = await loadState(hz, second.sessionId);
    assert.equal(state2.writes.evidence, 1, "counted once, on the session that decided");
    assert.equal(state2.seq, 1);
    assert.deepEqual((await traces(hz, second.sessionId)).map((t) => t.seq), [1]);
    assert.equal((await traces(hz, first.sessionId)).length, 0);
    const [moved] = await decisionsOf(hz, second.sessionId);
    assert.equal(moved.id, rec.id, "the record moved to the recovering session");
    assert.equal(moved.status, "decided");
    assert.equal(moved.attempts, 2);
    assert.equal((await decisionsOf(hz, first.sessionId)).length, 0);

    // A lost-response retry from session 2 replays the same id verbatim.
    const retry = await postTurn(hz, second.sessionId, obs);
    assert.equal(retry.statusCode, 200);
    assert.deepEqual(retry.json(), { ...body, replayed: true });
    assert.equal((await evidenceOfLearner(hz)).length, evidenceBefore + 1);
  });

  it("Y2 (store) a recovery of an expired claim serializes behind the holder's in-flight fenced effect: the recoverer sees the effect as done, the holder's finalize is refused", async () => {
    const hz = h!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const { tutorAgentDecisions, tutorSessionEvidence } = hz.tables;
    const store = makePgAgentStore(hz.db);
    const { sessionId, lessonRunId } = await openSession(hz);
    const verdictId = await seedMiss(hz, lessonRunId, "sQ");
    const claimInput = {
      tenantId: hz.tenantId,
      learnerId: hz.learnerId,
      sessionId,
      attemptId: lessonRunId,
      receiptSource: "lesson_shell_step" as const,
      receiptEventId: verdictId,
      leaseMs: 30_000,
    };
    const a = await store.claimDecision(claimInput);
    assert.equal(a.status, "claimed");
    if (a.status !== "claimed") return;
    // A's lease has lapsed (slow worker), but nobody recovered it yet.
    await hz.db.update(tutorAgentDecisions).set({ leaseExpiresAt: new Date(Date.now() - 1_000) }).where(eq(tutorAgentDecisions.id, a.decisionId));
    const identity = {
      tenantId: hz.tenantId,
      learnerId: hz.learnerId,
      sessionId,
      attemptId: lessonRunId,
      receiptEventId: verdictId,
      decisionId: a.decisionId,
      claimToken: a.claimToken,
      position: 0,
      tool: "file_evidence",
    };
    const key = effectIdentityKey(identity);
    const begun = await store.beginEffect(identity, key, 30_000);
    assert.deepEqual(begun, { status: "new", retaken: false });

    // A's transactional effect is open: the writer is inside the fence.
    const writerGate = deferred();
    let writerEntered = false;
    const applying = store.applyEffect(identity, key, async (tx: any) => {
      writerEntered = true;
      await tx.insert(tutorSessionEvidence).values({
        tenantId: hz.tenantId,
        sessionId,
        learnerId: hz.learnerId,
        skillId: "sQ",
        kind: "observation",
        note: "Counted on fingers.",
        masteryDelta: 0,
        effectKey: key,
      });
      await writerGate.promise;
      return { filed: true };
    });
    for (let i = 0; i < 50 && !writerEntered; i += 1) await new Promise((r) => setTimeout(r, 20));
    assert.equal(writerEntered, true);

    // B tries to recover the expired claim NOW: it must wait for A's effect.
    let bSettled = false;
    const recovering = store.claimDecision(claimInput).then((r) => {
      bSettled = true;
      return r;
    });
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(bSettled, false, "the recovery is blocked behind the fenced effect's decision-row lock");

    writerGate.release();
    const applied = await applying;
    assert.deepEqual(applied, { status: "done", result: { filed: true } });
    const b = await recovering;
    assert.equal(b.status, "claimed");
    if (b.status !== "claimed") return;
    assert.equal(b.recovered, true);
    assert.equal(b.decisionId, a.decisionId);
    assert.notEqual(b.claimToken, a.claimToken);
    // B reads A's durable effect as done and would seed it once.
    const seen = await store.listDecisionEffects(a.decisionId);
    assert.deepEqual(seen.map((e) => [e.tool, e.position, e.status]), [["file_evidence", 0, "done"]]);
    const rows = await hz.db.select().from(tutorSessionEvidence).where(eq(tutorSessionEvidence.effectKey, key));
    assert.equal(rows.length, 1, "A's row committed exactly once");

    // A no longer holds the claim: any further effect and the finalize are refused.
    const late = await store.beginEffect({ ...identity, position: 1 }, effectIdentityKey({ ...identity, position: 1 }), 30_000);
    assert.deepEqual(late, { status: "claim_lost" });
    // The finalize merges and writes under the session lock BEFORE the
    // fenced flip of the record; a lost claim must roll ALL of it back
    // (state, trace) — the merge running is not the durable outcome.
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    let mergeRan = false;
    const fin = await store.finalizeDecision({
      sessionId,
      decisionId: a.decisionId,
      claimToken: a.claimToken,
      merge: (current) => {
        mergeRan = true;
        const seq = (current?.seq ?? 0) + 1;
        const state = {
          ...initialAgentState({ tutorKey: "nova", negotiatedLevel: "STANDARD", deliveryLevel: "3", lessonRunId, aiPersonalizationConsent: true }),
          ...(current ?? {}),
          seq,
        };
        const decision = { kind: "deterministic" as const, action: null, effect: null, reason: "probe", rung: "full" as const, seq, latencyMs: 0 };
        return {
          state,
          decision,
          trace: {
            tenantId: hz.tenantId,
            sessionId,
            learnerId: hz.learnerId,
            tutorKey: "nova",
            seq,
            observationDigest: "probe",
            action: null,
            rationale: "",
            decision: "probe",
            rung: "full",
            latencyMs: 0,
          },
        };
      },
    });
    assert.deepEqual(fin, { ok: false, reason: "claim_lost" });
    assert.equal(mergeRan, true, "the merge ran inside the finalize transaction");
    assert.equal((await traces(hz, sessionId)).length, 0, "the stale finalize's trace was rolled back");
    assert.equal((await loadState(hz, sessionId)).seq, 0, "the stale finalize's state write was rolled back");
    const [rec] = await hz.db.select().from(tutorAgentDecisions).where(eq(tutorAgentDecisions.id, a.decisionId));
    assert.equal(rec.status, "in_progress");
    assert.equal(rec.claimToken, b.claimToken, "the record still belongs to the recoverer");
  });

  it("Y3 different-receipt overlap where both turns file evidence: distinct identities, both rows durable, the persisted counter equals the rows, seq [1, 2]", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "sA3");
    await seedMiss(hz, lessonRunId, "sB3");
    hz.scripts.set("sA3", [evidenceTurn(), SCAFFOLD]);
    hz.scripts.set("sB3", [evidenceTurn(), SCAFFOLD]);
    hz.aiCalls = [];
    const before = (await evidenceOfLearner(hz)).length;
    hz.gate = deferred();
    const pA = postTurn(hz, sessionId, observation(lessonRunId, "sA3", 4));
    const pB = postTurn(hz, sessionId, observation(lessonRunId, "sB3", 5));
    for (let i = 0; i < 50 && hz.aiCalls.length < 2; i += 1) await new Promise((r) => setTimeout(r, 20));
    assert.equal(hz.aiCalls.length, 2, "both turns at the model concurrently");
    const gate = hz.gate;
    hz.gate = null;
    gate.release();
    const [rA, rB] = await Promise.all([pA, pB]);
    assert.equal(rA.statusCode, 200, rA.body);
    assert.equal(rB.statusCode, 200, rB.body);
    assert.deepEqual([rA.json().seq, rB.json().seq].sort(), [1, 2]);
    const rows = await evidenceOfLearner(hz);
    assert.equal(rows.length, before + 2, "both turns' evidence rows are durable");
    const keys = new Set(rows.slice(-2).map((r) => r.effectKey));
    assert.equal(keys.size, 2, "two distinct identities (different receipts)");
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.evidence, 2, "the merged counter equals the durable rows — nothing lost");
    assert.equal(state.seq, 2);
    assert.deepEqual((await traces(hz, sessionId)).map((t) => t.seq), [1, 2]);
  });
});
