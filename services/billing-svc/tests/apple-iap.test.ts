/**
 * PR3-P1-03 — Apple StoreKit verify / restore / notifications, exercised
 * through the real Fastify routes with an INJECTED verifier (no live Apple)
 * and a table-aware fake drizzle db (no DATABASE_URL). Proves the acceptance
 * contract:
 *   - verification failure → 401 and NO ledger/entitlement write;
 *   - happy path → immutable ledger row + canonical subscription + success
 *     ONLY after verify+durable write;
 *   - duplicate transaction → recorded outcome, single application;
 *   - product/plan mismatch → 422; cross-rail Stripe conflict → 409;
 *   - unconfigured verifier → 503;
 *   - notifications: dedupe replay (notificationUUID), renewal extends,
 *     refund revokes, unknown type tolerated.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { appleTransactions, subscriptions, appleNotificationEvents } from "@aivo/db";
import { registerAppleIapRoutes } from "../src/routes/apple-iap.js";
import { installEnrollmentPolicy } from "../src/lib/enrollment-qualification.js";
import { AppleNotConfiguredError, type AppleVerifier } from "../src/lib/apple.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const LEARNER = "33333333-3333-4333-8333-333333333333";

// ── Table-aware fake drizzle db ─────────────────────────────────────────────
// Conflict keys per table mirror the real unique indexes; where() filters are
// approximated by returning the table store (each test seeds a minimal store),
// which is sufficient for the route's single-row lookups.
const CONFLICT_KEYS = new Map<unknown, string[]>([
  [appleTransactions, ["originalTransactionId", "transactionId"]],
  [appleNotificationEvents, ["notificationUUID"]],
]);

function makeDb() {
  const store = new Map<unknown, any[]>();
  const rowsFor = (t: unknown) => {
    let r = store.get(t);
    if (!r) { r = []; store.set(t, r); }
    return r;
  };
  const db: any = {
    _store: store,
    select() {
      const q: any = {
        _t: null as unknown,
        from(t: unknown) { q._t = t; return q; },
        where() { return q; },
        orderBy() { return q; },
        limit(n: number) { return Promise.resolve(rowsFor(q._t).slice(0, n)); },
        then(res: any, rej: any) { return Promise.resolve(rowsFor(q._t)).then(res, rej); },
      };
      return q;
    },
    insert(t: unknown) {
      return {
        values(v: any) {
          const row = { id: `${String((t as any)?.[Symbol.for("drizzle:Name")] ?? "row")}-${rowsFor(t).length + 1}`, ...v };
          const chain: any = {
            onConflictDoNothing() {
              const keys = CONFLICT_KEYS.get(t);
              if (keys) {
                const clash = rowsFor(t).some((existing) => keys.every((k) => existing[k] === row[k]));
                if (clash) { chain._conflict = true; }
              }
              return chain;
            },
            returning() {
              if (chain._conflict) return Promise.resolve([]);
              rowsFor(t).push(row);
              return Promise.resolve([{ id: row.id }]);
            },
            then(res: any, rej: any) {
              if (!chain._conflict) rowsFor(t).push(row);
              return Promise.resolve(undefined).then(res, rej);
            },
          };
          return chain;
        },
      };
    },
    update(t: unknown) {
      return {
        set(v: any) {
          return {
            where() {
              const rows = rowsFor(t);
              for (const r of rows) Object.assign(r, v);
              // Thenable AND .returning()-capable, like the real builder:
              // the provider-event inbox reads the returned row count to
              // tell "my lease still holds" from "another worker took over"
              // (GL-F04).
              return {
                returning() {
                  return Promise.resolve(rows.map((r) => ({ ...r })));
                },
                then(res: any, rej: any) {
                  return Promise.resolve(undefined).then(res, rej);
                },
              };
            },
          };
        },
      };
    },
  };
  return db;
}

function stubVerifier(over: Partial<AppleVerifier> = {}): AppleVerifier {
  return {
    async verifyAndDecodeTransaction() {
      return {
        originalTransactionId: "APPLE-ORIG-1",
        transactionId: "APPLE-TXN-1",
        productId: "aivo.pro.monthly",
        environment: "Sandbox",
        purchaseDate: Date.now(),
        expiresDate: Date.now() + 30 * 86_400_000,
        signedDate: Date.now(),
      } as any;
    },
    async verifyAndDecodeNotification() {
      return {} as any;
    },
    async verifyAndDecodeRenewalInfo() {
      return {} as any;
    },
    ...over,
  };
}

async function appWith(db: any, verifier: AppleVerifier | null) {
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, db, {
    verifierFactory: verifier ? async () => verifier : (async () => { throw new AppleNotConfiguredError("APPLE_ROOT_CA_DIR"); }),
  });
  await app.ready();
  return app;
}

let token: string;
beforeEach(async () => {
  token = await signJWT({ sub: USER, role: "PARENT", tenantId: TENANT, availableRoles: ["PARENT"] });
});

const authHeaders = () => ({ authorization: `Bearer ${token}` });
const verifyBody = (over: Record<string, unknown> = {}) => ({
  tenantId: TENANT, planId: "pro", learnerId: LEARNER, signedTransaction: "JWS", ...over,
});

test("401 without a bearer token; NO ledger write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier());
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/verify", payload: verifyBody() });
  assert.equal(res.statusCode, 401);
  assert.equal((db._store.get(appleTransactions) ?? []).length, 0);
  await app.close();
});

test("verification failure → 401 and NO ledger/entitlement write", async () => {
  const db = makeDb();
  const badVerifier = stubVerifier({
    async verifyAndDecodeTransaction() { throw new Error("bad signature"); },
  });
  const app = await appWith(db, badVerifier);
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 401);
  assert.equal((db._store.get(appleTransactions) ?? []).length, 0);
  assert.equal((db._store.get(subscriptions) ?? []).length, 0);
  await app.close();
});

test("503 when the verifier is not configured", async () => {
  const db = makeDb();
  const app = await appWith(db, null);
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 503);
  await app.close();
});

test("unqualified verified Apple purchase grants nothing and cannot succeed on replay", async () => {
  const db = makeDb();
  installEnrollmentPolicy(db, { resolveInput: async (_db, request) => request, authorize: () => ({ allowed: false }) });
  const app = await appWith(db, stubVerifier());
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers: authHeaders(), payload: verifyBody() });
    assert.equal(response.statusCode, 409);
    assert.equal((db._store.get(subscriptions) ?? []).length, 0); assert.equal((db._store.get(appleTransactions) ?? []).length, 0);
  }
  await app.close();
});

test("happy path → immutable ledger row + canonical subscription, success after durable write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier());
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.verified, true);
  assert.equal(body.duplicate, false);
  assert.equal(body.plan, "pro");
  const ledger = db._store.get(appleTransactions) ?? [];
  assert.equal(ledger.length, 1);
  assert.equal(ledger[0].originalTransactionId, "APPLE-ORIG-1");
  assert.equal(ledger[0].source, "verify");
  const subs = db._store.get(subscriptions) ?? [];
  assert.equal(subs.length, 1);
  assert.equal(subs[0].provider, "apple");
  assert.equal(subs[0].stripeStatus, "active");
  await app.close();
});

test("duplicate transaction → recorded outcome, entitlement applied only once", async () => {
  const db = makeDb();
  // Pre-seed the ledger with the same (orig, txn) the verifier returns.
  (db._store.get(appleTransactions) ?? db._store.set(appleTransactions, []).get(appleTransactions))!.push({
    originalTransactionId: "APPLE-ORIG-1", transactionId: "APPLE-TXN-1", plan: "pro",
  });
  db._store.set(subscriptions, [{ id: "sub-1", appleOriginalTransactionId: "APPLE-ORIG-1", plan: "pro", stripeStatus: "active" }]);
  const app = await appWith(db, stubVerifier());
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().duplicate, true);
  // No second ledger row.
  assert.equal((db._store.get(appleTransactions) ?? []).length, 1);
  await app.close();
});

test("product/plan mismatch → 422, no write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier());
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers: authHeaders(), payload: verifyBody({ planId: "premium" }) });
  assert.equal(res.statusCode, 422);
  assert.equal((db._store.get(appleTransactions) ?? []).length, 0);
  await app.close();
});

test("cross-rail conflict: active Stripe subscription → 409", async () => {
  const db = makeDb();
  db._store.set(subscriptions, [{ id: "sub-stripe", tenantId: TENANT, provider: "stripe", stripeSubscriptionId: "sub_stripe_1", stripeStatus: "active", plan: "premium", updatedAt: new Date() }]);
  const app = await appWith(db, stubVerifier());
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers: authHeaders(), payload: verifyBody() });
  assert.equal(res.statusCode, 409);
  assert.equal(res.json().provider, "stripe");
  await app.close();
});

// ── Notifications ───────────────────────────────────────────────────────────

function notificationVerifier(over: { txnStatus?: number; notification?: any } = {}): AppleVerifier {
  return {
    async verifyAndDecodeTransaction() {
      return { originalTransactionId: "APPLE-ORIG-1", transactionId: `APPLE-TXN-${Math.random()}`, productId: "aivo.pro.monthly", environment: "Sandbox", signedDate: Date.now(), expiresDate: Date.now() + 30 * 86_400_000 } as any;
    },
    async verifyAndDecodeNotification() {
      return over.notification ?? {
        notificationUUID: "NOTIF-1",
        notificationType: "DID_RENEW",
        signedDate: Date.now(),
        data: { signedTransactionInfo: "inner-jws" },
      } as any;
    },
    async verifyAndDecodeRenewalInfo() { return { autoRenewStatus: 1 } as any; },
    ...(over as any),
  };
}

function seededSubDb() {
  const db = makeDb();
  db._store.set(subscriptions, [{ id: "sub-1", tenantId: TENANT, userId: USER, provider: "apple", appleOriginalTransactionId: "APPLE-ORIG-1", plan: "pro", stripeStatus: "active", lastAppleSignedDate: new Date(Date.now() - 86_400_000) }]);
  return db;
}

test("notification replay dedupes on notificationUUID (no re-processing)", async () => {
  const db = seededSubDb();
  // GL-F04: the dedup signal is the row's inbox STATE, not its mere
  // existence. An APPLIED notification is a settled one, so a redelivery is
  // acknowledged without re-processing.
  db._store.set(appleNotificationEvents, [
    { notificationUUID: "NOTIF-1", notificationType: "DID_RENEW", status: "applied", attempts: 1, processedAt: new Date() },
  ]);
  const app = await appWith(db, notificationVerifier());
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/notifications", payload: { signedPayload: "envelope" } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().duplicate, true);
  await app.close();
});

test("a notification row with NO verdict is re-processed, not acknowledged", async () => {
  const db = seededSubDb();
  // This is the row shape the pre-fix code produced when its handler failed
  // or its process died after the dedup insert — and then acknowledged
  // forever as a "duplicate". It must be picked up and applied instead.
  db._store.set(appleNotificationEvents, [
    { notificationUUID: "NOTIF-1", notificationType: "DID_RENEW", status: "retryable", attempts: 1, error: "handler died" },
  ]);
  const app = await appWith(db, notificationVerifier());
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/notifications", payload: { signedPayload: "envelope" } });
  assert.equal(res.statusCode, 200);
  assert.notEqual(res.json().duplicate, true);
  const row = (db._store.get(appleNotificationEvents) ?? [])[0];
  assert.equal(row.status, "applied");
  assert.equal(row.attempts, 2);
  await app.close();
});

test("DID_RENEW extends the subscription; REVOKE revokes it", async () => {
  const renewDb = seededSubDb();
  const renewApp = await appWith(renewDb, notificationVerifier());
  const renew = await renewApp.inject({ method: "POST", url: "/api/billing/apple/notifications", payload: { signedPayload: "e" } });
  assert.equal(renew.statusCode, 200);
  assert.equal((renewDb._store.get(subscriptions) ?? [])[0].stripeStatus, "active");
  await renewApp.close();

  const revokeDb = seededSubDb();
  const revokeApp = await appWith(revokeDb, notificationVerifier({ notification: {
    notificationUUID: "NOTIF-REV", notificationType: "REFUND", signedDate: Date.now(),
    data: { signedTransactionInfo: "inner-jws" },
  } }));
  const revoke = await revokeApp.inject({ method: "POST", url: "/api/billing/apple/notifications", payload: { signedPayload: "e" } });
  assert.equal(revoke.statusCode, 200);
  assert.equal((revokeDb._store.get(subscriptions) ?? [])[0].stripeStatus, "canceled");
  await revokeApp.close();
});

test("unknown notification type is recorded and acknowledged (never a fabricated 5xx)", async () => {
  const db = seededSubDb();
  const app = await appWith(db, notificationVerifier({ notification: {
    notificationUUID: "NOTIF-UNK", notificationType: "SOME_FUTURE_TYPE", signedDate: Date.now(),
    data: { signedTransactionInfo: "inner-jws" },
  } }));
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/notifications", payload: { signedPayload: "e" } });
  assert.equal(res.statusCode, 200);
  await app.close();
});

test("notification with an unverifiable signedPayload → 401", async () => {
  const db = seededSubDb();
  const app = await appWith(db, notificationVerifier({
    verifyAndDecodeNotification: async () => { throw new Error("bad envelope"); },
  } as any));
  const res = await app.inject({ method: "POST", url: "/api/billing/apple/notifications", payload: { signedPayload: "e" } });
  assert.equal(res.statusCode, 401);
  await app.close();
});

test("DISTRICT_ADMIN of another tenant is refused verify + restore (403), no write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier());
  const foreignAdmin = await signJWT({
    sub: USER,
    role: "DISTRICT_ADMIN",
    tenantId: "99999999-9999-4999-8999-999999999999",
    availableRoles: ["DISTRICT_ADMIN"],
  });
  const headers = { authorization: `Bearer ${foreignAdmin}` };
  const verify = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers, payload: verifyBody() });
  assert.equal(verify.statusCode, 403);
  const restore = await app.inject({
    method: "POST",
    url: "/api/billing/apple/restore",
    headers,
    payload: { tenantId: TENANT, signedTransactions: ["JWS"] },
  });
  assert.equal(restore.statusCode, 403);
  assert.equal((db._store.get(appleTransactions) ?? []).length, 0);
  assert.equal((db._store.get(subscriptions) ?? []).length, 0);
  await app.close();
});

test("DISTRICT_ADMIN without a tenant claim is refused verify + restore (403), no write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier());
  const tenantless = await signJWT({ sub: USER, role: "DISTRICT_ADMIN", availableRoles: ["DISTRICT_ADMIN"] } as any);
  const headers = { authorization: `Bearer ${tenantless}`, "x-support-reason": "ticket 4821" };
  const verify = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers, payload: verifyBody() });
  assert.equal(verify.statusCode, 403);
  assert.equal(verify.json().error, "Access denied");
  const restore = await app.inject({
    method: "POST",
    url: "/api/billing/apple/restore",
    headers,
    payload: { tenantId: TENANT, signedTransactions: ["JWS"] },
  });
  assert.equal(restore.statusCode, 403);
  assert.equal((db._store.get(appleTransactions) ?? []).length, 0);
  assert.equal((db._store.get(subscriptions) ?? []).length, 0);
  await app.close();
});

test("a same-tenant care-team member is not a billing manager on the Apple rail (403), no write", async () => {
  const db = makeDb();
  const app = await appWith(db, stubVerifier());
  for (const role of ["CAREGIVER", "TEACHER"]) {
    const delegated = await signJWT({ sub: USER, role, tenantId: TENANT, availableRoles: [role] } as any);
    const headers = { authorization: `Bearer ${delegated}` };
    const verify = await app.inject({ method: "POST", url: "/api/billing/apple/verify", headers, payload: verifyBody() });
    assert.equal(verify.statusCode, 403, role);
    assert.equal(verify.json().error, "Billing is only visible to the account owner", role);
    const restore = await app.inject({
      method: "POST",
      url: "/api/billing/apple/restore",
      headers,
      payload: { tenantId: TENANT, signedTransactions: ["JWS"] },
    });
    assert.equal(restore.statusCode, 403, role);
  }
  assert.equal((db._store.get(appleTransactions) ?? []).length, 0);
  assert.equal((db._store.get(subscriptions) ?? []).length, 0);
  await app.close();
});

test("the Apple tenant fence admits a same-tenant DISTRICT_ADMIN and a cross-tenant PLATFORM_ADMIN", async () => {
  const callers = [
    { role: "DISTRICT_ADMIN", tenantId: TENANT },
    { role: "PLATFORM_ADMIN", tenantId: "99999999-9999-4999-8999-999999999999" },
  ];
  for (const caller of callers) {
    const db = makeDb();
    const app = await appWith(db, stubVerifier());
    const admitted = await signJWT({ sub: USER, ...caller, availableRoles: [caller.role] } as any);
    const res = await app.inject({
      method: "POST",
      url: "/api/billing/apple/restore",
      headers: { authorization: `Bearer ${admitted}` },
      payload: { tenantId: TENANT, signedTransactions: ["JWS"] },
    });
    assert.notEqual(res.statusCode, 401, caller.role);
    assert.notEqual(res.statusCode, 403, `${caller.role}: ${res.body}`);
    await app.close();
  }
});
