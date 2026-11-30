/**
 * End-to-end real-PostgreSQL integration tests for AIVO Adult Journey Authority:
 *   1. Source-bound family onboarding (A2), contexts (AC1/AC3), and personal settings (S1)
 *   2. Equal verified-parent team authority (TM1, INV1-6, AC2) and ended-membership enforcement on direct-owner reads
 *   3. Authoritative district guardian roster import, non-granting teacher contact requests,
 *      first-guardian personal confirmation, and existing-parent approval for additional guardians (INV5)
 *   4. Reviewed household ownership transfer and closure cases (S1, B1)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dbSuiteSkip } from './helpers/db-gate.js';
import { assignConsumerPlan } from './helpers/plan.js';

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import('fastify')).default;
  const { createDb } = await import('@aivo/db');
  const { initKeys } = await import('@aivo/security');
  const { registerAdultJourneyRoutes } = await import('../src/routes/adult-journeys.js');
  const { registerParentDashboardRoutes } = await import('../src/routes/parent-dashboard.js');
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerAdultJourneyRoutes(app);
  await registerParentDashboardRoutes(app);
  await app.ready();
  return { app, db };
}

async function teardown(app: any, db: any) {
  await app.close();
  try {
    await (db as any).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore */
  }
}

async function bearer(claims: Record<string, unknown>) {
  const { signJWT } = await import('@aivo/security');
  return `Bearer ${await signJWT(claims, '15m')}`;
}

test(
  'adult-journeys: onboarding, settings, equal verified-parent team authority, and direct-owner read revocation',
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    try {
      const { tenants, users, verifyParentOwnership, learners } = await import('@aivo/db');
      const { eq } = await import('drizzle-orm');
      const stamp = Date.now();
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `aj-family-${stamp}`, type: 'B2C_FAMILY' } as any)
        .returning();

      const mkUser = async (role: string, name: string, verified = true) => {
        const [u] = await db
          .insert(users)
          .values({
            tenantId: tenant.id,
            name,
            role,
            email: `${name.toLowerCase().replace(/\s+/g, '-')}-${stamp}@test.local`,
            emailVerified: verified,
          } as any)
          .returning();
        return u as { id: string; email: string; name: string };
      };

      const parentA = await mkUser('PARENT', 'Parent Alpha', true);
      const parentB = await mkUser('PARENT', 'Parent Beta', true);
      const caregiver = await mkUser('CAREGIVER', 'Caregiver Gamma', true);
      const unverified = await mkUser('PARENT', 'Unverified Delta', false);

      const authA = await bearer({ sub: parentA.id, tenantId: tenant.id, role: 'PARENT', email: parentA.email });
      const authB = await bearer({ sub: parentB.id, tenantId: tenant.id, role: 'PARENT', email: parentB.email });
      const authC = await bearer({ sub: caregiver.id, tenantId: tenant.id, role: 'CAREGIVER', email: caregiver.email });
      const authU = await bearer({ sub: unverified.id, tenantId: tenant.id, role: 'PARENT', email: unverified.email });

      // 1. Unverified account cannot onboard
      const unvRes = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/onboarding',
        headers: { authorization: authU },
        payload: { learnerName: 'Blocked Kid', declared: true },
      });
      assert.equal(unvRes.statusCode, 403);
      assert.equal(unvRes.json().code, 'policy.denied_email_unverified');

      // 2. Parent A creates family learner via A2 onboarding (no billing required!)
      const obRes = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/onboarding',
        headers: { authorization: authA },
        payload: { learnerName: 'Mina Family', declared: true },
      });
      assert.equal(obRes.statusCode, 200);
      assert.equal(obRes.headers['cache-control'], 'private, no-store');
      const learnerId = obRes.json().learnerId as string;
      const parentAMembershipId = obRes.json().membershipId as string;
      assert.ok(learnerId && parentAMembershipId);
      // Premium: caregiver and co-parent seats exist (Free has no caregiver seat).
      await assignConsumerPlan(db, { learnerId, tenantId: tenant.id, accountOwnerId: parentA.id, planId: 'premium' });

      // 3. Personal settings (S1) persist with revision CAS
      const s1 = await app.inject({
        method: 'PUT',
        url: '/api/family/adult-journeys/settings',
        headers: { authorization: authA },
        payload: { email: false, push: true, revision: '1' },
      });
      assert.equal(s1.statusCode, 200);
      assert.equal(s1.json().email, false);
      assert.equal(s1.json().push, true);
      const staleSettings = await app.inject({
        method: 'PUT',
        url: '/api/family/adult-journeys/settings',
        headers: { authorization: authA },
        payload: { email: true, push: true, revision: '99' },
      });
      assert.equal(staleSettings.statusCode, 409);

      // 4. Parent A invites Caregiver + Second Parent
      const cgInv = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${learnerId}/invitations`,
        headers: { authorization: authA },
        payload: {
          source: 'family',
          flow: 'parent-caregiver',
          recipientEmail: caregiver.email,
          scopes: ['progress', 'observations'],
          duration: '90-days',
          operationId: 'op-cg-1',
        },
      });
      assert.equal(cgInv.statusCode, 200);
      const cgInvData = cgInv.json();

      // Caregiver resolves & accepts
      const cgResolved = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/invitations/resolve',
        headers: { authorization: authC },
        payload: { token: cgInvData.token },
      });
      assert.equal(cgResolved.statusCode, 200);
      assert.equal(cgResolved.json().subject.source, 'family');

      // Wrong account cannot resolve caregiver's token
      const wrongResolve = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/invitations/resolve',
        headers: { authorization: authB },
        payload: { token: cgInvData.token },
      });
      assert.equal(wrongResolve.statusCode, 404);

      const cgAccept = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/invitations/${cgInvData.recordId}/accept`,
        headers: { authorization: authC },
        payload: { revision: cgInvData.revision, token: cgInvData.token },
      });
      assert.equal(cgAccept.statusCode, 200);
      const cgMemberId = cgAccept.json().membershipId as string;

      // Parent A invites Parent B as ordinary second parent first
      const p2Inv = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${learnerId}/invitations`,
        headers: { authorization: authA },
        payload: {
          source: 'family',
          flow: 'parent-second',
          recipientEmail: parentB.email,
          scopes: ['progress', 'messages'],
          operationId: 'op-p2-1',
        },
      });
      assert.equal(p2Inv.statusCode, 200);
      const p2Accept = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/invitations/${p2Inv.json().recordId}/accept`,
        headers: { authorization: authB },
        payload: { revision: p2Inv.json().revision, token: p2Inv.json().token },
      });
      assert.equal(p2Accept.statusCode, 200);
      const p2OrdinaryId = p2Accept.json().membershipId as string;

      // Ordinary co-parent seat CANNOT manage the team or self-promote!
      const ordTeam = await app.inject({
        method: 'GET',
        url: `/api/family/adult-journeys/learners/${learnerId}/team?source=family`,
        headers: { authorization: authB },
      });
      assert.equal(ordTeam.statusCode, 403);
      const selfPromote = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${p2OrdinaryId}/parent-authority`,
        headers: { authorization: authB },
        payload: { source: 'family', revision: '1', step: 'confirm' },
      });
      assert.equal(selfPromote.statusCode, 403);

      // Parent A promotes Parent B to verified parent
      const reqProof = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${p2OrdinaryId}/parent-authority`,
        headers: { authorization: authA },
        payload: { source: 'family', revision: '1', step: 'request' },
      });
      assert.equal(reqProof.statusCode, 200);
      const confirmProof = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${p2OrdinaryId}/parent-authority`,
        headers: { authorization: authA },
        payload: { source: 'family', revision: reqProof.json().revision, step: 'confirm' },
      });
      assert.equal(confirmProof.statusCode, 200);

      // Equal verified-parent parity: Parent B updates & removes the Caregiver grant that Parent A issued!
      const bTeam = await app.inject({
        method: 'GET',
        url: `/api/family/adult-journeys/learners/${learnerId}/team?source=family`,
        headers: { authorization: authB },
      });
      assert.equal(bTeam.statusCode, 200);
      const cgRow = bTeam.json().members.find((m: any) => m.recordId === cgMemberId);
      assert.ok(cgRow);

      const bUpdateCg = await app.inject({
        method: 'PATCH',
        url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${cgMemberId}`,
        headers: { authorization: authB },
        payload: { source: 'family', scopes: ['progress'], duration: '30-days', revision: cgRow.revision },
      });
      assert.equal(bUpdateCg.statusCode, 200);

      const bRemoveCg = await app.inject({
        method: 'DELETE',
        url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${cgMemberId}`,
        headers: { authorization: authB },
        payload: { source: 'family', revision: bUpdateCg.json().revision },
      });
      assert.equal(bRemoveCg.statusCode, 200);

      // Replaying caregiver's old invitation cannot revive revoked membership
      const replay = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/invitations/${cgInvData.recordId}/accept`,
        headers: { authorization: authC },
        payload: { revision: cgInvData.revision, token: cgInvData.token },
      });
      assert.equal(replay.statusCode, 409);

      // Parent B removes Parent A (former owner) from family product membership
      const rmA = await app.inject({
        method: 'DELETE',
        url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${parentAMembershipId}`,
        headers: { authorization: authB },
        payload: { source: 'family', revision: '1' },
      });
      assert.equal(rmA.statusCode, 200);

      // Sole remaining verified parent (Parent B) CANNOT be directly removed!
      const rmSoleB = await app.inject({
        method: 'DELETE',
        url: `/api/family/adult-journeys/learners/${learnerId}/memberships/${confirmProof.json().recordId}`,
        headers: { authorization: authB },
        payload: { source: 'family', revision: '1' },
      });
      assert.equal(rmSoleB.statusCode, 409);
      assert.equal(rmSoleB.json().code, 'sole_verified_parent_requires_review');

      // CRITICAL: learners.parent_id STILL points at Parent A (simulating continuing billing/owner row),
      // yet BOTH verifyParentOwnership AND GET /api/family/activity-feed/:parentId MUST deny/exclude Parent A!
      const [learnerCheck] = await db.select({ parentId: learners.parentId }).from(learners).where(eq(learners.id, learnerId));
      assert.equal(learnerCheck.parentId, parentA.id);
      assert.equal(await verifyParentOwnership(db, tenant.id, parentA.id, learnerId), false);
      assert.equal(await verifyParentOwnership(db, tenant.id, parentB.id, learnerId), true);

      const feedA = await app.inject({
        method: 'GET',
        url: `/api/family/activity-feed/${parentA.id}`,
        headers: { authorization: authA },
      });
      assert.equal(feedA.statusCode, 200);
      assert.equal(
        feedA.json().learners.some((l: any) => l.id === learnerId),
        false,
        'Removed parent must not see learner on direct-owner activity feed',
      );

      const feedB = await app.inject({
        method: 'GET',
        url: `/api/family/activity-feed/${parentB.id}`,
        headers: { authorization: authB },
      });
      assert.equal(feedB.statusCode, 200);
      assert.equal(
        feedB.json().learners.some((l: any) => l.id === learnerId),
        true,
        'Surviving verified parent must see learner on activity feed',
      );

      // Removed parent sees AC3 ended-relationship marker and 0 active contexts
      const ctxA = await app.inject({
        method: 'GET',
        url: '/api/family/adult-journeys/contexts',
        headers: { authorization: authA },
      });
      assert.equal(ctxA.statusCode, 200);
      assert.equal(ctxA.json().contexts.length, 0);
      assert.equal(ctxA.json().hasEndedRelationships, true);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  'adult-journeys: district guardian roster confirmation (first guardian + second guardian parent approval) & ownership review',
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    try {
      const { tenants, schools, users, learners, classrooms, classroomEnrollments, verifiedParentMemberships } =
        await import('@aivo/db');
      const { eq } = await import('drizzle-orm');
      const stamp = Date.now();
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `aj-district-${stamp}`, type: 'B2B_DISTRICT' } as any)
        .returning();
      const [school] = await db
        .insert(schools)
        .values({ tenantId: tenant.id, name: `Ridge ${stamp}`, status: 'active' } as any)
        .returning();

      const mkUser = async (role: string, name: string) => {
        const [u] = await db
          .insert(users)
          .values({
            tenantId: tenant.id,
            name,
            role,
            email: `${name.toLowerCase().replace(/\s+/g, '-')}-${stamp}@district.local`,
            emailVerified: true,
          } as any)
          .returning();
        return u as { id: string; email: string; name: string };
      };

      const admin = await mkUser('DISTRICT_ADMIN', 'District Admin');
      const reviewer = await mkUser('PLATFORM_ADMIN', 'Platform Reviewer');
      const teacher = await mkUser('TEACHER', 'Classroom Teacher');
      const strangerTeacher = await mkUser('TEACHER', 'Other Teacher');
      const guardian1 = await mkUser('PARENT', 'Guardian One');
      const guardian2 = await mkUser('PARENT', 'Guardian Two');
      const learnerUser = await mkUser('LEARNER', 'District Student');

      const [student] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: learnerUser.id,
          parentId: admin.id,
          schoolId: school.id,
          name: 'District Student',
        } as any)
        .returning();
      const [room] = await db
        .insert(classrooms)
        .values({ tenantId: tenant.id, schoolId: school.id, teacherId: teacher.id, name: 'Room 101' } as any)
        .returning();
      await db.insert(classroomEnrollments).values({ classroomId: room.id, learnerId: student.id } as any);

      const authAdmin = await bearer({ sub: admin.id, tenantId: tenant.id, role: 'DISTRICT_ADMIN', email: admin.email });
      const authReviewer = await bearer({ sub: reviewer.id, tenantId: tenant.id, role: 'PLATFORM_ADMIN', email: reviewer.email });
      const authTeacher = await bearer({ sub: teacher.id, tenantId: tenant.id, role: 'TEACHER', email: teacher.email });
      const authStranger = await bearer({ sub: strangerTeacher.id, tenantId: tenant.id, role: 'TEACHER', email: strangerTeacher.email });
      const authG1 = await bearer({ sub: guardian1.id, tenantId: tenant.id, role: 'PARENT', email: guardian1.email });
      const authG2 = await bearer({ sub: guardian2.id, tenantId: tenant.id, role: 'PARENT', email: guardian2.email });

      // Non-roster teacher cannot send guardian contact request
      const badTeacherReq = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${student.id}/guardian-requests`,
        headers: { authorization: authStranger },
        payload: { recipientEmail: guardian1.email },
      });
      assert.equal(badTeacherReq.statusCode, 403);

      // Roster teacher sends non-granting contact request to Guardian 1
      const req1 = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${student.id}/guardian-requests`,
        headers: { authorization: authTeacher },
        payload: { recipientEmail: guardian1.email, operationId: 'g-req-1' },
      });
      assert.equal(req1.statusCode, 200);
      const req1Data = req1.json();

      // Without authoritative SIS roster record, resolve stays REDACTED and confirm fails with 409!
      const preResolve = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/invitations/resolve',
        headers: { authorization: authG1 },
        payload: { token: req1Data.token },
      });
      assert.equal(preResolve.statusCode, 200);
      assert.equal(preResolve.json().roster, 'unavailable');
      assert.equal(preResolve.json().subject, undefined);

      const preConfirm = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/guardian-requests/${req1Data.recordId}/confirm`,
        headers: { authorization: authG1 },
        payload: { revision: req1Data.revision, token: req1Data.token },
      });
      assert.equal(preConfirm.statusCode, 409);
      assert.equal(preConfirm.json().code, 'guardian_roster_source_required');

      // Teacher cannot forge SIS roster import
      const forgedImport = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/district/guardian-roster/import',
        headers: { authorization: authTeacher },
        payload: {
          schoolId: school.id,
          learnerId: student.id,
          guardianEmail: guardian1.email,
          rosterRevision: 'sis-1',
          validUntil: new Date(Date.now() + 3600_000).toISOString(),
        },
      });
      assert.equal(forgedImport.statusCode, 403);

      // District admin imports authoritative SIS guardian contact for Guardian 1
      const imp1 = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/district/guardian-roster/import',
        headers: { authorization: authAdmin },
        payload: {
          schoolId: school.id,
          learnerId: student.id,
          guardianEmail: guardian1.email,
          rosterRevision: 'sis-rev-1',
          validUntil: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      assert.equal(imp1.statusCode, 200);

      // Guardian 1 now sees matching verified contact + first-parent and personally confirms!
      const matchResolve1 = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/invitations/resolve',
        headers: { authorization: authG1 },
        payload: { token: req1Data.token },
      });
      assert.equal(matchResolve1.statusCode, 200);
      assert.equal(matchResolve1.json().roster, 'matching-verified-contact');
      assert.equal(matchResolve1.json().parentDecision, 'first-parent');
      assert.equal(matchResolve1.json().subject.learnerId, student.id);

      const confirm1 = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/guardian-requests/${req1Data.recordId}/confirm`,
        headers: { authorization: authG1 },
        payload: { revision: req1Data.revision, rosterRevision: 'sis-rev-1', token: req1Data.token },
      });
      assert.equal(confirm1.statusCode, 200);
      assert.equal(confirm1.json().verifiedParent, true);
      assert.equal(confirm1.json().source, 'district');

      // Additional guardian (Guardian 2): import SIS contact + teacher sends request
      await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/district/guardian-roster/import',
        headers: { authorization: authAdmin },
        payload: {
          schoolId: school.id,
          learnerId: student.id,
          guardianEmail: guardian2.email,
          rosterRevision: 'sis-rev-2',
          validUntil: new Date(Date.now() + 86_400_000).toISOString(),
        },
      });
      const req2 = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${student.id}/guardian-requests`,
        headers: { authorization: authTeacher },
        payload: { recipientEmail: guardian2.email, operationId: 'g-req-2' },
      });
      assert.equal(req2.statusCode, 200);
      const req2Data = req2.json();

      // Guardian 2 is blocked until existing verified parent (Guardian 1) approves!
      const g2Resolve = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/invitations/resolve',
        headers: { authorization: authG2 },
        payload: { token: req2Data.token },
      });
      assert.equal(g2Resolve.statusCode, 200);
      assert.equal(g2Resolve.json().parentDecision, 'awaiting-current-parent');

      const blockedG2Confirm = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/guardian-requests/${req2Data.recordId}/confirm`,
        headers: { authorization: authG2 },
        payload: { revision: req2Data.revision, token: req2Data.token },
      });
      assert.equal(blockedG2Confirm.statusCode, 403);
      assert.equal(blockedG2Confirm.json().code, 'current_parent_approval_required');

      // Guardian 1 approves Guardian 2 nominee
      const approveG2 = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/learners/${student.id}/guardian-requests/${req2Data.recordId}/decision`,
        headers: { authorization: authG1 },
        payload: { decision: 'approve', revision: req2Data.revision },
      });
      assert.equal(approveG2.statusCode, 200);

      // Guardian 2 confirms with updated revision -> verified district parent!
      const confirm2 = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/guardian-requests/${req2Data.recordId}/confirm`,
        headers: { authorization: authG2 },
        payload: { revision: approveG2.json().revision, token: req2Data.token },
      });
      assert.equal(confirm2.statusCode, 200);
      assert.equal(confirm2.json().verifiedParent, true);

      // ── Reviewed household ownership transfer (S1, B1) ──
      // Create two family learners owned by Guardian 1; verify Guardian 2 on only the first initially.
      const ob1 = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/onboarding',
        headers: { authorization: authG1 },
        payload: { learnerName: 'Child One', declared: true },
      });
      const ob2 = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/onboarding',
        headers: { authorization: authG1 },
        payload: { learnerName: 'Child Two', declared: true },
      });
      const child1 = ob1.json().learnerId as string;
      const child2 = ob2.json().learnerId as string;

      await db.insert(verifiedParentMemberships).values({
        tenantId: tenant.id,
        learnerId: child1,
        userId: guardian2.id,
        source: 'family',
        authorityBasis: 'verified_parent_promotion',
        status: 'active',
        grantedBy: guardian1.id,
      });

      const ownState = await app.inject({
        method: 'GET',
        url: '/api/family/adult-journeys/ownership',
        headers: { authorization: authG1 },
      });
      assert.equal(ownState.statusCode, 200);
      assert.equal(ownState.json().canRequestOwnershipChange, true);
      const succ = ownState.json().successors.find((s: any) => s.id === guardian2.id);
      assert.equal(succ.verifiedForAllLearners, false);

      // Submit transfer review case — learners.parent_id MUST stay Guardian 1 while pending!
      const transferCase = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/ownership/cases',
        headers: { authorization: authG1 },
        payload: { kind: 'transfer', successorId: guardian2.id, confirmed: true },
      });
      assert.equal(transferCase.statusCode, 200);
      const caseId = transferCase.json().id as string;

      // Reviewer cannot approve transfer until Guardian 2 is verified for ALL affected children!
      const earlyApprove = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/ownership/cases/${caseId}/decide`,
        headers: { authorization: authReviewer },
        payload: { decision: 'approve', revision: '1' },
      });
      assert.equal(earlyApprove.statusCode, 409);
      assert.equal(earlyApprove.json().code, 'successor_not_verified_for_all_learners');

      // Verify Guardian 2 on Child Two as well, then reviewer approves transfer -> ownership moves atomically!
      await db.insert(verifiedParentMemberships).values({
        tenantId: tenant.id,
        learnerId: child2,
        userId: guardian2.id,
        source: 'family',
        authorityBasis: 'verified_parent_promotion',
        status: 'active',
        grantedBy: guardian1.id,
      });

      const approved = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/ownership/cases/${caseId}/decide`,
        headers: { authorization: authReviewer },
        payload: { decision: 'approve', revision: '1', note: 'Verified successor across all learners.' },
      });
      assert.equal(approved.statusCode, 200);
      assert.equal(approved.json().status, 'approved');

      const [c1Row] = await db.select({ parentId: learners.parentId }).from(learners).where(eq(learners.id, child1));
      const [c2Row] = await db.select({ parentId: learners.parentId }).from(learners).where(eq(learners.id, child2));
      assert.equal(c1Row.parentId, guardian2.id);
      assert.equal(c2Row.parentId, guardian2.id);

      // Closure case submit & cancel by new owner (Guardian 2)
      const closureCase = await app.inject({
        method: 'POST',
        url: '/api/family/adult-journeys/ownership/cases',
        headers: { authorization: authG2 },
        payload: { kind: 'closure', confirmed: true },
      });
      assert.equal(closureCase.statusCode, 200);
      const cancelClosure = await app.inject({
        method: 'POST',
        url: `/api/family/adult-journeys/ownership/cases/${closureCase.json().id}/cancel`,
        headers: { authorization: authG2 },
        payload: { revision: '1' },
      });
      assert.equal(cancelClosure.statusCode, 200);
      assert.equal(cancelClosure.json().status, 'canceled');
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  'adult-journeys: account denials carry distinct codes (unverified email vs unusable account) with unchanged statuses',
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    try {
      const crypto = await import('node:crypto');
      const { tenants, users } = await import('@aivo/db');
      const stamp = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `aj-denials-${stamp}`, type: 'B2C_FAMILY' } as any)
        .returning();
      const mkUser = async (name: string, email: string | null, verified: boolean) => {
        const [u] = await db
          .insert(users)
          .values({ tenantId: tenant.id, name, role: 'CAREGIVER', email, emailVerified: verified } as any)
          .returning();
        return u as { id: string };
      };
      const verified = await mkUser('Verified', `verified-${stamp}@test.local`, true);
      const unverified = await mkUser('Unverified', `unverified-${stamp}@test.local`, false);
      const noEmail = await mkUser('No Email', null, true);
      const auth = (sub: string, email: string) =>
        bearer({ sub, tenantId: tenant.id, role: 'CAREGIVER', email });

      const resolve = async (authorization: string) =>
        app.inject({
          method: 'POST',
          url: '/api/family/adult-journeys/invitations/resolve',
          headers: { authorization },
          payload: { token: crypto.randomBytes(24).toString('base64url') },
        });
      const contexts = async (authorization: string) =>
        app.inject({ method: 'GET', url: '/api/family/adult-journeys/contexts', headers: { authorization } });

      // The only case verifying an email can fix keeps the verification code.
      for (const call of [resolve, contexts]) {
        const res = await call(await auth(unverified.id, `unverified-${stamp}@test.local`));
        assert.equal(res.statusCode, 403, res.body);
        assert.equal(res.json().code, 'policy.denied_email_unverified');
      }

      // No email on the account, or no visible account at all: same 403, own code.
      const unusable = [
        await auth(noEmail.id, `no-email-${stamp}@test.local`),
        await auth(crypto.randomUUID(), `ghost-${stamp}@test.local`),
      ];
      for (const authorization of unusable) {
        for (const call of [resolve, contexts]) {
          const res = await call(authorization);
          assert.equal(res.statusCode, 403, res.body);
          assert.equal(res.json().code, 'account_unavailable', res.body);
        }
      }

      // A verified account gets past the account check: a token nobody holds
      // is the resolver's own not-found, not an account denial.
      const found = await resolve(await auth(verified.id, `verified-${stamp}@test.local`));
      assert.notEqual(found.statusCode, 403, found.body);
      assert.ok(
        !['policy.denied_email_unverified', 'account_unavailable'].includes(found.json().code),
        found.body,
      );

      // The read-only onboarding view keeps its 200 verification-pending answer.
      for (const authorization of [await auth(unverified.id, `unverified-${stamp}@test.local`), unusable[0]]) {
        const res = await app.inject({
          method: 'GET',
          url: '/api/family/adult-journeys/onboarding',
          headers: { authorization },
        });
        assert.equal(res.statusCode, 200, res.body);
        assert.equal(res.json().state, 'verification-pending');
      }
    } finally {
      await teardown(app, db);
    }
  },
);
