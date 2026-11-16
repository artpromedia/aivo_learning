/**
 * C05 verification probes (round 2) — refutation attempts against the
 * effect fencing of a LOST claim and against the recommendation writer's
 * idempotency, through the MOUNTED turn route on REAL Postgres (harness
 * shape of agent-decision-concurrency.test.ts).
 *
 *  W1 stale claim holder mints NEW effects after its lease was recovered:
 *     worker A claims and sits at the model; its lease elapses; a retry B
 *     recovers the claim, reads an EMPTY ledger, and decides WITHOUT any
 *     tool call (finalized, seq 1). A then wakes up and asks for
 *     file_evidence, remember and propose_recommendation. A's finalize is
 *     refused (claim lost → 202 in_progress), but the probe asks whether
 *     A's effects nevertheless landed durably: an evidence row, a memory row
 *     (retrievable on later turns) and a parent-visible proposal, none of
 *     which belong to the decision that was served and none of which the
 *     session's write counters know about.
 *  W2 recommendation writer against a recommendation-svc that behaves like
 *     the SHIPPED one (routes/propose.ts: a repeated `x-idempotency-key`
 *     replays the record it filed, 200 `idempotentReplay`, BEFORE the
 *     one-PENDING-per-(learner, type) rule → 409 duplicate_pending): the
 *     proposal POST landed, the ledger completion was lost and the worker
 *     died before the finalize; the retry re-takes the pending effect and
 *     re-POSTs the SAME key. The probe asks whether the durable proposal is
 *     still counted against the cap and whether the model is told it landed.
 *     (Fixture re-shaped in fix round 7: the original W2 modelled a service
 *     that ignored the key, a shape that no longer ships — the re-POST was
 *     refused 409 naming our own record and the orchestrator "credited" it,
 *     which verify-6 showed misattributes a FOREIGN record on the crash
 *     paths. The credit is gone; the key replay is the only evidence that
 *     counts a landed proposal.)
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
  gate: { promise: Promise<void>; release: () => void } | null;
  crash: { beforeFinalize: boolean; inEffectComplete: boolean };
  /** "always201" mirrors the implementer's fake; "realistic" mirrors the
   *  shipped recommendation-svc routes/propose.ts (a repeated
   *  x-idempotency-key replays the filed record 200 BEFORE the pending
   *  rule; otherwise one PENDING per learner+type → 409 duplicate_pending). */
  recSvcMode: "always201" | "realistic";
  proposals: Array<{ idempotencyKey: string | undefined; body: Record<string, unknown>; status: number }>;
  /** Forget the fake service's PENDING proposals (per-test isolation). */
  resetRecSvc: () => void;
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

function deferred(): { promise: Promise<void>; release: () => void } {
  let release!: () => void;
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Wait until `n` model calls have started (bounded), not for a fixed time:
 *  a slow runner can take longer than any fixed sleep to reach the model. */
async function reachedModel(hz: { aiCalls: unknown[] }, n: number, deadlineMs = 10_000): Promise<void> {
  const until = Date.now() + deadlineMs;
  while (hz.aiCalls.length < n && Date.now() < until) await sleep(10);
}

async function bootstrap(): Promise<Harness> {
  const proposals: Harness["proposals"] = [];
  const pendingByLearnerType = new Map<string, string>();
  const recordByKey = new Map<string, string>();
  let harness!: Harness;
  const recSvc: Server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = JSON.parse(raw || "{}") as Record<string, unknown>;
      const key = `${String(body.learnerId)}:${String(body.type)}`;
      const idempotencyKey = req.headers["x-idempotency-key"] as string | undefined;
      if (harness.recSvcMode === "realistic" && idempotencyKey && recordByKey.has(idempotencyKey)) {
        // The shipped service: a repeated key replays the record it filed,
        // checked BEFORE the pending rule (routes/propose.ts).
        proposals.push({ idempotencyKey, body, status: 200 });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ recommendation: { id: recordByKey.get(idempotencyKey) }, idempotentReplay: true }));
        return;
      }
      if (harness.recSvcMode === "realistic" && pendingByLearnerType.has(key)) {
        proposals.push({ idempotencyKey, body, status: 409 });
        res.writeHead(409, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            error: "duplicate_pending",
            existingId: pendingByLearnerType.get(key),
            message: `a PENDING ${String(body.type)} recommendation already exists for this learner`,
          }),
        );
        return;
      }
      const id = `rec-${proposals.length + 1}`;
      pendingByLearnerType.set(key, id);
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
    .values({ name: `c05v2-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05V2 Parent", role: "PARENT", email: `c05v2-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05V2 Learner", role: "LEARNER", email: `c05v2-l-${stamp}@test.local` } as any)
    .returning();
  const [l] = await db
    .insert(tables.learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C05V2 Learner" } as any)
    .returning();

  harness = {
    app: Fastify({ logger: false }),
    db,
    tables,
    tenantId: t.id,
    learnerId: l.id,
    aiCalls: [],
    scripts: new Map(),
    gate: null,
    crash: { beforeFinalize: false, inEffectComplete: false },
    recSvcMode: "always201",
    proposals,
    resetRecSvc: () => {
      pendingByLearnerType.clear();
      recordByKey.clear();
    },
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
        beforeEffectComplete: () => {
          if (harness.crash.inEffectComplete) {
            harness.crash.inEffectComplete = false;
            throw new Error("synthetic crash: effect ledger completion lost");
          }
        },
      }),
      async callAiTurn(payload) {
        harness.aiCalls.push(payload);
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
      now: () => {
        if (harness.crash.beforeFinalize && harness.aiCalls.length > 0) {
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
const EVIDENCE = toolTurn("file_evidence", { kind: "observation", note: "Counted on fingers to reach the answer." });
const REMEMBER = toolTurn("remember", { kind: "strategy_preference", content: "Counting up from the bigger number helps." });
const PROPOSE = toolTurn("propose_recommendation", {
  type: "tutor_strategy_change",
  title: "Use counting-on strategy",
  parent_summary: "Nova noticed counting up from the larger number helps this learner.",
  proposed_value: { strategy: "count_on" },
});

async function loadState(hz: Harness, sessionId: string) {
  const [row] = await hz.db.select().from(hz.tables.tutorSessions).where(eq(hz.tables.tutorSessions.id, sessionId));
  return row.agentState as {
    seq: number;
    writes: { evidence: number; proposals: number; memories: number };
    consumedReceipts: string[];
  };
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
const memoryRows = (hz: Harness, sessionId: string) =>
  hz.db
    .select()
    .from(hz.tables.tutorMemories)
    .where(eq(hz.tables.tutorMemories.sourceSessionId, sessionId)) as Promise<Array<Record<string, unknown>>>;
const effectRows = (hz: Harness, sessionId: string) =>
  hz.db
    .select()
    .from(hz.tables.tutorAgentEffects)
    .where(eq(hz.tables.tutorAgentEffects.sessionId, sessionId)) as Promise<Array<Record<string, unknown>>>;

describe("C05 verify-2 probes — effect fencing of a lost claim, recommendation writer idempotency (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("W1 a worker whose lease was recovered must NOT mint new effects after the recoverer decided without them (no side effects from a refused turn)", async () => {
    const hz = h!;
    hz.recSvcMode = "always201";
    const { tutorAgentDecisions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "w1");
    // Script order: the retry B (ungated) consumes first and decides at
    // once; the original A then asks for all three effects and decides.
    hz.scripts.set("w1", [SCAFFOLD, EVIDENCE, REMEMBER, PROPOSE, SCAFFOLD]);
    hz.aiCalls = [];
    const proposalsBefore = hz.proposals.length;
    const obs = observation(lessonRunId, "w1");

    hz.gate = deferred();
    const gateA = hz.gate;
    const pA = postTurn(hz, sessionId, obs);
    await reachedModel(hz, 1);
    assert.equal(hz.aiCalls.length, 1, "A is at the model");
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.status, "in_progress");
    // A's lease elapses while it waits on the model.
    await hz.db
      .update(tutorAgentDecisions)
      .set({ leaseExpiresAt: new Date(Date.now() - 1_000) })
      .where(eq(tutorAgentDecisions.id, rec.id as string));

    // B recovers the claim and decides WITHOUT any tool.
    hz.gate = null;
    const rB = await postTurn(hz, sessionId, obs);
    assert.equal(rB.statusCode, 200, rB.body);
    const decidedB = rB.json() as Record<string, unknown>;
    assert.equal(decidedB.decisionId, rec.id);
    assert.equal(decidedB.seq, 1);
    assert.equal((await evidenceRows(hz, sessionId)).length, 0, "B filed nothing");
    assert.equal((await memoryRows(hz, sessionId)).length, 0);
    assert.equal(hz.proposals.length, proposalsBefore, "B proposed nothing");
    const [afterB] = await decisions(hz, sessionId);
    assert.equal(afterB.status, "decided");
    assert.equal(afterB.attempts, 2);

    // A wakes up with a LOST claim and asks for every effect.
    gateA.release();
    const rA = await pA;
    assert.equal(rA.statusCode, 202, `A's decision must not commit: ${rA.body}`);
    assert.equal(rA.json().kind, "in_progress");

    // Refutation targets: a refused turn must have NO side effects, and the
    // served decision's counters must equal the durable rows.
    const evidence = await evidenceRows(hz, sessionId);
    const memories = await memoryRows(hz, sessionId);
    const proposalsFromA = hz.proposals.length - proposalsBefore;
    const ledger = (await effectRows(hz, sessionId)).map((e) => [e.tool, e.status, e.claimToken === afterB.claimToken]);
    const state = await loadState(hz, sessionId);
    assert.equal(state.seq, 1);
    assert.deepEqual((await traces(hz, sessionId)).map((t) => t.seq), [1], "exactly one trace (B's)");
    assert.equal(
      evidence.length,
      0,
      `a worker whose claim was lost filed ${evidence.length} evidence row(s) under a refused turn; ledger=${JSON.stringify(ledger)}`,
    );
    assert.equal(memories.length, 0, `a lost-claim worker wrote ${memories.length} memory row(s) (retrievable on later turns) under a refused turn`);
    assert.equal(proposalsFromA, 0, `a lost-claim worker sent ${proposalsFromA} parent-visible proposal(s) under a refused turn`);
    assert.equal(state.writes.evidence, evidence.length, "counter equals durable evidence rows");
    assert.equal(state.writes.memories, memories.length, "counter equals durable memory rows");

    // A client retry replays B's decision verbatim; nothing else changes.
    const rC = await postTurn(hz, sessionId, obs);
    assert.equal(rC.statusCode, 200, rC.body);
    assert.deepEqual(rC.json(), { ...decidedB, replayed: true });
  });

  it("W2 recommendation writer vs the shipped (key-replaying) recommendation-svc: proposal landed, ledger completion lost, worker died — the retry re-sends the SAME key, is answered 200 replay, counts the ONE durable proposal and does not tell the model it was rejected", async () => {
    const hz = h!;
    hz.recSvcMode = "realistic";
    hz.resetRecSvc();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "w2");
    hz.scripts.set("w2", [PROPOSE, SCAFFOLD, PROPOSE, SCAFFOLD]);
    hz.aiCalls = [];
    const before = hz.proposals.length;
    hz.crash.inEffectComplete = true;
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "w2");
    const crashed = await postTurn(hz, sessionId, obs);
    assert.equal(crashed.statusCode, 500, "the worker died before the final save");
    assert.equal(hz.proposals.length, before + 1, "the proposal left (201) before the crash");
    const [pendingEffect] = await effectRows(hz, sessionId);
    assert.equal(pendingEffect.status, "pending", "the ledger never learned it landed");
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.status, "failed");

    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().seq, 1);
    // The identity was re-taken and re-POSTed under the SAME key; the shipped
    // service replays the record it filed (200) before its pending rule.
    const outbound = hz.proposals.slice(before);
    assert.deepEqual(outbound.map((p) => p.status), [201, 200], "one landed, the re-POST was replayed by the key");
    assert.ok(outbound.every((p) => p.idempotencyKey === `tutor-propose:${pendingEffect.effectKey}`));
    const created = outbound.filter((p) => p.status === 201).length;
    assert.equal(created, 1, "ONE durable proposal");
    // Refutation targets: the counter must reflect the durable proposal and
    // the model must not have been told the effect was rejected.
    const fedBack = hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>;
    const [effect] = await effectRows(hz, sessionId);
    const state = await loadState(hz, sessionId);
    assert.equal(
      state.writes.proposals,
      created,
      `writes.proposals=${state.writes.proposals} while ${created} proposal is durable; model saw ${JSON.stringify(fedBack[0].result)}; ledger result ${JSON.stringify(effect.result)}`,
    );
    assert.notEqual(fedBack[0].result.rejected, "duplicate_pending", "the model was told its own landed proposal was a duplicate");
    assert.equal(fedBack[0].result.proposed, true, JSON.stringify(fedBack[0].result));
    assert.equal(fedBack[0].result.recommendation_id, "rec-" + (before + 1), "the replay names OUR landed record");
    assert.equal(fedBack[0].result.idempotent_replay, true);
    assert.equal(effect.status, "done");
    assert.equal((effect.result as Record<string, unknown>).proposed, true, "ledger row == counter");
    assert.equal((effect.result as Record<string, unknown>).recommendation_id, "rec-" + (before + 1));
  });
});
