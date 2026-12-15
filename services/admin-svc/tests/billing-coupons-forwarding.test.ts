/**
 * Coupon proxy header forwarding (D18 T14).
 *
 * billing-svc refuses a coupon create or bulk create that carries no
 * Idempotency-Key (428) or no step-up proof (401). The proxy has to carry
 * both from the caller to billing-svc on those two routes, and nothing
 * else the caller sent. A stand-in for billing-svc records what arrives and
 * answers in the order the real routes do, so these cases need neither a
 * database nor a running billing-svc. The real routes are covered by
 * billing-svc's own tests and by the full-stack certification journey.
 */
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert";
import http from "node:http";
import type { AddressInfo } from "node:net";

interface Seen {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
}

const seen: Seen[] = [];
const auditRows: Array<Record<string, any>> = [];
let upstream: http.Server;
let app: any;
let financeToken: string;

/** Just enough of a database for the proxy's own audit row (appendAudit). */
const auditDb = {
  transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      execute: async () => [],
      insert: () => ({
        values: (row: Record<string, any>) => ({
          returning: async () => {
            auditRows.push(row);
            return [row];
          },
        }),
      }),
    }),
};

const KEY = "cert-proxy-key-0001";
const PROOF = "step-up-proof-for-this-test";

before(async () => {
  upstream = http.createServer((req, res) => {
    seen.push({ method: req.method ?? "", url: req.url ?? "", headers: req.headers });
    req.resume();
    req.on("end", () => {
      const send = (status: number, body: unknown) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(body));
      };
      if (req.method !== "POST") return send(200, { ok: true });
      if (!req.headers["idempotency-key"]) return send(428, { code: "idempotency_key_required" });
      if (!req.headers["x-step-up-token"]) {
        return send(401, { code: "step_up_required", scope: "config:update" });
      }
      return send(201, { ok: true, auditDelivered: true });
    });
  });
  await new Promise<void>((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  // The route module reads BILLING_SVC_URL once, when it is imported.
  process.env.BILLING_SVC_URL = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;

  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerBillingCouponRoutes } = await import("../src/routes/billing-coupons");
  app = Fastify();
  registerBillingCouponRoutes(app, auditDb);
  await app.ready();
  financeToken = await signJWT({
    sub: "u_finance",
    role: "FINANCE",
    email: "finance@aivo.dev",
    name: "Finance",
  } as any);
});

beforeEach(() => {
  seen.length = 0;
  auditRows.length = 0;
});

after(async () => {
  await app.close();
  await new Promise<void>((resolve) => upstream.close(() => resolve()));
});

const WRITES: Array<{ url: string; upstream: string; payload: Record<string, unknown> }> = [
  {
    url: "/api/admin-svc/billing/coupons",
    upstream: "/api/billing/admin/coupons",
    payload: { code: "PILOT20", couponType: "DISCOUNT", discountPct: 20 },
  },
  {
    url: "/api/admin-svc/billing/coupons/bulk",
    upstream: "/api/billing/admin/coupons/bulk",
    payload: { count: 2, prefix: "PILOT", couponType: "DISCOUNT", discountPct: 10 },
  },
];

test("coupon create and bulk create carry the idempotency key and the step-up proof to billing-svc, and nothing else", async () => {
  for (const w of WRITES) {
    seen.length = 0;
    const res = await app.inject({
      method: "POST",
      url: w.url,
      headers: {
        authorization: `Bearer ${financeToken}`,
        "idempotency-key": KEY,
        "x-step-up-token": PROOF,
        // Headers a caller must not be able to push through this hop.
        "x-internal-key": "caller-supplied",
        cookie: "aivo_session=caller-supplied",
        "x-forwarded-for": "203.0.113.9",
      },
      payload: w.payload,
    });
    assert.equal(res.statusCode, 201, `${w.url}: ${res.body}`);
    assert.equal(seen.length, 1, `${w.url} reaches billing-svc once`);
    const got = seen[0]!;
    assert.equal(got.url, w.upstream);
    assert.equal(got.headers["idempotency-key"], KEY);
    assert.equal(got.headers["x-step-up-token"], PROOF);
    assert.equal(got.headers.authorization, `Bearer ${financeToken}`);
    assert.equal(got.headers["x-internal-key"], undefined);
    assert.equal(got.headers.cookie, undefined);
    assert.equal(got.headers["x-forwarded-for"], undefined);
  }
});

test("without an idempotency key the proxy adds none and returns billing-svc's 428", async () => {
  for (const w of WRITES) {
    seen.length = 0;
    const res = await app.inject({
      method: "POST",
      url: w.url,
      headers: { authorization: `Bearer ${financeToken}`, "x-step-up-token": PROOF },
      payload: w.payload,
    });
    assert.equal(res.statusCode, 428, `${w.url}: ${res.body}`);
    assert.equal(JSON.parse(res.body).code, "idempotency_key_required");
    assert.equal(seen[0]!.headers["idempotency-key"], undefined);
  }
});

test("without a step-up proof the proxy adds none and returns billing-svc's 401", async () => {
  for (const w of WRITES) {
    seen.length = 0;
    const res = await app.inject({
      method: "POST",
      url: w.url,
      headers: { authorization: `Bearer ${financeToken}`, "idempotency-key": KEY },
      payload: w.payload,
    });
    assert.equal(res.statusCode, 401, `${w.url}: ${res.body}`);
    assert.equal(JSON.parse(res.body).code, "step_up_required");
    assert.equal(seen[0]!.headers["x-step-up-token"], undefined);
    assert.equal(seen[0]!.headers["idempotency-key"], KEY);
  }
});

test("reads and disable carry neither header, even when the caller sends both", async () => {
  const others: Array<{ method: "GET" | "DELETE"; url: string }> = [
    { method: "GET", url: "/api/admin-svc/billing/coupons" },
    { method: "GET", url: "/api/admin-svc/billing/coupons/PILOT20" },
    { method: "DELETE", url: "/api/admin-svc/billing/coupons/PILOT20" },
  ];
  for (const r of others) {
    seen.length = 0;
    const res = await app.inject({
      method: r.method,
      url: r.url,
      headers: {
        authorization: `Bearer ${financeToken}`,
        "idempotency-key": KEY,
        "x-step-up-token": PROOF,
      },
    });
    assert.equal(res.statusCode, 200, `${r.method} ${r.url}: ${res.body}`);
    assert.equal(seen.length, 1);
    assert.equal(seen[0]!.headers["idempotency-key"], undefined, `${r.method} ${r.url}`);
    assert.equal(seen[0]!.headers["x-step-up-token"], undefined, `${r.method} ${r.url}`);
  }
});

test("the proxy's own audit row records the outcome and never the step-up proof", async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/billing/coupons",
    headers: {
      authorization: `Bearer ${financeToken}`,
      "idempotency-key": KEY,
      "x-step-up-token": PROOF,
    },
    payload: { code: "PILOT20", couponType: "DISCOUNT", discountPct: 20 },
  });
  assert.equal(res.statusCode, 201, res.body);
  assert.equal(auditRows.length, 1);
  assert.equal(auditRows[0]!.action, "billing.coupon.created");
  assert.equal(auditRows[0]!.details.upstreamStatus, 201);
  assert.ok(!JSON.stringify(auditRows[0]).includes(PROOF));
});
