/**
 * C05 verification probe (round 8, verify-4 re-run) — the EXTERNAL effect's
 * ambiguous outcome. Real Postgres, the MOUNTED turn route (harness shape of
 * agent-decision-concurrency.test.ts / verify-6).
 *
 * The prompt: "Give every effectful tool call a server-issued idempotency
 * identity … enforce it in the memory/evidence/recommendation writers",
 * "one durable effect per identity", "no lost … counters", "preserve …
 * tool caps". The proposal writer POSTs recommendation-svc with
 * `AbortSignal.timeout(2_500)`. When the service COMMITS the proposal but
 * its response arrives after the abort (a slow service, a stalled
 * connection), tutor-svc sees a thrown fetch → `{ error }` → the ledger row
 * of that identity is settled `failed` and — because `runEffect` advances
 * the per-tool position before every call — the model's re-request is a
 * NEW identity under a NEW idempotency key, so the service's own replay of
 * the landed record never happens:
 *
 *  X1 the model re-requests a DIFFERENT proposable type after the error:
 *     the second POST goes out under a fresh key, the service files it, and
 *     the learner now holds TWO proposals from one session whose cap is one
 *     (the commit-time fence does not count a `failed` row, and the landed
 *     record is invisible to it).
 *  X2 the model re-requests the SAME type after the error: the service
 *     refuses the fresh key as `duplicate_pending` (its one-PENDING rule),
 *     the model is told its own landed proposal was rejected, and the
 *     merged counter stays 0 with ONE durable proposal (a lost counter —
 *     the next turn may then propose a different type past the cap).
 *
 * Expected RED until a transport-ambiguous external outcome is retried
 * under the SAME identity (do not advance the per-tool position when the
 * external writer threw / timed out, so the re-take of the `failed` row
 * re-POSTs the same `x-idempotency-key` and recommendation-svc answers 200
 * `idempotentReplay` with the record it holds, or 201 when nothing landed).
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
  /** Every proposal the fake service COMMITTED (recorded on arrival, before
   *  any response delay) with the status it answered. */
  proposals: Array<{ idempotencyKey: string | undefined; type: string; status: number; id: string }>;
  /** When > 0, the NEXT accepted proposal's response is delayed this long
   *  (the record is committed at once — the caller just never hears). */
  stallNextResponseMs: number;
  /** Forget the fake service's records (each case is its own session; the
   *  one-PENDING rule is per learner+type in the real service). */
  resetService: () => void;
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

async function bootstrap(): Promise<Harness> {
  const proposals: Harness["proposals"] = [];
  const recordByKey = new Map<string, { id: string; type: string }>();
  const pendingByType = new Map<string, string>();
  const harnessRef: { current: Harness | null } = { current: null };
  const recSvc: Server = createServer((req, res) => {
    let raw = "";
    req.on("error", () => {});
    res.on("error", () => {});
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const idempotencyKey = req.headers["x-idempotency-key"] as string | undefined;
      const body = JSON.parse(raw || "{}") as { type?: string };
      const type = String(body.type ?? "");
      // recommendation-svc since fix round 3: a repeated key replays the
      // record it already holds (200), checked BEFORE the pending rule.
      const replay = idempotencyKey ? recordByKey.get(idempotencyKey) : undefined;
      if (replay) {
        proposals.push({ idempotencyKey, type, status: 200, id: replay.id });
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ recommendation: { id: replay.id }, idempotentReplay: true }));
        return;
      }
      // One PENDING per (learner, type) → 409 duplicate_pending naming it.
      const pending = pendingByType.get(type);
      if (pending) {
        proposals.push({ idempotencyKey, type, status: 409, id: pending });
        res.writeHead(409, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "duplicate_pending", message: "a proposal of this type is pending", existingId: pending }));
        return;
      }
      const id = `rec-${proposals.length + 1}`;
      // COMMITTED now — whatever happens to the response.
      if (idempotencyKey) recordByKey.set(idempotencyKey, { id, type });
      pendingByType.set(type, id);
      proposals.push({ idempotencyKey, type, status: 201, id });
      const stall = harnessRef.current?.stallNextResponseMs ?? 0;
      if (harnessRef.current) harnessRef.current.stallNextResponseMs = 0;
      const respond = () => {
        try {
          res.writeHead(201, { "content-type": "application/json" });
          res.end(JSON.stringify({ recommendation: { id } }));
        } catch {
          // the caller aborted — the record is already committed
        }
      };
      if (stall > 0) setTimeout(respond, stall);
      else respond();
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
  const [t] = await db.insert(tables.tenants).values({ name: `c05v8-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05v8-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05v8-l-${stamp}@test.local` } as any)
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
    proposals,
    stallNextResponseMs: 0,
    resetService: () => {
      recordByKey.clear();
      pendingByType.clear();
    },
    teardown: async () => {
      await new Promise<void>((r) => recSvc.close(() => r()));
      await teardown();
    },
  };
  harnessRef.current = harness;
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
  hz.db.select().from(hz.tables.tutorAgentEffects).where(eq(hz.tables.tutorAgentEffects.sessionId, sessionId)).orderBy(asc(hz.tables.tutorAgentEffects.position));

/** The proposals the service COMMITTED (201) for this test's window. */
const committed = (hz: Harness, from: number) => hz.proposals.slice(from).filter((p) => p.status === 201);

describe("C05 verify-8 probe — an external proposal that LANDED but timed out at tutor-svc (real Postgres, mounted route)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("X1 the model re-requests a DIFFERENT type after the timeout: at most ONE proposal may be committed for a session whose cap is one, and the counter must equal the durable proposals", async () => {
    const hz = h!;
    const { WRITE_CAPS } = await import("../src/agent/orchestrator.js");
    assert.equal(WRITE_CAPS.proposals, 1, "this probe assumes the shipped proposal cap of one");
    hz.resetService();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "x1");
    hz.scripts.set("x1", [
      propose("tutor_strategy_change", "Use counting-on strategy"),
      propose("preferred_surface_change", "Prefer the number line surface"),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    // The service commits the first proposal at once but answers only after
    // tutor-svc's 2.5 s abort — the caller sees a thrown fetch.
    hz.stallNextResponseMs = 3_200;

    const res = await postTurn(hz, sessionId, observation(lessonRunId, "x1"));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 3, "three model roundtrips: propose A (timed out), propose B, decide");
    const firstResult = (hz.aiCalls[1].tool_results as Array<{ name: string; result: Record<string, unknown> }>)[0].result;
    assert.equal(typeof firstResult.error, "string", `the timed-out POST surfaced as an error payload: ${JSON.stringify(firstResult)}`);

    const landed = committed(hz, from);
    const state = await loadState(hz, sessionId);
    const ledger = await effectRows(hz, sessionId);
    const shape = {
      committedProposals: landed.map((p) => p.type),
      mergedCounter: state.writes.proposals,
      ledger: ledger.map((e) => [e.position, e.status]),
    };
    assert.ok(
      landed.length <= WRITE_CAPS.proposals,
      `the service holds ${landed.length} committed proposals for one session with cap ${WRITE_CAPS.proposals}: ${JSON.stringify(shape)}`,
    );
    assert.equal(
      state.writes.proposals,
      landed.length,
      `the merged counter must equal the durable proposals: ${JSON.stringify(shape)}`,
    );
  });

  it("X2 the model re-requests the SAME type after the timeout: the landed proposal must be recognised (idempotent replay) and counted once, never reported as rejected", async () => {
    const hz = h!;
    hz.resetService();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "x2");
    hz.scripts.set("x2", [
      propose("tutor_strategy_change", "Use counting-on strategy"),
      propose("tutor_strategy_change", "Use counting-on strategy"),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.stallNextResponseMs = 3_200;

    const res = await postTurn(hz, sessionId, observation(lessonRunId, "x2"));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 3);
    const secondResult = (hz.aiCalls[2].tool_results as Array<{ name: string; result: Record<string, unknown> }>)[0].result;
    const landed = committed(hz, from);
    const state = await loadState(hz, sessionId);
    const shape = {
      committedProposals: landed.map((p) => [p.type, p.id]),
      answered: hz.proposals.slice(from).map((p) => [p.status, p.idempotencyKey?.slice(0, 24)]),
      mergedCounter: state.writes.proposals,
      secondResult,
    };
    assert.equal(landed.length, 1, `exactly one proposal committed: ${JSON.stringify(shape)}`);
    assert.equal(
      secondResult.proposed,
      true,
      `the re-request must resolve to the landed record (not a duplicate_pending refusal): ${JSON.stringify(shape)}`,
    );
    assert.equal(state.writes.proposals, 1, `the ONE durable proposal is counted once: ${JSON.stringify(shape)}`);
  });
});
