/**
 * Probe (verification only, not part of the repo). The parent Team page on
 * web (apps/web/src/app/parent/learners/[learnerId]/team/page.tsx) and native
 * (apps/mobile/src/screens/CareTeam.tsx) share one client:
 *   invite  -> POST   /api/learners/:learnerId/team/{parents|teachers|caregivers|therapists}/invite
 *   list    -> GET    /api/family/collaboration/:learnerId/members
 *   remind  -> POST   /api/family/collaboration/invites/:kind/:id/resend      (kind = member.teamRole)
 *   remove  -> DELETE /api/family/collaboration/:learnerId/member/:id?memberType=:kind
 * This drives exactly those calls, in that order, against the real routes.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";

const REPO = "/home/user/AIVO-LEARNING-ENTERPRISE-READY";
const FS = `${REPO}/services/family-svc`;
const DRIZZLE = `${REPO}/node_modules/.pnpm/drizzle-orm@0.45.2_@electric-sql+pglite@0.2.17_gel@2.2.0_postgres@3.4.9/node_modules/drizzle-orm/index.js`;

let ctx: any = null;
async function boot() {
  if (ctx) return ctx;
  const Fastify = (await import(`${REPO}/node_modules/.pnpm/fastify@5.8.5/node_modules/fastify/fastify.js`)).default;
  const S: any = await import(`${REPO}/packages/db/dist/index.js`);
  const sec: any = await import(`${REPO}/packages/security/dist/index.js`);
  const bill: any = await import(`${REPO}/packages/billing-entitlements/dist/index.js`);
  const { sql } = await import(DRIZZLE);
  const { registerCollaborationRoutes } = await import(`${FS}/src/routes/collaboration.ts`);
  const { registerLearnerTeamRoutes } = await import(`${FS}/src/routes/learner-team.ts`);
  const { registerFamilyGoalsRoutes } = await import(`${FS}/src/routes/family-goals.ts`);
  await sec.initKeys();
  const db = S.createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await registerLearnerTeamRoutes(app);
  await registerFamilyGoalsRoutes(app);
  const { registerAccessGrantRoutes } = await import(`${FS}/src/routes/access-grants.ts`);
  await registerAccessGrantRoutes(app);
  await app.ready();
  ctx = { app, db, S, sec, sql, bill };
  return ctx;
}
after(async () => {
  if (ctx) {
    await ctx.app.close();
    await ctx.S.closeDb?.(ctx.db);
  }
});

let n = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${++n}`;

async function family(planId = "premium") {
  const { db, S, sec, bill } = await boot();
  const [t] = await db.insert(S.tenants).values({ name: uniq("tp"), type: "B2C_FAMILY" }).returning();
  const [parent] = await db.insert(S.users).values({ tenantId: t.id, name: "Primary Parent", role: "PARENT", email: `${uniq("parent")}@test.local`, emailVerified: true }).returning();
  const [lu] = await db.insert(S.users).values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: `${uniq("kid")}@test.local` }).returning();
  const [learner] = await db.insert(S.learners).values({ tenantId: t.id, userId: lu.id, parentId: parent.id, name: "Kid" }).returning();
  await db.insert(S.learnerPlanAssignments).values({ learnerId: learner.id, tenantId: t.id, accountOwnerId: parent.id, planId, planVersion: bill.PLAN_CATALOG_VERSION, status: "active", sponsorshipType: "consumer" });
  const token = await sec.signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email }, "10m");
  return { tenantId: t.id, parentId: parent.id, learnerId: learner.id, auth: { authorization: `Bearer ${token}` } };
}
async function account(tenantId: string, role: string, email: string) {
  const { db, S, sec } = await boot();
  const [u] = await db.insert(S.users).values({ tenantId, name: `Invitee ${role}`, role, email, emailVerified: true }).returning();
  const token = await sec.signJWT({ sub: u.id, tenantId, role, email }, "10m");
  return { id: u.id, auth: { authorization: `Bearer ${token}` } };
}

test("A: remind and remove on an invited co-parent row, as the Team page sends them", async () => {
  const { app } = await boot();
  const fam = await family("premium");
  const email = `${uniq("coparent")}@test.local`;
  const inv = await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/parents/invite`, headers: fam.auth, payload: { email } });
  const members = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: fam.auth });
  const row = (members.json().parents ?? []).find((p: any) => p.parentEmail === email);
  const remind = await app.inject({ method: "POST", url: `/api/family/collaboration/invites/parent/${row?.id}/resend`, headers: fam.auth, payload: {} });
  const remove = await app.inject({ method: "DELETE", url: `/api/family/collaboration/${fam.learnerId}/member/${row?.id}?memberType=parent`, headers: fam.auth });
  const after = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: fam.auth });
  const rowAfter = (after.json().parents ?? []).find((p: any) => p.parentEmail === email);
  console.log(JSON.stringify({
    invite: inv.statusCode,
    listedRow: row && { memberType: row.memberType, status: row.status, isPrimary: row.isPrimary },
    remind: { http: remind.statusCode, body: remind.json() },
    remove: { http: remove.statusCode, body: remove.json() },
    rowAfter: rowAfter && { status: rowAfter.status },
  }, null, 2));
  assert.equal(inv.statusCode, 201);
  assert.equal(row?.status, "PENDING");
  assert.equal(remind.statusCode, 200, "Remind on an invited guardian must succeed");
  assert.equal(remove.statusCode, 200, "Remove on an invited guardian must succeed");
});

test("B: remove an accepted therapist who has recorded a session, as the Team page sends it", async () => {
  const { app, db, S, sql } = await boot();
  const fam = await family("premium");
  const email = `${uniq("therapist")}@test.local`;
  const inv = await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/therapists/invite`, headers: fam.auth, payload: { email } });
  const th = await account(fam.tenantId, "THERAPIST", email);
  const acc = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: th.auth, payload: { role: "therapist", learnerId: fam.learnerId } });
  const sess = await app.inject({ method: "POST", url: "/api/family/therapy-sessions", headers: th.auth, payload: { learnerId: fam.learnerId, outcome: "Worked on turn taking." } });
  const members = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: fam.auth });
  const row = (members.json().therapists ?? []).find((p: any) => p.therapistEmail === email);
  const [sessRow] = await db.select().from(S.therapySessions).where(sql`learner_id = ${fam.learnerId}`);
  const remove = await app.inject({ method: "DELETE", url: `/api/family/collaboration/${fam.learnerId}/member/${row?.id}?memberType=therapist`, headers: fam.auth });
  const [linkAfter] = await db.select().from(S.learnerTherapists).where(sql`id = ${row?.id}`);
  const connected = await app.inject({ method: "GET", url: "/api/family/collaboration/connected-learners", headers: th.auth });
  console.log(JSON.stringify({
    invite: inv.statusCode,
    accept: { http: acc.statusCode, body: acc.json() },
    sessionWrite: { http: sess.statusCode, body: sess.json(), therapistIdOnSession: sessRow?.therapistId ?? null, linkId: row?.id },
    remove: { http: remove.statusCode, body: remove.json() },
    linkAfterRemove: linkAfter ? { status: linkAfter.status, revokedAt: linkAfter.revokedAt ?? null } : null,
    therapistStillConnected: { http: connected.statusCode, learners: (connected.json() as any[]).map?.((l: any) => l.id) ?? connected.json() },
  }, null, 2));
  assert.equal(acc.json().count, 1);
  assert.equal(sess.statusCode, 200);
  assert.equal(remove.statusCode, 200, "Remove on a therapist with recorded sessions must succeed");
});

test("C: remove a pending teacher through the Team page route: is a revoke event mirrored for readiness?", async () => {
  const { app, db, sql } = await boot();
  const outboxFor = async (id: string) =>
    (await db.execute(sql`select event_type from adaptive_event_outbox where aggregate_id = ${id} order by created_at`)) as any[];
  // Team page route (legacy collaboration delete)
  const fam = await family("premium");
  const email = `${uniq("teacher")}@test.local`;
  await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/teachers/invite`, headers: fam.auth, payload: { email } });
  const m1 = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: fam.auth });
  const row = m1.json().teachers.find((p: any) => p.teacherEmail === email);
  const legacy = await app.inject({ method: "DELETE", url: `/api/family/collaboration/${fam.learnerId}/member/${row.id}?memberType=teacher`, headers: fam.auth });
  const legacyEvents = (await outboxFor(row.id)).map((r: any) => r.event_type);
  const m2 = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: fam.auth });
  const legacyRowAfter = m2.json().teachers.find((p: any) => p.teacherEmail === email) ?? null;
  // Canonical route (what the e2e suites drive)
  const fam2 = await family("premium");
  const email2 = `${uniq("teacher")}@test.local`;
  await app.inject({ method: "POST", url: `/api/learners/${fam2.learnerId}/team/teachers/invite`, headers: fam2.auth, payload: { email: email2 } });
  const m3 = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam2.learnerId}/members`, headers: fam2.auth });
  const row2 = m3.json().teachers.find((p: any) => p.teacherEmail === email2);
  const canonical = await app.inject({ method: "DELETE", url: `/api/learners/${fam2.learnerId}/team/members/${row2.id}`, headers: fam2.auth });
  const canonicalEvents = (await outboxFor(row2.id)).map((r: any) => r.event_type);
  console.log(JSON.stringify({
    teamPageRoute: { http: legacy.statusCode, rowAfter: legacyRowAfter && legacyRowAfter.status, outboxEvents: legacyEvents },
    canonicalRoute: { http: canonical.statusCode, outboxEvents: canonicalEvents },
  }, null, 2));
  assert.deepEqual(
    legacyEvents.filter((e: string) => /revok/i.test(e)).length,
    canonicalEvents.filter((e: string) => /revok/i.test(e)).length,
    "both removal routes must mirror the revoke to readiness",
  );
});

test("D: Remind (Team page resend) when the email service is unreachable", async () => {
  const { app } = await boot();
  const fam = await family("premium");
  const email = `${uniq("caregiver")}@test.local`;
  const inv = await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/caregivers/invite`, headers: fam.auth, payload: { email } });
  const m1 = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: fam.auth });
  const row = m1.json().caregivers.find((p: any) => p.caregiverEmail === email);
  const remind = await app.inject({ method: "POST", url: `/api/family/collaboration/invites/caregiver/${row.id}/resend`, headers: fam.auth, payload: {} });
  const canonical = await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/invitations/${row.id}/resend`, headers: fam.auth, payload: {} });
  console.log(JSON.stringify({
    inviteEmailDelivery: inv.json().emailDelivery,
    teamPageRemind: { http: remind.statusCode, body: remind.json() },
    canonicalResend: { http: canonical.statusCode, body: canonical.json() },
  }, null, 2));
  assert.ok(true);
});

test("E: what each invited role can read and write right after accepting", async () => {
  const { app } = await boot();
  const fam = await family("premium");
  const out: any = {};
  for (const [role, plural, acct] of [["teacher","teachers","TEACHER"],["caregiver","caregivers","CAREGIVER"],["therapist","therapists","THERAPIST"],["parent","parents","PARENT"]] as const) {
    const email = `${uniq(role)}@test.local`;
    const inv = await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/${plural}/invite`, headers: fam.auth, payload: { email } });
    const who = await account(fam.tenantId, acct, email);
    const before = await app.inject({ method: "GET", url: "/api/family/collaboration/connected-learners", headers: who.auth });
    const acc = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: who.auth, payload: { role, learnerId: fam.learnerId } });
    const connected = await app.inject({ method: "GET", url: "/api/family/collaboration/connected-learners", headers: who.auth });
    const brain = role === "parent" ? null : await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/brain/${role}`, headers: who.auth });
    const members = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: who.auth });
    const goalsRead = await app.inject({ method: "GET", url: `/api/family/therapy-goals?learnerId=${fam.learnerId}`, headers: who.auth });
    const sess = await app.inject({ method: "POST", url: "/api/family/therapy-sessions", headers: who.auth, payload: { learnerId: fam.learnerId, outcome: "note" } });
    const goal = await app.inject({ method: "POST", url: "/api/family/therapy-goals", headers: who.auth, payload: { learnerId: fam.learnerId, goalText: "goal" } });
    out[role] = {
      invite: inv.statusCode,
      connectedBeforeAccept: before.statusCode === 200 ? (before.json() as any[]).length : before.statusCode,
      accept: acc.json(),
      connectedAfterAccept: connected.statusCode === 200 ? (connected.json() as any[]).map((l: any) => Object.keys(l)) : { http: connected.statusCode, body: connected.json() },
      brainRead: brain && { http: brain.statusCode, keys: brain.statusCode === 200 ? Object.keys(brain.json()) : brain.json() },
      teamMembersRead: members.statusCode,
      therapyGoalsRead: goalsRead.statusCode,
      therapySessionWrite: { http: sess.statusCode, code: sess.json().code },
      therapyGoalWrite: { http: goal.statusCode, code: goal.json().code },
    };
  }
  const stranger = await account(fam.tenantId, "CAREGIVER", `${uniq("stranger")}@test.local`);
  const sBrain = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/brain/caregiver`, headers: stranger.auth });
  out.strangerBrainRead = sBrain.statusCode;
  console.log(JSON.stringify(out, null, 1));
});

test("F: Team page Remove on a therapist who holds the Clinical (full) grant and has recorded a session", async () => {
  const { app, db, S, sql } = await boot();
  const fam = await family("premium");
  const email = `${uniq("therapist")}@test.local`;
  const inv = await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/therapists/invite`, headers: fam.auth, payload: { email } });
  const th = await account(fam.tenantId, "THERAPIST", email);
  const acc = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: th.auth, payload: { role: "therapist", learnerId: fam.learnerId } });
  const grantInv = await app.inject({ method: "POST", url: `/api/access/learner/${fam.learnerId}/invite/therapist`, headers: fam.auth, payload: { email, preset: "therapist.clinical_full" } });
  const mine = await app.inject({ method: "GET", url: "/api/access/invitations/me", headers: th.auth });
  const invId = grantInv.json()?.invitation?.id ?? grantInv.json()?.id ?? (mine.json()?.invitations ?? [])[0]?.id;
  const grantAcc = await app.inject({ method: "POST", url: `/api/access/invitations/${invId}/accept`, headers: th.auth, payload: {} });
  const sess = await app.inject({ method: "POST", url: "/api/family/therapy-sessions", headers: th.auth, payload: { learnerId: fam.learnerId, outcome: "Worked on turn taking." } });
  const members = await app.inject({ method: "GET", url: `/api/family/collaboration/${fam.learnerId}/members`, headers: fam.auth });
  const row = (members.json().therapists ?? []).find((p: any) => p.therapistEmail === email);
  const [sessRow] = await db.select().from(S.therapySessions).where(sql`learner_id = ${fam.learnerId}`);
  const remove = await app.inject({ method: "DELETE", url: `/api/family/collaboration/${fam.learnerId}/member/${row?.id}?memberType=therapist`, headers: fam.auth });
  const [linkAfter] = await db.select().from(S.learnerTherapists).where(sql`id = ${row?.id}`);
  const canonical = await app.inject({ method: "DELETE", url: `/api/learners/${fam.learnerId}/team/members/${row?.id}`, headers: fam.auth });
  const [linkAfterCanonical] = await db.select().from(S.learnerTherapists).where(sql`id = ${row?.id}`);
  console.log(JSON.stringify({
    teamInvite: inv.statusCode, teamAccept: acc.json().count,
    grantInvite: { http: grantInv.statusCode, body: grantInv.statusCode === 201 || grantInv.statusCode === 200 ? Object.keys(grantInv.json()) : grantInv.json() },
    grantAccept: { http: grantAcc.statusCode, body: grantAcc.statusCode === 200 ? Object.keys(grantAcc.json()) : grantAcc.json() },
    sessionWrite: { http: sess.statusCode, body: sess.statusCode === 201 ? "created" : sess.json(), therapistIdOnSession: sessRow?.therapistId ?? null, linkId: row?.id },
    teamPageRemove: { http: remove.statusCode, body: remove.json() },
    linkAfterTeamPageRemove: linkAfter ? { status: linkAfter.status } : null,
    canonicalRemove: { http: canonical.statusCode, body: canonical.json(), linkStatus: linkAfterCanonical?.status ?? null },
  }, null, 1));
  assert.equal(sessRow?.therapistId, row?.id, "precondition: the session references the therapist link");
  assert.equal(remove.statusCode, 200, "Remove must succeed");
});

test("G: link lifecycle on a Team-page caregiver invitation: unverified, wrong account, accept, reuse, expired, repeat remove", async () => {
  const { app, db, S, sec, sql } = await boot();
  const crypto = await import("node:crypto");
  const fam = await family("premium");
  const email = `${uniq("caregiver")}@test.local`;
  const inv = await app.inject({ method: "POST", url: `/api/learners/${fam.learnerId}/team/caregivers/invite`, headers: fam.auth, payload: { email } });
  const rowId = inv.json().id;
  const raw = crypto.randomBytes(32).toString("base64url");
  const setToken = (id: string, t: string) => db.execute(sql`update learner_caregivers set token_hash = ${crypto.createHash("sha256").update(t).digest("hex")} where id = ${id}`);
  await setToken(rowId, raw);
  const statusOf = async (id: string) => ((await db.execute(sql`select status from learner_caregivers where id = ${id}`)) as any[])[0]?.status ?? null;
  // unverified account at the invited address
  const [u] = await db.insert(S.users).values({ tenantId: fam.tenantId, name: "Aunt", role: "CAREGIVER", email, emailVerified: false }).returning();
  const tok = await sec.signJWT({ sub: u.id, tenantId: fam.tenantId, role: "CAREGIVER", email }, "10m");
  const auth = { authorization: `Bearer ${tok}` };
  const unverified = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: auth, payload: { token: raw } });
  // a different, verified account presents the same link
  const other = await account(fam.tenantId, "CAREGIVER", `${uniq("other")}@test.local`);
  const wrong = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: other.auth, payload: { token: raw } });
  const afterWrong = await statusOf(rowId);
  await db.execute(sql`update users set email_verified = true where id = ${u.id}`);
  const first = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: auth, payload: { token: raw } });
  const reuse = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: auth, payload: { token: raw } });
  const afterReuse = await statusOf(rowId);
  // expired link on a second learner
  const fam2 = await family("premium");
  const email2 = `${uniq("caregiver")}@test.local`;
  const inv2 = await app.inject({ method: "POST", url: `/api/learners/${fam2.learnerId}/team/caregivers/invite`, headers: fam2.auth, payload: { email: email2 } });
  const raw2 = crypto.randomBytes(32).toString("base64url");
  await setToken(inv2.json().id, raw2);
  await db.execute(sql`update learner_caregivers set expires_at = now() - interval '1 day' where id = ${inv2.json().id}`);
  const cg2 = await account(fam2.tenantId, "CAREGIVER", email2);
  const expired = await app.inject({ method: "POST", url: "/api/family/collaboration/accept-invite", headers: cg2.auth, payload: { token: raw2 } });
  const afterExpired = await statusOf(inv2.json().id);
  // repeat removal, canonical route then Team page route
  const rm1 = await app.inject({ method: "DELETE", url: `/api/learners/${fam.learnerId}/team/members/${rowId}`, headers: fam.auth });
  const rm2 = await app.inject({ method: "DELETE", url: `/api/learners/${fam.learnerId}/team/members/${rowId}`, headers: fam.auth });
  const revokeEvents = ((await db.execute(sql`select count(*)::int as n from adaptive_event_outbox where aggregate_id = ${rowId} and event_type = 'relationship.revoked'`)) as any[])[0].n;
  const legacy1 = await app.inject({ method: "DELETE", url: `/api/family/collaboration/${fam.learnerId}/member/${rowId}?memberType=caregiver`, headers: fam.auth });
  const legacy2 = await app.inject({ method: "DELETE", url: `/api/family/collaboration/${fam.learnerId}/member/${rowId}?memberType=caregiver`, headers: fam.auth });
  const afterAccess = await app.inject({ method: "GET", url: "/api/family/collaboration/connected-learners", headers: auth });
  console.log(JSON.stringify({
    unverified: { http: unverified.statusCode, body: unverified.json() },
    wrongAccount: { http: wrong.statusCode, body: wrong.json(), rowStatus: afterWrong },
    firstAccept: { http: first.statusCode, count: first.json().count },
    reuse: { http: reuse.statusCode, body: reuse.json(), rowStatus: afterReuse },
    expired: { http: expired.statusCode, body: expired.json(), rowStatus: afterExpired },
    canonicalRemoveTwice: [rm1.statusCode, rm2.statusCode, { revokeEventsInOutbox: revokeEvents }],
    teamPageRemoveTwice: [legacy1.statusCode, legacy2.statusCode],
    removedCaregiverConnectedLearners: afterAccess.json(),
  }, null, 1));
});
