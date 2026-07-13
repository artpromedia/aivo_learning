/**
 * districtEnterpriseMode gating for the admin-svc district reporting suite.
 *
 * AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE=false → district-overview,
 * school-overview, and school-reports routes are never registered (plain
 * 404) while the rest of the admin surface stays up. Unset keeps the
 * historical dev/test behavior (registered); production opts in via the
 * enterprise configmap. DB-free: buildApp receives a stub Drizzle handle —
 * gated routes are auth-guarded before any db use, and the probes below only
 * distinguish 404 (unregistered) from 401 (registered, unauthenticated).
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

const DISTRICT_SUITE = [
  { method: "GET" as const, url: "/admin/districts/d1/overview" },
  { method: "GET" as const, url: "/admin/schools/s1/overview" },
  { method: "GET" as const, url: "/admin/schools/s1/reports" },
];

test("flag off → district/school overview + reports are unregistered (404)", async () => {
  const app = await boot("false");
  try {
    for (const probe of DISTRICT_SUITE) {
      const res = await app.inject(probe);
      assert.strictEqual(res.statusCode, 404, `${probe.method} ${probe.url}`);
    }
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("flag off → non-district admin surfaces stay registered", async () => {
  const app = await boot("false");
  try {
    // Health stays public and green.
    const health = await app.inject({ method: "GET", url: "/health" });
    assert.strictEqual(health.statusCode, 200);
    // A platform-namespace route is still registered — refused for missing
    // auth (401), NOT absent (404).
    const flags = await app.inject({ method: "GET", url: "/api/admin-svc/feature-flags" });
    assert.strictEqual(flags.statusCode, 401);
  } finally {
    await app.close();
    delete process.env[FLAG];
  }
});

test("flag on → district suite registered (401 for missing auth, never 404)", async () => {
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

test("flag unset → registered outside production (historical behavior)", async () => {
  const app = await boot(undefined);
  try {
    const res = await app.inject({ method: "GET", url: "/admin/districts/d1/overview" });
    assert.strictEqual(res.statusCode, 401);
  } finally {
    await app.close();
  }
});
