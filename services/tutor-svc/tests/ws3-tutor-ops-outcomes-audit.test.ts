/**
 * C6 (WS3) — tutor ops reads against Postgres:
 *
 *   - GET /api/tutor/agent/ops/:tutorKey/outcomes: decision-class totals,
 *     rates, reasons, per-day series and latency from real trace rows
 *     (asserted as deltas so other suites' rows cannot skew them); no
 *     learner/tenant/session ids in the body; typed 422 for days;
 *   - GET /api/tutor/agent/ops/:tutorKey/audit: TUTOR_AGENT_OPS_* events,
 *     newest first, cursor pages disjoint and exhaustive with a snapshot
 *     total (an event appended mid-paging stays out of the run);
 *   - typed 404 tutor_not_found on every ops route, TRACE_NOT_FOUND for
 *     unknown and malformed trace ids; typed 401/403 codes;
 *   - an unreadable store is 503 temporarily_unavailable, never zeros.
 *
 * Skipped without DATABASE_URL.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import Fastify from "fastify";
import {
  appendAudit,
  auditEvents,
  createDb,
  learners,
  tenants,
  tutorDecisionTraces,
  tutorSessions,
  users,
} from "@aivo/db";
import { registerAgentOpsRoutes } from "../src/routes/agentOps.js";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const dbUrl = dbSuiteDatabaseUrl(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const db = dbUrl ? createDb(dbUrl) : null;
after(async () => {
  await (db as any)?.$client?.end?.();
});

function capture(name: string, status: number, body: unknown) {
  const dir = process.env.WS3_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${name}.json`, JSON.stringify({ status, body }, null, 2));
}

const ADMIN = { sub: "99999999-9999-4999-8999-999999999999", role: "PLATFORM_ADMIN", tenantId: "" };
const TUTOR = "chrono";

function appWith(database: unknown, auth: Record<string, unknown> | null = ADMIN) {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    if (auth) (req as { auth?: unknown }).auth = auth;
  });
  registerAgentOpsRoutes(app, database);
  return app;
}

test("WS3 tutor ops: outcomes, audit history, typed 404/503", { skip: !db }, async () => {
  const [tenant] = await db!.insert(tenants).values({ name: "WS3 tutor ops", type: "B2C_FAMILY" }).returning();
  const [parent, child] = await db!
    .insert(users)
    .values([
      { tenantId: tenant.id, name: "WS3 Parent", role: "PARENT" },
      { tenantId: tenant.id, name: "WS3 Child", role: "LEARNER" },
    ])
    .returning();
  const [learner] = await db!
    .insert(learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "WS3 Child" })
    .returning();
  const [session] = await db!
    .insert(tutorSessions)
    .values({ tenantId: tenant.id, learnerId: learner.id, tutorSku: "AGENT_CHRONO", tutorName: "Chrono", sessionType: "agent_lesson" })
    .returning();

  const app = appWith(db);
  const outcomes = async (q = "") => {
    const r = await app.inject({ url: `/api/tutor/agent/ops/${TUTOR}/outcomes${q}` });
    assert.equal(r.statusCode, 200, r.body);
    return r.json();
  };
  try {
    // ── outcomes (deltas over whatever the shared DB already holds) ──────
    const before = await outcomes();
    const decisions = [
      ["accepted", null, 100],
      ["accepted", null, 140],
      ["accepted:repair", null, 90],
      ["fallback:model_timeout", "model_timeout", 2000],
      ["fallback:model_timeout", "model_timeout", 2100],
      ["rejected:unsafe_action", null, 60],
      ["skipped:no_input", null, 5],
    ] as const;
    let seq = 0;
    for (const [decision, fallbackReason, latencyMs] of decisions) {
      await db!.insert(tutorDecisionTraces).values({
        tenantId: tenant.id,
        sessionId: session.id,
        learnerId: learner.id,
        tutorKey: TUTOR,
        seq: seq++,
        observationDigest: "ws3-digest",
        decision,
        fallbackReason,
        latencyMs,
        servingMode: decision.startsWith("fallback") ? "deterministic_fallback" : "aivo_self_hosted",
        rationale: "SECRET LEARNER TEXT",
      });
    }
    const afterRead = await outcomes();
    capture("tutor-ops-outcomes.200", 200, afterRead);
    const d = (k: string) => afterRead.totals[k] - before.totals[k];
    assert.equal(d("turns"), 7);
    assert.equal(d("accepted"), 3);
    assert.equal(d("fallback"), 2);
    assert.equal(d("rejected"), 1);
    assert.equal(d("skipped"), 1);
    assert.equal(afterRead.contract, "tutor-ops-outcomes/v1");
    assert.equal(afterRead.window.days, 7);
    assert.ok(afterRead.readAt);
    assert.ok(afterRead.sourceAsOf, "sourceAsOf is the newest trace in the window");
    assert.equal(afterRead.note, undefined);
    assert.ok(afterRead.latency.p95Ms >= afterRead.latency.avgMs);
    assert.ok(
      afterRead.topFallbackReasons.some((r: any) => r.reason === "model_timeout" && r.count >= 2),
      JSON.stringify(afterRead.topFallbackReasons),
    );
    assert.ok(afterRead.topRejectionReasons.some((r: any) => r.reason === "rejected:unsafe_action"));
    assert.ok(afterRead.byDay.length >= 1);
    const text = JSON.stringify(afterRead);
    for (const leak of [tenant.id, learner.id, session.id, "SECRET LEARNER TEXT"]) {
      assert.ok(!text.includes(leak), `outcomes must not carry ${leak}`);
    }
    for (const bad of ["0", "91", "x"]) {
      const r = await app.inject({ url: `/api/tutor/agent/ops/${TUTOR}/outcomes?days=${bad}` });
      assert.equal(r.statusCode, 422, bad);
      assert.equal(r.json().code, "invalid_days");
    }

    // ── audit history ────────────────────────────────────────────────────
    const mine: string[] = [];
    for (let i = 0; i < 5; i++) {
      const row = await appendAudit(db, "audit_events", auditEvents, {
        tenantId: null,
        userId: ADMIN.sub,
        eventType: i % 2 === 0 ? "TUTOR_AGENT_OPS_STAGE_CHANGED" : "TUTOR_AGENT_OPS_PAUSED",
        resourceType: "tutor_agent_lifecycle",
        resourceId: TUTOR,
        details: { tutorKey: TUTOR, callerRole: "PLATFORM_ADMIN", reason: `ws3 reason ${i}`, fromStage: "shadow", toStage: "canary", secret: "not-echoed" },
      });
      mine.push((row as any).id);
    }
    // Same tutor, unrelated event type: excluded.
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null, userId: ADMIN.sub, eventType: "SOMETHING_ELSE", resourceType: "x", resourceId: TUTOR, details: {},
    });
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    let total: number | null = null;
    let lateId: string | null = null;
    do {
      const r = await app.inject({ url: `/api/tutor/agent/ops/${TUTOR}/audit?limit=2${cursor ? `&cursor=${cursor}` : ""}` });
      assert.equal(r.statusCode, 200, r.body);
      const b = r.json();
      if (pages === 0) {
        capture("tutor-ops-audit.200", r.statusCode, b);
        assert.deepEqual(b.items.slice(0, 2).map((x: any) => x.id), [mine[4], mine[3]], "newest first");
        assert.equal(b.items[0].details.reason, "ws3 reason 4");
        assert.equal(b.items[0].details.secret, undefined, "details are allowlisted");
        assert.equal(b.items[0].actorId, ADMIN.sub);
        const late = await appendAudit(db, "audit_events", auditEvents, {
          tenantId: null, userId: ADMIN.sub, eventType: "TUTOR_AGENT_OPS_RESUMED", resourceType: "tutor_agent_control", resourceId: TUTOR, details: {},
        });
        lateId = (late as any).id;
      }
      total ??= b.total;
      assert.equal(b.total, total, "snapshot total is stable");
      for (const it of b.items) {
        assert.ok(it.event.startsWith("TUTOR_AGENT_OPS_"));
        seen.push(it.id);
      }
      cursor = b.nextCursor;
      pages += 1;
    } while (cursor && pages < 500);
    assert.equal(seen.length, total, "exhaustive");
    assert.equal(new Set(seen).size, seen.length, "disjoint");
    for (const id of mine) assert.ok(seen.includes(id));
    assert.ok(!seen.includes(lateId!), "an event appended mid-paging stays out of the run");
    const badCursor = await app.inject({ url: `/api/tutor/agent/ops/${TUTOR}/audit?cursor=nope` });
    assert.equal(badCursor.statusCode, 422);
    assert.equal(badCursor.json().code, "invalid_cursor");

    // ── typed 404s ───────────────────────────────────────────────────────
    for (const path of ["outcomes", "audit", "traces", "incidents", `traces/${randomUUID()}`]) {
      const r = await app.inject({ url: `/api/tutor/agent/ops/not-a-tutor/${path}` });
      assert.equal(r.statusCode, 404, path);
      assert.equal(r.json().code, "tutor_not_found", path);
      if (path === "outcomes") capture("tutor-ops-outcomes.404", r.statusCode, r.json());
    }
    for (const id of [randomUUID(), "not-a-uuid"]) {
      const r = await app.inject({ url: `/api/tutor/agent/ops/${TUTOR}/traces/${id}` });
      assert.equal(r.statusCode, 404, id);
      assert.equal(r.json().code, "TRACE_NOT_FOUND");
      if (id === "not-a-uuid") capture("tutor-ops-trace.404", r.statusCode, r.json());
    }
    const list = await app.inject({ url: `/api/tutor/agent/ops/${TUTOR}/traces?limit=1` });
    assert.ok(list.json().readAt);

    // ── typed auth denials ───────────────────────────────────────────────
    const anon = appWith(db, null);
    const a401 = await anon.inject({ url: `/api/tutor/agent/ops/${TUTOR}/outcomes` });
    assert.equal(a401.statusCode, 401);
    assert.equal(a401.json().code, "authentication_required");
    await anon.close();
    const teacher = appWith(db, { sub: randomUUID(), role: "TEACHER", tenantId: tenant.id });
    const a403 = await teacher.inject({ url: `/api/tutor/agent/ops/${TUTOR}/audit` });
    assert.equal(a403.statusCode, 403);
    assert.equal(a403.json().code, "platform_operator_required");
    capture("tutor-ops-audit.403", a403.statusCode, a403.json());
    await teacher.close();

    // ── fail closed ──────────────────────────────────────────────────────
    const broken = appWith({
      execute() {
        throw new Error("connection refused");
      },
      select() {
        throw new Error("connection refused");
      },
    });
    for (const path of ["outcomes", "audit", "traces", `traces/${randomUUID()}`]) {
      const r = await broken.inject({ url: `/api/tutor/agent/ops/${TUTOR}/${path}` });
      assert.equal(r.statusCode, 503, path);
      assert.equal(r.json().code, "temporarily_unavailable", path);
      if (path === "outcomes") capture("tutor-ops-outcomes.503", r.statusCode, r.json());
    }
    await broken.close();
  } finally {
    await app.close();
  }
});
