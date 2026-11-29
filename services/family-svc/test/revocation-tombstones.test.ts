/**
 * B11 (P0) — a revoked canonical grant must NOT regain legacy permissions.
 *
 * Reproduces the audit probe: a caregiver holds BOTH a canonical
 * `learner_access_grants` row and a legacy `learner_caregivers` link.
 * Revoking the canonical row used to make it invisible to the policy
 * resolver's live-status filter, so the legacy fallback re-supplied the
 * relationship's default permission set (`allow:true` after revocation).
 *
 * The fix loads ALL canonical rows and treats REVOKED/EXPIRED (and
 * time-expired live rows) as relationship tombstones that suppress the
 * legacy fallback in resolveLearnerAccess, resolveEffectivePermissions and
 * listAccessibleLearners, and propagates canonical transitions onto the
 * matching legacy rows at the write path.
 *
 * Also asserts the pack's required companions:
 *  - suspension still denies (previous behavior preserved),
 *  - a legacy-only accepted link still allows (the working bridge),
 *  - a genuinely separate district-source authority survives a
 *    parent-invited revocation,
 *  - the real /api/access/grants/:id/revoke route converges the legacy row.
 *
 * Skipped without DATABASE_URL (same opt-in pattern as the other DB-gated
 * suites).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerAccessGrantRoutes } = await import("../src/routes/access-grants.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAccessGrantRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function setupFamily(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("tomb"), type: "B2C_FAMILY" } as any)
    .returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: `${uniq(name)}@test.local`,
        emailVerified: true,
      } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "tomb-parent");
  const learnerUser = await mkUser("LEARNER", "tomb-kid");
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Tombstone Kid" } as any)
    .returning();
  return { tenantId: t.id, parent, learner, mkUser };
}

/** Insert a canonical grant plus its permission rows. */
async function insertGrant(
  db: any,
  args: {
    tenantId: string;
    learnerId: string;
    parentId: string;
    userId: string;
    relationship: string;
    status: string;
    permissions?: string[];
    expiresAt?: Date | null;
  },
) {
  const { learnerAccessGrants, accessGrantPermissions } = await import("@aivo/db");
  const { getLearnerPermission } = await import("@aivo/security");
  const [grant] = await db
    .insert(learnerAccessGrants)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      grantedBy: args.parentId,
      userId: args.userId,
      relationship: args.relationship,
      invitationSource: "parent_invited",
      status: args.status,
      expiresAt: args.expiresAt ?? null,
    } as any)
    .returning();
  for (const key of args.permissions ?? []) {
    await db.insert(accessGrantPermissions).values({
      tenantId: args.tenantId,
      grantId: grant.id,
      permissionKey: key,
      sensitiveCategory: getLearnerPermission(key)?.sensitive ?? null,
      grantedBy: args.parentId,
    } as any);
  }
  return grant as { id: string };
}

async function insertLegacyCaregiver(
  db: any,
  args: { tenantId: string; learnerId: string; user: { id: string; email: string }; parentId: string },
) {
  const { learnerCaregivers } = await import("@aivo/db");
  const [row] = await db
    .insert(learnerCaregivers)
    .values({
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      caregiverEmail: args.user.email,
      caregiverUserId: args.user.id,
      invitedBy: args.parentId,
      status: "ACCEPTED",
      acceptedAt: new Date(),
    } as any)
    .returning();
  return row as { id: string };
}

test(
  "B11 probe: canonical revocation is not resurrected by a stale accepted legacy link",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { learnerAccessGrants } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { resolveLearnerAccess, resolveEffectivePermissions, listAccessibleLearners } =
      await import("../src/lib/policy.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const caregiver = await mkUser("CAREGIVER", "tomb-cg");

    const grant = await insertGrant(db, {
      tenantId,
      learnerId: learner.id,
      parentId: parent.id,
      userId: caregiver.id,
      relationship: "caregiver",
      status: "ACCEPTED",
      permissions: ["caregiver.progress.view"],
    });
    await insertLegacyCaregiver(db, { tenantId, learnerId: learner.id, user: caregiver, parentId: parent.id });

    const user = { sub: caregiver.id, tenantId, role: "CAREGIVER", name: null, email: caregiver.email };

    // Sanity: both representations accepted → allowed.
    const before = await resolveLearnerAccess(db, {
      user: user as any,
      action: "caregiver.progress.view",
      learnerId: learner.id,
    });
    assert.equal(before.allow, true, "accepted canonical grant must allow");

    // Revoke the canonical row DIRECTLY (simulating any revocation writer,
    // not only the route) — the legacy link stays ACCEPTED and stale.
    await db
      .update(learnerAccessGrants)
      .set({ status: "REVOKED", revokedAt: new Date(), revokedBy: parent.id })
      .where(eq(learnerAccessGrants.id, grant.id));

    const after = await resolveLearnerAccess(db, {
      user: user as any,
      action: "caregiver.progress.view",
      learnerId: learner.id,
    });
    assert.equal(after.allow, false, "REVOKED canonical grant must deny despite the stale legacy link");
    assert.equal(
      (after as { reason: string }).reason,
      "policy.denied_status_revoked",
      "denial must be reported as revoked, not no_grant",
    );

    // Effective permissions must not re-synthesize the caregiver scope.
    const effective = await resolveEffectivePermissions(db, { sub: caregiver.id, tenantId }, learner.id);
    assert.equal(
      effective.grants.some((g) => g.relationship === "caregiver"),
      false,
      "effective permissions must not include a legacy-resurrected caregiver grant",
    );

    // The learner selector must not list the learner via the legacy link.
    const accessible = await listAccessibleLearners(db, { sub: caregiver.id, tenantId, role: "CAREGIVER" });
    assert.equal(
      accessible.some((l) => l.learnerId === learner.id),
      false,
      "revoked learner must not be listed via the legacy link",
    );
  },
);

test(
  "suspension still denies with the suspended reason (previous behavior preserved)",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { learnerAccessGrants } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { resolveLearnerAccess } = await import("../src/lib/policy.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const caregiver = await mkUser("CAREGIVER", "tomb-susp");

    const grant = await insertGrant(db, {
      tenantId,
      learnerId: learner.id,
      parentId: parent.id,
      userId: caregiver.id,
      relationship: "caregiver",
      status: "ACCEPTED",
      permissions: ["caregiver.progress.view"],
    });
    await insertLegacyCaregiver(db, { tenantId, learnerId: learner.id, user: caregiver, parentId: parent.id });
    await db
      .update(learnerAccessGrants)
      .set({ status: "SUSPENDED", suspendedAt: new Date() })
      .where(eq(learnerAccessGrants.id, grant.id));

    const decision = await resolveLearnerAccess(db, {
      user: { sub: caregiver.id, tenantId, role: "CAREGIVER", name: null, email: caregiver.email } as any,
      action: "caregiver.progress.view",
      learnerId: learner.id,
    });
    assert.equal(decision.allow, false);
    assert.equal((decision as { reason: string }).reason, "policy.denied_status_suspended");
  },
);

test(
  "legacy-only accepted link still allows (the working bridge is preserved)",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { resolveLearnerAccess } = await import("../src/lib/policy.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const caregiver = await mkUser("CAREGIVER", "tomb-legacy");

    await insertLegacyCaregiver(db, { tenantId, learnerId: learner.id, user: caregiver, parentId: parent.id });

    const decision = await resolveLearnerAccess(db, {
      user: { sub: caregiver.id, tenantId, role: "CAREGIVER", name: null, email: caregiver.email } as any,
      action: "caregiver.progress.view",
      learnerId: learner.id,
    });
    assert.equal(decision.allow, true, "legacy accepted link without any canonical row must still allow");
  },
);

test(
  "a time-expired ACCEPTED grant denies as expired and tombstones the legacy fallback",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { resolveLearnerAccess } = await import("../src/lib/policy.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const caregiver = await mkUser("CAREGIVER", "tomb-exp");

    await insertGrant(db, {
      tenantId,
      learnerId: learner.id,
      parentId: parent.id,
      userId: caregiver.id,
      relationship: "caregiver",
      status: "ACCEPTED",
      permissions: ["caregiver.progress.view"],
      expiresAt: new Date(Date.now() - 60_000),
    });
    await insertLegacyCaregiver(db, { tenantId, learnerId: learner.id, user: caregiver, parentId: parent.id });

    const decision = await resolveLearnerAccess(db, {
      user: { sub: caregiver.id, tenantId, role: "CAREGIVER", name: null, email: caregiver.email } as any,
      action: "caregiver.progress.view",
      learnerId: learner.id,
    });
    assert.equal(decision.allow, false, "expired grant must deny despite the legacy link");
    assert.equal((decision as { reason: string }).reason, "policy.denied_status_expired");
  },
);

test(
  "a separate district-source therapist authority survives a parent-invited revocation",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { learnerAccessGrants, learnerTherapists } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { resolveLearnerAccess } = await import("../src/lib/policy.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const therapist = await mkUser("THERAPIST", "tomb-th");

    // Parent-invited canonical grant → revoked.
    const grant = await insertGrant(db, {
      tenantId,
      learnerId: learner.id,
      parentId: parent.id,
      userId: therapist.id,
      relationship: "parent_invited_therapist",
      status: "ACCEPTED",
      permissions: ["therapist.progress.view"],
    });
    await db
      .update(learnerAccessGrants)
      .set({ status: "REVOKED", revokedAt: new Date(), revokedBy: parent.id })
      .where(eq(learnerAccessGrants.id, grant.id));

    // Independently authorized district link (different relationship kind).
    const [link] = await db.insert(learnerTherapists).values({
      tenantId,
      learnerId: learner.id,
      therapistEmail: therapist.email,
      therapistUserId: therapist.id,
      invitedBy: parent.id,
      status: "ACCEPTED",
      acceptedAt: new Date(),
      source: "district",
    } as any).returning();

    for (const source of ["district", "school", "sis", "classroom"]) {
      await db.update(learnerTherapists).set({ source }).where(eq(learnerTherapists.id, link.id));
      const decision = await resolveLearnerAccess(db, {
        user: { sub: therapist.id, tenantId, role: "THERAPIST", name: null, email: therapist.email },
        action: "therapist.progress.view",
        learnerId: learner.id,
      });
      assert.deepEqual(decision, {
        allow: true, relationship: "district_therapist", reason: "policy.granted", grantId: link.id,
      }, `${source} authority survives the parent revocation`);
    }
  },
);

test(
  "revoking a family invite leaves an independently rostered SIS teacher in the class",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { learnerTeachers, resolveTeacherLink } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const teacher = await mkUser("TEACHER", "tomb-sis-teacher");
    const grant = await insertGrant(db, {
      tenantId, learnerId: learner.id, parentId: parent.id, userId: teacher.id,
      relationship: "parent_invited_teacher", status: "ACCEPTED",
    });
    const [link] = await db.insert(learnerTeachers).values({
      tenantId, learnerId: learner.id, teacherEmail: teacher.email, teacherUserId: teacher.id,
      invitedBy: teacher.id, source: "sis", status: "ACCEPTED",
    }).returning();
    const token = await tokenFor({ sub: parent.id, tenantId, role: "PARENT", email: parent.email });
    const res = await app.inject({
      method: "POST", url: `/api/access/grants/${grant.id}/revoke`,
      headers: { authorization: `Bearer ${token}` }, payload: { reason: "Family invitation ended" },
    });
    assert.equal(res.statusCode, 200, res.body);
    const [saved] = await db.select().from(learnerTeachers).where(eq(learnerTeachers.id, link.id));
    assert.equal(saved.status, "ACCEPTED");
    assert.deepEqual(await resolveTeacherLink(db, { sub: teacher.id, tenantId }, learner.id), {
      allow: true, reason: "policy.granted", relationship: "district_teacher", grantId: link.id,
    });
  },
);

test(
  "the revoke route converges the legacy caregiver row in the same transaction",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { learnerCaregivers } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const { resolveLearnerAccess } = await import("../src/lib/policy.js");
    const { tenantId, parent, learner, mkUser } = await setupFamily(db);
    const caregiver = await mkUser("CAREGIVER", "tomb-route");

    const grant = await insertGrant(db, {
      tenantId,
      learnerId: learner.id,
      parentId: parent.id,
      userId: caregiver.id,
      relationship: "caregiver",
      status: "ACCEPTED",
      permissions: ["caregiver.progress.view"],
    });
    const legacy = await insertLegacyCaregiver(db, {
      tenantId,
      learnerId: learner.id,
      user: caregiver,
      parentId: parent.id,
    });

    const parentToken = await tokenFor({
      sub: parent.id,
      tenantId,
      role: "PARENT",
      email: "parent@test.local",
    });
    const res = await app.inject({
      method: "POST",
      url: `/api/access/grants/${grant.id}/revoke`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { reason: "b11 regression" },
    });
    assert.equal(res.statusCode, 200, res.body);

    const [legacyAfter] = await db
      .select()
      .from(learnerCaregivers)
      .where(eq(learnerCaregivers.id, legacy.id))
      .limit(1);
    assert.equal(legacyAfter.status, "REVOKED", "legacy row must converge with the canonical revocation");
    assert.ok(legacyAfter.revokedAt, "legacy row records when it was revoked");

    const decision = await resolveLearnerAccess(db, {
      user: { sub: caregiver.id, tenantId, role: "CAREGIVER", name: null, email: caregiver.email } as any,
      action: "caregiver.progress.view",
      learnerId: learner.id,
    });
    assert.equal(decision.allow, false);
  },
);
