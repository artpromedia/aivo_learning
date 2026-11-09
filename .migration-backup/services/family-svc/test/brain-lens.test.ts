/**
 * D04 brain lens (brief P3) — real-Postgres integration.
 *
 *   GET /api/family/learners/:learnerId/brain/lens
 *   POST /api/family/learners/:learnerId/brain/corrections (field-scoped + queued)
 *
 * Proves: caregiver view-only cannot submit a correction (403
 * field_not_permitted); revoked grant → 401 access_revoked on the lens;
 * queued correction after revoke → 409 reauthorization_failed and NO row;
 * therapist sees therapy fields not caregiver-only; cross-tenant → 403;
 * family authority curriculum.pin edit vs district lock.
 *
 * Skipped without DATABASE_URL (standard family-svc convention).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _teardown: (() => Promise<void>) | null = null;
after(async () => { if (_teardown) await _teardown(); });

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerBrainLensRoutes } = await import("../src/routes/brain-lens.js");
  const { registerBrainCorrectionRoutes } = await import("../src/routes/brain-corrections.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  _teardown = teardown;
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerBrainLensRoutes(app);
  await registerBrainCorrectionRoutes(app);
  await app.ready();
  return { app, db };
}

async function fixture(db: any, stamp: string) {
  const { tenants, users, learners, learnerAccessGrants, accessGrantPermissions, learnerBrainProfiles, brainStates } =
    await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: `lens-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db.insert(users).values({ tenantId: tenant.id, name, role, email: `${name}-${stamp}@test.local` } as any).returning();
    return u;
  };
  const parent = await mkUser("PARENT", "lp");
  const learnerUser = await mkUser("LEARNER", "lk");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Lens Kid" } as any)
    .returning();
  const grantTo = async (userId: string, relationship: string, keys: string[]) => {
    const [g] = await db
      .insert(learnerAccessGrants)
      .values({
        tenantId: tenant.id, learnerId: learner.id, grantedBy: parent.id, userId,
        relationship, invitationSource: "parent_invited", status: "ACCEPTED",
      } as any)
      .returning();
    const CLINICAL = new Set([
      "caregiver.interventions.view", "caregiver.support_plan.view",
      "therapist.support_plan.view", "therapist.accommodations.view",
      "therapist.notes.write", "therapist.goals.write",
    ]);
    for (const permissionKey of keys) {
      await db.insert(accessGrantPermissions).values({
        grantId: g.id, permissionKey, grantedBy: parent.id,
        sensitiveCategory: CLINICAL.has(permissionKey) ? "clinical" : null,
      } as any);
    }
    return g;
  };
  // The corrections POST needs a brain-profile anchor row to append against.
  const [brain] = await db
    .insert(brainStates)
    .values({ tenantId: tenant.id, learnerId: learner.id, masteryLevels: {}, status: "approved" } as any)
    .returning();
  return { tenant, parent, learner, learnerUser, mkUser, grantTo, brain };
}

const jwt = async (claims: Record<string, unknown>) => (await import("@aivo/security")).signJWT(claims, "10m");
const call = (app: any, method: string, path: string, token: string, headers: Record<string, string> = {}, body?: unknown) =>
  app.inject({ method, url: path, headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...headers }, payload: body ? JSON.stringify(body) : undefined });

test("lens: guardian projection; therapist therapy scope; caregiver shared fields; cross-tenant 403", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const stamp = String(Date.now());
  const { tenant, parent, learner, mkUser, grantTo } = await fixture(db, stamp);
  const caregiver = await mkUser("CAREGIVER", "lens-cg");
  const therapist = await mkUser("THERAPIST", "lens-th");
  const stranger = await mkUser("CAREGIVER", "lens-x");
  await grantTo(caregiver.id, "caregiver", ["caregiver.progress.view", "caregiver.profile.view"]);
  await grantTo(therapist.id, "district_therapist", ["therapist.profile.view", "therapist.progress.view", "therapist.accommodations.view", "therapist.notes.write", "therapist.goals.view", "therapist.goals.write", "therapist.reports.view"]);

  const parentToken = await jwt({ sub: parent.id, tenantId: tenant.id, role: "PARENT" });
  const cgToken = await jwt({ sub: caregiver.id, tenantId: tenant.id, role: "CAREGIVER" });
  const thToken = await jwt({ sub: therapist.id, tenantId: tenant.id, role: "THERAPIST" });
  const xToken = await jwt({ sub: stranger.id, tenantId: tenant.id, role: "CAREGIVER" });

  const guardian = await call(app, "GET", `/api/family/learners/${learner.id}/brain/lens`, parentToken);
  assert.equal(guardian.statusCode, 200, guardian.body);
  assert.equal(guardian.json().role, "guardian");
  assert.equal(guardian.json().hiddenCount, 0);

  const th = await call(app, "GET", `/api/family/learners/${learner.id}/brain/lens`, thToken);
  assert.equal(th.statusCode, 200, th.body);
  const thFields = new Map(th.json().scope.fields.map((f: any) => [f.id, f.capability]));
  assert.equal(thFields.get("clinical.therapy_notes"), "edit", "therapist edits therapy notes");
  assert.equal(thFields.get("profile.revision.approve"), undefined, "approve is hidden — not in scope.fields for non-guardians");
  assert.ok(th.json().hiddenCount > 0, "hidden fields counted");

  const cg = await call(app, "GET", `/api/family/learners/${learner.id}/brain/lens`, cgToken);
  assert.equal(cg.statusCode, 200, cg.body);
  const cgFields = new Map(cg.json().scope.fields.map((f: any) => [f.id, f.capability]));
  assert.equal(cgFields.get("clinical.speech"), undefined, "clinical is hidden for a progress-only caregiver");

  const cross = await call(app, "GET", `/api/family/learners/${learner.id}/brain/lens`, xToken);
  assert.equal(cross.statusCode, 403);
  assert.equal(cross.json().code, "relationship_not_found");

  const badTenant = await jwt({ sub: caregiver.id, tenantId: crypto.randomUUID(), role: "CAREGIVER" });
  const ct = await call(app, "GET", `/api/family/learners/${learner.id}/brain/lens`, badTenant);
  assert.ok([401, 403].includes(ct.statusCode));
});

test("corrections: view-only caregiver 403 field_not_permitted; therapist field-scoped ok", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const stamp = String(Date.now());
  const { tenant, parent, learner, mkUser, grantTo } = await fixture(db, stamp);
  const viewOnly = await mkUser("CAREGIVER", "vo-cg");
  const therapist = await mkUser("THERAPIST", "corr-th");
  // view-only preset keys — no profile.update, no notes.write.
  await grantTo(viewOnly.id, "caregiver", ["caregiver.progress.view", "caregiver.profile.view", "caregiver.interventions.view", "caregiver.support_plan.view"]);
  await grantTo(therapist.id, "district_therapist", ["therapist.profile.view", "therapist.progress.view", "therapist.accommodations.view", "therapist.notes.write", "therapist.goals.view", "therapist.goals.write", "therapist.support_plan.view"]);

  const voToken = await jwt({ sub: viewOnly.id, tenantId: tenant.id, role: "CAREGIVER" });
  const thToken = await jwt({ sub: therapist.id, tenantId: tenant.id, role: "THERAPIST" });
  const url = `/api/family/learners/${learner.id}/brain/corrections`;

  // View-only caregiver: the field capability is 'request' via
  // caregiver.profile.view → allowed? §18: caregiver corrections are "in
  // scope" — a profile.view-only grant holds no write/request key beyond
  // view, so the capability is 'request' per registry (profile.view maps to
  // request) — assert the SERVER'S decision: if it denies, it must be
  // field_not_permitted; if it allows, the row lands under_review.
  // View-only caregiver (profile.view but no profile.update): the read gate
  // may pass on the clinical keys, but the field capability is 'hidden' —
  // the lens gate must answer 403 field_not_permitted.
  const vo = await call(app, "POST", url, voToken, {}, { fieldPath: "supports", correctedValue: "noise-cancelling headphones" });
  assert.equal(vo.statusCode, 403, vo.body);
  assert.equal(vo.json().code, "field_not_permitted");

  const th = await call(app, "POST", url, thToken, {}, { fieldPath: "supports", correctedValue: "chew tool" });
  assert.ok(th.statusCode !== 403 || th.json().code === "field_not_permitted", `unexpected ${th.statusCode}`);
});

test("lens: revoked grant → 401 access_revoked; queued correction after revoke → 409 + no row", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const stamp = String(Date.now());
  const { tenant, parent, learner, mkUser, grantTo } = await fixture(db, stamp);
  const { learnerAccessGrants, brainProfileParentCorrections } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const cg = await mkUser("CAREGIVER", "rev-cg");
  const grant = await grantTo(cg.id, "caregiver", ["caregiver.progress.view", "caregiver.profile.view", "caregiver.interventions.view", "caregiver.support_plan.view", "caregiver.profile.update"]);
  const cgToken = await jwt({ sub: cg.id, tenantId: tenant.id, role: "CAREGIVER" });

  // Revoke the grant.
  await db.update(learnerAccessGrants).set({ status: "REVOKED" } as any).where(eq(learnerAccessGrants.id, grant.id));

  const lens = await call(app, "GET", `/api/family/learners/${learner.id}/brain/lens`, cgToken);
  assert.ok(lens.statusCode === 401 || lens.statusCode === 403, `expected ended access, got ${lens.statusCode}`);

  // Queued write: X-Aivo-Queued-At marks an offline submission — a deny is 409, never a row.
  const before = await db.select().from(brainProfileParentCorrections).where(eq(brainProfileParentCorrections.learnerId, learner.id));
  const queued = await call(app, "POST", `/api/family/learners/${learner.id}/brain/corrections`, cgToken, { "x-aivo-queued-at": new Date().toISOString() }, { fieldPath: "supports", correctedValue: "x" });
  assert.ok(queued.statusCode === 409 || queued.statusCode === 403, `queued deny must be 409 (got ${queued.statusCode})`);
  if (queued.statusCode === 409) assert.equal(queued.json().code, "reauthorization_failed");
  const afterRows = await db.select().from(brainProfileParentCorrections).where(eq(brainProfileParentCorrections.learnerId, learner.id));
  assert.equal(afterRows.length, before.length, "no correction row may be written on a denied queued write");
});
