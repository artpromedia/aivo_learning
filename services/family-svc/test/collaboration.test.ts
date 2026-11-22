/**
 * Sprint 2 (parent-assessment → collaborator invites → brain build):
 * route-level regression for the pre-build collaborator step in family-svc.
 *
 * Reuses the existing per-role invite tables (learner_teachers /
 * learner_caregivers / learner_therapists) and the brain_insights surface
 * — see packages/db/drizzle/0071_brain_insights_tenant_scope.sql for why we
 * reuse rather than add parallel collaborator_* tables.
 *
 * Covers (per the Sprint 2 DoD):
 *   • an invite persists and is returned on GET /members
 *   • seat-cap rejection (a second teacher is refused)
 *   • an insight persists, tenant-scoped + role-attributed
 *   • accept-invite links a previously-pending invite to the user
 *   • tenant isolation: a parent from another tenant cannot read the
 *     learner's team (route-layer ownership enforcement — family-svc does
 *     not set the web-domain RLS GUC, so isolation lives in the guards)
 *
 * Auto-migrates Postgres via provisionTestDatabase (no db:push). Skipped
 * without DATABASE_URL. Closes the pool in finally so the runner exits.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerCollaborationRoutes, resetInviteRateLimitsForTest } = await import(
    "../src/routes/collaboration.js"
  );
  await initKeys();
  resetInviteRateLimitsForTest();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await app.ready();
  return { app, db, teardown };
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

test(
  "collaboration: invite persists, seat caps, insight, accept-link, tenant isolation",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners, learnerTeachers, learnerCaregivers, learnerTherapists, brainInsights, subscriptions, learnerPlanAssignments, learnerParents, parentNotifications } =
      await import("@aivo/db");
    const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
    const { eq } = await import("drizzle-orm");
    const stamp = Date.now();

    const mkTenant = async (suffix: string) => {
      const [t] = await db
        .insert(tenants)
        .values({ name: `collab-${suffix}-${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      return t as { id: string };
    };
    const mkUser = async (tenantId: string, role: string, name: string) => {
      const [u] = await db
        .insert(users)
        .values({ tenantId, name, role, email: `${name}-${stamp}@test.local` } as any)
        .returning();
      return u as { id: string; email: string; name: string };
    };

    const tenantA = await mkTenant("a");
    const tenantB = await mkTenant("b");
    const parentA = await mkUser(tenantA.id, "PARENT", "collab-pa");
    const parentB = await mkUser(tenantB.id, "PARENT", "collab-pb");
    const learnerUser = await mkUser(tenantA.id, "LEARNER", "collab-lu");

    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenantA.id,
        userId: learnerUser.id,
        parentId: parentA.id,
        name: "Robin Cedar",
      } as any)
      .returning();

    // A B2C family must hold an active subscription to invite team members.
    await db
      .insert(subscriptions)
      .values({ tenantId: tenantA.id, userId: parentA.id, plan: "family", stripeStatus: "active" } as any);
    // Per-learner plan assignment drives the CANONICAL seat resolver. Premium gives
    // a 1-teacher cap, matching this test's expectations (1 allowed, 2nd refused).
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: tenantA.id,
      accountOwnerId: parentA.id,
      planId: "premium",
      planVersion: PLAN_CATALOG_VERSION,
      status: "active",
      sponsorshipType: "consumer",
    } as any);

    try {
      const parentAToken = await tokenFor({
        sub: parentA.id,
        role: "PARENT",
        tenantId: tenantA.id,
        email: parentA.email,
      });
      const parentBToken = await tokenFor({
        sub: parentB.id,
        role: "PARENT",
        tenantId: tenantB.id,
        email: parentB.email,
      });

      // 1. Invite a teacher (no pre-existing user ⇒ PENDING) and confirm it
      //    is returned by GET /members.
      const teacherEmail = `collab-teacher-${stamp}@test.local`;
      const inviteRes = await app.inject({
        method: "POST",
        url: `/api/family/collaboration/${learner.id}/invite/teacher`,
        headers: { authorization: `Bearer ${parentAToken}` },
        payload: { email: teacherEmail },
      });
      assert.equal(inviteRes.statusCode, 201, inviteRes.body);
      const invited = inviteRes.json() as any;
      assert.equal(invited.status, "PENDING");
      assert.equal(invited.teacherEmail, teacherEmail);

      const membersRes = await app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learner.id}/members`,
        headers: { authorization: `Bearer ${parentAToken}` },
      });
      assert.equal(membersRes.statusCode, 200);
      const members = membersRes.json() as any;
      assert.equal(members.teachers.length, 1);
      assert.equal(members.teachers[0].teacherEmail, teacherEmail);
      assert.equal(members.seats.teacher.used, 1);
      assert.equal(members.seats.teacher.max, 1);

      // 2. Seat cap: a second teacher is refused (B2C plan = 1 teacher).
      const secondTeacherRes = await app.inject({
        method: "POST",
        url: `/api/family/collaboration/${learner.id}/invite/teacher`,
        headers: { authorization: `Bearer ${parentAToken}` },
        payload: { email: `collab-teacher2-${stamp}@test.local` },
      });
      assert.equal(secondTeacherRes.statusCode, 400, secondTeacherRes.body);

      // 3. An insight persists, tenant-scoped + role-attributed.
      const insightRes = await app.inject({
        method: "POST",
        url: `/api/family/collaboration/${learner.id}/insight`,
        headers: { authorization: `Bearer ${parentAToken}` },
        payload: { insightText: "Robin focuses best mid-morning.", domain: "attention" },
      });
      assert.equal(insightRes.statusCode, 201, insightRes.body);
      const insightRows = await db
        .select()
        .from(brainInsights)
        .where(eq(brainInsights.learnerId, learner.id));
      assert.equal(insightRows.length, 1);
      assert.equal(insightRows[0].tenantId, tenantA.id, "insight is stamped with the tenant");
      assert.equal(insightRows[0].authorRole, "parent");
      assert.equal(insightRows[0].domain, "attention");

      // 4. Accept-invite links the pending teacher invite to a real user.
      const teacherUser = await mkUser(tenantA.id, "TEACHER", "collab-teacher-real");
      // The invited email and the accepting user's email must match; rewrite
      // the user's email to the invited address. The accepting user must also
      // have a VERIFIED email — accept-invite refuses unverified callers.
      await db
        .update(users)
        .set({ email: teacherEmail, emailVerified: true })
        .where(eq(users.id, teacherUser.id));
      const teacherToken = await tokenFor({
        sub: teacherUser.id,
        role: "TEACHER",
        tenantId: tenantA.id,
        email: teacherEmail,
      });
      const acceptRes = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${teacherToken}` },
      });
      assert.equal(acceptRes.statusCode, 200, acceptRes.body);
      const accepted = acceptRes.json() as any;
      assert.ok(accepted.accepted.some((a: any) => a.role === "teacher" && a.learnerId === learner.id));
      const linked = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, learner.id));
      assert.equal(linked[0].status, "ACCEPTED");
      assert.equal(linked[0].teacherUserId, teacherUser.id);

      // 5. Tenant isolation: parent B (different tenant) cannot read the
      //    team of tenant A's learner.
      const crossTenantRes = await app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learner.id}/members`,
        headers: { authorization: `Bearer ${parentBToken}` },
      });
      assert.equal(crossTenantRes.statusCode, 403, "cross-tenant read must be denied");

      // 6. Sprint C-08 — contributions endpoint.
      //    6a. Authz: an authorized non-parent care-team member gets the
      //        REDACTED projection (200, no submitted values); a caller with
      //        no relationship at all (another tenant's parent) still gets 403.
      const contribDenied = await app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learner.id}/contributions`,
        headers: { authorization: `Bearer ${parentBToken}` },
      });
      assert.equal(contribDenied.statusCode, 403, "cross-tenant contributions read must be 403");
      const teacherContrib = await app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learner.id}/contributions`,
        headers: { authorization: `Bearer ${teacherToken}` },
      });
      assert.equal(
        teacherContrib.statusCode,
        200,
        "an accepted teacher reads the redacted hub projection",
      );
      // Redaction: every conflict submitter is marked sharedWithViewer:false
      // and carries no `value` — the teacher sees THAT parents disagree, never
      // WHAT they submitted (canViewValues=false for non-parents).
      for (const member of teacherContrib.json().members ?? []) {
        for (const conflict of member.informantConflicts ?? []) {
          for (const sub of conflict.submitters) {
            assert.equal(sub.sharedWithViewer, false, "non-parent readers never see a submitted value");
            assert.equal("value" in sub, false, "withheld submitters carry no value field");
          }
        }
      }

      //    6b. The parent sees the accepted (now-linked) teacher with
      //        contributed=false (no teacher_assessments row yet). The
      //        materialized primary-parent seat is a member too, so the
      //        voices rollup counts TWO live members, neither contributed.
      const contribRes = await app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learner.id}/contributions`,
        headers: { authorization: `Bearer ${parentAToken}` },
      });
      assert.equal(contribRes.statusCode, 200, contribRes.body);
      const contrib = contribRes.json() as any;
      const teacherStatus = contrib.members.find((m: any) => m.kind === "teacher");
      assert.ok(teacherStatus, "teacher appears in the contributions feed");
      assert.equal(teacherStatus.status, "ACCEPTED");
      assert.equal(teacherStatus.contributed, false, "no assessment yet ⇒ not contributed");
      assert.equal(contrib.voices.invited, 2);
      assert.equal(contrib.voices.contributed, 0);

      //    6c. After a completed teacher_assessments row lands, the same
      //        teacher flips to contributed=true and the voices roll up.
      const { teacherAssessments } = await import("@aivo/db");
      await db.insert(teacherAssessments).values({
        tenantId: tenantA.id,
        learnerId: learner.id,
        submittedBy: teacherUser.id,
        completedAt: new Date(),
      } as any);
      const contribRes2 = await app.inject({
        method: "GET",
        url: `/api/family/collaboration/${learner.id}/contributions`,
        headers: { authorization: `Bearer ${parentAToken}` },
      });
      const contrib2 = contribRes2.json() as any;
      const teacherStatus2 = contrib2.members.find((m: any) => m.kind === "teacher");
      assert.equal(teacherStatus2.contributed, true, "completed assessment ⇒ contributed");
      assert.equal(contrib2.voices.contributed, 1);
    } finally {
      try {
        const { teacherAssessments } = await import("@aivo/db");
        await db.delete(teacherAssessments).where(eq(teacherAssessments.learnerId, learner.id));
        await db.delete(subscriptions).where(eq(subscriptions.tenantId, tenantA.id));
        await db.delete(brainInsights).where(eq(brainInsights.learnerId, learner.id));
        await db.delete(learnerTherapists).where(eq(learnerTherapists.tenantId, tenantA.id));
        await db.delete(learnerCaregivers).where(eq(learnerCaregivers.tenantId, tenantA.id));
        await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenantA.id));
        // Clean the per-learner seat ledger + notifications (FK to learners)
        // before deleting learners — the accept-invite path drops a
        // parent_notifications row, and the resolver materializes a
        // learner_parents primary seat.
        await db.delete(parentNotifications).where(eq(parentNotifications.learnerId, learner.id));
        await db.delete(learnerParents).where(eq(learnerParents.learnerId, learner.id));
        await db.delete(learnerPlanAssignments).where(eq(learnerPlanAssignments.learnerId, learner.id));
        await db.delete(learners).where(eq(learners.id, learner.id));
        await db.delete(users).where(eq(users.tenantId, tenantA.id));
        await db.delete(users).where(eq(users.tenantId, tenantB.id));
        await db.delete(tenants).where(eq(tenants.id, tenantA.id));
        await db.delete(tenants).where(eq(tenants.id, tenantB.id));
      } finally {
        await app.close();
        await teardown();
      }
    }
  },
);

test(
  "accept-invite refuses an unverified caller, then succeeds once verified (SEC-1)",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners, learnerTeachers, subscriptions, learnerPlanAssignments, learnerParents, parentNotifications } = await import("@aivo/db");
    const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
    const { eq } = await import("drizzle-orm");
    const stamp = Date.now();

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `sec1-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name: "sec1-parent",
        role: "PARENT",
        email: `sec1-parent-${stamp}@test.local`,
        emailVerified: true,
      } as any)
      .returning();
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "sec1-lu", role: "LEARNER" } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Sky Birch" } as any)
      .returning();
    await db
      .insert(subscriptions)
      .values({ tenantId: tenant.id, userId: parent.id, plan: "family", stripeStatus: "active" } as any);
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id, tenantId: tenant.id, accountOwnerId: parent.id,
      planId: "premium", planVersion: PLAN_CATALOG_VERSION, status: "active", sponsorshipType: "consumer",
    } as any);

    const teacherEmail = `sec1-teacher-${stamp}@test.local`;
    try {
      const parentToken = await tokenFor({
        sub: parent.id,
        role: "PARENT",
        tenantId: tenant.id,
        email: parent.email,
      });

      // Parent invites a teacher who has no account yet ⇒ PENDING.
      const inv = await app.inject({
        method: "POST",
        url: `/api/family/collaboration/${learner.id}/invite/teacher`,
        headers: { authorization: `Bearer ${parentToken}` },
        payload: { email: teacherEmail },
      });
      assert.equal(inv.statusCode, 201, inv.body);

      // An attacker registers with the invited address but does NOT verify it.
      const [attacker] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          name: "sec1-attacker",
          role: "TEACHER",
          email: teacherEmail,
          emailVerified: false,
        } as any)
        .returning();
      const attackerToken = await tokenFor({
        sub: attacker.id,
        role: "TEACHER",
        tenantId: tenant.id,
        email: teacherEmail,
      });

      // accept-invite must REFUSE the unverified caller (403) and leave the
      // invite PENDING — this is the SEC-1 invitation-hijack fix.
      const denied = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${attackerToken}` },
      });
      assert.equal(denied.statusCode, 403, denied.body);
      let rows = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, learner.id));
      assert.equal(rows[0].status, "PENDING", "invite stays PENDING for an unverified caller");

      // Once the address is verified, the same user can accept.
      await db.update(users).set({ emailVerified: true }).where(eq(users.id, attacker.id));
      const ok = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${attackerToken}` },
      });
      assert.equal(ok.statusCode, 200, ok.body);
      rows = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, learner.id));
      assert.equal(rows[0].status, "ACCEPTED");
      assert.equal(rows[0].teacherUserId, attacker.id);
    } finally {
      await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenant.id));
      await db.delete(subscriptions).where(eq(subscriptions.tenantId, tenant.id));
      await db.delete(parentNotifications).where(eq(parentNotifications.learnerId, learner.id));
      await db.delete(learnerParents).where(eq(learnerParents.learnerId, learner.id));
      await db.delete(learnerPlanAssignments).where(eq(learnerPlanAssignments.learnerId, learner.id));
      await db.delete(learners).where(eq(learners.tenantId, tenant.id));
      await db.delete(users).where(eq(users.tenantId, tenant.id));
      await db.delete(tenants).where(eq(tenants.id, tenant.id));
      await app.close();
      await teardown();
    }
  },
);

test(
  "parent-invited teacher is single-learner scoped: source=parent_invited, roster excludes other learners",
  { skip: SKIP },
  async () => {
    const { app, db, teardown } = await bootstrap();
    const { tenants, users, learners, learnerTeachers, subscriptions, learnerPlanAssignments, learnerParents, parentNotifications } = await import("@aivo/db");
    const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
    const { eq } = await import("drizzle-orm");
    const stamp = Date.now();

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `src-${stamp}`, type: "B2C_FAMILY" } as any)
      .returning();
    const [parent] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "src-parent", role: "PARENT", email: `src-parent-${stamp}@test.local`, emailVerified: true } as any)
      .returning();
    const [luserA] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "src-luA", role: "LEARNER" } as any)
      .returning();
    const [luserB] = await db
      .insert(users)
      .values({ tenantId: tenant.id, name: "src-luB", role: "LEARNER" } as any)
      .returning();
    const [learnerA] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: luserA.id, parentId: parent.id, name: "Ada" } as any)
      .returning();
    const [learnerB] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, userId: luserB.id, parentId: parent.id, name: "Ben" } as any)
      .returning();
    await db
      .insert(subscriptions)
      .values({ tenantId: tenant.id, userId: parent.id, plan: "family", stripeStatus: "active" } as any);
    for (const l of [learnerA, learnerB]) {
      await db.insert(learnerPlanAssignments).values({
        learnerId: l.id, tenantId: tenant.id, accountOwnerId: parent.id,
        planId: "premium", planVersion: PLAN_CATALOG_VERSION, status: "active", sponsorshipType: "consumer",
      } as any);
    }

    const teacherEmail = `src-teacher-${stamp}@test.local`;
    try {
      const parentToken = await tokenFor({ sub: parent.id, role: "PARENT", tenantId: tenant.id, email: parent.email });

      // Parent invites a teacher for learner A only.
      const inv = await app.inject({
        method: "POST",
        url: `/api/family/collaboration/${learnerA.id}/invite/teacher`,
        headers: { authorization: `Bearer ${parentToken}` },
        payload: { email: teacherEmail },
      });
      assert.equal(inv.statusCode, 201, inv.body);

      // Teacher signs up (verified) and accepts.
      const [teacher] = await db
        .insert(users)
        .values({ tenantId: tenant.id, name: "src-teacher", role: "TEACHER", email: teacherEmail, emailVerified: true } as any)
        .returning();
      const teacherToken = await tokenFor({ sub: teacher.id, role: "TEACHER", tenantId: tenant.id, email: teacherEmail });
      const acc = await app.inject({
        method: "POST",
        url: "/api/family/collaboration/accept-invite",
        headers: { authorization: `Bearer ${teacherToken}` },
      });
      assert.equal(acc.statusCode, 200, acc.body);

      // The link records the parent-invite provenance and carries no classroom.
      const [link] = await db
        .select()
        .from(learnerTeachers)
        .where(eq(learnerTeachers.learnerId, learnerA.id));
      assert.equal(link.status, "ACCEPTED");
      assert.equal(link.source, "parent_invited", "source records the parent-invite provenance");
      assert.equal(link.classroomId, null, "a parent-invited teacher gets no classroom/district scope");

      // Invariant: the teacher's roster contains learner A only — never B.
      const rosterRes = await app.inject({
        method: "GET",
        url: "/api/teacher/roster",
        headers: { authorization: `Bearer ${teacherToken}` },
      });
      assert.equal(rosterRes.statusCode, 200, rosterRes.body);
      const ids = (rosterRes.json() as Array<{ learnerId: string }>).map((r) => r.learnerId);
      assert.ok(ids.includes(learnerA.id), "roster includes the invited learner");
      assert.ok(!ids.includes(learnerB.id), "roster must NOT include a learner the teacher was never invited to");
    } finally {
      await db.delete(learnerTeachers).where(eq(learnerTeachers.tenantId, tenant.id));
      await db.delete(subscriptions).where(eq(subscriptions.tenantId, tenant.id));
      await db.delete(parentNotifications).where(eq(parentNotifications.learnerId, learnerA.id));
      await db.delete(parentNotifications).where(eq(parentNotifications.learnerId, learnerB.id));
      await db.delete(learnerParents).where(eq(learnerParents.tenantId, tenant.id));
      await db.delete(learnerPlanAssignments).where(eq(learnerPlanAssignments.tenantId, tenant.id));
      await db.delete(learners).where(eq(learners.tenantId, tenant.id));
      await db.delete(users).where(eq(users.tenantId, tenant.id));
      await db.delete(tenants).where(eq(tenants.id, tenant.id));
      await app.close();
      await teardown();
    }
  },
);
