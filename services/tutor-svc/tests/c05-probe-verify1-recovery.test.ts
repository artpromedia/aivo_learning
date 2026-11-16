/**
 * C05 verification probes (round 1) — refutation attempts against the
 * recovered-claim path and the second-session policy, through the MOUNTED
 * turn route on REAL Postgres (harness shape of
 * agent-decision-concurrency.test.ts).
 *
 *  V1 recovered claim, model re-orders its tools: the crashed run filed
 *     `file_evidence` at call position 0; the retry's model calls `remember`
 *     first and `file_evidence` second. Effect identities are bound to the
 *     GLOBAL call position, so the second `file_evidence` is a NEW identity
 *     — the probe asks whether one receipt can still end up with two
 *     canonical evidence rows.
 *  V2 recovered claim, model does NOT re-call the tool: the evidence row the
 *     crashed run filed exists, the retry decides without re-filing — the
 *     probe asks whether the session's write counter still reflects the
 *     durable row (the cap accounting).
 *  V3 two agent sessions on the SAME lesson run deliver the same receipt in
 *     the same tick: exactly one decides, the other is 202 naming the same
 *     id, and the loser's later retry replays the winner's decision with no
 *     effect / trace / record / seq under the loser.
 *  V4 a decision refused at the finalize because the session closed leaves a
 *     `failed`, recoverable record — and a retry on the closed session is
 *     refused at the route (409) without recovering or deciding anything.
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
  crash: { beforeFinalize: boolean };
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
  const tables = await import("@aivo/db");
  const { provisionTestDatabase } = tables;
  const { registerAgentSessionRoutes } = await import("../src/routes/agentSession.js");
  const { db, teardown } = await provisionTestDatabase();

  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tables.tenants)
    .values({ name: `c05v1-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05V1 Parent", role: "PARENT", email: `c05v1-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05V1 Learner", role: "LEARNER", email: `c05v1-l-${stamp}@test.local` } as any)
    .returning();
  const [l] = await db
    .insert(tables.learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "C05V1 Learner" } as any)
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
    crash: { beforeFinalize: false },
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

async function openSession(hz: Harness, opts: { lessonRunId?: string } = {}): Promise<{ sessionId: string; lessonRunId: string }> {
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

async function loadState(hz: Harness, sessionId: string) {
  const [row] = await hz.db.select().from(hz.tables.tutorSessions).where(eq(hz.tables.tutorSessions.id, sessionId));
  return row.agentState as { seq: number; writes: { evidence: number; memories: number }; consumedReceipts: string[] };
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

describe("C05 verify-1 probes — recovered-claim effect accounting, simultaneous second session, close at finalize (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("V1 recovered claim whose model re-orders its tool calls: one receipt must not end with two canonical evidence rows", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "v1");
    // Crashed run: file_evidence at position 0, then died before the finalize.
    // Retry: the (non-deterministic) model asks for `remember` first, THEN
    // the same file_evidence — now at position 1.
    hz.scripts.set("v1", [EVIDENCE, SCAFFOLD, REMEMBER, EVIDENCE, SCAFFOLD]);
    hz.aiCalls = [];
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "v1");
    assert.equal((await postTurn(hz, sessionId, obs)).statusCode, 500, "the worker died before the final save");
    assert.equal((await evidenceRows(hz, sessionId)).length, 1, "the crashed run filed its evidence");

    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal((await memoryRows(hz, sessionId)).length, 1);
    const effects = await effectRows(hz, sessionId);
    const rows = await evidenceRows(hz, sessionId);
    assert.equal(
      rows.length,
      1,
      `ONE canonical evidence effect per receipt across crash + retry, got ${rows.length} rows / ledger ${JSON.stringify(
        effects.map((e) => ({ tool: e.tool, position: e.position, status: e.status })),
      )}`,
    );
    assert.equal((await loadState(hz, sessionId)).writes.evidence, rows.length, "the cap counter equals the durable rows");
  });

  it("V2 recovered claim whose model does NOT re-call the tool: the durable row the crashed run filed is still counted against the cap", async () => {
    const hz = h!;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "v2");
    hz.scripts.set("v2", [EVIDENCE, SCAFFOLD, SCAFFOLD]);
    hz.aiCalls = [];
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "v2");
    assert.equal((await postTurn(hz, sessionId, obs)).statusCode, 500);
    assert.equal((await evidenceRows(hz, sessionId)).length, 1);

    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().seq, 1);
    assert.equal((await evidenceRows(hz, sessionId)).length, 1, "still one durable row");
    assert.equal((await traces(hz, sessionId)).length, 1);
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.evidence, 1, "the durable evidence row is counted against the per-session cap");
  });

  it("V3 two agent sessions on the same lesson run deliver the same receipt in the same tick: one decides, the other is 202 then replays — nothing minted under the loser", async () => {
    const hz = h!;
    const a = await openSession(hz);
    const b = await openSession(hz, { lessonRunId: a.lessonRunId });
    await seedMiss(hz, a.lessonRunId, "v3");
    hz.scripts.set("v3", [EVIDENCE, SCAFFOLD, EVIDENCE, SCAFFOLD]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const obs = observation(a.lessonRunId, "v3");
    const both = Promise.all([postTurn(hz, a.sessionId, obs), postTurn(hz, b.sessionId, obs)]);
    await reachedModel(hz, 1);
    await sleep(200);
    assert.equal(hz.aiCalls.length, 1, "only ONE session reached the model for the receipt");
    hz.gate.release();
    hz.gate = null;
    const [ra, rb] = await both;
    assert.deepEqual([ra.statusCode, rb.statusCode].sort(), [200, 202], `${ra.body} | ${rb.body}`);
    const winner = ra.statusCode === 200 ? a : b;
    const loser = winner === a ? b : a;
    const won = (ra.statusCode === 200 ? ra : rb).json() as Record<string, unknown>;
    const lost = (ra.statusCode === 202 ? ra : rb).json() as Record<string, unknown>;
    assert.equal(lost.decisionId, won.decisionId);

    // The loser's client retries after retryAfterMs: the winner's decision replays.
    const replay = await postTurn(hz, loser.sessionId, obs);
    assert.equal(replay.statusCode, 200, replay.body);
    assert.deepEqual(replay.json(), { ...won, replayed: true });
    assert.equal((await evidenceRows(hz, winner.sessionId)).length, 1);
    assert.equal((await evidenceRows(hz, loser.sessionId)).length, 0, "no canonical effect under the loser session");
    assert.equal((await effectRows(hz, loser.sessionId)).length, 0);
    assert.equal((await traces(hz, loser.sessionId)).length, 0);
    assert.equal((await decisions(hz, loser.sessionId)).length, 0);
    assert.equal((await loadState(hz, loser.sessionId)).seq, 0);
    assert.equal((await loadState(hz, winner.sessionId)).seq, 1);
    assert.equal((await loadState(hz, winner.sessionId)).writes.evidence, 1);
  });

  it("V4 a finalize refused because the session closed leaves a failed record; a retry on the closed session is refused at the route without recovering it", async () => {
    const hz = h!;
    const { tutorSessions } = hz.tables;
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "v4");
    hz.scripts.set("v4", [EVIDENCE, SCAFFOLD, EVIDENCE, SCAFFOLD]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const obs = observation(lessonRunId, "v4");
    const pending = postTurn(hz, sessionId, obs);
    await reachedModel(hz, 1);
    assert.equal(hz.aiCalls.length, 1);
    await hz.db.update(tutorSessions).set({ completedAt: new Date() }).where(eq(tutorSessions.id, sessionId));
    hz.gate.release();
    hz.gate = null;
    const res = await pending;
    assert.equal(res.statusCode, 409, res.body);
    const [rec] = await decisions(hz, sessionId);
    assert.equal(rec.status, "failed");
    assert.equal(rec.attempts, 1);
    // The tool effect the turn had filed before the close remains, deduped
    // by identity — it is the only thing that survives the refused turn.
    assert.equal((await evidenceRows(hz, sessionId)).length, 1);
    assert.equal((await traces(hz, sessionId)).length, 0);
    assert.equal((await loadState(hz, sessionId)).seq, 0);

    const modelCalls = hz.aiCalls.length;
    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 409, retry.body);
    assert.equal(hz.aiCalls.length, modelCalls, "no model call on a closed session");
    const [after] = await decisions(hz, sessionId);
    assert.equal(after.status, "failed");
    assert.equal(after.attempts, 1, "the closed session's retry did not recover the claim");
    assert.equal((await traces(hz, sessionId)).length, 0);
  });
});
