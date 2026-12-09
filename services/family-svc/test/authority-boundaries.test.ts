import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, type TestContext } from 'node:test';
import { eq, sql } from 'drizzle-orm';
import { dbSuiteSkip } from './helpers/db-gate.js';

const skip = dbSuiteSkip();

async function fixture(t: TestContext, type: 'B2C_FAMILY' | 'B2B_DISTRICT') {
  const tables = await import('@aivo/db');
  const service = await import('../src/lib/adult-journeys.js');
  const db = tables.createDb(process.env.DATABASE_URL!);
  t.after(async () => { await db.$client.end({ timeout: 2 }); });
  const [tenant] = await db.insert(tables.tenants).values({ name: randomUUID(), type }).returning();
  const tenantId = tenant.id;
  async function user(role: 'PARENT' | 'TEACHER' | 'DISTRICT_ADMIN' | 'LEARNER') {
    const email = randomUUID() + '@example.test';
    const [row] = await db.insert(tables.users).values({
      tenantId, role, name: role, email, emailVerified: true,
    }).returning();
    return { tenantId, sub: row.id, role, email };
  }
  return { db, tables, service, tenantId, user };
}

test('co-parent proof must precede confirmation and cannot carry over to a restored seat', { skip }, async (t) => {
  const { db, tables, service: api, user } = await fixture(t, 'B2C_FAMILY');
  const owner = await user('PARENT');
  const invited = await user('PARENT');
  const onboard = await api.requestFamilyOnboarding(db, owner, { learnerName: 'Family learner', declared: true });
  assert.ok(onboard.ok);
  const { learnerId } = onboard.value;
  async function accept() {
    const issued = await api.issueFamilyInvitation(db, owner, learnerId, 'family', {
      recipientEmail: invited.email, flow: 'parent-second', scopes: ['progress'],
    });
    assert.ok(issued.ok && issued.value.receipt === 'created' && issued.value.token);
    const { recordId, revision, token } = issued.value;
    const resend = await api.resendFamilyInvitation(db, owner, recordId, revision);
    assert.ok(resend.ok);
    const old = await api.acceptAdultInvitation(db, invited, recordId, { revision: resend.value.revision, token });
    assert.ok(!old.ok && old.code === 'rotated_token');
    const result = await api.acceptAdultInvitation(db, invited, recordId, resend.value);
    assert.ok(result.ok);
    return result.value.membershipId;
  }

  const member = await accept();
  const promote = (id: string, revision: string, step: 'request' | 'confirm') =>
    api.promoteSecondParentAuthority(db, owner, learnerId, 'family', id, revision, step);
  const bypass = await promote(member, '1', 'confirm');
  assert.ok(!bypass.ok && bypass.status === 409 && bypass.code === 'parent_proof_required');
  const denied = await api.readLearnerFamilyTeam(db, invited, learnerId, 'family');
  assert.ok(!denied.ok && denied.status === 403);
  const proof = await promote(member, '1', 'request');
  assert.ok(proof.ok);
  const stale = await promote(member, '1', 'confirm');
  assert.ok(!stale.ok && stale.code === 'stale_revision');
  const confirmed = await promote(member, proof.value.revision, 'confirm');
  assert.ok(confirmed.ok);
  const [learner] = await db.select().from(tables.learners).where(eq(tables.learners.id, learnerId));
  assert.equal(learner.parentId, owner.sub, 'the proof process does not transfer household ownership');
  const removed = await api.removeTeamMembership(
    db, owner, learnerId, 'family', confirmed.value.recordId, confirmed.value.revision,
  );
  assert.ok(removed.ok);
  const restored = await accept();
  assert.notEqual(restored, member);
  const staleProof = await promote(restored, '1', 'confirm');
  assert.ok(!staleProof.ok && staleProof.code === 'parent_proof_required');
  const team = await api.readLearnerFamilyTeam(db, invited, learnerId, 'family');
  assert.ok(!team.ok && team.status === 403);
});

async function district(t: TestContext) {
  const ctx = await fixture(t, 'B2B_DISTRICT');
  const { db, tables, user, tenantId } = ctx;
  const admin = await user('DISTRICT_ADMIN');
  const teacher = await user('TEACHER');
  const guardian = await user('PARENT');
  const student = await user('LEARNER');
  const [school, other] = await db.insert(tables.schools).values(
    ['North', 'South'].map((name) => ({ tenantId, name, status: 'active' })),
  ).returning();
  const [learner] = await db.insert(tables.learners).values({
    tenantId, name: 'School learner', schoolId: school.id, parentId: admin.sub, userId: student.sub,
  }).returning();
  async function enroll(schoolId: string, teacherId: string) {
    const [room] = await db.insert(tables.classrooms).values({ tenantId, schoolId, teacherId, name: 'Room' }).returning();
    const [seat] = await db.insert(tables.classroomEnrollments).values({ classroomId: room.id, learnerId: learner.id }).returning();
    return seat;
  }
  const seat = await enroll(school.id, teacher.sub);
  const sent = await ctx.service.createTeacherGuardianContactRequest(db, teacher, learner.id, { recipientEmail: guardian.email });
  assert.ok(sent.ok && sent.value.receipt === 'created' && sent.value.token);
  return { ...ctx, admin, teacher, guardian, school, other, learner, enroll, seat, request: sent.value };
}

test('a classroom assignment at another school cannot inspect or modify a guardian request', { skip }, async (t) => {
  const { db, service: api, user, enroll, other, request, learner, guardian } = await district(t);
  const foreignTeacher = await user('TEACHER');
  await enroll(other.id, foreignTeacher.sub);
  const send = await api.createTeacherGuardianContactRequest(db, foreignTeacher, learner.id, { recipientEmail: guardian.email });
  assert.ok(!send.ok && send.status === 403);
  const read = await api.readInvitationActivity(db, foreignTeacher, request.recordId);
  assert.ok(!read.ok && read.status === 403);
  for (const action of ['resend', 'withdraw'] as const) {
    const change = await api.updateTeacherGuardianContactRequest(db, foreignTeacher, request.recordId, action, request.revision);
    assert.ok(!change.ok && change.status === 403);
  }
});

test('a removed enrollment cannot disclose a learner or grant a parent seat after another assignment starts', { skip }, async (t) => {
  const { db, tables, service: api, teacher, guardian, request, learner, school, admin, seat, enroll } = await district(t);
  const imported = await api.importDistrictGuardianRosterContact(db, admin, {
    schoolId: school.id, learnerId: learner.id, guardianEmail: guardian.email,
    rosterRevision: 'sis-1', validUntil: new Date(Date.now() + 3_600_000).toISOString(),
  });
  assert.ok(imported.ok);
  const before = await api.resolveAdultInvitation(db, guardian, { token: request.token });
  assert.ok(before.ok && before.value.subject?.learnerId === learner.id);
  await db.update(tables.classroomEnrollments).set({ removedAt: new Date() }).where(eq(tables.classroomEnrollments.id, seat.id));
  await enroll(school.id, teacher.sub);
  const staleRead = await api.readInvitationActivity(db, teacher, request.recordId);
  assert.ok(!staleRead.ok && staleRead.status === 403);
  const resend = await api.updateTeacherGuardianContactRequest(db, teacher, request.recordId, 'resend', request.revision);
  assert.ok(!resend.ok && resend.status === 403);
  const after = await api.resolveAdultInvitation(db, guardian, { token: request.token });
  assert.ok(after.ok && !after.value.subject);
  const confirm = await api.confirmDistrictGuardianRequest(db, guardian, request.recordId, {
    revision: request.revision, token: request.token, rosterRevision: 'sis-1',
  });
  assert.ok(!confirm.ok && confirm.code === 'guardian_roster_source_required');
  const [grant] = await db.select().from(tables.verifiedParentMemberships).where(eq(tables.verifiedParentMemberships.learnerId, learner.id));
  assert.equal(grant, undefined);
});

test('the current school can review and rotate a request, but a future assignment cannot act', { skip }, async (t) => {
  const { db, tables, service: api, teacher, guardian, request, learner, school, user, enroll } = await district(t);
  const view = await api.readInvitationActivity(db, teacher, request.recordId);
  assert.ok(view.ok && view.value.recordId === request.recordId);
  const resend = await api.updateTeacherGuardianContactRequest(db, teacher, request.recordId, 'resend', request.revision);
  assert.ok(resend.ok);
  const substitute = await user('TEACHER');
  const future = await enroll(school.id, substitute.sub);
  await db.update(tables.classroomEnrollments)
    .set({ enrolledAt: new Date(Date.now() + 3_600_000) }).where(eq(tables.classroomEnrollments.id, future.id));
  const start = await api.createTeacherGuardianContactRequest(db, substitute, learner.id, { recipientEmail: guardian.email });
  assert.ok(!start.ok && start.status === 403);
  const withdraw = await api.updateTeacherGuardianContactRequest(db, teacher, request.recordId, 'withdraw', resend.value.revision);
  assert.ok(withdraw.ok);
});

test('concurrent first guardians cannot both bypass current-parent approval', { skip }, async (t) => {
  const { db, tables, service: api, user, guardian, admin, school, learner, teacher, request } = await district(t);
  const other = await user('PARENT');
  const sent = await api.createTeacherGuardianContactRequest(db, teacher, learner.id, { recipientEmail: other.email });
  assert.ok(sent.ok && sent.value.receipt === 'created' && sent.value.token);
  const secondRequest = sent.value;
  for (const parent of [guardian, other]) {
    const result = await api.importDistrictGuardianRosterContact(db, admin, {
      schoolId: school.id, learnerId: learner.id, guardianEmail: parent.email,
      rosterRevision: 'sis-1', validUntil: new Date(Date.now() + 3_600_000).toISOString(),
    });
    assert.ok(result.ok);
  }

  // Keep the first approval uncommitted on its own connection. The other
  // connection must wait for that claim, then see an existing parent.
  const otherDb = tables.createDb(process.env.DATABASE_URL!, { max: 1 });
  t.after(async () => { await otherDb.$client.end({ timeout: 2 }); });
  const [competitor] = await otherDb.execute(sql`SELECT pg_backend_pid() AS pid`);
  let pending!: ReturnType<typeof api.confirmDistrictGuardianRequest>;
  await db.transaction(async (tx) => {
    const first = await api.confirmDistrictGuardianRequest(tx as unknown as typeof db, guardian, request.recordId, request);
    assert.ok(first.ok);
    let finished = false;
    pending = api.confirmDistrictGuardianRequest(otherDb, other, secondRequest.recordId, secondRequest);
    pending.then(() => { finished = true; }, () => { finished = true; });
    // Wait for a real lock conflict or the competing request to finish.
    // A fixed sleep could make a slow runner pass without any overlap.
    const deadline = Date.now() + 5000;
    while (!finished) {
      const [row] = await tx.execute(sql`
        SELECT pg_backend_pid() = ANY(pg_blocking_pids(${competitor.pid}::int)) AS blocked
      `);
      if (row.blocked) break;
      assert.ok(Date.now() < deadline, 'second confirmation never reached the contention point');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  });
  const result = await pending;
  assert.equal(result.ok, false, 'a second guardian was granted independent authority without approval');
  assert.equal(result.status, 403);
  assert.equal(result.code, 'current_parent_approval_required');
  const members = await db.select().from(tables.verifiedParentMemberships)
    .where(eq(tables.verifiedParentMemberships.learnerId, learner.id));
  assert.deepEqual(members.map((m) => m.userId), [guardian.sub]);
  const [invite] = await db.select().from(tables.adultGuardianContactRequests)
    .where(eq(tables.adultGuardianContactRequests.id, secondRequest.recordId));
  assert.equal(invite.status, 'pending');
  assert.equal(invite.membershipId, null);
});
