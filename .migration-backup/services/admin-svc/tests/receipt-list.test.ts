/**
 * Redesign B2 — GET /admin/receipts (operation-receipt index).
 *
 *  - tenant from the session; another tenant's receipts never appear;
 *  - district admin sees the district (optionally ?schoolId=), school admin
 *    only the campus it is assigned to — never a sibling campus;
 *  - keyset cursor pages are disjoint and exhaustive, newest first;
 *  - filters (status, kind, actorId, from/to) and 422 validation;
 *  - actor displayName is a name/email, never an id (null when unresolved);
 *  - delivery truth live from the outbox: completedAt only when finished;
 *  - no db → 503 temporarily_unavailable; non-admin roles → typed 403.
 *
 * DB-backed; skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { inArray } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  adaptiveEventOutbox,
  createDb,
  operationReceipts,
  schoolAdminAssignments,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { requireEnterpriseActor } from "../src/lib/namespace-guards.js";
import { registerReceiptRoutes } from "../src/routes/receipts.js";

const url = process.env.DATABASE_URL;

const TENANT = "b2b30000-1111-4000-8000-0000000000a1";
const OTHER_TENANT = "b2b30000-1111-4000-8000-0000000000a2";
const SCHOOL_A = "b2b30000-2222-4000-8000-0000000000b1";
const SCHOOL_B = "b2b30000-2222-4000-8000-0000000000b2";
const DISTRICT_SUB = "b2b30000-3333-4000-8000-0000000000c1";
const SCHOOL_SUB = "b2b30000-3333-4000-8000-0000000000c2";
const NAMELESS_SUB = "b2b30000-3333-4000-8000-0000000000c3";

async function bearer(claims: Record<string, unknown>) {
  return `Bearer ${await signJWT(claims as never)}`;
}

async function buildApp(db: unknown) {
  const app = Fastify({ logger: false });
  await app.register(async (ent) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerReceiptRoutes(ent, db);
  });
  await app.ready();
  return app;
}

function receiptBody(opId: string, actorId: string, actorName: string, result: string, at: Date) {
  return {
    operationId: opId,
    actionKey: "school.classroom.create",
    actionLabel: "Create classroom",
    resource: { type: "classroom", id: opId, name: "Room" },
    scope: {},
    actor: { id: actorId, name: actorName },
    impersonator: null,
    reason: null,
    reference: null,
    diff: [],
    result,
    at: at.toISOString(),
    auditStatus: "confirmed",
    delivery: { queued: 0, accepted: 0, failed: 0, retryable: false },
    auditRef: null,
    jobId: null,
    followUp: null,
    rollback: { available: false, because: "n/a" },
    items: [],
    failedServices: [],
    breakGlass: false,
  };
}

test("B2 receipt index", { skip: !url }, async (t) => {
  const db = createDb(url!);
  await db
    .insert(tenants)
    .values([
      { id: TENANT, name: "B2 District", type: "B2B_DISTRICT" },
      { id: OTHER_TENANT, name: "B2 Other", type: "B2B_SCHOOL" },
    ])
    .onConflictDoNothing();
  await db
    .insert(schools)
    .values([
      { id: SCHOOL_A, tenantId: TENANT, name: "Campus A" },
      { id: SCHOOL_B, tenantId: TENANT, name: "Campus B" },
    ])
    .onConflictDoNothing();
  await db
    .insert(users)
    .values([
      { id: DISTRICT_SUB, tenantId: TENANT, email: `b2-district-${Date.now()}@aivo.dev`, name: "Dana District", role: "DISTRICT_ADMIN" },
      { id: SCHOOL_SUB, tenantId: TENANT, email: `b2-school-${Date.now()}@aivo.dev`, name: "Sam School", role: "SCHOOL_ADMIN" },
      { id: NAMELESS_SUB, tenantId: TENANT, email: null, name: "", role: "SCHOOL_ADMIN" },
    ] as never)
    .onConflictDoNothing();
  await db
    .insert(schoolAdminAssignments)
    .values([{ tenantId: TENANT, userId: SCHOOL_SUB, schoolId: SCHOOL_A, role: "SCHOOL_ADMIN" }] as never)
    .onConflictDoNothing();

  // Fresh receipts per run (ids are unique; the table is shared).
  const run = crypto.randomUUID().slice(0, 8);
  const base = Date.now() - 60 * 60_000;
  const ops: Array<{ id: string; school: string | null; result: string; actor: string; kind?: string; tenant?: string }> = [
    { id: `b2-${run}-01`, school: SCHOOL_A, result: "ok", actor: SCHOOL_SUB },
    { id: `b2-${run}-02`, school: SCHOOL_A, result: "partial", actor: SCHOOL_SUB },
    { id: `b2-${run}-03`, school: SCHOOL_B, result: "ok", actor: DISTRICT_SUB, kind: "school.staff.invite" },
    { id: `b2-${run}-04`, school: null, result: "error", actor: DISTRICT_SUB },
    { id: `b2-${run}-05`, school: SCHOOL_A, result: "ok", actor: NAMELESS_SUB },
    { id: `b2-${run}-06`, school: null, result: "ok", actor: DISTRICT_SUB, tenant: OTHER_TENANT },
  ];
  const runOps = ops.map((o) => o.id);
  await db.insert(operationReceipts).values(
    ops.map((o, i) => {
      const at = new Date(base + i * 60_000);
      return {
        operationId: o.id,
        tenantId: o.tenant ?? TENANT,
        actorId: o.actor,
        actorRole: "SCHOOL_ADMIN",
        actionKey: o.kind ?? "school.classroom.create",
        // NAMELESS_SUB's stored label is its own id — must not surface.
        receipt: receiptBody(o.id, o.actor, o.actor === NAMELESS_SUB ? o.actor : "Stored Label", o.result, at),
        schoolId: o.school,
        createdAt: at,
        updatedAt: at,
      };
    }) as never,
  );
  // Op 01: one delivered email → completedAt = delivery time. Op 02: one
  // pending → in flight (completedAt null).
  const deliveredAt = new Date(base + 5 * 60_000);
  await db.insert(adaptiveEventOutbox).values([
    {
      eventType: "comms.email", aggregateType: "admin_operation", aggregateId: ops[0].id,
      payload: {}, sourceService: "admin-svc", audience: "comms-svc", idempotencyKey: `${ops[0].id}-e1`,
      status: "delivered", deliveredAt,
    },
    {
      eventType: "comms.email", aggregateType: "admin_operation", aggregateId: ops[1].id,
      payload: {}, sourceService: "admin-svc", audience: "comms-svc", idempotencyKey: `${ops[1].id}-e1`,
      status: "pending",
    },
  ] as never);

  const app = await buildApp(db);
  const district = await bearer({ sub: DISTRICT_SUB, role: "DISTRICT_ADMIN", tenantId: TENANT });
  const schoolAdmin = await bearer({ sub: SCHOOL_SUB, role: "SCHOOL_ADMIN", tenantId: TENANT, schoolId: SCHOOL_A });
  const get = (auth: string, qs = "") =>
    app.inject({ method: "GET", url: `/admin/receipts${qs ? `?${qs}` : ""}`, headers: { authorization: auth } });
  const mine = (items: Array<{ operationId: string }>) => items.filter((i) => runOps.includes(i.operationId));

  try {
    await t.test("district admin: whole tenant, newest first, never another tenant", async () => {
      const res = await get(district, "limit=100");
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.ok(typeof body.readAt === "string");
      const ids = mine(body.items).map((i: { operationId: string }) => i.operationId);
      assert.deepEqual(ids, [ops[4].id, ops[3].id, ops[2].id, ops[1].id, ops[0].id]);
      assert.ok(!ids.includes(ops[5].id));
    });

    await t.test("school admin: only its assigned campus; sibling campus refused", async () => {
      const res = await get(schoolAdmin, "limit=100");
      assert.equal(res.statusCode, 200, res.body);
      const ids = mine(res.json().items).map((i: { operationId: string }) => i.operationId);
      assert.deepEqual(ids, [ops[4].id, ops[1].id, ops[0].id]);
      for (const item of res.json().items) assert.equal(item.scope.schoolId, SCHOOL_A);

      const sibling = await get(schoolAdmin, `schoolId=${SCHOOL_B}`);
      assert.equal(sibling.statusCode, 403);
      assert.equal(sibling.json().code, "school_not_assigned");
    });

    await t.test("district ?schoolId narrows to that campus", async () => {
      const res = await get(district, `schoolId=${SCHOOL_B}&limit=100`);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(mine(res.json().items).map((i: { operationId: string }) => i.operationId), [ops[2].id]);
    });

    await t.test("cursor pages are disjoint and exhaustive", async () => {
      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const res = await get(district, `limit=2&from=${new Date(base - 1000).toISOString()}${cursor ? `&cursor=${cursor}` : ""}`);
        assert.equal(res.statusCode, 200, res.body);
        const body = res.json();
        assert.ok(body.items.length <= 2);
        seen.push(...body.items.map((i: { operationId: string }) => i.operationId));
        cursor = body.nextCursor;
        pages += 1;
      } while (cursor && pages < 50);
      const ours = seen.filter((id) => runOps.includes(id));
      assert.deepEqual(ours, [ops[4].id, ops[3].id, ops[2].id, ops[1].id, ops[0].id]);
      assert.equal(new Set(seen).size, seen.length, "no duplicates across pages");
    });

    await t.test("filters: status, kind, actorId, from/to", async () => {
      const byStatus = await get(district, "status=partial&limit=100");
      assert.deepEqual(mine(byStatus.json().items).map((i: { operationId: string }) => i.operationId), [ops[1].id]);
      const byKind = await get(district, "kind=school.staff.invite&limit=100");
      assert.deepEqual(mine(byKind.json().items).map((i: { operationId: string }) => i.operationId), [ops[2].id]);
      const byActor = await get(district, `actorId=${DISTRICT_SUB}&limit=100`);
      assert.deepEqual(mine(byActor.json().items).map((i: { operationId: string }) => i.operationId), [ops[3].id, ops[2].id]);
      const window = await get(
        district,
        `from=${new Date(base + 60_000).toISOString()}&to=${new Date(base + 3 * 60_000).toISOString()}&limit=100`,
      );
      assert.deepEqual(mine(window.json().items).map((i: { operationId: string }) => i.operationId), [ops[2].id, ops[1].id]);
    });

    await t.test("item shape: display names never ids; live delivery; completedAt only when finished", async () => {
      const res = await get(district, "limit=100");
      const byId = new Map(res.json().items.map((i: { operationId: string }) => [i.operationId, i]));
      const one = byId.get(ops[0].id) as any;
      assert.equal(one.kind, "school.classroom.create");
      assert.equal(one.status, "ok");
      assert.deepEqual(one.actor, { id: SCHOOL_SUB, displayName: "Sam School" });
      assert.equal(one.deliveryStatus, "delivered");
      assert.equal(one.completedAt, deliveredAt.toISOString());
      assert.equal(one.retryable, false);

      const two = byId.get(ops[1].id) as any;
      assert.equal(two.deliveryStatus, "queued");
      assert.equal(two.completedAt, null, "in-flight delivery is not complete");

      const four = byId.get(ops[3].id) as any;
      assert.equal(four.deliveryStatus, "none");
      assert.equal(four.completedAt, four.createdAt);
      assert.deepEqual(four.scope, {});

      const nameless = byId.get(ops[4].id) as any;
      assert.equal(nameless.actor.displayName, null, "an id is never a display name");
      assert.ok(!JSON.stringify(nameless.actor.displayName ?? "").includes(NAMELESS_SUB));
    });

    await t.test("validation → 422", async () => {
      for (const qs of ["limit=0", "limit=101", "limit=x", "cursor=%%%", "status=done", "from=yesterday", `from=${new Date().toISOString()}&to=${new Date(0).toISOString()}`]) {
        const res = await get(district, qs);
        assert.equal(res.statusCode, 422, qs);
      }
    });

    await t.test("denials: unauthenticated 401, non-admin role typed 403", async () => {
      const anon = await app.inject({ method: "GET", url: "/admin/receipts" });
      assert.equal(anon.statusCode, 401);
      const teacher = await bearer({ sub: SCHOOL_SUB, role: "TEACHER", tenantId: TENANT });
      const res = await get(teacher);
      assert.equal(res.statusCode, 403);
    });

    await t.test("no database → 503 temporarily_unavailable", async () => {
      const bare = await buildApp(null);
      const res = await bare.inject({ method: "GET", url: "/admin/receipts", headers: { authorization: district } });
      assert.equal(res.statusCode, 503);
      assert.equal(res.json().code, "temporarily_unavailable");
      await bare.close();
    });
  } finally {
    await app.close();
    await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.aggregateId, runOps));
    await db.delete(operationReceipts).where(inArray(operationReceipts.operationId, runOps));
  }
});
