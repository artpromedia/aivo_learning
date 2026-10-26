/**
 * IX03 §A.8 / D-29 — a district admin cannot switch classroom sync on for
 * itself through the generic settings write.
 *
 * `PUT /api/district/settings` used to store `featureOverrides` verbatim, and
 * the district settings page lets an admin type any key — so a district
 * admin could enable `classroomSync` (and every stage below it) for its own
 * tenant, bypassing the per-tenant rollout decision. The governed keys are
 * now set only by AIVO operators through `PATCH /api/admin/tenants/:tenantId/
 * flags/:flagKey` (flags.manage, hash-chained audit):
 *
 *  - a district admin setting a governed key to anything but its stored
 *    value (absent ≠ false) → 403 platform_governed_flag, nothing written;
 *  - a body that omits the governed keys → the stored values are preserved;
 *  - echoing the stored value → 200;
 *  - an unrelated key → 200;
 *  - the platform PATCH still sets the key.
 *
 * DB-backed (Fastify.inject against a real Postgres); skips when DATABASE_URL
 * is unset (identity-svc convention).
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

let ctx: any = null;

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerFeatureFlagRoutes } = await import("../src/routes/feature-flags.js");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerFeatureFlagRoutes(app);
  await app.ready();
  ctx = { app, db, dbm, signJWT, drizzle: await import("drizzle-orm"), tenants: [] as string[] };
});

after(async () => {
  if (!ctx) return;
  const { db, dbm, drizzle } = ctx;
  // Best-effort: the activity feed is an append-only hash chain, so the
  // tenant/user rows it references may stay (unique run ids keep reruns clean).
  for (const tenantId of ctx.tenants) {
    await db.delete(dbm.districtSettings).where(drizzle.eq(dbm.districtSettings.tenantId, tenantId)).catch(() => undefined);
    await db.delete(dbm.users).where(drizzle.eq(dbm.users.tenantId, tenantId)).catch(() => undefined);
    await db.delete(dbm.tenants).where(drizzle.eq(dbm.tenants.id, tenantId)).catch(() => undefined);
  }
  await ctx.app.close();
  await dbm.closeDb(db);
});

async function newDistrict(overrides?: Record<string, unknown>) {
  const { db, dbm, signJWT } = ctx;
  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `IX03 Governed ${randomUUID().slice(0, 8)}`, type: "B2B_DISTRICT" } as any)
    .returning();
  ctx.tenants.push(tenant.id);
  const [admin] = await db
    .insert(dbm.users)
    .values({
      tenantId: tenant.id,
      email: `ix03-da-${randomUUID().slice(0, 8)}@aivo.test`,
      name: "IX03 District Admin",
      role: "DISTRICT_ADMIN",
    } as any)
    .returning();
  if (overrides) {
    await db.insert(dbm.districtSettings).values({ tenantId: tenant.id, featureOverrides: overrides });
  }
  const token = await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", email: admin.email, tenantId: tenant.id } as any);
  return { tenantId: tenant.id as string, auth: { authorization: `Bearer ${token}` } };
}

async function storedOverrides(tenantId: string): Promise<Record<string, unknown> | null> {
  const { db, dbm, drizzle } = ctx;
  const [row] = await db
    .select({ featureOverrides: dbm.districtSettings.featureOverrides })
    .from(dbm.districtSettings)
    .where(drizzle.eq(dbm.districtSettings.tenantId, tenantId))
    .limit(1);
  return row ? ((row.featureOverrides ?? {}) as Record<string, unknown>) : null;
}

function putSettings(auth: Record<string, string>, payload: Record<string, unknown>) {
  return ctx.app.inject({ method: "PUT", url: "/api/district/settings", headers: auth, payload });
}

test("a district admin setting classroomSync for itself → 403 platform_governed_flag and nothing is written", { skip: SKIP }, async () => {
  const district = await newDistrict({ forceMfa: true });
  const res = await putSettings(district.auth, {
    featureOverrides: { forceMfa: false, classroomSync: true, classroomSyncCalendars: true },
    notificationPrefs: { weeklyReports: false },
  });
  assert.equal(res.statusCode, 403);
  const body = res.json();
  assert.equal(body.error, "platform_governed_flag");
  assert.deepEqual(body.keys, ["classroomSync", "classroomSyncCalendars"]);
  assert.match(body.detail, /AIVO operators/);
  // Nothing written — not even the unrelated keys riding in the same body.
  assert.deepEqual(await storedOverrides(district.tenantId), { forceMfa: true });

  // Absent ≠ false: writing an explicit `false` where nothing is stored is
  // still a governed change.
  const off = await putSettings(district.auth, { featureOverrides: { classroomSyncSubmissions: false } });
  assert.equal(off.statusCode, 403);
  assert.deepEqual(off.json().keys, ["classroomSyncSubmissions"]);
});

test("a body that omits the governed keys preserves the operator's stored overrides", { skip: SKIP }, async () => {
  const district = await newDistrict({ classroomSync: true, classroomSyncCalendars: true, forceMfa: false });
  const res = await putSettings(district.auth, { featureOverrides: { forceMfa: true } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(await storedOverrides(district.tenantId), {
    forceMfa: true,
    classroomSync: true,
    classroomSyncCalendars: true,
  });
});

test("echoing the stored value is allowed (a settings form round-trip saves)", { skip: SKIP }, async () => {
  const district = await newDistrict({ classroomSync: true, classroomSyncFocus: false });
  const res = await putSettings(district.auth, {
    featureOverrides: { classroomSync: true, classroomSyncFocus: false, perLearnerDrilldown: true },
  });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(await storedOverrides(district.tenantId), {
    classroomSync: true,
    classroomSyncFocus: false,
    perLearnerDrilldown: true,
  });
});

test("an unrelated override key stays self-service", { skip: SKIP }, async () => {
  const district = await newDistrict();
  const res = await putSettings(district.auth, { featureOverrides: { forceMfa: true } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(await storedOverrides(district.tenantId), { forceMfa: true });
});

test("the platform operator PATCH still sets a governed key (and the district admin cannot undo it)", { skip: SKIP }, async () => {
  const district = await newDistrict({ forceMfa: true });
  const operator = await ctx.signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", email: "ops@aivo.test" } as any);
  const patch = await ctx.app.inject({
    method: "PATCH",
    url: `/api/admin/tenants/${district.tenantId}/flags/classroomSyncCalendars`,
    headers: { authorization: `Bearer ${operator}` },
    payload: { enabled: true },
  });
  assert.equal(patch.statusCode, 200);
  assert.deepEqual(await storedOverrides(district.tenantId), { forceMfa: true, classroomSyncCalendars: true });

  // A district admin cannot use the platform route…
  const selfPatch = await ctx.app.inject({
    method: "PATCH",
    url: `/api/admin/tenants/${district.tenantId}/flags/classroomSync`,
    headers: district.auth,
    payload: { enabled: true },
  });
  assert.equal(selfPatch.statusCode, 403);
  // …nor switch the operator's override off through settings.
  const undo = await putSettings(district.auth, { featureOverrides: { forceMfa: true, classroomSyncCalendars: false } });
  assert.equal(undo.statusCode, 403);
  assert.deepEqual(await storedOverrides(district.tenantId), { forceMfa: true, classroomSyncCalendars: true });
});
