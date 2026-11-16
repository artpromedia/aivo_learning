/**
 * C05 verification probe (round 10, verify-6) — the fix-6 `pending`-only
 * `duplicate_pending` credit still misattributes a FOREIGN record.
 *
 * Fix round 6 credits a 409 `duplicate_pending` refusal to the identity
 * whenever `beginEffect` re-took a `pending` row (`retakenFrom: "pending"`),
 * on the premise that a pending row means "an earlier holder's POST went
 * out under this key and landed OUR record". A `pending` ledger row proves
 * only that an earlier holder was HANDED the identity and never settled it:
 *
 *  Q1 the earlier holder's POST went out and was REFUSED 409 by the
 *     one-PENDING rule (a foreign PENDING of the same type — the N0 shape),
 *     then the ledger completion was lost and the worker died before the
 *     final save. The retry re-takes the `pending` row, re-sends the key,
 *     the service (which never filed the key) refuses it again naming the
 *     same FOREIGN record — and fix-6 credits that record to this identity.
 *  Q2 the earlier holder died BETWEEN minting the ledger row and the POST
 *     (the row is `pending`, nothing ever reached the service). After the
 *     lease lapses the retry re-takes the `pending` row, sends the key for
 *     the first time, is refused 409 naming the foreign record — credited.
 *
 * Against the shipped recommendation-svc (key replay BEFORE the pending rule,
 * across every record of the learner) a 409 answered to a re-sent key can
 * never name this identity's record; the credit has no correct firing there.
 * Both cases assert what verify-5 F1 asserted: the model is told the refusal,
 * `writes.proposals` equals this session's durable proposals (0), and the
 * ledger's `done / proposed: true` rows equal the counter. Real Postgres,
 * the mounted turn route, the real writers. Skipped without DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import Fastify, { type FastifyInstance } from "fastify";
import { asc, eq, sql } from "drizzle-orm";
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
  /** Q2: the NEXT applyEffect blocks before anything (before the claim
   *  re-check, the cap transaction and the POST) until `release` is called
   *  — a worker frozen/killed between minting the ledger row and the POST. */
  hang: { armed: boolean; hung: Promise<void>; onHung: () => void; released: Promise<void>; release: () => void } | null;
  proposals: Array<{ idempotencyKey: string | undefined; type: string; status: number; id: string }>;
  seedForeignPending: (type: string, id: string) => void;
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
      // The shipped service: a repeated key replays the record it filed,
      // BEFORE the pending rule, whatever the record's status.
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
  const [t] = await db.insert(tables.tenants).values({ name: `c05v10-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Parent", role: "PARENT", email: `c05v10-p-${stamp}@test.local` } as any)
    .returning();
  const [child] = await db
    .insert(tables.users)
    .values({ tenantId: t.id, name: "C05 Learner", role: "LEARNER", email: `c05v10-l-${stamp}@test.local` } as any)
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
    hang: null,
    proposals,
    seedForeignPending: (type, id) => {
      pendingByType.set(type, id);
    },
    resetService: () => {
      recordByKey.clear();
      pendingByType.clear();
    },
    teardown: async () => {
      harness.hang?.release();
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
        beforeEffectApply: async () => {
          const hang = harness.hang;
          if (hang?.armed) {
            hang.armed = false;
            hang.onHung();
            await hang.released;
          }
        },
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

function armHang(hz: Harness) {
  let onHung!: () => void;
  let release!: () => void;
  const hung = new Promise<void>((r) => (onHung = r));
  const released = new Promise<void>((r) => (release = r));
  hz.hang = { armed: true, hung, onHung, released, release };
  return hz.hang;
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

function assertNothingCredited(
  label: string,
  fedBack: Record<string, unknown>,
  state: { writes: { proposals: number } },
  ledger: Array<Record<string, unknown>>,
  durable: number,
) {
  const shape = {
    fedBack,
    mergedCounter: state.writes.proposals,
    ledger: ledger.map((e) => [e.position, e.status, e.result]),
  };
  assert.notEqual(
    fedBack.proposed,
    true,
    `${label}: the model must NOT be told it proposed — the PENDING record is an earlier session's, not this identity's: ${JSON.stringify(shape)}`,
  );
  assert.equal(fedBack.rejected, "duplicate_pending", `${label}: ${JSON.stringify(shape)}`);
  assert.equal(
    state.writes.proposals,
    durable,
    `${label}: the merged counter must equal this session's durable proposals (${durable}): ${JSON.stringify(shape)}`,
  );
  const countedRows = ledger.filter((e) => e.status === "done" && (e.result as Record<string, unknown>).proposed === true).length;
  assert.equal(countedRows, durable, `${label}: ledger done/proposed:true rows must equal the durable proposals: ${JSON.stringify(shape)}`);
}

describe("C05 verify-10 probe — a `pending` re-take refused duplicate_pending by the key-honouring service is credited with a FOREIGN record (real Postgres, mounted route)", { skip: SKIP }, () => {
  before(async () => {
    h = await bootstrap();
  });
  after(async () => {
    if (h) await h.teardown();
    h = null;
  });

  it("Q1 earlier holder's POST was REFUSED 409 (foreign pending), ledger completion lost, worker died before the save → the retry's pending re-take is refused again naming the same foreign record: it must not be credited or counted", async () => {
    const hz = h!;
    hz.resetService();
    hz.seedForeignPending("tutor_strategy_change", "rec-old-Q1");
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "q1");
    const PROPOSE = propose("tutor_strategy_change", "Use counting-on strategy");
    hz.scripts.set("q1", [PROPOSE, SCAFFOLD, PROPOSE, SCAFFOLD]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    hz.crash.inEffectComplete = true;
    hz.crash.beforeFinalize = true;
    const obs = observation(lessonRunId, "q1");

    const crashed = await postTurn(hz, sessionId, obs);
    assert.equal(crashed.statusCode, 500, "the worker died before the final save");
    const [pendingRow] = await effectRows(hz, sessionId);
    assert.equal(pendingRow.status, "pending", "the ledger never learned the POST was refused");
    assert.deepEqual(hz.proposals.slice(from).map((p) => p.status), [409], "the first POST was refused by the pending rule");
    assert.equal(committed(hz, from).length, 0);

    hz.aiCalls = [];
    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    const outbound = hz.proposals.slice(from);
    assert.deepEqual(outbound.map((p) => p.status), [409, 409], "refused both times — the key was never filed");
    assert.ok(outbound.every((p) => p.idempotencyKey === `tutor-propose:${pendingRow.effectKey}`), "same key both times");
    assert.equal(committed(hz, from).length, 0, "this session filed NO proposal");

    const fedBack = (hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    assertNothingCredited("Q1", fedBack, await loadState(hz, sessionId), await effectRows(hz, sessionId), 0);
  });

  it("Q2 earlier holder died between minting the ledger row and the POST (nothing ever reached the service); after the lease lapses the retry's pending re-take sends the key once, is refused 409 naming the foreign record: it must not be credited or counted", async () => {
    const hz = h!;
    hz.resetService();
    hz.seedForeignPending("tutor_strategy_change", "rec-old-Q2");
    const { sessionId, lessonRunId } = await openSession(hz);
    await seedMiss(hz, lessonRunId, "q2");
    const PROPOSE = propose("tutor_strategy_change", "Use counting-on strategy");
    hz.scripts.set("q2", [PROPOSE, PROPOSE, SCAFFOLD]);
    hz.aiCalls = [];
    const from = hz.proposals.length;
    const obs = observation(lessonRunId, "q2");

    // The first worker mints the identity, then freezes before the POST.
    const hang = armHang(hz);
    const frozen = postTurn(hz, sessionId, obs);
    await hang.hung;
    const [pendingRow] = await effectRows(hz, sessionId);
    assert.equal(pendingRow.status, "pending", "the identity was minted");
    assert.equal(hz.proposals.length, from, "nothing reached the service");
    // Its lease lapses (a dead worker; the heartbeat only runs between
    // roundtrips, so a frozen one never extends it).
    const [decision] = await decisionRows(hz, sessionId);
    await hz.db
      .update(hz.tables.tutorAgentDecisions)
      .set({ leaseExpiresAt: sql`now() - interval '1 second'` })
      .where(eq(hz.tables.tutorAgentDecisions.id, decision.id));

    hz.aiCalls = [];
    const retry = await postTurn(hz, sessionId, obs);
    assert.equal(retry.statusCode, 200, retry.body);
    const [recovered] = await decisionRows(hz, sessionId);
    assert.equal(recovered.attempts, 2, "the retry recovered the lapsed claim");
    const outbound = hz.proposals.slice(from);
    assert.deepEqual(outbound.map((p) => p.status), [409], "the key went out ONCE and was refused by the pending rule");
    assert.equal(outbound[0].idempotencyKey, `tutor-propose:${pendingRow.effectKey}`);
    assert.equal(committed(hz, from).length, 0, "this session filed NO proposal");

    const fedBack = (hz.aiCalls.at(-1)!.tool_results as Array<{ result: Record<string, unknown> }>)[0].result;
    const state = await loadState(hz, sessionId);
    const ledger = await effectRows(hz, sessionId);

    // Release the frozen worker: its claim is gone, it must send nothing.
    hang.release();
    await frozen;
    assert.equal(hz.proposals.length, from + 1, "the stale worker sent nothing after losing its claim");

    assertNothingCredited("Q2", fedBack, state, ledger, 0);
  });
});
