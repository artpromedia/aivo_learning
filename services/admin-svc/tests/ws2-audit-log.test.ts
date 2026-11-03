/**
 * Addendum C6 (WS2) — audit log reads.
 *
 *  - `tenantId` and `result` filters (422 on malformed values);
 *  - every row carries `outcome` + `outcomeSource`; a row whose audit id is
 *    an operation receipt's audit_ref takes the receipt's result and links
 *    the receipt (`receipt.href`), and that href resolves at platform scope;
 *  - keyset pages under a filter are disjoint and exhaustive, `total`
 *    counts the filter, not the page;
 *  - typed 403 (`permission_required`) for a role without audit:read;
 *    unknown receipt → typed 404; store down → 503 temporarily_unavailable.
 *
 * DB-backed parts skip without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const TENANT = "c6a10000-1111-4000-8000-0000000000a1";
const OTHER_TENANT = "c6a10000-1111-4000-8000-0000000000a2";

async function buildApp(db: unknown) {
  const { registerAuditRoutes } = await import("../src/routes/audit.js");
  const app = Fastify({ logger: false });
  registerAuditRoutes(app, db);
  await app.ready();
  return app;
}

const PLATFORM = { sub: "c6a10000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN", email: "ws2-audit@aivo.dev" };

test("audit log: typed 403 and fail-closed 503 (no db needed)", async () => {
  const app = await buildApp(throwingDb());
  try {
    const denied = await app.inject({
      method: "GET",
      url: "/api/admin-svc/audit-log",
      headers: await bearer({ sub: PLATFORM.sub, role: "SUPPORT" }),
    });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "permission_required");
    capture("audit-log.403", denied);

    const down = await app.inject({ method: "GET", url: "/api/admin-svc/audit-log", headers: await bearer(PLATFORM) });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().code, "temporarily_unavailable");
    capture("audit-log.503", down);

    const receiptDown = await app.inject({
      method: "GET",
      url: "/api/admin-svc/audit-log/receipts/op-x",
      headers: await bearer(PLATFORM),
    });
    assert.equal(receiptDown.statusCode, 503);

    const badTenant = await app.inject({
      method: "GET",
      url: "/api/admin-svc/audit-log?tenantId=not-a-uuid",
      headers: await bearer(PLATFORM),
    });
    assert.equal(badTenant.statusCode, 422);
    assert.equal(badTenant.json().code, "invalid_tenant_id");
    const badResult = await app.inject({
      method: "GET",
      url: "/api/admin-svc/audit-log?result=maybe",
      headers: await bearer(PLATFORM),
    });
    assert.equal(badResult.statusCode, 422);
    assert.equal(badResult.json().code, "invalid_result");
    const badFrom = await app.inject({
      method: "GET",
      url: "/api/admin-svc/audit-log?from=yesterday",
      headers: await bearer(PLATFORM),
    });
    assert.equal(badFrom.statusCode, 422);
    assert.equal(badFrom.json().code, "invalid_from");
  } finally {
    await app.close();
  }
});

test("audit log: tenant/result filters, outcome, receipt link, keyset pages", { skip: !url }, async () => {
  const { createDb, closeDb, tenants, adminAuditLog, appendAudit, operationReceipts } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const marker = `ws2aud${Date.now()}`;
  const opIds: string[] = [];
  try {
    await db
      .insert(tenants)
      .values([
        { id: TENANT, name: "WS2 Audit Tenant", type: "B2B_DISTRICT" },
        { id: OTHER_TENANT, name: "WS2 Audit Other", type: "B2B_SCHOOL" },
      ] as never)
      .onConflictDoNothing();

    const write = (action: string, tenantId: string | null, details: Record<string, unknown> = {}) =>
      appendAudit(db, "admin_audit_log", adminAuditLog, {
        action,
        actorId: PLATFORM.sub,
        actorEmail: "ws2-audit@aivo.dev",
        actorRole: "PLATFORM_ADMIN",
        onBehalfOfId: null,
        resourceType: "ws2_test",
        resourceId: marker,
        details: { marker, ...details },
        ipAddress: null,
        userAgent: null,
        tenantId,
      });

    // Tenant rows: plain (recorded success), explicit failure detail,
    // failure-named action, receipt ok, receipt partial, receipt error.
    const plain = await write(`${marker}.school.updated`, TENANT);
    const detailFail = await write(`${marker}.sync.ran`, TENANT, { outcome: "failed" });
    const actionFail = await write(`${marker}.login.denied`, TENANT);
    const rOk = await write(`${marker}.staff.invite`, TENANT);
    const rPartial = await write(`${marker}.roster.import`, TENANT);
    const rError = await write(`${marker}.policy.apply`, TENANT);
    await write(`${marker}.other.tenant`, OTHER_TENANT);
    await write(`${marker}.platform.event`, null);

    const receiptRows = [
      [rOk, "ok"],
      [rPartial, "partial"],
      [rError, "error"],
    ] as const;
    for (const [row, result] of receiptRows) {
      const operationId = `${marker}-${result}`;
      opIds.push(operationId);
      await db.insert(operationReceipts).values({
        operationId,
        tenantId: TENANT,
        actorId: PLATFORM.sub,
        actorRole: "PLATFORM_ADMIN",
        actionKey: "ws2.test",
        receipt: { operationId, result, actionKey: "ws2.test", delivery: { queued: 0, accepted: 0, failed: 0, retryable: false } },
        auditStatus: "confirmed",
        auditRef: (row as any).id,
      } as never);
    }

    const auth = await bearer(PLATFORM);
    const get = (qs: string) =>
      app.inject({ method: "GET", url: `/api/admin-svc/audit-log?q=${marker}&${qs}`, headers: auth });

    // Tenant filter: only that tenant's six rows.
    const byTenant = await get(`tenantId=${TENANT}&size=100`);
    assert.equal(byTenant.statusCode, 200);
    const tb = byTenant.json();
    assert.equal(tb.total, 6);
    assert.equal(tb.rows.length, 6);
    assert.ok(tb.rows.every((r: any) => r.tenantId === TENANT));
    assert.deepEqual(tb.filters, { tenantId: TENANT, result: null });
    assert.ok(!Number.isNaN(Date.parse(tb.readAt)));

    const byId = new Map<string, any>(tb.rows.map((r: any) => [r.id, r]));
    const expect = (row: any, outcome: string, source: string) => {
      const got = byId.get(row.id);
      assert.equal(got.outcome, outcome, `${got.action} outcome`);
      assert.equal(got.outcomeSource, source, `${got.action} outcomeSource`);
    };
    expect(plain, "success", "recorded");
    expect(detailFail, "failure", "details");
    expect(actionFail, "failure", "action");
    expect(rOk, "success", "receipt");
    expect(rPartial, "partial", "receipt");
    expect(rError, "failure", "receipt");
    assert.equal(byId.get(plain.id).receipt, null);
    const linked = byId.get(rOk.id).receipt;
    assert.deepEqual(linked, {
      operationId: `${marker}-ok`,
      result: "ok",
      href: `/api/admin-svc/audit-log/receipts/${marker}-ok`,
    });

    // Every row (unfiltered) always carries an outcome.
    const all = await get("size=100");
    assert.equal(all.json().total, 8);
    assert.ok(all.json().rows.every((r: any) => ["success", "failure", "partial"].includes(r.outcome)));

    // Result filter: total counts the filter; matches the per-row outcome.
    const failures = await get(`tenantId=${TENANT}&result=failure&size=100`);
    assert.equal(failures.json().total, 3);
    assert.deepEqual(
      failures.json().rows.map((r: any) => r.id).sort(),
      [detailFail.id, actionFail.id, rError.id].sort(),
    );
    const partial = await get("result=partial");
    assert.equal(partial.json().total, 1);

    // Keyset pages (size 2) under the tenant filter: disjoint + exhaustive,
    // total independent of the page.
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await get(`tenantId=${TENANT}&size=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      const b = res.json();
      assert.equal(b.total, 6, "total independent of page");
      seen.push(...b.rows.map((r: any) => r.id));
      cursor = b.nextCursor;
      if (pages === 0) capture("audit-log.200", res);
      pages += 1;
    } while (cursor && pages < 10);
    assert.equal(pages, 3);
    assert.equal(new Set(seen).size, 6, "pages disjoint");
    assert.deepEqual(new Set(seen), new Set(tb.rows.map((r: any) => r.id)), "pages exhaustive");

    // The receipt link resolves at platform scope; unknown id is typed 404.
    const receipt = await app.inject({ method: "GET", url: linked.href, headers: auth });
    assert.equal(receipt.statusCode, 200);
    assert.equal(receipt.json().operationId, `${marker}-ok`);
    assert.equal(receipt.json().auditRef, rOk.id);
    assert.equal(receipt.json().tenantId, TENANT);
    assert.ok(receipt.json().readAt);
    capture("audit-log-receipt.200", receipt);
    const missing = await app.inject({
      method: "GET",
      url: `/api/admin-svc/audit-log/receipts/${marker}-nope`,
      headers: auth,
    });
    assert.equal(missing.statusCode, 404);
    assert.equal(missing.json().code, "receipt_not_found");
    capture("audit-log-receipt.404", missing);
  } finally {
    if (opIds.length) await db.delete(operationReceipts).where(inArray(operationReceipts.operationId, opIds));
    await app.close();
    await closeDb(db);
  }
});
