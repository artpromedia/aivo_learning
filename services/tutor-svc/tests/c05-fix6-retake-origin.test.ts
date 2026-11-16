/**
 * C05 fix round 6 (verify-5 F1) / fix round 7 (verify-6 F1) — a re-taken
 * effect identity says WHAT it took over, and a `duplicate_pending` refusal
 * is NEVER credited to it.
 *
 * `beginEffect` answers `{ status: "new", retaken: true, retakenFrom }`
 * (telemetry only since fix round 7):
 *  - `"pending"`: a row an earlier holder of this decision was handed and
 *    never settled — its POST may have gone out under this very key, or
 *    may never have left, or may itself have been refused with the
 *    completion lost. None of that is evidence the call landed.
 *  - `"failed"`: a row settled as failed — for a proposal, a call the
 *    adapter could not confirm (fix round 5).
 *  Either way the retry re-sends the SAME key. recommendation-svc replays a
 *  key it filed BEFORE its pending rule (200 `idempotentReplay`) — that
 *  replay is the ONLY evidence that counts a landed proposal. A 409 to the
 *  re-send is the service's verdict on a key it never filed: the record it
 *  names is another proposal's. No credit, nothing counted, the slot stays
 *  available (fix round 6 got this right for `failed`; fix round 7 removes
 *  the `pending` credit verify-6 showed misattributes a FOREIGN record).
 *
 *  (12a) Postgres store: fresh → `retaken: false`; a `failed` row re-taken →
 *        `retakenFrom: "failed"`; our own still-`pending` row re-taken →
 *        `retakenFrom: "pending"`; a settled `done` row replays.
 *  (12b) in-memory adapter: the same contract.
 *  (12c) mounted route, the SHIPPED key-honouring service: landed, completion
 *        lost, worker died → the retry's `pending` re-take re-sends the same
 *        key → 200 replay naming our record → counted once, and the LEDGER
 *        ROW reads `done / proposed: true / recommendation_id` = the landed
 *        id (ledger == merged counter). (Re-shaped in fix round 7 from the
 *        no-key fixture, whose 409 was "credited".)
 *  (12d) mounted route, the key-honouring service with a FOREIGN pending of
 *        the same type: first POST dropped, model re-requests → 409 naming
 *        the old record → the model is told the refusal, counter 0, ledger
 *        row `done / proposed: false`; the NEXT turn's proposal of another
 *        type goes out and files (201): the slot was not consumed.
 *  (12e) boundary pin, a LEGACY service that ignores the key (no longer
 *        ships; deploy order is recommendation-svc no later than tutor-svc):
 *        the W2 crash shape's re-POST is refused 409 naming OUR landed
 *        record and is reported to the model as the refusal it is — counter
 *        0 with ONE durable proposal (under-shoot, never a duplicate, never a
 *        phantom), the ledger row `done / proposed: false`.
 *
 * Real Postgres, the mounted turn route, the real writers. Skipped without
 * DATABASE_URL.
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
  /** "key": replays a repeated `x-idempotency-key` (200) before the pending
   *  rule, like the SHIPPED recommendation-svc (fix round 3). "nokey": the
   *  header is not read — a LEGACY shape that no longer ships, kept only
   *  for the (12e) boundary pin (under-shoot, never a phantom). */
  recSvcMode: "key" | "nokey";
  proposals: Array<{ idempotencyKey: string | undefined; type: string; status: number; id: string }>;
  /** true: the NEXT request's socket is destroyed before anything is read
   *  or committed (nothing landed). */
  dropNextRequest: boolean;
  seedForeignPending: (type: string, id: string) => void;
  resetService: () => void;
  teardown: () => Promise<void>;
}

let h: Harness | null = null;

async function bootstrap(): Promise<Harness> {
  const proposals: Harness["proposals"] = [];
  const recordByKey = new Map<string, { id: string; type: string }>();
  const pendingByType = new Map<string, string>();
  const ref: { current: Harness | null } = { current: null };
  const recSvc: Server = createServer((req, res) => {
    const hz = ref.current!;
    if (hz.dropNextRequest) {
      hz.dropNextRequest = false;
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
      if (hz.recSvcMode === "key") {
        const replay = idempotencyKey ? recordByKey.get(idempotencyKey) : undefined;
        if (replay) {
          proposals.push({ idempotencyKey, type, status: 200, id: replay.id });
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify({ recommendation: { id: replay.id }, idempotentReplay: true }));
          return;
        }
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
  const [t] = await db.insert(tables.tenants).values({ name: `c05f6-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05f6-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05f6-l-${stamp}@test.local` } as any)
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
    recSvcMode: "key",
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
  ref.current = harness;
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
const toolResult = (hz: Harness, callIndex: number) =>
  (hz.aiCalls[callIndex].tool_results as Array<{ name: string; result: Record<string, unknown> }>)[0].result;
const committed = (hz: Harness, from: number) => hz.proposals.slice(from).filter((p) => p.status === 201);

/** Store-level fixtures for (12a)/(12b): a claimed decision and one
 *  propose_recommendation identity at position 0. */
function claimInput(hz: Harness, sessionId: string, lessonRunId: string, receiptEventId: string) {
  return {
    tenantId: hz.tenantId,
    learnerId: hz.learnerId,
    sessionId,
    attemptId: lessonRunId,
    receiptSource: "lesson_shell_step" as const,
    receiptEventId,
    leaseMs: 30_000,
  };
}
function identityFor(
  hz: Harness,
  sessionId: string,
  lessonRunId: string,
  claim: { decisionId: string; claimToken: string },
  receiptEventId: string,
) {
  return {
    tenantId: hz.tenantId,
    learnerId: hz.learnerId,
    sessionId,
    attemptId: lessonRunId,
    receiptEventId,
    decisionId: claim.decisionId,
    claimToken: claim.claimToken,
    position: 0,
    tool: "propose_recommendation",
  };
}

/** The contract both adapters must honour: what a re-take reports. */
async function assertRetakeOrigin(store: any, identity: Record<string, unknown>, key: string) {
  const claimToken = String(identity.claimToken);
  assert.deepEqual(await store.beginEffect(identity, key, 30_000), { status: "new", retaken: false }, "fresh identity");
  // The adapter threw (fix round 5): the row is settled `failed`, ambiguous.
  assert.equal(await store.completeEffect(key, { error: "fetch failed", transport: true }, false, claimToken), true);
  const fromFailed = await store.beginEffect(identity, key, 30_000);
  assert.deepEqual(fromFailed, { status: "new", retaken: true, retakenFrom: "failed" }, "a failed row re-taken says so");
  // Now the row is `pending` under OUR decision (an interrupted holder of
  // this very claim, the W2 shape): the next re-take says `pending`.
  const fromPending = await store.beginEffect(identity, key, 30_000);
  assert.deepEqual(fromPending, { status: "new", retaken: true, retakenFrom: "pending" }, "a pending row of our decision re-taken says so");
  // Settled: replays for any caller, never re-taken again.
  assert.equal(await store.completeEffect(key, { proposed: true, recommendation_id: "rec-x", status: "PENDING" }, true, claimToken), true);
  assert.deepEqual(await store.beginEffect(identity, key, 30_000), {
    status: "done",
    result: { proposed: true, recommendation_id: "rec-x", status: "PENDING" },
  });
}

describe("C05 fix round 6 / 7 — a re-take reports its origin; duplicate_pending is never credited, the service's key replay is what counts (real Postgres, mounted route)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("(12a) Postgres store: beginEffect answers retakenFrom = failed | pending, and a done row replays", async () => {
    const hz = h!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(hz.db);
    const { sessionId, lessonRunId } = await openSession(hz);
    const receipt = crypto.randomUUID();
    const claim = await store.claimDecision(claimInput(hz, sessionId, lessonRunId, receipt));
    assert.equal(claim.status, "claimed");
    if (claim.status !== "claimed") return;
    const identity = identityFor(hz, sessionId, lessonRunId, claim, receipt);
    await assertRetakeOrigin(store, identity, effectIdentityKey(identity));
    const [row] = await effectRows(hz, sessionId);
    assert.equal(row.status, "done");
  });

  it("(12b) in-memory adapter: the same contract", async () => {
    const hz = h!;
    const { memoryDecisionStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const sessions = new Map<string, any>();
    const store = memoryDecisionStore({
      async loadSession(id: string) {
        return sessions.get(id) ?? null;
      },
      async saveAgentState() {},
      async insertTrace() {},
    } as any);
    const sessionId = crypto.randomUUID();
    const lessonRunId = crypto.randomUUID();
    const receipt = crypto.randomUUID();
    const claim = await store.claimDecision(claimInput(hz, sessionId, lessonRunId, receipt));
    assert.equal(claim.status, "claimed");
    if (claim.status !== "claimed") return;
    const identity = identityFor(hz, sessionId, lessonRunId, claim, receipt);
    await assertRetakeOrigin(store, identity, effectIdentityKey(identity));
  });

  it("(12c) pending re-take vs the SHIPPED key-honouring service (W2 crash shape): the re-sent key is answered 200 replay naming OUR landed record, counted once, and the ledger row is settled done/proposed:true with that id (ledger == counter)", async () => {
    const hz = h!;
    hz.recSvcMode = "key";
    hz.resetService();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "f6c");
    const PROPOSE = propose("tutor_strategy_change", "Use counting-on strategy");
    hz.scripts.set("f6c", [PROPOSE, SCAFFOLD, PROPOSE, SCAFFOLD]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.crash.inEffectComplete = true;
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "f6c");

    const crashed = await postTurn(hz, sessionId, obs);
    assert.equal(crashed.statusCode, 500, "the worker died before the final save");
    const [pendingRow] = await effectRows(hz, sessionId);
    assert.equal(pendingRow.status, "pending", "the ledger never learned the POST landed");

    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    const outbound = hz.proposals.slice(from);
    assert.deepEqual(outbound.map((p) => p.status), [201, 200], "landed once, the re-POST replayed by the key");
    assert.ok(outbound.every((p) => p.idempotencyKey === `tutor-propose:${pendingRow.effectKey}`), "same key both times");
    const landedId = outbound[0].id;
    assert.equal(outbound[1].id, landedId, "the replay names OUR record");
    assert.equal(committed(hz, from).length, 1, "ONE durable proposal");

    const fedBack = (hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    assert.equal(fedBack.proposed, true, JSON.stringify(fedBack));
    assert.equal(fedBack.recommendation_id, landedId);
    assert.equal(fedBack.idempotent_replay, true);
    assert.equal(typeof fedBack.note, "string", "the model is told an earlier attempt had filed it");
    assert.notEqual(fedBack.rejected, "duplicate_pending");

    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.proposals, 1, "the ONE durable proposal is counted once");
    const ledger = await effectRows(hz, sessionId);
    assert.equal(ledger.length, 1, "one identity, one row");
    const [row] = ledger;
    assert.equal(row.status, "done");
    const stored = row.result as Record<string, unknown>;
    assert.equal(stored.proposed, true, `the ledger row carries the credited result: ${JSON.stringify(stored)}`);
    assert.equal(stored.recommendation_id, landedId);
    const countedRows = ledger.filter((e) => e.status === "done" && (e.result as Record<string, unknown>).proposed === true).length;
    assert.equal(countedRows, state.writes.proposals, "ledger and merged counter agree");
  });

  it("(12d) failed re-take vs the key-honouring service with a FOREIGN pending: the 409 reaches the model as a refusal, nothing is counted, and the next turn's proposal of another type still files", async () => {
    const hz = h!;
    hz.recSvcMode = "key";
    hz.resetService();
    hz.seedForeignPending("tutor_strategy_change", "rec-old-f6d");
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "f6d1");
    hz.scripts.set("f6d1", [
      propose("tutor_strategy_change", "Use counting-on strategy"),
      propose("tutor_strategy_change", "Use counting-on strategy"),
      SCAFFOLD,
    ]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.dropNextRequest = true;

    const res = await postTurn(hz, sessionId, observation(lessonRunId, "f6d1"));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(hz.aiCalls.length, 3, "propose (dropped), propose again, decide");
    assert.equal(toolResult(hz, 1).transport, true);
    const seen = hz.proposals.slice(from);
    assert.deepEqual(seen.map((p) => p.status), [0, 409]);
    assert.equal(seen[1].idempotencyKey, seen[0].idempotencyKey, "the same key was re-sent");
    const second = toolResult(hz, 2);
    assert.notEqual(second.proposed, true, JSON.stringify(second));
    assert.equal(second.rejected, "duplicate_pending");
    assert.equal(second.existing_id, "rec-old-f6d", "the refusal names the earlier session's record, as a first attempt's would");
    assert.equal(committed(hz, from).length, 0, "this session filed NO proposal");
    let state = await loadState(hz, sessionId);
    assert.equal(state.writes.proposals, 0, "a refused request counts nothing");
    let ledger = await effectRows(hz, sessionId);
    assert.deepEqual(
      ledger.map((e) => [e.position, e.status, (e.result as Record<string, unknown>).proposed]),
      [[0, "done", false]],
      "the identity's row is settled with the refusal",
    );

    // The slot was not consumed by a phantom: the next turn proposes a
    // different type, which the service files.
    await seedMiss(hz, lessonRunId, "f6d2");
    hz.scripts.set("f6d2", [propose("preferred_surface_change", "Try the tap-to-answer surface"), SCAFFOLD]);
    hz.aiCalls = [];
    const from2 = hz.proposals.length;
    const res2 = await postTurn(hz, sessionId, observation(lessonRunId, "f6d2", 5));
    assert.equal(res2.statusCode, 200, res2.body);
    const filed = toolResult(hz, 1);
    assert.equal(filed.proposed, true, JSON.stringify(filed));
    assert.equal(committed(hz, from2).length, 1, "ONE proposal filed by this session");
    state = await loadState(hz, sessionId);
    assert.equal(state.writes.proposals, 1, "counted once, from the durable proposal");
    ledger = await effectRows(hz, sessionId);
    const countedRows = ledger.filter((e) => e.status === "done" && (e.result as Record<string, unknown>).proposed === true).length;
    assert.equal(countedRows, state.writes.proposals, "ledger and merged counter agree");
  });

  it("(12e) boundary pin — a LEGACY service that ignores the key (no longer ships): the pending re-take's 409 naming OUR landed record is reported as the refusal it is, nothing is counted (under-shoot, never a phantom, never a duplicate)", async () => {
    const hz = h!;
    hz.recSvcMode = "nokey";
    hz.resetService();
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "f6e");
    const PROPOSE = propose("tutor_strategy_change", "Use counting-on strategy");
    hz.scripts.set("f6e", [PROPOSE, SCAFFOLD, PROPOSE, SCAFFOLD]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.crash.inEffectComplete = true;
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "f6e");

    const crashed = await postTurn(hz, sessionId, obs);
    assert.equal(crashed.statusCode, 500, "the worker died before the final save");
    const [pendingRow] = await effectRows(hz, sessionId);
    assert.equal(pendingRow.status, "pending");

    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    const outbound = hz.proposals.slice(from);
    assert.deepEqual(outbound.map((p) => p.status), [201, 409], "landed once; the legacy service refuses the re-POST naming that record");
    assert.ok(outbound.every((p) => p.idempotencyKey === `tutor-propose:${pendingRow.effectKey}`), "same key both times");
    assert.equal(committed(hz, from).length, 1, "ONE durable proposal, never a second");

    const fedBack = (hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    assert.notEqual(fedBack.proposed, true, `no credit is inferred from a pending re-take: ${JSON.stringify(fedBack)}`);
    assert.equal(fedBack.rejected, "duplicate_pending");
    assert.equal(fedBack.existing_id, outbound[0].id, "the refusal is passed through naming the record the service named");
    const state = await loadState(hz, sessionId);
    assert.equal(state.writes.proposals, 0, "nothing confirmed by the service's replay → nothing counted (under-shoot only)");
    const ledger = await effectRows(hz, sessionId);
    assert.deepEqual(
      ledger.map((e) => [e.position, e.status, (e.result as Record<string, unknown>).proposed]),
      [[0, "done", false]],
      "the row is settled with the refusal; ledger == counter",
    );
  });
});
