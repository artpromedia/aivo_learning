/**
 * C05 verification probe (round 6, verify-3) — per-session WRITE CAPS under
 * a different-receipt overlap. Real Postgres, the MOUNTED turn route
 * (harness shape of agent-decision-concurrency.test.ts / verify-5).
 *
 * The prompt: "Preserve the current authorization, canonical consent, tool
 * caps and server-derived verdict checks" and "serialize or compare-and-swap
 * the session state so competing different receipts cannot lose counters".
 * The finalize now merges counters exactly (verify-5 Y3), but the cap GATE
 * (orchestrator.executeTool: `ctx.state.writes.evidence >= WRITE_CAPS.evidence`)
 * still reads the counter as LOADED at the top of the turn, so two turns
 * that overlap at the model both pass the gate at cap − 1 and both file:
 * the durable rows and the merged counter exceed the cap by the overlap
 * degree. This probe pins the requirement (the cap holds under overlap):
 *
 *  Z1 evidence cap (5): a session at writes.evidence = 4, two different
 *     receipts overlapping at the model, both models request file_evidence:
 *     at most ONE new evidence row lands, the merged counter is exactly 5,
 *     and the refused turn's model was told the cap was reached (no silent
 *     drop, no fabricated `filed: true`).
 *
 * Skipped without DATABASE_URL. Expected RED until the cap is enforced
 * against the CURRENT counter (e.g. inside the fenced effect transaction:
 * lock the session row, count agent_state.writes + this decision's done
 * rows, refuse with the same `cap reached` payload) — see C05-verify-3.md F2.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import Fastify, { type FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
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
  const [t] = await db.insert(tables.tenants).values({ name: `c05v6-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05v6-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05v6-l-${stamp}@test.local` } as any)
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
        if (harness.gate) await harness.gate.promise;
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

async function openSession(
  hz: Harness,
  writes: { evidence: number; proposals: number; memories: number },
): Promise<{ sessionId: string; lessonRunId: string }> {
  const { initialAgentState } = await import("../src/agent/orchestrator.js");
  const lessonRunId = crypto.randomUUID();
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
      agentState: {
        ...initialAgentState({
          tutorKey: "nova",
          negotiatedLevel: "STANDARD",
          deliveryLevel: "3",
          lessonRunId,
          aiPersonalizationConsent: true,
        }),
        writes,
      },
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
const evidenceOfSession = (hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> =>
  hz.db.select().from(hz.tables.tutorSessionEvidence).where(eq(hz.tables.tutorSessionEvidence.sessionId, sessionId));

describe("C05 verify-6 probe — write caps hold under a different-receipt overlap (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("Z1 evidence cap 5: two overlapping turns at writes.evidence = 4 both request file_evidence — at most one row lands, the counter is exactly 5, the refused model is told", async () => {
    const hz = h!;
    const { WRITE_CAPS } = await import("../src/agent/orchestrator.js");
    const { sessionId, lessonRunId } = await openSession(hz, { evidence: WRITE_CAPS.evidence - 1, proposals: 0, memories: 0 });
    await seedMiss(hz, lessonRunId, "zA");
    await seedMiss(hz, lessonRunId, "zB");
    hz.scripts.set("zA", [evidenceTurn(), SCAFFOLD]);
    hz.scripts.set("zB", [evidenceTurn(), SCAFFOLD]);
    hz.aiCalls = [];
    hz.gate = deferred();
    const pA = postTurn(hz, sessionId, observation(lessonRunId, "zA", 4));
    const pB = postTurn(hz, sessionId, observation(lessonRunId, "zB", 5));
    for (let i = 0; i < 50 && hz.aiCalls.length < 2; i += 1) await new Promise((r) => setTimeout(r, 20));
    assert.equal(hz.aiCalls.length, 2, "both turns at the model concurrently (overlap established)");
    const gate = hz.gate;
    hz.gate = null;
    gate.release();
    const [rA, rB] = await Promise.all([pA, pB]);
    assert.equal(rA.statusCode, 200, rA.body);
    assert.equal(rB.statusCode, 200, rB.body);
    assert.deepEqual([rA.json().seq, rB.json().seq].sort(), [1, 2], "both decided, seq monotonic");

    const rows = await evidenceOfSession(hz, sessionId);
    const state = await loadState(hz, sessionId);
    // The second-roundtrip model calls carry the tool results: exactly one
    // of the two turns must have been refused with the cap payload.
    const secondCalls = hz.aiCalls.filter((c) => c.roundtrip === 1);
    assert.equal(secondCalls.length, 2, "each turn made its second (post-tool) model call");
    const capRefusals = secondCalls.filter((c) =>
      (c.tool_results as Array<{ name: string; result: Record<string, unknown> }>).some(
        (r) => r.name === "file_evidence" && typeof r.result.error === "string" && /cap reached/.test(r.result.error),
      ),
    );
    const filed = secondCalls.filter((c) =>
      (c.tool_results as Array<{ name: string; result: Record<string, unknown> }>).some(
        (r) => r.name === "file_evidence" && r.result.filed === true,
      ),
    );
    assert.ok(
      rows.length <= 1,
      `the evidence cap (${WRITE_CAPS.evidence}) must hold under overlap: ${rows.length} rows landed on a session already at ${WRITE_CAPS.evidence - 1}`,
    );
    assert.equal(state.writes.evidence, WRITE_CAPS.evidence, "the merged counter is exactly the cap, never above it");
    assert.equal(filed.length, 1, "exactly one turn filed evidence");
    assert.equal(capRefusals.length, 1, "the other turn's model was told the cap was reached (honest refusal, not a silent drop)");
  });
});
