/**
 * B05 — platform-admin AIVO Pad deposit refunds.
 *
 * admin-svc must never set a reservation to refunded itself: it authorizes
 * the operator (billing:manage + reason), audits the request, and forwards to
 * the web BFF's single provider-aware refund operation. Its read model must
 * keep every canonical deposit state (no coercion to "subscribed").
 *
 * DB-backed (real Postgres: admin_audit_log hash chain + the web-owned pad
 * tables created from apps/web migrations 0043 and 0067). Skipped when
 * DATABASE_URL is unset. The web transport is a recording fake; the web side
 * of the operation is covered by apps/web pad-deposit-refunds.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { and, eq, sql } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
const here = path.dirname(fileURLToPath(import.meta.url));
const webMigrations = path.resolve(here, "../../../apps/web/src/server/db/migrations");

async function setup() {
  const { createDb, adminAuditLog } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  for (const file of ["0043_pad_waitlist.sql", "0067_pad_deposit_refund_operations.sql"]) {
    const text = fs.readFileSync(path.join(webMigrations, file), "utf8");
    for (const stmt of text.split("--> statement-breakpoint")) {
      if (stmt.trim()) await db.execute(sql.raw(stmt));
    }
  }
  return { db, adminAuditLog };
}

type Call = { action: string; reservationId: string; body: { actorId: string; actorRole: string; reason: string } };

async function bootstrap(db: unknown, respond: (c: Call) => any) {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerPadWaitlistRoutes } = await import("../src/routes/pad-waitlist.js");
  const calls: Call[] = [];
  const app = Fastify();
  registerPadWaitlistRoutes(app, db, {
    webTransport: async (action, reservationId, body) => {
      const c = { action, reservationId, body };
      calls.push(c);
      return respond(c);
    },
  });
  await app.ready();
  const admin = await signJWT({ sub: "00000000-0000-0000-0000-0000000000ad", role: "PLATFORM_ADMIN", email: "admin@aivo.dev" } as any);
  const teacher = await signJWT({ sub: "00000000-0000-0000-0000-0000000000cc", role: "TEACHER", email: "t@aivo.dev" } as any);
  return { app, calls, admin: `Bearer ${admin}`, teacher: `Bearer ${teacher}` };
}

let seq = 0;
const uniq = () => `${Date.now().toString(36)}${(++seq).toString(36)}`;

async function seed(db: any, opts: { status: string; refundStatus?: string; email?: string }) {
  const id = `b05-${uniq()}`;
  const email = opts.email ?? `${id}@example.com`;
  await db.execute(sql`
    INSERT INTO pad_waitlist_signups (id, tenant_id, email, email_norm, plan)
    VALUES (${`s-${id}`}, 't-public', ${email}, ${email}, 'deposit')`);
  await db.execute(sql`
    INSERT INTO pad_reservations (id, tenant_id, code, signup_id, email, email_norm, amount_cents, gateway, gateway_ref, status)
    VALUES (${id}, 't-public', ${`RSV-${id}`}, ${`s-${id}`}, ${email}, ${email}, 10000, 'stripe', ${`pi_${id}`}, ${opts.status})`);
  if (opts.refundStatus) {
    await db.execute(sql`
      INSERT INTO pad_deposit_refunds (id, tenant_id, reservation_id, amount_cents, currency, gateway, payment_ref, status, attempt_count)
      VALUES (${`r-${id}`}, 't-public', ${id}, 10000, 'USD', 'stripe', ${`pi_${id}`}, ${opts.refundStatus}, 1)`);
  }
  return id;
}

async function reservationStatus(db: any, id: string) {
  const r = await db.execute(sql`SELECT status FROM pad_reservations WHERE id = ${id}`);
  return (Array.isArray(r) ? r : r.rows)[0]?.status;
}

async function auditActions(db: any, adminAuditLog: any, id: string): Promise<string[]> {
  const rows = await db
    .select({ action: adminAuditLog.action })
    .from(adminAuditLog)
    .where(and(eq(adminAuditLog.resourceType, "pad_reservation"), eq(adminAuditLog.resourceId, id)));
  return rows.map((r: { action: string }) => r.action).sort();
}

const receipt = (reservationId: string, state: string, operationStatus: string | null) => ({
  reservationId,
  refundId: `r-${reservationId}`,
  state,
  operationStatus,
  attempt: 1,
  amountCents: 10000,
  currency: "USD",
  providerRefundId: state === "refunded" ? "re_1" : null,
  failureReason: null,
  sandbox: false,
  requestedAt: new Date().toISOString(),
  confirmedAt: state === "refunded" ? new Date().toISOString() : null,
});

test("refund requires billing:manage and a reason, and never forwards otherwise", { skip: SKIP }, async () => {
  const { db } = await setup();
  const id = await seed(db, { status: "held" });
  const { app, calls, admin, teacher } = await bootstrap(db, () => {
    throw new Error("must not forward");
  });
  try {
    const url = `/api/admin-svc/pad-waitlist/reservations/${id}/refund`;
    assert.equal((await app.inject({ method: "POST", url, payload: { reason: "x ticket" } })).statusCode, 401);
    assert.equal(
      (await app.inject({ method: "POST", url, headers: { authorization: teacher }, payload: { reason: "SUP-1 asked" } })).statusCode,
      403,
    );
    const noReason = await app.inject({ method: "POST", url, headers: { authorization: admin }, payload: {} });
    assert.equal(noReason.statusCode, 400);
    assert.equal(noReason.json().error, "reason_required");
    assert.equal(calls.length, 0);
    assert.equal(await reservationStatus(db, id), "held");
  } finally {
    await app.close();
  }
});

test("a pending provider outcome is reported as pending, and admin-svc never writes the reservation", { skip: SKIP }, async () => {
  const { db, adminAuditLog } = await setup();
  const id = await seed(db, { status: "held" });
  const { app, calls, admin } = await bootstrap(db, (c) => ({
    ok: true,
    status: 202,
    outcome: "refund_pending",
    receipt: receipt(c.reservationId, "refund_pending", "pending"),
  }));
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin-svc/pad-waitlist/reservations/${id}/refund`,
      headers: { authorization: admin },
      payload: { reason: "SUP-77 customer cancelled", actorId: "spoofed-operator", actorRole: "SUPER_ADMIN" },
    });
    assert.equal(res.statusCode, 202);
    const body = res.json();
    assert.equal(body.ok, false);
    assert.equal(body.status, "refund_pending");
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], {
      action: "refund",
      reservationId: id,
      body: { actorId: "00000000-0000-0000-0000-0000000000ad", actorRole: "PLATFORM_ADMIN", reason: "SUP-77 customer cancelled" },
    });
    // The (fake) web operation did not move it, and admin-svc did not either.
    assert.equal(await reservationStatus(db, id), "held");
    assert.deepEqual(await auditActions(db, adminAuditLog, id), ["pad.deposit_refund_outcome", "pad.deposit_refund_requested"]);
  } finally {
    await app.close();
  }
});

test("pad.deposit_refunded is audited only for a provider-confirmed refund", { skip: SKIP }, async () => {
  const { db, adminAuditLog } = await setup();
  const id = await seed(db, { status: "held" });
  const { app, admin } = await bootstrap(db, (c) => ({
    ok: true,
    status: 200,
    outcome: "refunded",
    receipt: receipt(c.reservationId, "refunded", "succeeded"),
  }));
  try {
    const res = await app.inject({
      method: "POST",
      url: `/api/admin-svc/pad-waitlist/reservations/${id}/refund`,
      headers: { authorization: admin },
      payload: { reason: "SUP-78 duplicate deposit" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().status, "refunded");
    assert.equal(res.json().receipt.providerRefundId, "re_1");
    assert.deepEqual(await auditActions(db, adminAuditLog, id), ["pad.deposit_refund_requested", "pad.deposit_refunded"]);
  } finally {
    await app.close();
  }
});

test("provider refusal and unreachable refund service are never reported as refunded", { skip: SKIP }, async () => {
  const { db, adminAuditLog } = await setup();
  const failedId = await seed(db, { status: "held" });
  const downId = await seed(db, { status: "held" });
  const { app, admin } = await bootstrap(db, (c) =>
    c.reservationId === failedId
      ? { ok: true, status: 502, outcome: "refund_failed", receipt: receipt(c.reservationId, "refund_failed", "failed") }
      : { ok: false, error: "refund_service_unavailable", status: null },
  );
  try {
    const failed = await app.inject({
      method: "POST",
      url: `/api/admin-svc/pad-waitlist/reservations/${failedId}/refund`,
      headers: { authorization: admin },
      payload: { reason: "SUP-79 refund please" },
    });
    assert.equal(failed.statusCode, 502);
    assert.equal(failed.json().status, "refund_failed");

    const down = await app.inject({
      method: "POST",
      url: `/api/admin-svc/pad-waitlist/reservations/${downId}/refund`,
      headers: { authorization: admin },
      payload: { reason: "SUP-80 refund please" },
    });
    assert.equal(down.statusCode, 504);
    assert.deepEqual(down.json(), { error: "refund_service_unavailable", status: "unknown", reread: true });
    assert.deepEqual(await auditActions(db, adminAuditLog, downId), [
      "pad.deposit_refund_forward_failed",
      "pad.deposit_refund_requested",
    ]);
    assert.ok(!(await auditActions(db, adminAuditLog, failedId)).includes("pad.deposit_refunded"));
  } finally {
    await app.close();
  }
});

test("the read model keeps every canonical deposit state", { skip: SKIP }, async () => {
  const { db } = await setup();
  const ids = {
    paymentPending: await seed(db, { status: "created" }),
    canceled: await seed(db, { status: "canceled" }),
    inFlight: await seed(db, { status: "refund_pending", refundStatus: "requested" }),
    reconciling: await seed(db, { status: "refund_pending", refundStatus: "reconciling" }),
    failed: await seed(db, { status: "held", refundStatus: "failed" }),
    confirmed: await seed(db, { status: "refunded", refundStatus: "succeeded" }),
    legacy: await seed(db, { status: "refunded" }),
    mystery: await seed(db, { status: "mystery_state" }),
  };
  const { app, admin } = await bootstrap(db, () => ({ ok: false, error: "refund_service_unavailable", status: null }));
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/pad-waitlist", headers: { authorization: admin } });
    assert.equal(res.statusCode, 200);
    const view = res.json();
    const byReservation = new Map<string, any>(view.rows.map((r: any) => [r.reservationId, r]));
    const expect: Record<keyof typeof ids, [string, boolean]> = {
      paymentPending: ["payment_pending", false],
      canceled: ["canceled", false],
      inFlight: ["refund_pending", false],
      reconciling: ["refund_reconciling", false],
      failed: ["refund_failed", true],
      confirmed: ["refunded", false],
      legacy: ["refund_unverified", false],
      mystery: ["unknown", false],
    };
    for (const [key, [state, refundable]] of Object.entries(expect)) {
      const row = byReservation.get(ids[key as keyof typeof ids]);
      assert.ok(row, `row for ${key}`);
      assert.equal(row.status, state, key);
      assert.equal(row.refundable, refundable, key);
      assert.equal(row.plan, "deposit", key);
    }
    assert.ok(view.kpis.refundsInFlight >= 2);
  } finally {
    await app.close();
  }
});

test("the default transport fails closed in production without WEB_INTERNAL_URL", async () => {
  const { defaultPadWebTransport } = await import("../src/routes/pad-waitlist.js");
  const prev = { url: process.env.WEB_INTERNAL_URL, env: process.env.NODE_ENV };
  delete process.env.WEB_INTERNAL_URL;
  process.env.NODE_ENV = "production";
  try {
    const r = await defaultPadWebTransport("refund", "x", { actorId: "a", actorRole: "r", reason: "why not" }, "c");
    assert.deepEqual(r, { ok: false, error: "refund_service_unconfigured", status: null });
  } finally {
    if (prev.url !== undefined) process.env.WEB_INTERNAL_URL = prev.url;
    process.env.NODE_ENV = prev.env;
  }
});
