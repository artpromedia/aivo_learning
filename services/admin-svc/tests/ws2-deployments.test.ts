/**
 * Addendum C6 (WS2) — school deployments console reads.
 *
 *  - list: `q` search (contact name/email, tenant name) + keyset cursor
 *    pages disjoint and exhaustive; 422 on malformed cursor/limit; 503;
 *  - typed launch-scope.v1: unknown keys / wrong types refused on write
 *    (400 VALIDATION with field issues); typed projection on read, which
 *    names keys a pre-contract row stores (`unrecognizedKeys`);
 *  - detail audit history: create + patch rows, newest first, cursor pages,
 *    typed 404 for an unknown deployment;
 *  - device signal: provenance + tenant scope from the reader;
 *    not_configured passes through; a throwing reader is 503; the default
 *    reader's SQL counts a real devices table (search_path-isolated schema);
 *  - typed 403 for a role without tenants.read.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const BASE = "/api/admin-svc/platform/deployments";
const TENANT = "c6b20000-1111-4000-8000-0000000000a1";
const OPERATOR = { sub: "c6b20000-3333-4000-8000-0000000000c1", role: "PLATFORM_ADMIN", email: "ws2-deploy@aivo.dev" };

async function buildApp(db: unknown, devices?: (tenantId: string) => Promise<any>) {
  const { requirePlatformActor } = await import("../src/lib/namespace-guards.js");
  const { registerSchoolDeploymentRoutes } = await import("../src/routes/school-deployments.js");
  const app = Fastify({ logger: false });
  await app.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerSchoolDeploymentRoutes(platform, db as never, {
      billing: { preview: async () => { throw new Error("unused"); }, execute: async () => { throw new Error("unused"); } } as never,
      ...(devices ? { devices } : {}),
    });
  });
  await app.ready();
  return app;
}

test("launch-scope.v1: validate on write, project on read (pure)", async () => {
  const { validateLaunchScope, projectLaunchScope } = await import("../src/lib/school-deployments/launch-scope.js");
  assert.deepEqual(validateLaunchScope({ grades: "all", learnersPlanned: 25, language: "es-MX" }).value, {
    grades: "all",
    learnersPlanned: 25,
    language: "es-MX",
  });
  const bad = validateLaunchScope({ grades: [4], learnersPlanned: -1, colour: "red", language: "english!" });
  assert.equal(bad.value, undefined);
  assert.deepEqual(bad.issues.map((i) => i.field).sort(), [
    "launchScope.colour",
    "launchScope.grades",
    "launchScope.language",
    "launchScope.learnersPlanned",
  ]);
  const projected = projectLaunchScope({ subjects: ["math"], legacyNote: "x", learnersPlanned: "lots" });
  assert.deepEqual(projected.subjects, ["math"]);
  assert.equal(projected.learnersPlanned, null);
  assert.deepEqual(projected.unrecognizedKeys, ["legacyNote"]);
  assert.deepEqual(projected.invalidFields, ["learnersPlanned"]);
  assert.equal(projected.schema, "launch-scope.v1");
});

test("deployments: typed 403, 422s and 503 (no db needed)", async () => {
  const app = await buildApp(throwingDb());
  try {
    const denied = await app.inject({ method: "GET", url: BASE, headers: await bearer({ sub: OPERATOR.sub, role: "ENGINEERING" }) });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "capability_required");
    capture("deployments.403", denied);
    const auth = await bearer(OPERATOR);
    for (const [qs, code] of [
      ["cursor=nope", "invalid_cursor"],
      ["limit=0", "invalid_limit"],
    ] as const) {
      const res = await app.inject({ method: "GET", url: `${BASE}?${qs}`, headers: auth });
      assert.equal(res.statusCode, 422, qs);
      assert.equal(res.json().error.code, code, qs);
    }
    const down = await app.inject({ method: "GET", url: BASE, headers: auth });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().error.code, "temporarily_unavailable");
    assert.equal(down.json().error.retryable, true);
    capture("deployments.503", down);
    const histDown = await app.inject({ method: "GET", url: `${BASE}/${randomUUID()}/history`, headers: auth });
    assert.equal(histDown.statusCode, 503);
  } finally {
    await app.close();
  }
});

test("default device reader: counts a real devices table; missing table → not_configured", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { readTenantDeviceSignal } = await import("../src/lib/school-deployments/devices.js");
  // A single-connection handle with an isolated search_path, so the devices
  // table this test creates is invisible to every other suite.
  const db = createDb(url!, { max: 1 } as never);
  const schema = `ws2web_${Date.now()}`;
  try {
    await db.execute(sql.raw(`CREATE SCHEMA ${schema}`));
    await db.execute(sql.raw(`SET search_path TO ${schema}`));
    const missing = await readTenantDeviceSignal(db, TENANT);
    assert.equal(missing.state, "not_configured");
    await db.execute(sql.raw(`CREATE TABLE devices (id text PRIMARY KEY, tenant_id text NOT NULL, status text NOT NULL, last_seen_at timestamptz NOT NULL)`));
    const now = new Date();
    await db.execute(sql`INSERT INTO devices VALUES
      ('d1', ${TENANT}, 'compliant', ${now.toISOString()}::timestamptz),
      ('d2', ${TENANT}, 'compliant', ${new Date(now.getTime() - 30 * 86_400_000).toISOString()}::timestamptz),
      ('d3', ${TENANT}, 'needs_attention', ${now.toISOString()}::timestamptz),
      ('d4', 'other-tenant', 'compliant', ${now.toISOString()}::timestamptz)`);
    const signal = await readTenantDeviceSignal(db, TENANT, now);
    assert.equal(signal.state, "available");
    if (signal.state === "available") {
      assert.equal(signal.total, 3);
      assert.equal(signal.seenLast7Days, 2);
      assert.deepEqual(signal.byStatus, { compliant: 2, needs_attention: 1 });
      assert.equal(signal.scope, "tenant");
      assert.equal(signal.provenance.database, "WEB_DATABASE_URL");
    }
  } finally {
    await db.execute(sql.raw(`DROP SCHEMA IF EXISTS ${schema} CASCADE`));
    await closeDb(db);
  }
});

test("deployments: search + cursor, typed config, history, device signal", { skip: !url }, async () => {
  const { createDb, closeDb, tenants, schoolDeployments } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  const db = createDb(url!);
  let deviceMode: "ok" | "not_configured" | "throw" = "ok";
  const app = await buildApp(db, async (tenantId) => {
    if (deviceMode === "throw") throw new Error("web db down");
    if (deviceMode === "not_configured") return { state: "not_configured", reason: "WEB_DATABASE_URL is not configured for admin-svc; device enrollments are unreadable here." };
    return {
      state: "available",
      scope: "tenant",
      tenantId,
      total: 12,
      seenLast7Days: 10,
      byStatus: { compliant: 11, needs_attention: 1 },
      lastSeenAt: "2026-11-01T12:00:00.000Z",
      provenance: { source: "apps/web devices (read-only)", database: "WEB_DATABASE_URL", readAt: new Date().toISOString(), note: "Tenant-wide." },
    };
  });
  const marker = `ws2dep${Date.now()}`;
  const created: string[] = [];
  try {
    // Upsert: the tenant row survives earlier runs, its name must be this run's.
    await db
      .insert(tenants)
      .values({ id: TENANT, name: `${marker} District`, type: "B2B_DISTRICT" } as never)
      .onConflictDoUpdate({ target: tenants.id, set: { name: `${marker} District` } as never });
    const auth = await bearer(OPERATOR);
    const createBody = (i: number, launchScope: unknown) => ({
      tenantId: TENANT,
      schoolId: null,
      schoolContact: { name: `${marker} Contact ${i}`, email: `${marker}-${i}@school.test`, role: "Principal" },
      aivoOwnerUserId: OPERATOR.sub,
      aivoOwnerRole: "CS",
      launchScope,
      objectives: [],
      milestonePlan: {},
      reviewSchedule: [],
    });

    // Typed config: refused on write with field issues.
    const refused = await app.inject({ method: "POST", url: BASE, headers: auth, payload: createBody(0, { grades: [4], colour: "red" }) });
    assert.equal(refused.statusCode, 400);
    assert.equal(refused.json().error.code, "VALIDATION");
    assert.deepEqual(refused.json().error.fields.map((f: any) => f.field).sort(), ["launchScope.colour", "launchScope.grades"]);
    capture("deployments-create-launch-scope.400", refused);

    // One active deployment per (tenant, school): create one via the route,
    // seed the rest directly (they differ by school-less tenant rows ended).
    const first = await app.inject({ method: "POST", url: BASE, headers: auth, payload: createBody(1, { grades: "all", learnersPlanned: 40, language: "en" }) });
    assert.equal(first.statusCode, 201, first.body);
    const dep = first.json().deployment;
    created.push(dep.id);
    assert.equal(dep.launchScopeConfig.grades, "all");
    assert.equal(dep.launchScopeConfig.learnersPlanned, 40);
    assert.deepEqual(dep.launchScopeConfig.unrecognizedKeys, []);
    const base = Date.now() - 3_600_000;
    for (let i = 2; i <= 5; i++) {
      const [row] = await db
        .insert(schoolDeployments)
        .values({
          tenantId: TENANT,
          schoolId: null,
          status: "ended",
          schoolContact: { name: `${marker} Contact ${i}`, email: `${marker}-${i}@school.test`, role: "Principal" },
          aivoOwnerUserId: OPERATOR.sub,
          aivoOwnerRole: "CS",
          // A pre-contract row: free JSON with a key v1 does not define.
          launchScope: i === 2 ? { subjects: ["math"], legacyNote: "free text" } : {},
          createdBy: OPERATOR.sub,
          createdAt: new Date(base + (i === 3 ? 2 : i) * 1000),
        } as never)
        .returning();
      created.push((row as any).id);
    }

    // Search + cursor pages: disjoint and exhaustive over the five rows.
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await app.inject({ method: "GET", url: `${BASE}?q=${marker}&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, headers: auth });
      assert.equal(res.statusCode, 200);
      seen.push(...res.json().deployments.map((d: any) => d.id));
      if (pages === 0) capture("deployments.200", res);
      cursor = res.json().nextCursor;
      pages += 1;
    } while (cursor && pages < 6);
    assert.equal(pages, 3);
    assert.deepEqual(new Set(seen), new Set(created));
    assert.equal(seen.length, 5);
    const byEmail = await app.inject({ method: "GET", url: `${BASE}?q=${marker}-4@school`, headers: auth });
    assert.deepEqual(byEmail.json().deployments.map((d: any) => d.id), [created[3]]);
    const byTenantName = await app.inject({ method: "GET", url: `${BASE}?q=${encodeURIComponent(`${marker} District`)}`, headers: auth });
    assert.equal(byTenantName.json().deployments.length, 5);
    const legacy = byTenantName.json().deployments.find((d: any) => d.id === created[1]);
    assert.deepEqual(legacy.launchScopeConfig.unrecognizedKeys, ["legacyNote"]);
    assert.deepEqual(legacy.launchScope, { subjects: ["math"], legacyNote: "free text" }, "raw launchScope unchanged");

    // History: create + a patch, newest first, paged.
    const patched = await app.inject({
      method: "PATCH",
      url: `${BASE}/${dep.id}`,
      headers: auth,
      payload: { expectedVersion: dep.version, launchScope: { grades: ["3", "4"] } },
    });
    assert.equal(patched.statusCode, 200, patched.body);
    const hist = await app.inject({ method: "GET", url: `${BASE}/${dep.id}/history?limit=1`, headers: auth });
    assert.equal(hist.statusCode, 200);
    const h1 = hist.json();
    assert.equal(h1.events.length, 1);
    assert.equal(h1.events[0].action, "school_deployment_updated");
    assert.equal(h1.events[0].actor.id, OPERATOR.sub);
    assert.ok(h1.events[0].operationId);
    assert.ok(h1.nextCursor);
    capture("deployment-history.200", hist);
    const hist2 = await app.inject({ method: "GET", url: `${BASE}/${dep.id}/history?limit=1&cursor=${encodeURIComponent(h1.nextCursor)}`, headers: auth });
    assert.equal(hist2.json().events[0].action, "school_deployment_created");
    assert.equal(hist2.json().nextCursor, null);
    const missing = await app.inject({ method: "GET", url: `${BASE}/${randomUUID()}/history`, headers: auth });
    assert.equal(missing.statusCode, 404);
    assert.equal(missing.json().error.code, "DEPLOYMENT_NOT_FOUND");
    capture("deployment-history.404", missing);

    // Device signal with provenance; not_configured; failure → 503.
    const sig = await app.inject({ method: "GET", url: `${BASE}/${dep.id}/device-signal`, headers: auth });
    assert.equal(sig.statusCode, 200);
    assert.equal(sig.json().device.state, "available");
    assert.equal(sig.json().device.scope, "tenant");
    assert.equal(sig.json().device.tenantId, TENANT);
    capture("deployment-device-signal.200", sig);
    deviceMode = "not_configured";
    const nc = await app.inject({ method: "GET", url: `${BASE}/${dep.id}/device-signal`, headers: auth });
    assert.equal(nc.statusCode, 200);
    assert.equal(nc.json().device.state, "not_configured");
    capture("deployment-device-signal.not_configured", nc);
    deviceMode = "throw";
    const down = await app.inject({ method: "GET", url: `${BASE}/${dep.id}/device-signal`, headers: auth });
    assert.equal(down.statusCode, 503);
    assert.equal(down.json().error.code, "temporarily_unavailable");
    capture("deployment-device-signal.503", down);
  } finally {
    if (created.length) await db.delete(schoolDeployments).where(inArray(schoolDeployments.id, created));
    await app.close();
    await closeDb(db);
  }
});
