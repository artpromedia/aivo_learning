/**
 * C05 fix round 5 (verify-4 F1) — a transport-ambiguous EXTERNAL effect
 * keeps its identity. Real Postgres, the MOUNTED turn route, the real
 * writers (harness shape of c05-probe-verify8-external-ambiguity.test.ts).
 *
 * The proposal adapter POSTs recommendation-svc with a 2.5 s abort. When
 * the adapter THROWS (the service answered after the abort, or the
 * connection dropped) the outcome is unknown. Since this round:
 *   - the write-tool layer marks the result `{ error, transport: true }`;
 *   - the orchestrator rewinds the per-tool position, so the model's
 *     re-request re-takes the `failed` ledger row and re-sends the SAME
 *     `x-idempotency-key` (the service replays what it holds — 200 — or
 *     creates once — 201);
 *   - the commit-time cap fence counts an unresolved ambiguous row as a
 *     reservation, so a LATER turn cannot file a second proposal beside a
 *     possibly-landed one.
 *
 *  (11a) landed + timed out, same-type re-request: the second POST carries
 *        the first POST's key, ONE ledger row (position 0, done), ONE
 *        committed proposal, counter 1, the model saw `transport: true`.
 *  (11b) nothing landed (socket dropped), re-request: same key, 201 once,
 *        counter 1.
 *  (11c) landed + timed out, the model decides WITHOUT re-requesting: the
 *        ledger row stays `failed` (transport), counter 0; the NEXT turn's
 *        different-type proposal is refused `proposal cap reached` at the
 *        fence — no second POST, ONE committed proposal for a cap of one.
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
  /** Every request the fake service SAW, with what it did. */
  proposals: Array<{ idempotencyKey: string | undefined; type: string; status: number; id: string }>;
  /** > 0: the NEXT accepted proposal is committed at once but answered only
   *  after this delay (past tutor-svc's abort). */
  stallNextResponseMs: number;
  /** true: the NEXT request's socket is destroyed before anything is read
   *  or committed (a dropped connection — nothing landed). */
  dropNextRequest: boolean;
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
  const [t] = await db.insert(tables.tenants).values({ name: `c05f5-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05f5-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05f5-l-${stamp}@test.local` } as any)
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
    dropNextRequest: false,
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

describe("C05 fix round 5 — a transport-ambiguous external proposal keeps its identity (real Postgres, mounted route)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("(11a) landed + timed out, same-type re-request: the SAME x-idempotency-key is re-sent, one ledger row (position 0, done), one committed proposal, counted once", async () => {
    const hz = h!;
    const { WRITE_CAPS } = await import("../src/agent/orchestrator.js");
    assert.equal(WRITE_CAPS.proposals, 1);
    hz.resetService();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "f5a");
    hz.scripts.set("f5a", [
      propose("tutor_strategy_change", "Use counting-on strategy"),
      propose("tutor_strategy_change", "Use counting-on strategy"),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.stallNextResponseMs = 3_200;

    const res = await postTurn(hz, sessionId, observation(lessonRunId, "f5a"));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 3, "propose (timed out), propose again, decide");

    const first = toolResult(hz, 1);
    assert.equal(typeof first.error, "string", JSON.stringify(first));
    assert.equal(first.transport, true, "the model is told the outcome is unknown, not refused");
    const second = toolResult(hz, 2);
    assert.equal(second.proposed, true, JSON.stringify(second));
    assert.equal(second.idempotent_replay, true, "resolved to the record the service holds");

    const seen = hz.proposals.slice(from);
    assert.deepEqual(seen.map((p) => p.status), [201, 200], "created once, replayed once");
    assert.equal(seen[1].idempotencyKey, seen[0].idempotencyKey, "the re-request carried the SAME idempotency key");
    assert.equal(committed(hz, from).length, 1);

    const ledger = await effectRows(hz, sessionId);
    assert.deepEqual(
      ledger.map((e) => [e.tool, e.position, e.status]),
      [["propose_recommendation", 0, "done"]],
      "ONE identity — the failed row was re-taken, no second row minted",
    );
    assert.equal(second.recommendation_id, seen[0].id);
    assert.equal(seen[0].idempotencyKey, `tutor-propose:${ledger[0].effectKey}`);
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.proposals, 1, "the one durable proposal is counted exactly once");
  });

  it("(11b) nothing landed (the connection dropped), re-request: the SAME key goes out again, the service creates once, counted once", async () => {
    const hz = h!;
    hz.resetService();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "f5b");
    hz.scripts.set("f5b", [
      propose("tutor_strategy_change", "Use counting-on strategy"),
      propose("tutor_strategy_change", "Use counting-on strategy"),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.dropNextRequest = true;

    const res = await postTurn(hz, sessionId, observation(lessonRunId, "f5b"));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 3);
    const first = toolResult(hz, 1);
    assert.equal(first.transport, true, JSON.stringify(first));
    const second = toolResult(hz, 2);
    assert.equal(second.proposed, true, JSON.stringify(second));
    assert.notEqual(second.idempotent_replay, true, "a fresh create, not a replay");

    const seen = hz.proposals.slice(from);
    assert.deepEqual(seen.map((p) => p.status), [0, 201], "dropped once, created once");
    assert.equal(seen[1].idempotencyKey, seen[0].idempotencyKey, "same key");
    const ledger = await effectRows(hz, sessionId);
    assert.deepEqual(ledger.map((e) => [e.position, e.status]), [[0, "done"]]);
    assert.equal((await loadState(hz, sessionId)).writes.proposals, 1);
  });

  it("(11c) landed + timed out, the model decides WITHOUT re-requesting: the unresolved row reserves the cap — the next turn's different-type proposal is refused at the fence, no second POST, one committed proposal", async () => {
    const hz = h!;
    const { WRITE_CAPS } = await import("../src/agent/orchestrator.js");
    hz.resetService();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "f5c1");
    await seedMiss(hz, lessonRunId, "f5c2");
    hz.scripts.set("f5c1", [propose("tutor_strategy_change", "Use counting-on strategy"), SCAFFOLD]);
    hz.scripts.set("f5c2", [propose("preferred_surface_change", "Prefer the number line surface"), SCAFFOLD]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.stallNextResponseMs = 3_200;

    const t1 = await postTurn(hz, sessionId, observation(lessonRunId, "f5c1", 4));
    assert.equal(t1.statusCode, 200, t1.body);
    assert.equal(hz.aiCalls.length, 2);
    assert.equal(toolResult(hz, 1).transport, true);
    let ledger = await effectRows(hz, sessionId);
    assert.deepEqual(ledger.map((e) => [e.position, e.status]), [[0, "failed"]]);
    assert.equal((ledger[0].result as Record<string, unknown>).transport, true, "the ledger row records the ambiguity");
    assert.equal((await loadState(hz, sessionId)).writes.proposals, 0, "nothing confirmed, nothing counted");

    const t2 = await postTurn(hz, sessionId, observation(lessonRunId, "f5c2", 5));
    assert.equal(t2.statusCode, 200, t2.body);
    assert.equal(hz.aiCalls.length, 4);
    const refused = toolResult(hz, 3);
    assert.ok(String(refused.error).includes("proposal cap reached"), JSON.stringify(refused));

    const seen = hz.proposals.slice(from);
    assert.equal(seen.length, 1, "no second POST went out beside the possibly-landed proposal");
    assert.equal(committed(hz, from).length, 1);
    assert.ok(committed(hz, from).length <= WRITE_CAPS.proposals);
    ledger = await effectRows(hz, sessionId);
    assert.deepEqual(
      ledger.map((e) => [e.position, e.status, Boolean((e.result as Record<string, unknown>).transport)]),
      [
        [0, "failed", true],
        [0, "failed", false],
      ],
      "turn 2's row was settled with the cap refusal (not ambiguous)",
    );
    assert.equal((await loadState(hz, sessionId)).writes.proposals, 0, "under-, never over-shot");
  });
});
