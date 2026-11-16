/**
 * C05 verification probe (round 9, verify-5) — the fix-5 identity rewind
 * meets the fix-3 `duplicate_pending` re-take branch. Real Postgres, the
 * MOUNTED turn route, the real writers (harness shape of
 * c05-fix5-external-ambiguity.test.ts).
 *
 * Since fix round 3 recommendation-svc replays a repeated `x-idempotency-key`
 * (200) BEFORE its one-PENDING-per-(learner, type) rule, looking the key up
 * across every record of the learner whatever its status. Therefore, against
 * that service, a 409 `duplicate_pending` answered to a RE-SENT key can only
 * mean the key was never filed — the PENDING record it names belongs to an
 * EARLIER proposal (another session, another turn), not to this identity.
 *
 * `runEffect` still carries the fix-3 branch: on a RE-TAKEN identity a
 * `duplicate_pending` naming an `existing_id` is rewritten to
 * `{ proposed: true, recommendation_id: existing_id, idempotent_replay }`
 * and COUNTED. Before fix round 5 a re-take needed a crash + recovery (the
 * pending-row case the branch was written for). Fix round 5 rewinds the
 * per-tool position after ANY thrown adapter call, so a plain dropped
 * connection now re-takes the identity inside the same healthy turn:
 *
 *  N1 a PENDING `tutor_strategy_change` already exists for the learner (an
 *     earlier session's proposal, awaiting the parent); this session's first
 *     POST never reaches the service (socket dropped — nothing landed); the
 *     model re-requests the same type → the service answers 409 naming the
 *     OLD record → the orchestrator must tell the model the same thing a
 *     first attempt is told (`proposed: false, rejected: duplicate_pending`)
 *     and count nothing: this session filed NO proposal.
 *  N0 (baseline, expected green today) the same session without the drop:
 *     the first POST is refused 409 and nothing is counted.
 *
 * Expected RED on N1 until the `duplicate_pending` re-take branch is limited
 * to re-takes whose earlier attempt is known to have reached the service
 * (a `pending` row: POST sent, completion lost) — or dropped altogether now
 * that the service replays the key. Skipped without DATABASE_URL.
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
  /** Every request the fake service SAW, with what it did. */
  proposals: Array<{ idempotencyKey: string | undefined; type: string; status: number; id: string }>;
  /** true: the NEXT request's socket is destroyed before anything is read
   *  or committed (a dropped connection — nothing landed). */
  dropNextRequest: boolean;
  /** Seed a PENDING record of `type` "filed by an earlier session" (no key
   *  of this session). */
  seedForeignPending: (type: string, id: string) => void;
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
    if (harnessRef.current?.dropNextRequest) {
      harnessRef.current.dropNextRequest = false;
      proposals.push({ idempotencyKey: req.headers["x-idempotency-key"] as string | undefined, type: "", status: 0, id: "" });
      req.socket.destroy();
      return;
    }
    let raw = "";
    req.on("error", () => {});
    res.on("error", () => {});
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const idempotencyKey = req.headers["x-idempotency-key"] as string | undefined;
      const body = JSON.parse(raw || "{}") as { type?: string };
      const type = String(body.type ?? "");
      // recommendation-svc since fix round 3: a repeated key replays the
      // record it already holds (200), checked BEFORE the pending rule,
      // across every record of the learner.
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
  const [t] = await db.insert(tables.tenants).values({ name: `c05v9-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05v9-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05v9-l-${stamp}@test.local` } as any)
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
    dropNextRequest: false,
    seedForeignPending: (type, id) => {
      pendingByType.set(type, id);
    },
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
  hz.db.select().from(hz.tables.tutorAgentEffects).where(eq(hz.tables.tutorAgentEffects.sessionId, sessionId)).orderBy(asc(hz.tables.tutorAgentEffects.createdAt));
const toolResult = (hz: Harness, callIndex: number) =>
  (hz.aiCalls[callIndex].tool_results as Array<{ name: string; result: Record<string, unknown> }>)[0].result;
const committed = (hz: Harness, from: number) => hz.proposals.slice(from).filter((p) => p.status === 201);

describe("C05 verify-9 probe — a re-sent identity refused as duplicate_pending by a key-honouring service names a FOREIGN record (real Postgres, mounted route)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("N0 baseline: a PENDING of the same type from an earlier session — the first POST is refused 409, the model is told, nothing is counted", async () => {
    const hz = h!;
    hz.resetService();
    hz.seedForeignPending("tutor_strategy_change", "rec-old-N0");
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "n0");
    hz.scripts.set("n0", [propose("tutor_strategy_change", "Use counting-on strategy"), SCAFFOLD]);
    hz.aiCalls = [];
    const from = hz.proposals.length;

    const res = await postTurn(hz, sessionId, observation(lessonRunId, "n0"));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 2);
    const first = toolResult(hz, 1);
    assert.equal(first.proposed, false, JSON.stringify(first));
    assert.equal(first.rejected, "duplicate_pending");
    assert.equal(first.existing_id, "rec-old-N0");
    assert.equal(committed(hz, from).length, 0);
    assert.equal((await loadState(hz, sessionId)).writes.proposals, 0, "a refused first attempt counts nothing");
  });

  it("N1 the same, but the first POST never reaches the service (socket dropped) and the model re-requests: the re-sent identity is refused 409 naming the OLD record — the model must be told the refusal, and NOTHING may be counted (this session filed no proposal)", async () => {
    const hz = h!;
    hz.resetService();
    hz.seedForeignPending("tutor_strategy_change", "rec-old-N1");
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "n1");
    hz.scripts.set("n1", [
      propose("tutor_strategy_change", "Use counting-on strategy"),
      propose("tutor_strategy_change", "Use counting-on strategy"),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.dropNextRequest = true;

    const res = await postTurn(hz, sessionId, observation(lessonRunId, "n1"));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 3, "propose (dropped), propose again, decide");
    const first = toolResult(hz, 1);
    assert.equal(first.transport, true, JSON.stringify(first));

    const seen = hz.proposals.slice(from);
    assert.deepEqual(seen.map((p) => p.status), [0, 409], "dropped once, then refused by the pending rule (the key was never filed)");
    assert.equal(seen[1].idempotencyKey, seen[0].idempotencyKey, "the re-request re-sent the same key (fix round 5)");
    assert.equal(committed(hz, from).length, 0, "this session committed NO proposal on the service");

    const second = toolResult(hz, 2);
    const ledger = await effectRows(hz, sessionId);
    const state = await loadState(hz, sessionId);
    const shape = {
      secondResult: second,
      mergedCounter: state.writes.proposals,
      ledger: ledger.map((e) => [e.position, e.status, e.result]),
    };
    assert.notEqual(
      second.proposed,
      true,
      `the model must NOT be told it proposed — the PENDING record is an earlier session's, not this identity's: ${JSON.stringify(shape)}`,
    );
    assert.equal(second.rejected, "duplicate_pending", JSON.stringify(shape));
    assert.equal(
      state.writes.proposals,
      0,
      `the merged counter must equal this session's durable proposals (0): ${JSON.stringify(shape)}`,
    );
    // The ledger and the merged counter must agree: a `done` row whose stored
    // result is `proposed: false` must not be counted as a proposal.
    const countedRows = ledger.filter((e) => e.status === "done" && (e.result as Record<string, unknown>).proposed === true).length;
    assert.equal(countedRows, state.writes.proposals, `ledger vs counter: ${JSON.stringify(shape)}`);
  });
});
