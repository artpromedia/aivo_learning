import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";
import Fastify from "fastify";
import { signJWT, installAccessTokenAuthority } from "@aivo/security";
import { buildApp } from "../src/index.js";
import { adminRouteReview } from "../src/lib/legacy-route-register.js";
import { retiredStaffAlias } from "../src/lib/legacy-staff-boundary.js";
import {
  OWNER_POLICY_GUARDS,
  OWNER_ROUTE_POLICIES,
  verifyOwnerPolicyCatalog,
  type OwnerRoutePolicy,
} from "../src/lib/owner-route-policy.js";
import { verifyRouteRegister, type MountedStaffRoute } from "../src/lib/verify-route-register.js";
import { requireDistrictCompliance } from "../src/routes/district-compliance.js";
import { auditedFlagInventory } from "../src/routes/feature-flags.js";
import { auditedConfigRegistry, auditedConfigValidation } from "../src/routes/platform-config.js";
import { workforceRuntimePolicy } from "../src/routes/workforce-runtime.js";
import { workforceConfigChange } from "../src/routes/workforce-config-change.js";

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const SCHOOL_A = "33333333-3333-4333-8333-333333333333";
const ITEM_ID = "44444444-4444-4444-8444-444444444444";

function concreteUrl(template: string, opts: { tenantId?: string; schoolId?: string } = {}): string {
  const tenant = opts.tenantId ?? TENANT_A;
  const school = opts.schoolId ?? SCHOOL_A;
  return template
    .replaceAll(":districtId", tenant)
    .replaceAll(":tenantId", tenant)
    .replaceAll(":schoolId", school)
    .replaceAll(":date", "2026-11-01")
    .replaceAll(":jobName", "admin.janitor")
    .replaceAll(":code", "SAVE10")
    .replaceAll(":key", "milestone_a")
    .replaceAll(/:([A-Za-z0-9_]+)/g, ITEM_ID);
}

function bearer(token: string) {
  return { authorization: `Bearer ${token}` };
}

describe("admin-svc owner route policy registry and release coverage", () => {
  const savedEnv = {
    AIVO_INTERNAL_SECRET: process.env.AIVO_INTERNAL_SECRET,
    INTERNAL_SERVICE_KEY: process.env.INTERNAL_SERVICE_KEY,
    DATABASE_URL: process.env.DATABASE_URL,
  };
  let mounted: MountedStaffRoute[] = [];
  let realApp: Awaited<ReturnType<typeof buildApp>>;

  before(async () => {
    process.env.AIVO_INTERNAL_SECRET = "test-internal-jobs-secret-value-0123456789";
    process.env.INTERNAL_SERVICE_KEY = "test-internal-service-key-value-0123456789";
    process.env.DATABASE_URL = "postgresql://fixture:fixture@127.0.0.1:5432/fixture";
    mounted = [];
    realApp = await buildApp({}, undefined, (route) => mounted.push(route));
    await realApp.ready();
  });

  after(async () => {
    await realApp.close();
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("verifies all 299 mounted routes in full release mode with zero pending and zero errors", () => {
    const result = verifyRouteRegister(
      mounted,
      {
        districtCompliance: requireDistrictCompliance,
        runtimePolicy: workforceRuntimePolicy,
        retired: retiredStaffAlias,
        flagInventory: auditedFlagInventory,
        configRegistry: auditedConfigRegistry,
        configValidation: auditedConfigValidation,
        configChange: workforceConfigChange,
        ...OWNER_POLICY_GUARDS,
      },
      { testMode: false, release: true },
    );
    assert.deepEqual(result.pending, []);
    assert.deepEqual(result.errors, []);
    // 287 before the D18 support routes (proposals 1, 2, 3 and 12) added 12.
    assert.equal(result.checked, 299);
    assert.deepEqual(verifyOwnerPolicyCatalog(adminRouteReview), []);
  });

  it("enforces fail-closed refusal when a guard is invoked on an unregistered route template", async () => {
    const app = Fastify({ logger: false });
    const adminToken = await signJWT({ sub: "admin-1", role: "PLATFORM_ADMIN" } as any);
    for (const [name, guard] of Object.entries(OWNER_POLICY_GUARDS)) {
      app.get(`/unregistered/${name}`, { preHandler: guard }, async () => ({ ok: true }));
    }
    await app.ready();
    try {
      for (const name of Object.keys(OWNER_POLICY_GUARDS)) {
        const res = await app.inject({
          method: "GET",
          url: `/unregistered/${name}`,
          headers: bearer(adminToken),
        });
        assert.equal(res.statusCode, 403, `unregistered route for ${name} must fail closed`);
        assert.equal(res.json().error, "route_policy_unregistered");
      }
    } finally {
      await app.close();
    }
  });

  it("enforces authorized, wrong-role, wrong-scope, revoked-authority, and implicit HEAD behavior for all 252 owner routes", async () => {
    // Build a clean isolated Fastify mirror using the EXACT route templates, HTTP
    // methods, and preHandler guard functions observed from buildApp() so every
    // single one of the 252 routes + implicit HEAD is exercised directly without
    // touching an external database.
    const guardApp = Fastify({ logger: false });
    const policyEntries = Object.entries(OWNER_ROUTE_POLICIES);
    // 240 before the D18 support routes added 12.
    assert.equal(policyEntries.length, 252);

    // Confirm every policy entry actually mounted on realApp with the exact guard function identity.
    const mountedByKey = new Map<string, MountedStaffRoute>();
    for (const r of mounted) {
      for (const m of typeof r.method === "string" ? [r.method] : r.method) {
        mountedByKey.set(`${m} ${r.url}`, r);
      }
    }

    for (const [key, policy] of policyEntries) {
      const [method, template] = key.split(" ") as [string, string];
      const realRoute = mountedByKey.get(key);
      assert.ok(realRoute, `expected ${key} to be mounted in buildApp()`);
      const guard = OWNER_POLICY_GUARDS[policy.disposition];
      const chain = Array.isArray(realRoute.preHandler) ? realRoute.preHandler : [realRoute.preHandler];
      assert.ok(chain.includes(guard), `${key} must carry exact guard ${policy.disposition}`);
      guardApp.route({
        method: method as any,
        url: template,
        preHandler: guard,
        handler: async () => ({ ok: true }),
      });
    }
    await guardApp.ready();

    const platformAdmin = await signJWT({ sub: "plat-1", role: "PLATFORM_ADMIN" } as any);
    const narrowedPlatform = await signJWT({ sub: "plat-narrow", role: "PLATFORM_ADMIN", permissions: [] } as any);
    const impersonatedPlatform = await signJWT({
      sub: "plat-imp",
      role: "PLATFORM_ADMIN",
      imp: true,
      impersonatedBy: "other-admin",
    } as any);
    const supportPlatform = await signJWT({ sub: "plat-support", role: "SUPPORT" } as any);
    const districtAdminA = await signJWT({ sub: "dist-a", role: "DISTRICT_ADMIN", tenantId: TENANT_A } as any);
    const districtAdminB = await signJWT({ sub: "dist-b", role: "DISTRICT_ADMIN", tenantId: TENANT_B } as any);
    const districtNoTenant = await signJWT({ sub: "dist-none", role: "DISTRICT_ADMIN" } as any);
    const schoolAdminA = await signJWT({
      sub: "sch-a",
      role: "SCHOOL_ADMIN",
      tenantId: TENANT_A,
      schoolId: SCHOOL_A,
    } as any);
    const schoolNoTenant = await signJWT({ sub: "sch-none", role: "SCHOOL_ADMIN", schoolId: SCHOOL_A } as any);
    const parentUser = await signJWT({ sub: "par-1", role: "PARENT", tenantId: TENANT_A } as any);
    const revokedToken = await signJWT({ sub: "revoked-user", role: "PLATFORM_ADMIN", tenantId: TENANT_A } as any);

    const restoreAuthority = installAccessTokenAuthority(async (payload) => {
      if (payload.sub === "revoked-user") {
        throw new Error("session_revoked");
      }
    });

    let checkedGetAndHead = 0;
    try {
      for (const [key, policy] of policyEntries) {
        const [method, template] = key.split(" ") as [string, string];
        const url = concreteUrl(template);
        const methodsToCheck = method === "GET" ? ["GET", "HEAD"] : [method];
        if (method === "GET") checkedGetAndHead++;

        for (const m of methodsToCheck) {
          await assertPolicyForRoute(guardApp, m, template, url, policy, {
            platformAdmin,
            narrowedPlatform,
            impersonatedPlatform,
            supportPlatform,
            districtAdminA,
            districtAdminB,
            districtNoTenant,
            schoolAdminA,
            schoolNoTenant,
            parentUser,
            revokedToken,
          });
        }
      }
      assert.ok(checkedGetAndHead > 100, `expected >100 GET+HEAD pairs checked, got ${checkedGetAndHead}`);
    } finally {
      restoreAuthority();
      await guardApp.close();
    }
  });
});

async function assertPolicyForRoute(
  app: ReturnType<typeof Fastify>,
  method: string,
  template: string,
  url: string,
  policy: OwnerRoutePolicy,
  tokens: Record<string, string>,
) {
  const ctx = `${method} ${template} (${policy.disposition})`;

  if (policy.disposition === "internalService") {
    // Missing secret -> 401
    const unauth = await app.inject({ method: method as any, url, payload: {} });
    assert.equal(unauth.statusCode, 401, `${ctx}: missing secret must 401`);
    // Wrong secret -> 401
    const wrongHeader =
      policy.secretMode === "internal-jobs-secret"
        ? { "x-aivo-internal-secret": "wrong-secret" }
        : { "x-internal-key": "wrong-key" };
    const wrong = await app.inject({ method: method as any, url, headers: wrongHeader, payload: {} });
    assert.equal(wrong.statusCode, 401, `${ctx}: wrong secret must 401`);
    // Valid secret -> 200
    const goodHeader =
      policy.secretMode === "internal-jobs-secret"
        ? { "x-aivo-internal-secret": process.env.AIVO_INTERNAL_SECRET! }
        : { "x-internal-key": process.env.INTERNAL_SERVICE_KEY! };
    const ok = await app.inject({ method: method as any, url, headers: goodHeader, payload: {} });
    assert.equal(ok.statusCode, 200, `${ctx}: valid internal secret must pass`);
    if (policy.secretMode === "internal-service-token") {
      // The shared service token, on either header, and nothing else.
      const saved = process.env.INTERNAL_SERVICE_TOKEN;
      process.env.INTERNAL_SERVICE_TOKEN = "test-internal-service-token-value-0123456789";
      try {
        for (const header of ["x-internal-key", "x-service-token"]) {
          const viaToken = await app.inject({
            method: method as any,
            url,
            headers: { [header]: process.env.INTERNAL_SERVICE_TOKEN },
            payload: {},
          });
          assert.equal(viaToken.statusCode, 200, `${ctx}: the service token on ${header} must pass`);
          const wrongToken = await app.inject({ method: method as any, url, headers: { [header]: "wrong-token" }, payload: {} });
          assert.equal(wrongToken.statusCode, 401, `${ctx}: a wrong value on ${header} must 401`);
        }
        const asBearer = await app.inject({
          method: method as any,
          url,
          headers: { authorization: `Bearer ${process.env.INTERNAL_SERVICE_TOKEN}` },
          payload: {},
        });
        assert.equal(asBearer.statusCode, 401, `${ctx}: the token as a bearer must 401`);
      } finally {
        if (saved === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
        else process.env.INTERNAL_SERVICE_TOKEN = saved;
      }
    } else if (policy.secretMode === "internal-service-key") {
      // A key-only route does not take the key on the token header.
      const onTokenHeader = await app.inject({
        method: method as any,
        url,
        headers: { "x-service-token": process.env.INTERNAL_SERVICE_KEY! },
        payload: {},
      });
      assert.equal(onTokenHeader.statusCode, 401, `${ctx}: x-service-token must 401 on a key-only route`);
    }
    return;
  }

  // 1. Unauthenticated -> 401
  const unauth = await app.inject({ method: method as any, url });
  assert.equal(unauth.statusCode, 401, `${ctx}: missing bearer must 401`);

  // 2. Revoked authority -> 401
  const revoked = await app.inject({ method: method as any, url, headers: bearer(tokens.revokedToken) });
  assert.equal(revoked.statusCode, 401, `${ctx}: revoked authority must 401`);

  // 3. Consumer role (PARENT) -> 403
  const consumer = await app.inject({ method: method as any, url, headers: bearer(tokens.parentUser) });
  assert.equal(consumer.statusCode, 403, `${ctx}: consumer role must 403`);

  if (policy.disposition === "schoolAdmin") {
    // Platform role rejected on customer school route
    const plat = await app.inject({ method: method as any, url, headers: bearer(tokens.platformAdmin) });
    assert.equal(plat.statusCode, 403, `${ctx}: platform role must 403 on schoolAdmin route`);
    // Missing tenant claim rejected
    const noTenant = await app.inject({ method: method as any, url, headers: bearer(tokens.schoolNoTenant) });
    assert.equal(noTenant.statusCode, 403, `${ctx}: missing tenantId must 403`);
    // Authorized school admin -> 200
    const ok = await app.inject({ method: method as any, url, headers: bearer(tokens.schoolAdminA) });
    assert.equal(ok.statusCode, 200, `${ctx}: authorized SCHOOL_ADMIN must pass`);
    // If DISTRICT_ADMIN is not in policy.roles (e.g. school-actions), verify refusal
    if (!policy.roles.includes("DISTRICT_ADMIN")) {
      const dist = await app.inject({ method: method as any, url, headers: bearer(tokens.districtAdminA) });
      assert.equal(dist.statusCode, 403, `${ctx}: DISTRICT_ADMIN must 403 when excluded`);
    }
    return;
  }

  if (policy.disposition === "districtAdmin") {
    // Platform role rejected on customer district route
    const plat = await app.inject({ method: method as any, url, headers: bearer(tokens.platformAdmin) });
    assert.equal(plat.statusCode, 403, `${ctx}: platform role must 403 on districtAdmin route`);
    // Missing tenant claim rejected
    const noTenant = await app.inject({ method: method as any, url, headers: bearer(tokens.districtNoTenant) });
    assert.equal(noTenant.statusCode, 403, `${ctx}: missing tenantId must 403`);
    // Cross-tenant param rejected when parameterized
    if (policy.tenantParam) {
      const crossUrl = concreteUrl(template, { tenantId: TENANT_B });
      const cross = await app.inject({ method: method as any, url: crossUrl, headers: bearer(tokens.districtAdminA) });
      assert.equal(cross.statusCode, 403, `${ctx}: cross-tenant access must 403`);
    }
    // SCHOOL_ADMIN rejected when route is district-only
    if (!policy.roles.includes("SCHOOL_ADMIN")) {
      const sch = await app.inject({ method: method as any, url, headers: bearer(tokens.schoolAdminA) });
      assert.equal(sch.statusCode, 403, `${ctx}: SCHOOL_ADMIN must 403 on district-only route`);
    }
    // Authorized district admin -> 200
    const ok = await app.inject({ method: method as any, url, headers: bearer(tokens.districtAdminA) });
    assert.equal(ok.statusCode, 200, `${ctx}: authorized DISTRICT_ADMIN must pass`);
    return;
  }

  if (policy.disposition === "dualAdmin") {
    // Impersonated platform token -> refused (401 by verifyJWT or 403 by guard)
    const imp = await app.inject({ method: method as any, url, headers: bearer(tokens.impersonatedPlatform) });
    assert.ok(imp.statusCode === 401 || imp.statusCode === 403, `${ctx}: impersonated platform token must be refused, got ${imp.statusCode}`);
    // Narrowed platform token -> 403
    const narrow = await app.inject({ method: method as any, url, headers: bearer(tokens.narrowedPlatform) });
    assert.equal(narrow.statusCode, 403, `${ctx}: narrowed empty permissions must 403`);
    // District admin missing tenantId -> 403
    const noTenant = await app.inject({ method: method as any, url, headers: bearer(tokens.districtNoTenant) });
    assert.equal(noTenant.statusCode, 403, `${ctx}: district admin without tenantId must 403`);
    // District admin with cross-tenant query filter -> 403
    const cross = await app.inject({
      method: method as any,
      url: `${url}?tenantId=${TENANT_B}`,
      headers: bearer(tokens.districtAdminA),
    });
    assert.equal(cross.statusCode, 403, `${ctx}: cross-tenant query must 403`);
    // Authorized platform admin -> 200
    const okPlat = await app.inject({ method: method as any, url, headers: bearer(tokens.platformAdmin) });
    assert.equal(okPlat.statusCode, 200, `${ctx}: authorized PLATFORM_ADMIN must pass`);
    // Authorized same-tenant district admin -> 200
    const okDist = await app.inject({ method: method as any, url, headers: bearer(tokens.districtAdminA) });
    assert.equal(okDist.statusCode, 200, `${ctx}: authorized DISTRICT_ADMIN must pass`);
    return;
  }

  // platformCapability & platformPermission:
  // Customer role rejected
  const cust = await app.inject({ method: method as any, url, headers: bearer(tokens.districtAdminA) });
  assert.equal(cust.statusCode, 403, `${ctx}: customer role must 403 on platform route`);
  // Impersonated platform token rejected (401 by verifyJWT or 403 by guard)
  const imp = await app.inject({ method: method as any, url, headers: bearer(tokens.impersonatedPlatform) });
  assert.ok(imp.statusCode === 401 || imp.statusCode === 403, `${ctx}: impersonated platform token must be refused, got ${imp.statusCode}`);
  // Narrowed empty-permission token rejected when capability or permission is required
  if (policy.disposition === "platformCapability" || policy.permission) {
    const narrow = await app.inject({ method: method as any, url, headers: bearer(tokens.narrowedPlatform) });
    assert.equal(narrow.statusCode, 403, `${ctx}: narrowed empty permissions must 403`);
  }
  // Role-restricted platformPermission routes reject non-allowed platform role (SUPPORT)
  if (policy.disposition === "platformPermission" && policy.roles && !policy.roles.includes("SUPPORT")) {
    const wrongRole = await app.inject({ method: method as any, url, headers: bearer(tokens.supportPlatform) });
    assert.equal(wrongRole.statusCode, 403, `${ctx}: SUPPORT must 403 when excluded from roles`);
  }
  // Authorized PLATFORM_ADMIN -> 200
  const ok = await app.inject({ method: method as any, url, headers: bearer(tokens.platformAdmin) });
  assert.equal(ok.statusCode, 200, `${ctx}: authorized PLATFORM_ADMIN must pass`);
}

describe("owner policy refusals stay on the routes' own denial series", () => {
  it("district overview and school-scope refusals answered by the policy are counted with machine reasons only", async () => {
    const { exportMetrics } = await import("@aivo/observability");
    const { requireDistrictAdminPolicy, requireSchoolAdminPolicy } = await import("../src/lib/owner-route-policy.js");
    // Loading the route modules registers their denial listeners.
    await import("../src/routes/district-overview.js");
    await import("../src/lib/school-scope.js");
    const app = Fastify();
    app.get("/admin/districts/:districtId/overview", { preHandler: requireDistrictAdminPolicy }, async () => ({ ok: true }));
    app.get("/admin/schools/:schoolId/overview", { preHandler: requireSchoolAdminPolicy }, async () => ({ ok: true }));
    await app.ready();
    const count = (pattern: RegExp) => Number(exportMetrics().match(pattern)?.[1] ?? 0);
    const crossTenant = /district_overview_authz_denials_total\{[^}]*reason="cross_tenant"[^}]*\} (\d+)/;
    const districtRole = /district_overview_authz_denials_total\{[^}]*reason="role"[^}]*\} (\d+)/;
    const schoolTenant = /admin_school_scope_denials_total\{[^}]*reason="tenant_claim_required"[^}]*\} (\d+)/;
    // Live sessions for every fixture token (the app above may have installed
    // a database-backed authority this fixture cannot reach).
    const restoreAuthority = installAccessTokenAuthority(async () => {});
    try {
      const districtA = await signJWT({ sub: "dist-a", role: "DISTRICT_ADMIN", tenantId: TENANT_A } as any);
      const platform = await signJWT({ sub: "plat-1", role: "PLATFORM_ADMIN" } as any);
      const noTenant = await signJWT({ sub: "school-1", role: "SCHOOL_ADMIN" } as any);
      const [c0, r0, s0] = [count(crossTenant), count(districtRole), count(schoolTenant)];

      const cross = await app.inject({ method: "GET", url: `/admin/districts/${TENANT_B}/overview`, headers: bearer(districtA) });
      assert.equal(cross.statusCode, 403);
      assert.equal(cross.json().error, "forbidden_cross_tenant");
      const role = await app.inject({ method: "GET", url: `/admin/districts/${TENANT_A}/overview`, headers: bearer(platform) });
      assert.equal(role.statusCode, 403);
      const school = await app.inject({ method: "GET", url: `/admin/schools/${SCHOOL_A}/overview`, headers: bearer(noTenant) });
      assert.equal(school.statusCode, 403);
      assert.equal(school.json().code, "tenant_claim_required");
      const allowed = await app.inject({ method: "GET", url: `/admin/districts/${TENANT_A}/overview`, headers: bearer(districtA) });
      assert.equal(allowed.statusCode, 200);

      assert.equal(count(crossTenant), c0 + 1);
      assert.equal(count(districtRole), r0 + 1);
      assert.equal(count(schoolTenant), s0 + 1);
      const series = exportMetrics()
        .split("\n")
        .filter((line) => /^(district_overview_authz_denials_total|admin_school_scope_denials_total)\{/.test(line));
      for (const line of series) {
        for (const id of [TENANT_A, TENANT_B, SCHOOL_A, "dist-a", "plat-1", "school-1"]) {
          assert.ok(!line.includes(id), `denial labels carry no identifiers: ${line}`);
        }
      }
    } finally {
      restoreAuthority();
      await app.close();
    }
  });
});
