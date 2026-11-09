/**
 * WS4 (redesign addendum C1/C2/C5/C7) — school-admin classroom list and
 * notification settings in admin-svc, against a real Postgres.
 *
 *   - classrooms: state/readAt, teachers as { id, displayName } (never an
 *     id), capacity omitted with a stated reason, opt-in cursor pages,
 *     campus scoping, 503 on a failed read;
 *   - notifications: channelConfigured + readAt on GET, 503 on a failed
 *     read, OperationReceipt on PUT.
 *
 * Set WS4_FIXTURE_DIR to capture server-produced payloads.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { createDb, closeDb, tenants, schools, users, schoolAdminAssignments } from "@aivo/db";
import { registerClassroomRoutes } from "../src/routes/classrooms.js";
import { registerNotificationRoutes } from "../src/routes/notifications.js";
import { InMemoryClassroomStore, type Classroom } from "../src/stores/classroom-store.js";
import { InMemoryNotificationStore } from "../src/stores/notification-store.js";

const SKIP = !process.env.DATABASE_URL && "DATABASE_URL required";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function capture(name: string, res: { statusCode: number; body: string }) {
  const dir = process.env.WS4_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, `admin.${name}.json`),
    JSON.stringify({ status: res.statusCode, body: JSON.parse(res.body) }, null, 2),
  );
}

async function fixture() {
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const [tenant] = await db.insert(tenants).values({ name: `WS4 Admin ${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [campus] = await db.insert(schools).values({ tenantId: tenant.id, name: "North" } as any).returning();
  const [sibling] = await db.insert(schools).values({ tenantId: tenant.id, name: "South" } as any).returning();
  const [sa] = await db
    .insert(users)
    .values({ email: `ws4-sa-${stamp}@aivo.test`, name: "Sam Schooladmin", role: "SCHOOL_ADMIN", tenantId: tenant.id, schoolId: campus.id, passwordHash: "x" } as any)
    .returning();
  await db.insert(schoolAdminAssignments).values({ tenantId: tenant.id, userId: sa.id, schoolId: campus.id, role: "SCHOOL_ADMIN" } as any);
  const [named] = await db
    .insert(users)
    .values({ email: `ws4-t1-${stamp}@aivo.test`, name: "Terry Named", role: "TEACHER", tenantId: tenant.id, schoolId: campus.id, passwordHash: "x" } as any)
    .returning();
  const [emailOnly] = await db
    .insert(users)
    .values({ email: `ws4-t2-${stamp}@aivo.test`, name: "  ", role: "TEACHER", tenantId: tenant.id, schoolId: campus.id, passwordHash: "x" } as any)
    .returning();
  const token = await signJWT({
    sub: sa.id,
    role: "SCHOOL_ADMIN",
    email: sa.email,
    tenantId: tenant.id,
    schoolId: campus.id,
  } as any);
  const now = new Date().toISOString();
  const room = (id: string, name: string, schoolId: string, teacherIds: string[], grade = "5"): Classroom => ({
    id,
    schoolId,
    name,
    grade,
    teacherIds,
    coTeacherIds: [],
    learnerIds: [],
    createdAt: now,
    updatedAt: now,
  });
  return {
    db,
    tenant,
    campus,
    sibling,
    sa,
    named,
    emailOnly,
    headers: { authorization: `Bearer ${token}` },
    rooms: [
      room(`cls_a_${stamp}`, "Room A", campus.id, [named.id]),
      room(`cls_b_${stamp}`, "Room B", campus.id, [emailOnly.id, "legacy-not-a-uuid"]),
      room(`cls_c_${stamp}`, "Room C", campus.id, []),
      room(`cls_s_${stamp}`, "Sibling Room", sibling.id, [named.id]),
    ],
  };
}

test("classrooms: ready list with teacher displayNames, capacity omitted with a reason, cursor pages", { skip: SKIP }, async () => {
  const f = await fixture();
  const store = new InMemoryClassroomStore();
  for (const r of f.rooms) await store.insert(r);
  const app = Fastify({ logger: false });
  registerClassroomRoutes(app, f.db, store);
  await app.ready();
  try {
    const res = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/classrooms`, headers: f.headers });
    assert.equal(res.statusCode, 200, res.body);
    const b = res.json();
    assert.equal(b.state, "ready");
    assert.equal(b.total, 3, "sibling campus rooms are not in scope");
    assert.ok(Date.parse(b.readAt));
    assert.deepEqual(b.omittedFields, [{ field: "capacity", reason: "no_capacity_source" }]);
    assert.equal(b.nextCursor, null);
    const byName = new Map(b.classrooms.map((c: any) => [c.name, c]));
    assert.deepEqual((byName.get("Room A") as any).teachers, [{ id: f.named.id, displayName: "Terry Named" }]);
    assert.deepEqual((byName.get("Room B") as any).teachers, [
      { id: f.emailOnly.id, displayName: f.emailOnly.email },
      { id: "legacy-not-a-uuid", displayName: null },
    ]);
    assert.deepEqual((byName.get("Room A") as any).teacherIds, [f.named.id], "legacy field kept");
    for (const c of b.classrooms) {
      for (const t of c.teachers) if (t.displayName) assert.ok(!UUID_RE.test(t.displayName));
      assert.equal("capacity" in c, false);
    }
    capture("school-classrooms.ready", res);

    const p1 = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/classrooms?limit=2`, headers: f.headers });
    const b1 = p1.json();
    assert.deepEqual(b1.classrooms.map((c: any) => c.name), ["Room A", "Room B"]);
    assert.ok(b1.nextCursor);
    assert.equal(b1.total, 3);
    capture("school-classrooms.page1", p1);
    const p2 = await app.inject({
      method: "GET",
      url: `/admin/schools/${f.campus.id}/classrooms?limit=2&cursor=${encodeURIComponent(b1.nextCursor)}`,
      headers: f.headers,
    });
    assert.deepEqual(p2.json().classrooms.map((c: any) => c.name), ["Room C"]);
    assert.equal(p2.json().nextCursor, null);

    const empty = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/classrooms?grade=12`, headers: f.headers });
    assert.equal(empty.json().state, "empty");
    assert.equal(empty.json().filtered, true);

    const badLimit = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/classrooms?limit=0`, headers: f.headers });
    assert.equal(badLimit.statusCode, 422);
    assert.equal(badLimit.json().code, "invalid_limit");
    const badCursor = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/classrooms?cursor=x`, headers: f.headers });
    assert.equal(badCursor.json().code, "invalid_cursor");

    const sibling = await app.inject({ method: "GET", url: `/admin/schools/${f.sibling.id}/classrooms`, headers: f.headers });
    assert.equal(sibling.statusCode, 403);
    assert.equal(sibling.json().code, "school_not_assigned");
    capture("school-classrooms.403-sibling", sibling);
  } finally {
    await app.close();
    await closeDb(f.db);
  }
});

test("classrooms + notifications: a failed read is 503 temporarily_unavailable", { skip: SKIP }, async () => {
  const f = await fixture();
  const failing = new InMemoryClassroomStore();
  (failing as any).list = async () => {
    throw new Error("connection reset");
  };
  const failingPrefs = new InMemoryNotificationStore();
  (failingPrefs as any).get = async () => {
    throw new Error("connection reset");
  };
  const app = Fastify({ logger: false });
  registerClassroomRoutes(app, f.db, failing);
  registerNotificationRoutes(app, f.db, failingPrefs);
  await app.ready();
  try {
    const res = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/classrooms`, headers: f.headers });
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.json(), { error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    capture("school-classrooms.503", res);
    const n = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/notifications`, headers: f.headers });
    assert.equal(n.statusCode, 503);
    assert.equal(n.json().code, "temporarily_unavailable");
    capture("school-notifications.503", n);
  } finally {
    await app.close();
    await closeDb(f.db);
  }
});

test("notifications: GET says the email channel is not configured; PUT returns a receipt", { skip: SKIP }, async () => {
  const f = await fixture();
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, f.db, new InMemoryNotificationStore());
  await app.ready();
  try {
    const get = await app.inject({ method: "GET", url: `/admin/schools/${f.campus.id}/notifications`, headers: f.headers });
    assert.equal(get.statusCode, 200, get.body);
    const g = get.json();
    assert.equal(g.channelConfigured, false);
    assert.deepEqual(g.channel, { kind: "email", configured: false, reason: "no_dispatcher_reads_matrix" });
    assert.ok(Date.parse(g.readAt));
    assert.ok(g.matrix && g.eventTypes.length > 0, "existing fields kept");
    capture("school-notifications.get", get);

    const idemKey = `ws4-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const put = await app.inject({
      method: "PUT",
      url: `/admin/schools/${f.campus.id}/notifications`,
      headers: { ...f.headers, "content-type": "application/json", "idempotency-key": idemKey },
      payload: { matrix: { classroom_created: { school_admin: true } } },
    });
    assert.equal(put.statusCode, 200, put.body);
    const p = put.json();
    assert.equal(p.ok, true);
    assert.equal(p.receipt.operationId, p.operation.operationId);
    assert.deepEqual(p.receipt.actor, { id: f.sa.id, displayName: "Sam Schooladmin" });
    assert.equal(p.receipt.auditStatus, "confirmed");
    assert.ok(p.receipt.auditRef);
    assert.deepEqual(p.receipt.scope, { schoolId: f.campus.id });
    capture("school-notifications.put", put);

    // Same Idempotency-Key replays the identical receipt.
    const replay = await app.inject({
      method: "PUT",
      url: `/admin/schools/${f.campus.id}/notifications`,
      headers: { ...f.headers, "content-type": "application/json", "idempotency-key": idemKey },
      payload: { matrix: { classroom_created: { school_admin: true } } },
    });
    assert.equal(replay.json().operation.replayed, true);
    assert.deepEqual(replay.json().receipt, p.receipt);

    const sibling = await app.inject({
      method: "PUT",
      url: `/admin/schools/${f.sibling.id}/notifications`,
      headers: { ...f.headers, "content-type": "application/json" },
      payload: { matrix: {} },
    });
    assert.equal(sibling.statusCode, 403);
    assert.equal(sibling.json().code, "school_not_assigned");
  } finally {
    await app.close();
    await closeDb(f.db);
  }
});
