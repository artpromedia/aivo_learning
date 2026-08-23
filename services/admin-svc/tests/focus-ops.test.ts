/**
 * Platform Focus Ops routes (Phase 19).
 *
 * Pure tests (percentile math, queue-tab mapping, PII-safe projections,
 * step-up registry wiring) always run; route authz tests boot a Fastify app
 * with the routes registered and verify the permission + step-up + honest
 * unavailability behavior WITHOUT any web database configured — the surface
 * must say "unavailable", never fabricate zeros. DB-backed paths need
 * DATABASE_URL and are skipped without it.
 */
import { test } from "node:test";
import assert from "node:assert";

process.env.WEB_DATABASE_URL = ""; // web focus tables deliberately unreachable
delete process.env.DATABASE_URL_FOR_WEB;

const SKIP_DB = !process.env.DATABASE_URL;

// ── Pure helpers ────────────────────────────────────────────────────────────

test("percentileMs: nearest-rank over unsorted samples; null when empty", async () => {
  const { percentileMs } = await import("../src/routes/focus-ops.js");
  assert.equal(percentileMs([], 50), null);
  assert.equal(percentileMs([120], 50), 120);
  assert.equal(percentileMs([120], 95), 120);
  const samples = [900, 100, 500, 300, 700, 200, 400, 600, 800, 1000];
  assert.equal(percentileMs(samples, 50), 500);
  assert.equal(percentileMs(samples, 95), 1000);
  assert.equal(percentileMs(samples, 5), 100);
});

test("session/release queue tabs map to real state predicates", async () => {
  const { sessionTabWhere, releaseTabWhere } = await import("../src/routes/focus-ops.js");
  const now = new Date();
  // Fragments exist for every named tab; unknown tab falls back to Active /
  // no filter — never throws, never invents a state.
  for (const tab of ["Active", "Beyond deadline", "Stranded", "Settled", undefined, "???"]) {
    assert.ok(sessionTabWhere(tab as string | undefined, now) !== null);
  }
  assert.ok(releaseTabWhere("Failed"));
  assert.ok(releaseTabWhere("Timed out"));
  assert.ok(releaseTabWhere("Completed"));
  assert.ok(releaseTabWhere("In flight"));
  assert.equal(releaseTabWhere(undefined), undefined);
  assert.equal(releaseTabWhere("All"), undefined);
});

test("HIGH_RISK_OPERATIONS carries the Focus ops in the focus:release scope", async () => {
  const { HIGH_RISK_OPERATIONS, highRiskOperation } = await import("@aivo/security/platform");
  const { STEP_UP_SCOPES, Permission } = await import("@aivo/security");
  for (const key of ["focus.release.crossTenant", "focus.quarantine"]) {
    const op = highRiskOperation(key);
    assert.ok(op, `${key} must be registered or the step-up exchange 400s unknown_operation`);
    assert.equal(op!.scope, "focus:release");
    assert.equal(op!.permission, Permission.DeviceManage);
  }
  assert.ok((STEP_UP_SCOPES as readonly string[]).includes("focus:release"));
  assert.ok(HIGH_RISK_OPERATIONS["focus.release.crossTenant"]);
});

// ── Route behavior (no web DB → honest unavailability; authz walls) ────────

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  // Round 9: focus:release step-up is verified via identity-svc verify-internal.
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const { registerFocusOpsRoutes } = await import("../src/routes/focus-ops.js");
  const { signJWT } = await import("@aivo/security");
  const app = Fastify();
  // db (main @aivo/db handle) is only touched by the entitlement queries,
  // which are wrapped in try/catch → a stub keeps the pure paths testable.
  const failingDb = new Proxy({}, { get: () => { throw new Error("no main db in this test"); } });
  registerFocusOpsRoutes(app as any, failingDb);
  await app.ready();
  const token = await signJWT({
    sub: "00000000-0000-0000-0000-0000000000f0",
    role: "PLATFORM_ADMIN",
    email: "ops@aivo.dev",
  } as any);
  return { app, token };
}

test("summary reports web tables unavailable instead of fabricating zeros", async () => {
  const { app, token } = await bootstrap();
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/focus-ops/summary",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.equal(body.webFocusAvailable, false);
  assert.deepEqual(body.missingSources, ["web_focus_tables"]);
  assert.equal(body.sessions, null); // NOT {active: 0}
  assert.equal(body.releases, null);
  assert.equal(body.entitlements, null); // main-db read failed → null, not 0s
  assert.ok(Array.isArray(body.omitted) && body.omitted.length > 0, "unpersisted metrics are omitted with reasons");
  await app.close();
});

test("sessions drill-down requires tenant context (or opaque device search)", async () => {
  const { app, token } = await bootstrap();
  const bare = await app.inject({
    method: "GET",
    url: "/api/admin-svc/focus-ops/sessions",
    headers: { authorization: `Bearer ${token}` },
  });
  // Without a web DB the route reports unavailability BEFORE the tenant wall;
  // with one configured the wall applies. Either way it never lists globally.
  assert.ok([200, 400].includes(bare.statusCode));
  if (bare.statusCode === 200) {
    assert.equal(bare.json().webFocusAvailable, false);
    assert.deepEqual(bare.json().rows, []);
  }
  await app.close();
});

test("reads reject non-platform roles and missing tokens", async () => {
  const { app } = await bootstrap();
  const anon = await app.inject({ method: "GET", url: "/api/admin-svc/focus-ops/summary" });
  assert.equal(anon.statusCode, 401);
  const { signJWT } = await import("@aivo/security");
  const district = await signJWT({ sub: "u1", role: "DISTRICT_ADMIN", email: "d@x" } as any);
  // requirePermission(PlatformRead): DISTRICT_ADMIN lacks platform:read.
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/focus-ops/summary",
    headers: { authorization: `Bearer ${district}` },
  });
  assert.equal(res.statusCode, 403);
  await app.close();
});

test("cross-tenant release requires a fresh focus:release step-up token", async () => {
  const { app, token } = await bootstrap();
  const noStepUp = await app.inject({
    method: "POST",
    url: "/api/admin-svc/focus-ops/release",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    payload: { tenantId: "tenant-x", deviceId: "dev-1", reason: "support escalation #123" },
  });
  assert.equal(noStepUp.statusCode, 401);
  assert.equal(noStepUp.json().code, "step_up_required");
  assert.equal(noStepUp.json().scope, "focus:release");

  // A step-up token in the WRONG scope must also be refused.
  const { signJWT } = await import("@aivo/security");
  const wrongScope = await signJWT({ sub: "u1", role: "PLATFORM_ADMIN", purpose: "step-up", token_use: "step_up", scope: "tenant:suspend" } as any);
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/focus-ops/release",
    headers: { authorization: `Bearer ${token}`, "x-step-up-token": wrongScope, "content-type": "application/json" },
    payload: { tenantId: "tenant-x", deviceId: "dev-1", reason: "support escalation #123" },
  });
  assert.equal(res.statusCode, 401);
  await app.close();
});

test("quarantine validates reason + step-up before touching anything", async () => {
  const { app, token } = await bootstrap();
  const { signJWT } = await import("@aivo/security");
  const grant = await signJWT({ sub: "u1", role: "PLATFORM_ADMIN", purpose: "step-up", token_use: "step_up", scope: "focus:release" } as any);
  // Correct scope but no reason → 400 (audited mutations always carry one)…
  const noReason = await app.inject({
    method: "POST",
    url: "/api/admin-svc/focus-ops/quarantine",
    headers: { authorization: `Bearer ${token}`, "x-step-up-token": grant, "content-type": "application/json" },
    payload: { tenantId: "tenant-x", deviceId: "dev-1" },
  });
  assert.equal(noReason.statusCode, 400);
  // …and with a reason but no web DB, an honest 503 (never a silent success).
  const noDb = await app.inject({
    method: "POST",
    url: "/api/admin-svc/focus-ops/quarantine",
    headers: { authorization: `Bearer ${token}`, "x-step-up-token": grant, "content-type": "application/json" },
    payload: { tenantId: "tenant-x", deviceId: "dev-1", reason: "stranded lock recovery" },
  });
  assert.equal(noDb.statusCode, 503);
  await app.close();
});

test("db-backed entitlement grid", { skip: SKIP_DB }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { registerFocusOpsRoutes } = await import("../src/routes/focus-ops.js");
  const { signJWT } = await import("@aivo/security");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerFocusOpsRoutes(app as any, db);
  await app.ready();
  const token = await signJWT({ sub: "00000000-0000-0000-0000-0000000000f0", role: "PLATFORM_ADMIN", email: "ops@aivo.dev" } as any);
  const res = await app.inject({
    method: "GET",
    url: "/api/admin-svc/focus-ops/entitlements",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200);
  const body = res.json();
  assert.ok(Array.isArray(body.rows));
  assert.ok("nextCursor" in body && "total" in body && "offset" in body);
  await app.close();
});
