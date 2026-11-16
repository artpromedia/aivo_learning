/**
 * C05 verification probe (round 11, verify-7) — an ABANDONED `pending`
 * external effect row is not a reservation once its decision is `decided`.
 *
 * Fix round 5 reserves the session's proposal slot for a `failed` row whose
 * outbound call THREW (`transport: true`) "whatever its age and whether its
 * decision was since decided" (capCountLocked) — the model that never
 * re-requests cannot let a second proposal out past a cap of one. The
 * sibling shape — a row left `pending` because the POST LANDED (201) and the
 * fenced ledger completion was lost (one pod kill between the service's
 * answer and the completion UPDATE, which also kills the finalize) — is the
 * MORE-likely-landed one, yet `capCountLocked` counts a `pending` row only
 * while it is younger than the lease AND its decision is not `decided`.
 *
 *  R1 the crashed run's proposal landed; the retry recovers the claim, is
 *     told the effect was "interrupted before confirmation", and decides
 *     WITHOUT re-requesting it (the recovery block leaves that choice to the
 *     model). The decision is `decided` with `writes.proposals = 0` while
 *     one proposal is durable. A later turn of the same session proposes a
 *     DIFFERENT type: the gate reads 0 < 1, the fence skips the abandoned
 *     row (its decision is decided), the POST goes out and lands — TWO
 *     durable parent-review items from a session whose cap is ONE, and the
 *     merged counter (1) disagrees with the durable proposals (2).
 *
 * Real Postgres, the mounted turn route, the real writers, the shipped
 * recommendation-svc shape (key replay before the pending rule). Skipped
 * without DATABASE_URL.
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
  crash: { beforeFinalize: boolean; inEffectComplete: boolean };
  proposals: Array<{ idempotencyKey: string | undefined; type: string; status: number; id: string }>;
  resetService: () => void;
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

async function bootstrap(): Promise<Harness> {
  const proposals: Harness["proposals"] = [];
  const recordByKey = new Map<string, { id: string; type: string }>();
  const pendingByType = new Map<string, string>();
  const recSvc: Server = createServer((req, res) => {
    let raw = "";
    req.on("error", () => {});
    res.on("error", () => {});
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const idempotencyKey = req.headers["x-idempotency-key"] as string | undefined;
      const body = JSON.parse(raw || "{}") as { type?: string };
      const type = String(body.type ?? "");
      const replay = idempotencyKey ? recordByKey.get(idempotencyKey) : undefined;
      if (replay) {
        proposals.push({ idempotencyKey, type, status: 200, id: replay.id });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ recommendation: { id: replay.id }, idempotentReplay: true }));
        return;
      }
      const pending = pendingByType.get(type);
      if (pending) {
        proposals.push({ idempotencyKey, type, status: 409, id: pending });
        res.writeHead(409, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "duplicate_pending", message: "a proposal of this type is pending", existingId: pending }));
        return;
      }
      const id = `rec-${proposals.length + 1}`;
      if (idempotencyKey) recordByKey.set(idempotencyKey, { id, type });
      pendingByType.set(type, id);
      proposals.push({ idempotencyKey, type, status: 201, id });
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ recommendation: { id } }));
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
  const [t] = await db.insert(tables.tenants).values({ name: `c05v11-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05v11-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05v11-l-${stamp}@test.local` } as any)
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
    crash: { beforeFinalize: false, inEffectComplete: false },
    proposals,
    resetService: () => {
      recordByKey.clear();
      pendingByType.clear();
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
const propose = (type: string, title: string): AiTurnResult => ({
  kind: "tool_request",
  tool_calls: [
    {
      name: "propose_recommendation",
      arguments: {
        type,
        title,
        parent_summary: "Nova noticed a change would help this learner in the next session.",
        proposed_value: { note: title },
      },
    },
  ],
  usage: { prompt_tokens: 50, completion_tokens: 5 },
});

const loadState = async (hz: Harness, sessionId: string) => {
  const [row] = await hz.db.select().from(hz.tables.tutorSessions).where(eq(hz.tables.tutorSessions.id, sessionId));
  return row.agentState as { seq: number; writes: { evidence: number; proposals: number; memories: number } };
};
const effectRows = (hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> =>
  hz.db.select().from(hz.tables.tutorAgentEffects).where(eq(hz.tables.tutorAgentEffects.sessionId, sessionId)).orderBy(asc(hz.tables.tutorAgentEffects.createdAt));
const decisionRows = (hz: Harness, sessionId: string): Promise<Array<Record<string, unknown>>> =>
  hz.db.select().from(hz.tables.tutorAgentDecisions).where(eq(hz.tables.tutorAgentDecisions.sessionId, sessionId));
const committed = (hz: Harness, from: number) => hz.proposals.slice(from).filter((p) => p.status === 201);

describe("C05 verify-11 probe — an abandoned `pending` external row (POST landed, completion lost, recovering model never re-requests) stops reserving the proposal slot once its decision is decided (real Postgres, mounted route)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("R1 proposal landed (201), ledger completion lost, worker died before the save; the retry decides WITHOUT re-requesting; a later turn's DIFFERENT-type proposal must NOT land a second durable proposal past the cap of one", async () => {
    const hz = h!;
    hz.resetService();
    const { WRITE_CAPS } = await import("../src/agent/orchestrator.js");
    assert.equal(WRITE_CAPS.proposals, 1, "the per-session proposal cap this probe reasons about");
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "r1");
    hz.scripts.set("r1", [propose("tutor_strategy_change", "Use counting-on strategy"), SCAFFOLD, SCAFFOLD]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    // One pod kill in the window between the service's 201 and the fenced
    // ledger completion: the completion is lost AND the finalize never runs.
    hz.crash.inEffectComplete = true;
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "r1");

    const crashed = await postTurn(hz, sessionId, obs);
    assert.equal(crashed.statusCode, 500, "the worker died before the final save");
    const [pendingRow] = await effectRows(hz, sessionId);
    assert.equal(pendingRow.status, "pending", "the ledger never learned the POST landed");
    assert.deepEqual(hz.proposals.slice(from).map((p) => p.status), [201], "the proposal LANDED");
    assert.equal(committed(hz, from).length, 1);
    assert.deepEqual((await loadState(hz, sessionId)).writes, { evidence: 0, proposals: 0, memories: 0 }, "nothing merged: the crashed run never finalized");

    // The retry recovers the claim, is told about the interrupted effect,
    // and decides without re-requesting it.
    hz.aiCalls = [];
    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().seq, 1);
    assert.equal(hz.aiCalls.length, 1, "the retry decided in one model call (no re-request)");
    const persona = String(hz.aiCalls[0].persona_context);
    assert.ok(persona.includes("Interrupted before confirmation"), persona.slice(-500));
    assert.equal(hz.proposals.length, from + 1, "nothing else reached the service");
    const [decision] = await decisionRows(hz, sessionId);
    assert.equal(decision.status, "decided");
    const afterRetry = await loadState(hz, sessionId);
    const ledgerAfterRetry = (await effectRows(hz, sessionId)).map((e) => [e.position, e.status]);
    assert.deepEqual(ledgerAfterRetry, [[0, "pending"]], "the landed proposal's row is abandoned pending under a decided decision");

    // A later turn of the same session: the model proposes a DIFFERENT type
    // (the service's one-PENDING rule is per type, so nothing refuses it).
    await seedMiss(hz, lessonRunId, "r1b");
    hz.scripts.set("r1b", [propose("preferred_surface_change", "Try the visual surface next time"), SCAFFOLD]);
    hz.aiCalls = [];
    const turn2 = await postTurn(hz, sessionId, observation(lessonRunId, "r1b", 5));
    assert.equal(turn2.statusCode, 200, turn2.body);
    assert.equal(turn2.json().seq, 2);
    const fedBack = (hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    const state = await loadState(hz, sessionId);
    const durable = committed(hz, from);
    const shape = {
      counterAfterRetry: afterRetry.writes.proposals,
      mergedCounter: state.writes.proposals,
      committedProposals: durable.map((p) => [p.type, p.id]),
      answered: hz.proposals.slice(from).map((p) => [p.status, p.type]),
      secondResult: fedBack,
      ledger: (await effectRows(hz, sessionId)).map((e) => [e.position, e.status, (e.result as Record<string, unknown> | null)?.proposed ?? null]),
    };
    assert.ok(
      durable.length <= WRITE_CAPS.proposals,
      `the service holds ${durable.length} committed proposals for one session with cap ${WRITE_CAPS.proposals}: ${JSON.stringify(shape)}`,
    );
    // Policy-neutral: whichever way the abandoned row is handled (reserved
    // at the fence, or settled as ambiguous so the fix-5 reservation covers
    // it), the merged counter may under-shoot the durable proposals — it may
    // never exceed them (no phantom), and the cap above may never be passed.
    assert.ok(
      state.writes.proposals <= durable.length,
      `the merged counter must never exceed this session's durable proposals: ${JSON.stringify(shape)}`,
    );
  });
});
