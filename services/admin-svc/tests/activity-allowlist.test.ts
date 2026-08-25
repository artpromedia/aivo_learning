/**
 * Customer-safe activity presentation (WS-H) — integration half.
 *
 * Seeds the district activity log with allowlisted actions, an internal
 * security action, an unclassified action, and rows whose details carry
 * fields that must never surface — then asserts the overview's recent
 * activity contains ONLY allowlisted actions, with subtitles drawn ONLY
 * from each action's allowlisted fields. (The per-action contract matrix
 * lives in packages/admin-contracts activity-presentation.test.ts.)
 *
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

test("overview activity feed enforces the allowlist end-to-end", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, tenants, users, districtActivityLog } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictOverviewRoutes } = await import("../src/routes/district-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Activity District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `activity-admin-${stamp}@aivo.dev`,
      name: "Activity Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);

  const seed = async (action: string, details: Record<string, unknown>) =>
    db.insert(districtActivityLog).values({
      tenantId: tenant.id,
      action,
      actorId: admin.id,
      actorName: "Jordan Staff",
      resourceType: "district",
      resourceId: tenant.id,
      details,
    } as any);

  // Allowlisted, with an allowlisted subtitle field.
  await seed("school.created", { schoolName: "Northside Elementary" });
  // Allowlisted, but its details carry fields that must NOT leak.
  await seed("admin.invited", {
    inviteeEmail: "invitee-secret@example.com",
    subtitle: "should-not-surface",
  });
  // Internal/security actions: never in a customer feed.
  await seed("security.step_up_denied", { reason: "internal" });
  await seed("impersonation.started", { operator: "op-1" });
  // Unclassified action nobody allowlisted: excluded by default.
  await seed("mystery.new_action", { anything: "at all" });

  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db);
  });
  await app.ready();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/overview`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    const actions = (body.recentActivity ?? []).map((r: any) => r.action);
    assert.ok(actions.includes("school.created"), JSON.stringify(actions));
    assert.ok(actions.includes("admin.invited"));
    assert.ok(!actions.includes("security.step_up_denied"), "security actions never surface");
    assert.ok(!actions.includes("impersonation.started"), "impersonation traces never surface");
    assert.ok(!actions.includes("mystery.new_action"), "unclassified actions are excluded by default");

    const school = body.recentActivity.find((r: any) => r.action === "school.created");
    assert.equal(school.subtitle, "Northside Elementary");
    const invited = body.recentActivity.find((r: any) => r.action === "admin.invited");
    // admin.invited allows NO subtitle fields: the stray detail fields
    // (including a literal `subtitle` key) must not surface.
    assert.strictEqual(invited.subtitle, null);
    assert.ok(!res.body.includes("invitee-secret@example.com"), "no identifier leaks");
    assert.ok(!res.body.includes("should-not-surface"));
  } finally {
    await app.close();
    await closeDb(db);
  }
});
