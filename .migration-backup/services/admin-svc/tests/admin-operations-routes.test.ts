/**
 * Route-level proof of the durable administrative mutation lifecycle
 * (admin-estate Prompt 4) as admin-svc exposes it:
 *
 *   - a classroom mutation answers with the classroom AND an operation
 *     summary (committed / audit confirmed / receiptPath) — never a bare
 *     success the caller has to take on faith;
 *   - the Idempotency-Key header replays a duplicate submission instead of
 *     re-executing it (operation.replayed = true, one row, same id);
 *   - a stale expectedUpdatedAt answers a structured 409 and leaves NO
 *     durable trace (the transaction rolled back);
 *   - impersonated mutations attribute BOTH principals in the audit row
 *     and the receipt;
 *   - C-8: GET /admin/receipts/:operationId returns the durable receipt
 *     tenant-pinned (a foreign tenant gets the same 403 as a missing id —
 *     no existence oracle), and POST …/retry answers honestly when there
 *     is nothing dead to replay.
 *
 * Runs only with DATABASE_URL (the lifecycle is transactional by
 * definition; there is nothing meaningful to fake).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { and, eq, sql } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import { adminAuditLog, createDb, operationReceipts, schools, tenants } from "@aivo/db";
import { requireEnterpriseActor } from "../src/lib/namespace-guards.js";
import { registerClassroomRoutes } from "../src/routes/classrooms.js";
import { registerReceiptRoutes } from "../src/routes/receipts.js";

const url = process.env.DATABASE_URL;

// DELIBERATELY DIFFERENT ids everywhere (tenant ≠ school ≠ actor) — the
// canonicalization ground rule carries into every fixture.
const TENANT = "aaaa9900-1111-4000-8000-0000000000aa";
const SCHOOL = "bbbb9900-2222-4000-8000-0000000000bb";
const OTHER_TENANT = "cccc9900-3333-4000-8000-0000000000cc";
const ADMIN_SUB = "dddd9900-4444-4000-8000-0000000000dd";
const OPERATOR_SUB = "eeee9900-5555-4000-8000-0000000000ee";

async function tokenFor(claims: Record<string, unknown>) {
  return `Bearer ${await signJWT(claims as never)}`;
}

async function buildApp(db: unknown) {
  const app = Fastify({ logger: false });
  // Classroom routes carry their own scope guard; receipts sit behind the
  // enterprise-namespace wall exactly as in src/index.ts.
  registerClassroomRoutes(app, db);
  await app.register(async (ent) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerReceiptRoutes(ent, db);
  });
  await app.ready();
  return app;
}

test("admin operation lifecycle over the classroom routes", { skip: !url }, async (t) => {
  const db = createDb(url!);
  await db
    .insert(tenants)
    .values([
      { id: TENANT, name: "Ops District", type: "B2B_SCHOOL" },
      { id: OTHER_TENANT, name: "Other Ops District", type: "B2B_SCHOOL" },
    ])
    .onConflictDoNothing();
  await db
    .insert(schools)
    .values([{ id: SCHOOL, tenantId: TENANT, name: "Ops Campus" }])
    .onConflictDoNothing();

  const app = await buildApp(db);
  const auth = await tokenFor({
    sub: ADMIN_SUB,
    role: "SCHOOL_ADMIN",
    email: "ops-admin@aivo.dev",
    tenantId: TENANT,
    name: "Ops Admin",
  });
  const foreignAuth = await tokenFor({
    sub: OPERATOR_SUB,
    role: "SCHOOL_ADMIN",
    email: "foreign@aivo.dev",
    tenantId: OTHER_TENANT,
  });

  try {
    await t.test("mutation responses carry the operation summary; duplicates replay", async () => {
      const idemKey = `t-${crypto.randomUUID()}`;
      // Unique per run — classroom rows persist in the shared test database.
      const roomName = `Lifecycle Room ${crypto.randomUUID().slice(0, 8)}`;
      const create = () =>
        app.inject({
          method: "POST",
          url: `/admin/schools/${SCHOOL}/classrooms`,
          headers: { authorization: auth, "idempotency-key": idemKey },
          payload: { name: roomName, grade: "4" },
        });

      const first = await create();
      assert.equal(first.statusCode, 201);
      const body = first.json() as {
        id: string;
        operation: {
          operationId: string;
          persistenceStatus: string;
          auditStatus: string;
          deliveryStatus: string;
          receiptPath: string;
          replayed?: boolean;
        };
      };
      assert.equal(body.operation.persistenceStatus, "committed");
      assert.equal(body.operation.auditStatus, "confirmed");
      assert.equal(body.operation.deliveryStatus, "none");
      assert.equal(body.operation.receiptPath, `/admin/receipts/${body.operation.operationId}`);
      assert.ok(!body.operation.replayed);

      // The audit row committed WITH the mutation and carries the operation id.
      const audits = await db
        .select()
        .from(adminAuditLog)
        .where(
          and(
            eq(adminAuditLog.action, "classroom_created"),
            sql`${adminAuditLog.details} ->> 'operationId' = ${body.operation.operationId}`,
          ),
        );
      assert.equal(audits.length, 1);
      assert.equal(audits[0].actorId, ADMIN_SUB);
      assert.equal(audits[0].tenantId, TENANT);
      assert.match(audits[0].hash ?? "", /^[0-9a-f]{64}$/);

      // Same key again: replayed, same operation, and STILL one classroom.
      const second = await create();
      assert.equal(second.statusCode, 201);
      const replayed = second.json() as typeof body;
      assert.equal(replayed.operation.operationId, body.operation.operationId);
      assert.equal(replayed.operation.replayed, true);
      assert.equal(replayed.id, body.id);

      const list = await app.inject({
        method: "GET",
        url: `/admin/schools/${SCHOOL}/classrooms`,
        headers: { authorization: auth },
      });
      const rooms = (list.json() as { classrooms: Array<{ name: string }> }).classrooms.filter(
        (c) => c.name === roomName,
      );
      assert.equal(rooms.length, 1);

      // C-8: the receipt is durably retrievable by its operation id…
      const receipt = await app.inject({
        method: "GET",
        url: body.operation.receiptPath,
        headers: { authorization: auth },
      });
      assert.equal(receipt.statusCode, 200);
      const r = receipt.json() as Record<string, unknown>;
      assert.equal(r.operationId, body.operation.operationId);
      assert.equal(r.actionKey, "school.classroom.create");
      assert.equal(r.auditStatus, "confirmed");
      assert.equal(r.persistenceStatus, "committed");
      assert.deepEqual(r.delivery, { queued: 0, accepted: 0, failed: 0, retryable: false });
      assert.deepEqual(r.actor, { id: ADMIN_SUB, name: "Ops Admin" });

      // …and INVISIBLE to another tenant — same answer as a missing id.
      const foreign = await app.inject({
        method: "GET",
        url: body.operation.receiptPath,
        headers: { authorization: foreignAuth },
      });
      assert.equal(foreign.statusCode, 403);
      const missing = await app.inject({
        method: "GET",
        url: `/admin/receipts/${crypto.randomUUID()}`,
        headers: { authorization: auth },
      });
      assert.equal(missing.statusCode, 403);
      assert.equal(
        (foreign.json() as { error: string }).error,
        (missing.json() as { error: string }).error,
      );

      // Nothing dead-lettered → retry answers honestly with zero.
      const retry = await app.inject({
        method: "POST",
        url: `${body.operation.receiptPath}/retry`,
        headers: { authorization: auth },
      });
      assert.equal(retry.statusCode, 200);
      assert.equal((retry.json() as { retried: number }).retried, 0);
    });

    await t.test("stale expectedUpdatedAt answers 409 and persists nothing", async () => {
      const created = await app.inject({
        method: "POST",
        url: `/admin/schools/${SCHOOL}/classrooms`,
        headers: { authorization: auth },
        payload: { name: "Conflict Room", grade: "2" },
      });
      const cls = created.json() as { id: string; updatedAt: string };

      const receiptsBefore = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(operationReceipts)
        .where(eq(operationReceipts.resourceId, cls.id));

      const conflict = await app.inject({
        method: "PATCH",
        url: `/admin/schools/${SCHOOL}/classrooms/${cls.id}`,
        headers: { authorization: auth },
        payload: { name: "Renamed", expectedUpdatedAt: "2020-01-01T00:00:00.000Z" },
      });
      assert.equal(conflict.statusCode, 409);
      const c = conflict.json() as {
        error: string;
        currentUpdatedAt: string;
        current: { name: string };
      };
      assert.equal(c.error, "conflict");
      assert.equal(c.currentUpdatedAt, cls.updatedAt);
      assert.equal(c.current.name, "Conflict Room");

      // The refused edit changed nothing and recorded nothing.
      const after = await app.inject({
        method: "GET",
        url: `/admin/schools/${SCHOOL}/classrooms/${cls.id}`,
        headers: { authorization: auth },
      });
      assert.equal((after.json() as { name: string }).name, "Conflict Room");
      const receiptsAfter = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(operationReceipts)
        .where(eq(operationReceipts.resourceId, cls.id));
      assert.equal(Number(receiptsAfter[0].n), Number(receiptsBefore[0].n));

      // With the CURRENT stamp the same edit commits, with a receipt diff.
      const ok = await app.inject({
        method: "PATCH",
        url: `/admin/schools/${SCHOOL}/classrooms/${cls.id}`,
        headers: { authorization: auth },
        payload: { name: "Renamed", expectedUpdatedAt: cls.updatedAt },
      });
      assert.equal(ok.statusCode, 200);
      const okBody = ok.json() as { name: string; operation: { operationId: string } };
      assert.equal(okBody.name, "Renamed");
      const rec = await app.inject({
        method: "GET",
        url: `/admin/receipts/${okBody.operation.operationId}`,
        headers: { authorization: auth },
      });
      const diff = (rec.json() as { diff: Array<{ field: string; before: string; after: string }> })
        .diff;
      assert.deepEqual(diff, [{ field: "name", before: "Conflict Room", after: "Renamed" }]);
    });

    await t.test("impersonated mutations attribute both principals", async () => {
      const impersonated = await tokenFor({
        sub: ADMIN_SUB,
        role: "SCHOOL_ADMIN",
        email: "ops-admin@aivo.dev",
        tenantId: TENANT,
        name: "Ops Admin",
        impersonatedBy: OPERATOR_SUB,
      });
      const created = await app.inject({
        method: "POST",
        url: `/admin/schools/${SCHOOL}/classrooms`,
        headers: { authorization: impersonated },
        payload: { name: "Impersonated Room" },
      });
      assert.equal(created.statusCode, 201);
      const opId = (created.json() as { operation: { operationId: string } }).operation.operationId;

      const [audit] = await db
        .select()
        .from(adminAuditLog)
        .where(sql`${adminAuditLog.details} ->> 'operationId' = ${opId}`);
      // admin_audit_log semantics: actor is the REAL operator, subject in
      // on_behalf_of_id — and details carry both explicitly.
      assert.equal(audit.actorId, OPERATOR_SUB);
      assert.equal(audit.onBehalfOfId, ADMIN_SUB);
      assert.equal((audit.details as { impersonatorId: string }).impersonatorId, OPERATOR_SUB);

      const receipt = await app.inject({
        method: "GET",
        url: `/admin/receipts/${opId}`,
        headers: { authorization: auth },
      });
      const r = receipt.json() as {
        actor: { id: string };
        impersonator: { id: string } | null;
      };
      assert.equal(r.actor.id, ADMIN_SUB);
      assert.equal(r.impersonator?.id, OPERATOR_SUB);
    });
  } finally {
    await app.close();
  }
});
