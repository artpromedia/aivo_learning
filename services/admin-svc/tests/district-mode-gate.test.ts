/**
 * districtEnterpriseMode gating for the admin-svc district reporting suite —
 * 2026-08 /admin outage contract (P0-B).
 *
 * The district console is a GA customer capability. It must NEVER disappear
 * as an ordinary 404: the routes are registered REGARDLESS of the flag, and
 * an explicit kill switch answers a typed 503 so the web transport (and any
 * operator) can tell "deliberately disabled" from "no such route" and from
 * "service down".
 *
 *   - unauthenticated probe of a district route  → 401 (route present)
 *   - authenticated actor, kill switch OFF       → 503 feature_disabled
 *     (machine code, capability, retryable:false, request id, customer-safe
 *     message — no internals)
 *   - authenticated actor, capability ENABLED    → passes the gate (the
 *     handler then enforces tenant scope; full 200 path is covered by
 *     district-overview-authz.test.ts against the real DB)
 *   - genuinely unknown route                    → 404, always
 *   - INVALID flag value                         → fail closed: same typed
 *     503 (readiness surfaces the configuration error separately)
 *
 * DB-free: buildApp receives a stub Drizzle handle — the gate answers before
 * any db use, and 401/403/404 probes never reach a query.
 */
import { test } from "node:test";
import assert from "node:assert";

const FLAG = "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE";

// Universal empty Drizzle stub: any method chain (select/from/where/orderBy/
// limit/execute/…) keeps chaining, and awaiting any point in the chain
// resolves to an empty result that satisfies both `rows.map` (result.rows)
// and array-style consumers. Background jobs registered during boot
// (leads bootstrap, janitors) touch arbitrary chains after the test body
// ends, so the stub must accept anything without throwing.
function chainableStub(): unknown {
  const target = () => undefined;
  const proxy: any = new Proxy(target, {
    get(_t, prop) {
      if (prop === "then") {
        // Awaiting any point of a chain resolves to a one-row result whose
        // row is itself a permissive stub — fire-and-forget boot jobs that
        // destructure `[row]` or read `row.someColumn` stay quiet, and a
        // "table already seeded" read (length 1) short-circuits seeding.
        return (resolve: (v: unknown) => void) => {
          const row = proxy;
          resolve(Object.assign([row], { rows: [row] }));
        };
      }
      if (prop === Symbol.toPrimitive || prop === "toString") return () => "[stub]";
      return () => proxy;
    },
    apply: () => proxy,
  });
  return proxy;
}
const stubDb = chainableStub() as never;

async function boot(flagValue: string | undefined) {
  if (flagValue === undefined) delete process.env[FLAG];
  else process.env[FLAG] = flagValue;
  // Fresh module graph per flag value: buildApp resolves the flag at
  // construction, so a cached import is fine, but the env must be set first.
  const { buildApp } = await import("../src/index");
  const app = await buildApp({}, stubDb);
  await app.ready();
  return app;
}

async function enterpriseToken(): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub: "u-gate-test",
    role: "DISTRICT_ADMIN",
    email: "gate-test@aivo.dev",
    tenantId: "d1",
  } as any);
}

/** The customer-facing district reporting suite (enterprise namespace). */
const DISTRICT_SUITE = [
  { method: "GET" as const, url: "/admin/districts/d1/overview" },
  { method: "GET" as const, url: "/admin/schools/s1/overview" },
];

test("kill switch OFF → routes stay REGISTERED: unauthenticated is 401, never 404", async () => {
  const app = await boot("false");
  try {
    for (const probe of DISTRICT_SUITE) {
      const res = await app.inject(probe);
      assert.strictEqual(res.statusCode, 401, `${probe.method} ${probe.url} -> ${res.statusCode}`);
    }
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("kill switch OFF → authenticated actor gets a TYPED 503 feature_disabled", async () => {
  const app = await boot("false");
  try {
    const token = await enterpriseToken();
    for (const probe of DISTRICT_SUITE) {
      const res = await app.inject({
        ...probe,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.strictEqual(res.statusCode, 503, `${probe.method} ${probe.url} -> ${res.statusCode}`);
      const body = res.json();
      assert.strictEqual(body.code, "feature_disabled");
      assert.strictEqual(body.error, "feature_disabled");
      assert.strictEqual(body.capability, "district_enterprise");
      assert.strictEqual(body.retryable, false);
      // Correlation: body carries the request id the response header echoes.
      assert.ok(body.requestId, "requestId missing from 503 body");
      assert.strictEqual(body.requestId, res.headers["x-request-id"]);
      // Customer-safe: a plain sentence, no env-var dumps, no stack frames.
      assert.match(String(body.message), /district/i);
      assert.doesNotMatch(JSON.stringify(body), /NODE_ENV|stack|at \/|configmap/i);
    }
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("kill switch OFF → school reports (shared namespace) answer the same typed 503", async () => {
  const app = await boot("false");
  try {
    const res = await app.inject({ method: "GET", url: "/admin/schools/s1/reports" });
    assert.strictEqual(res.statusCode, 503);
    const body = res.json();
    assert.strictEqual(body.code, "feature_disabled");
    assert.strictEqual(body.capability, "district_enterprise");
    assert.strictEqual(body.retryable, false);
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("kill switch OFF → a genuinely unknown route is still a plain 404", async () => {
  const app = await boot("false");
  try {
    const res = await app.inject({ method: "GET", url: "/admin/districts/d1/no-such-endpoint" });
    assert.strictEqual(res.statusCode, 404);
    const unrelated = await app.inject({ method: "GET", url: "/definitely/not/a/route" });
    assert.strictEqual(unrelated.statusCode, 404);
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("kill switch OFF → non-district admin surfaces stay registered and ungated", async () => {
  const app = await boot("false");
  try {
    // Health stays public and green.
    const health = await app.inject({ method: "GET", url: "/health" });
    assert.strictEqual(health.statusCode, 200);
    // A platform-namespace route is still registered — refused for missing
    // auth (401), NOT absent (404) and NOT capability-gated (503).
    const flags = await app.inject({ method: "GET", url: "/api/admin-svc/feature-flags" });
    assert.strictEqual(flags.statusCode, 401);
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("flag ON → district suite registered and gate passes (401 for missing auth)", async () => {
  const app = await boot("true");
  try {
    for (const probe of DISTRICT_SUITE) {
      const res = await app.inject(probe);
      assert.strictEqual(res.statusCode, 401, `${probe.method} ${probe.url}`);
    }
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("flag UNSET → enabled by default (kill switch; GA capability)", async () => {
  const app = await boot(undefined);
  try {
    // Registered and pass the capability gate: unauthenticated → 401.
    const res = await app.inject({ method: "GET", url: "/admin/districts/d1/overview" });
    assert.strictEqual(res.statusCode, 401);
    // Authenticated: passes the gate (handler then answers from data; with
    // the stub db this is a 200 from an empty read model, NOT a 503/404).
    const token = await enterpriseToken();
    const authed = await app.inject({
      method: "GET",
      url: "/admin/districts/d1/overview",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.notStrictEqual(authed.statusCode, 503);
    assert.notStrictEqual(authed.statusCode, 404);
  } finally {
    await app.close();
  }
});

test("flag INVALID → fail closed: typed 503, never a silent default and never 404", async () => {
  const app = await boot("bananas");
  try {
    const token = await enterpriseToken();
    const res = await app.inject({
      method: "GET",
      url: "/admin/districts/d1/overview",
      headers: { authorization: `Bearer ${token}` },
    });
    assert.strictEqual(res.statusCode, 503);
    const body = res.json();
    assert.strictEqual(body.code, "feature_disabled");
    assert.strictEqual(body.retryable, false);
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});
