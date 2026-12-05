/**
 * IX04 §B1 / §B2 — LMS identity linking and SIS student provisioning.
 *
 *  - POST /internal/lms/link-user: service-token gate; roster → email →
 *    create matching, tenant-scoped; consent-basis gate for learners (403,
 *    nothing written); placeholder-parent learners; 409 on cross-tenant
 *    email / role conflicts / an AIVO user already linked to another LMS
 *    identity; idempotent re-launch.
 *  - POST /internal/roster/users/upsert with primaryRole "student": skipped
 *    (200) without a basis; created / updated (grade + school from the orgs
 *    roster link) with one; enabled:false deactivates; never re-roles staff.
 *
 * DB-backed; skips when DATABASE_URL is unset (identity-svc convention).
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const SKIP = !process.env.DATABASE_URL;
const SERVICE_TOKEN = "ix04-link-user-test-token";
const AUTH = { authorization: `Bearer ${SERVICE_TOKEN}` };
const ISSUER = "https://canvas.ix04.test";

let ctx: any = null;

before(async () => {
  if (SKIP) return;
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const dbm = await import("@aivo/db");
  const { registerInternalRosterRoutes } = await import("../src/routes/internal-roster");
  const { registerInternalLmsRoutes } = await import("../src/routes/internal-lms");
  const db = dbm.createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerInternalRosterRoutes(app, db);
  registerInternalLmsRoutes(app, db);
  await app.ready();
  ctx = { app, db, dbm, drizzle: await import("drizzle-orm") };
});

after(async () => {
  if (!ctx) return;
  await ctx.app.close();
  await ctx.dbm.closeDb(ctx.db);
});

async function newTenant(opts: { consent?: boolean } = {}) {
  const { db, dbm } = ctx;
  const [tenant] = await db
    .insert(dbm.tenants)
    .values({ name: `IX04 District ${randomUUID().slice(0, 8)}`, type: "B2B_DISTRICT" } as any)
    .returning();
  if (opts.consent) {
    await db.insert(dbm.tenantStudentDataConsent).values({
      tenantId: tenant.id,
      basis: "ferpa_school_official",
      evidenceRef: "DPA-2026-01",
    });
  }
  return tenant;
}

async function newSchool(tenantId: string) {
  const { db, dbm } = ctx;
  const [school] = await db
    .insert(dbm.schools)
    .values({ tenantId, name: `IX04 School ${randomUUID().slice(0, 8)}` } as any)
    .returning();
  return school;
}

function linkUser(payload: Record<string, unknown>, headers: Record<string, string> = AUTH) {
  return ctx.app.inject({ method: "POST", url: "/internal/lms/link-user", headers, payload });
}

function rosterUpsert(tenantId: string, record: Record<string, unknown>, provider = "oneroster") {
  return ctx.app.inject({
    method: "POST",
    url: "/internal/roster/users/upsert",
    headers: { ...AUTH, "x-tenant-id": tenantId },
    payload: { tenantId, provider, record },
  });
}

async function linksFor(tenantId: string) {
  const { db, dbm, drizzle } = ctx;
  return db.select().from(dbm.lmsUserLinks).where(drizzle.eq(dbm.lmsUserLinks.tenantId, tenantId));
}

test("link-user: service-token gate (401 mismatch, 503 unset) and request validation", { skip: SKIP }, async () => {
  const tenant = await newTenant();
  const base = { tenantId: tenant.id, provider: "lti", issuer: ISSUER, externalUserId: "sub-1", role: "TEACHER" };

  assert.equal((await linkUser(base, {})).statusCode, 401);
  assert.equal((await linkUser(base, { authorization: "Bearer wrong" })).statusCode, 401);
  delete process.env.INTERNAL_SERVICE_TOKEN;
  try {
    assert.equal((await linkUser(base)).statusCode, 503);
  } finally {
    process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  }

  const badTenant = await linkUser({ ...base, tenantId: "not-a-uuid" });
  assert.equal(badTenant.statusCode, 400);
  assert.deepEqual(badTenant.json(), { error: "invalid_request", field: "tenantId" });
  const badProvider = await linkUser({ ...base, provider: "moodle" });
  assert.deepEqual(badProvider.json(), { error: "invalid_request", field: "provider" });
  const caregiver = await linkUser({ ...base, role: "CAREGIVER" });
  assert.equal(caregiver.statusCode, 422);
  assert.deepEqual(caregiver.json(), { error: "role_not_provisionable" });
  const unknownTenant = await linkUser({ ...base, tenantId: randomUUID() });
  assert.equal(unknownTenant.statusCode, 404);
  assert.deepEqual(unknownTenant.json(), { error: "tenant_not_found" });

  const otherTenant = await newTenant();
  const foreignSchool = await newSchool(otherTenant.id);
  const crossSchool = await linkUser({ ...base, schoolId: foreignSchool.id });
  assert.equal(crossSchool.statusCode, 422);
  assert.deepEqual(crossSchool.json(), { error: "school_not_in_tenant" });

  const mismatch = await linkUser(base, { ...AUTH, "x-tenant-id": otherTenant.id });
  assert.equal(mismatch.statusCode, 400);
  assert.deepEqual(mismatch.json(), { error: "tenant_mismatch" });

  assert.equal((await linksFor(tenant.id)).length, 0, "no refusal wrote a link");
});

test("link-user TEACHER: create, idempotent re-launch, audit carries no email/name", { skip: SKIP }, async () => {
  const { db, dbm, drizzle } = ctx;
  const tenant = await newTenant();
  const school = await newSchool(tenant.id);
  const email = `Teach.${randomUUID().slice(0, 6)}@District.test`;
  const payload = {
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "TEACHER",
    email,
    name: "Ms Rivera",
    schoolId: school.id,
  };
  const first = await linkUser(payload, { ...AUTH, "x-tenant-id": tenant.id });
  assert.equal(first.statusCode, 200, first.body);
  const body = first.json();
  assert.equal(body.created, true);
  assert.equal(body.matchedBy, "created");
  assert.equal(body.learnerId, null);
  assert.deepEqual(Object.keys(body).sort(), ["created", "learnerId", "matchedBy", "userId"]);

  const [user] = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, body.userId));
  assert.equal(user.tenantId, tenant.id);
  assert.equal(user.role, "TEACHER");
  assert.equal(user.email, email.toLowerCase());
  assert.equal(user.provisionedBy, "lms");
  assert.equal(user.schoolId, school.id);

  const again = await linkUser(payload);
  assert.equal(again.statusCode, 200);
  assert.equal(again.json().userId, body.userId);
  assert.equal(again.json().created, false);
  assert.equal(again.json().matchedBy, "created");
  const links = await linksFor(tenant.id);
  assert.equal(links.length, 1);
  assert.equal(links[0].aivoRole, "TEACHER");
  assert.equal(links[0].aivoLearnerId, null);

  const audits = await db
    .select()
    .from(dbm.auditEvents)
    .where(
      drizzle.and(
        drizzle.eq(dbm.auditEvents.tenantId, tenant.id),
        drizzle.eq(dbm.auditEvents.eventType, "LMS_USER_LINKED"),
      ),
    );
  assert.equal(audits.length, 1, "re-launch is not re-audited");
  assert.deepEqual(audits[0].details, { provider: "lti", matchedBy: "created", created: true, role: "TEACHER" });
  assert.ok(!JSON.stringify(audits[0].details).includes("@"), "no email in audit details");

  // Same LMS identity re-launching with another role never re-roles.
  await db.insert(dbm.tenantStudentDataConsent).values({ tenantId: tenant.id, basis: "ferpa_school_official" });
  const asLearner = await linkUser({ ...payload, role: "LEARNER" });
  assert.equal(asLearner.statusCode, 409);
  assert.deepEqual(asLearner.json(), { error: "role_conflict" });
});

test("link-user matching order: roster record, then email (case-insensitive), never another tenant", { skip: SKIP }, async () => {
  const { db, dbm } = ctx;
  const tenant = await newTenant();
  const sourcedId = `sis-${randomUUID()}`;
  const [rostered] = await db
    .insert(dbm.users)
    .values({ tenantId: tenant.id, name: "Rostered", role: "TEACHER", externalId: sourcedId, email: `r-${sourcedId}@d.test` } as any)
    .returning();
  const byRoster = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "TEACHER",
    rosterSourcedId: sourcedId,
    // A different email must not win over the roster record.
    email: `someone-else-${randomUUID().slice(0, 6)}@d.test`,
  });
  assert.equal(byRoster.statusCode, 200, byRoster.body);
  assert.equal(byRoster.json().userId, rostered.id);
  assert.equal(byRoster.json().matchedBy, "roster");
  assert.equal(byRoster.json().created, false);

  const mail = `mixed.${randomUUID().slice(0, 6)}@d.test`;
  const [byMailUser] = await db
    .insert(dbm.users)
    .values({ tenantId: tenant.id, name: "Mail", role: "TEACHER", email: mail } as any)
    .returning();
  const byEmail = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "TEACHER",
    email: mail.toUpperCase(),
  });
  assert.equal(byEmail.statusCode, 200, byEmail.body);
  assert.equal(byEmail.json().userId, byMailUser.id);
  assert.equal(byEmail.json().matchedBy, "email");

  // The adopted user is now linked; a SECOND LMS identity claiming the same
  // AIVO user on the same LMS instance is refused.
  const secondIdentity = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "TEACHER",
    email: mail,
  });
  assert.equal(secondIdentity.statusCode, 409);
  assert.deepEqual(secondIdentity.json(), { error: "identity_already_linked" });

  // Email that only exists in ANOTHER tenant: refused, nothing created.
  const other = await newTenant();
  const foreignMail = `foreign.${randomUUID().slice(0, 6)}@other.test`;
  await db.insert(dbm.users).values({ tenantId: other.id, name: "Foreign", role: "TEACHER", email: foreignMail } as any);
  const before = (await linksFor(tenant.id)).length;
  const cross = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "TEACHER",
    email: foreignMail,
  });
  assert.equal(cross.statusCode, 409);
  assert.deepEqual(cross.json(), { error: "email_in_other_tenant" });
  assert.equal((await linksFor(tenant.id)).length, before);

  // A roster hit with a different role is never re-roled.
  const parentSourced = `sis-${randomUUID()}`;
  await db
    .insert(dbm.users)
    .values({ tenantId: tenant.id, name: "Admin", role: "DISTRICT_ADMIN", externalId: parentSourced } as any);
  const roleClash = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "TEACHER",
    rosterSourcedId: parentSourced,
  });
  assert.equal(roleClash.statusCode, 409);
  assert.deepEqual(roleClash.json(), { error: "role_conflict" });
});

test("link-user LEARNER: consent basis required (403, nothing written); revocation refuses existing links", { skip: SKIP }, async () => {
  const { db, dbm, drizzle } = ctx;
  const tenant = await newTenant();
  const rosterSourcedId = `stu-${randomUUID()}`;
  const payload = {
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "LEARNER",
    name: "Ada",
    rosterSourcedId,
  };
  const refused = await linkUser(payload);
  assert.equal(refused.statusCode, 403);
  assert.deepEqual(refused.json(), { error: "consent_basis_missing" });
  const written = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.tenantId, tenant.id));
  assert.equal(written.length, 0, "no user rows");
  assert.equal((await linksFor(tenant.id)).length, 0, "no link rows");

  await db.insert(dbm.tenantStudentDataConsent).values({ tenantId: tenant.id, basis: "district_collected_parental_consent" });
  const ok = await linkUser(payload);
  assert.equal(ok.statusCode, 200, ok.body);
  assert.ok(ok.json().learnerId);

  await db
    .update(dbm.tenantStudentDataConsent)
    .set({ revokedAt: new Date() })
    .where(drizzle.eq(dbm.tenantStudentDataConsent.tenantId, tenant.id));
  const afterRevoke = await linkUser(payload);
  assert.equal(afterRevoke.statusCode, 403);
  assert.deepEqual(afterRevoke.json(), { error: "consent_basis_missing" });
});

test("link-user LEARNER: placeholder family + learner rows in one go; idempotent; roster adoption", { skip: SKIP }, async () => {
  const { db, dbm, drizzle } = ctx;
  const tenant = await newTenant({ consent: true });
  const school = await newSchool(tenant.id);
  const payload = {
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "LEARNER",
    name: "Noor Haddad",
    gradeLevel: "4",
    schoolId: school.id,
    zipCode: "55104",
    country: "US",
    region: "MN",
  };
  const res = await linkUser(payload);
  assert.equal(res.statusCode, 200, res.body);
  const { userId, learnerId, matchedBy, created } = res.json();
  assert.equal(matchedBy, "created");
  assert.equal(created, true);

  const [learner] = await db.select().from(dbm.learners).where(drizzle.eq(dbm.learners.id, learnerId));
  assert.equal(learner.tenantId, tenant.id);
  assert.equal(learner.userId, userId);
  assert.equal(learner.schoolId, school.id);
  assert.equal(learner.gradeLevel, "4");
  assert.equal(learner.zipCode, "55104");
  assert.equal(learner.country, "US");
  assert.equal(learner.region, "MN");
  assert.equal((learner.curriculumAlignment as any).delivery_level_source, "enrollment");
  // No profile data is invented for an LMS learner.
  assert.deepEqual(learner.diagnoses, []);
  const [parent] = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, learner.parentId));
  assert.equal(parent.role, "PARENT");
  assert.equal(parent.name, "Noor Haddad Family");
  assert.equal(parent.tenantId, tenant.id);
  const [learnerUser] = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, userId));
  assert.equal(learnerUser.role, "LEARNER");
  assert.equal(learnerUser.provisionedBy, "lms");

  const again = await linkUser(payload);
  assert.equal(again.json().userId, userId);
  assert.equal(again.json().learnerId, learnerId);
  assert.equal(again.json().created, false);
  const links = await linksFor(tenant.id);
  assert.equal(links.length, 1);
  assert.equal(links[0].aivoLearnerId, learnerId);
  const learnerRows = await db.select().from(dbm.learners).where(drizzle.eq(dbm.learners.tenantId, tenant.id));
  assert.equal(learnerRows.length, 1, "re-launch never duplicates the learner");

  // A SIS-rostered learner (same tenant) is adopted by roster id, not duplicated.
  const sourcedId = `stu-${randomUUID()}`;
  const sis = await rosterUpsert(tenant.id, {
    sourcedId,
    enabled: true,
    givenName: "Sam",
    familyName: "Lee",
    primaryRole: "student",
    grades: ["03"],
    zipCode: "Lagos 100001",
    country: "NG",
    region: "Lagos",
  });
  assert.equal(sis.statusCode, 200, sis.body);
  const [sisLearner] = await db
    .select()
    .from(dbm.learners)
    .where(drizzle.eq(dbm.learners.id, sis.json().learnerId));
  assert.equal(sisLearner.country, "NG");
  assert.equal(sisLearner.region, "Lagos");
  assert.equal(sisLearner.zipCode, "Lagos 100001");
  const adopt = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "LEARNER",
    rosterSourcedId: sourcedId,
  });
  assert.equal(adopt.statusCode, 200, adopt.body);
  assert.equal(adopt.json().matchedBy, "roster");
  assert.equal(adopt.json().userId, sis.json().userId);
  assert.equal(adopt.json().learnerId, sis.json().learnerId);

  // A LEARNER user without a learners row is refused, not half-linked.
  const orphanSourced = `stu-${randomUUID()}`;
  await db.insert(dbm.users).values({ tenantId: tenant.id, name: "Orphan", role: "LEARNER", externalId: orphanSourced } as any);
  const orphan = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "LEARNER",
    rosterSourcedId: orphanSourced,
  });
  assert.equal(orphan.statusCode, 409);
  assert.deepEqual(orphan.json(), { error: "learner_row_missing" });
});

test("link-user: a district-deactivated account is never resurrected by a launch", { skip: SKIP }, async () => {
  const { db, dbm, drizzle } = ctx;
  const tenant = await newTenant();
  const payload = {
    tenantId: tenant.id,
    provider: "google_classroom",
    issuer: "https://classroom.googleapis.com",
    externalUserId: `g-${randomUUID()}`,
    role: "TEACHER",
    name: "T",
  };
  const res = await linkUser(payload);
  assert.equal(res.statusCode, 200, res.body);
  await db.update(dbm.users).set({ deactivatedAt: new Date() }).where(drizzle.eq(dbm.users.id, res.json().userId));
  const relaunch = await linkUser(payload);
  assert.equal(relaunch.statusCode, 409);
  assert.deepEqual(relaunch.json(), { error: "user_deactivated" });
});

test("SIS student upsert: skipped without basis; create/update/deactivate with one; staff unchanged", { skip: SKIP }, async () => {
  const { db, dbm, drizzle } = ctx;
  const noBasis = await newTenant();
  const skipped = await rosterUpsert(noBasis.id, {
    sourcedId: `stu-${randomUUID()}`,
    enabled: true,
    givenName: "No",
    familyName: "Basis",
    primaryRole: "student",
  });
  assert.equal(skipped.statusCode, 200);
  assert.deepEqual(skipped.json(), { ok: true, skipped: "consent_basis_missing" });
  const skipAudit = await db
    .select()
    .from(dbm.auditEvents)
    .where(
      drizzle.and(
        drizzle.eq(dbm.auditEvents.tenantId, noBasis.id),
        drizzle.eq(dbm.auditEvents.eventType, "ROSTER_STUDENT_SKIPPED_NO_CONSENT"),
      ),
    );
  assert.equal(skipAudit.length, 1);
  assert.deepEqual(skipAudit[0].details, { provider: "oneroster" });
  assert.equal((await db.select().from(dbm.users).where(drizzle.eq(dbm.users.tenantId, noBasis.id))).length, 0);

  const tenant = await newTenant({ consent: true });
  const school = await newSchool(tenant.id);
  const orgSourced = `org-${randomUUID()}`;
  await db.insert(dbm.rosterEntityLinks).values({
    tenantId: tenant.id,
    provider: "oneroster",
    entityKind: "orgs",
    sourcedId: orgSourced,
    schoolId: school.id,
  });
  const sourcedId = `stu-${randomUUID()}`;
  const record = {
    sourcedId,
    enabled: true,
    givenName: "Ida",
    familyName: "Park",
    primaryRole: "student",
    grades: ["03"],
    orgSourcedIds: ["unknown-org", orgSourced],
    // No email / username: students do not need one.
  };
  const created = await rosterUpsert(tenant.id, record);
  assert.equal(created.statusCode, 200, created.body);
  const c = created.json();
  assert.equal(c.ok, true);
  assert.equal(c.created, true);
  const [learner] = await db.select().from(dbm.learners).where(drizzle.eq(dbm.learners.id, c.learnerId));
  assert.equal(learner.name, "Ida Park");
  assert.equal(learner.gradeLevel, "03");
  assert.equal(learner.schoolId, school.id, "school resolved from the orgs roster link");
  const [learnerUser] = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, c.userId));
  assert.equal(learnerUser.externalId, sourcedId);
  assert.equal(learnerUser.role, "LEARNER");
  assert.equal(learnerUser.provisionedBy, "sis");

  const updated = await rosterUpsert(tenant.id, { ...record, givenName: "Idabel", grades: ["04"] });
  assert.equal(updated.statusCode, 200, updated.body);
  assert.equal(updated.json().created, false);
  assert.equal(updated.json().learnerId, c.learnerId);
  const [after] = await db.select().from(dbm.learners).where(drizzle.eq(dbm.learners.id, c.learnerId));
  assert.equal(after.name, "Idabel Park");
  assert.equal(after.gradeLevel, "04");

  const off = await rosterUpsert(tenant.id, { ...record, enabled: false });
  assert.equal(off.statusCode, 200, off.body);
  assert.equal(off.json().deactivated, true);
  const [offUser] = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, c.userId));
  assert.ok(offUser.deactivatedAt, "learner user soft-deactivated");
  const [stillThere] = await db.select().from(dbm.learners).where(drizzle.eq(dbm.learners.id, c.learnerId));
  assert.ok(stillThere, "learners row untouched");

  const unknownOff = await rosterUpsert(tenant.id, { ...record, sourcedId: `stu-${randomUUID()}`, enabled: false });
  assert.equal(unknownOff.statusCode, 200);
  assert.equal(unknownOff.json().skipped, "learner_unresolved");

  // A student record whose sourcedId is a STAFF account is never re-roled.
  const staffSourced = `t-${randomUUID()}`;
  const staff = await rosterUpsert(tenant.id, {
    sourcedId: staffSourced,
    enabled: true,
    givenName: "Tea",
    familyName: "Cher",
    email: `${staffSourced}@d.test`,
    primaryRole: "teacher",
  });
  assert.equal(staff.statusCode, 200, staff.body);
  const clash = await rosterUpsert(tenant.id, { ...record, sourcedId: staffSourced });
  assert.equal(clash.statusCode, 409);
  assert.deepEqual(clash.json(), { error: "role_conflict" });
  const [staffRow] = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.externalId, staffSourced));
  assert.equal(staffRow.role, "TEACHER");
});

test("staff records / SCIM never re-role, re-email or deactivate a child's account they collide with", { skip: SKIP }, async () => {
  const { db, dbm, drizzle } = ctx;
  const { applyUserUpsert } = await import("../src/services/roster-core");
  const tenant = await newTenant({ consent: true });
  const shared = `S-${randomUUID()}`;
  const childEmail = `kid-${randomUUID().slice(0, 8)}@d.test`;
  const student = await rosterUpsert(tenant.id, {
    sourcedId: shared,
    enabled: true,
    givenName: "Kid",
    familyName: "One",
    email: childEmail,
    primaryRole: "student",
  });
  assert.equal(student.statusCode, 200, student.body);
  const { userId, learnerId } = student.json();
  const readChild = async () =>
    (await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, userId)))[0];

  // 1. A staff record (another provider) sharing the student's sourcedId.
  const bySourced = await rosterUpsert(
    tenant.id,
    { sourcedId: shared, enabled: true, givenName: "T", familyName: "X", email: "t@x.test", primaryRole: "teacher" },
    "csv",
  );
  assert.equal(bySourced.statusCode, 409, bySourced.body);
  assert.deepEqual(bySourced.json(), { error: "role_conflict" });

  // 2. A staff record with a fresh sourcedId but the child's email.
  const byEmail = await rosterUpsert(tenant.id, {
    sourcedId: `T-${randomUUID()}`,
    enabled: true,
    givenName: "T",
    familyName: "Y",
    email: childEmail,
    primaryRole: "administrator",
  });
  assert.equal(byEmail.statusCode, 409, byEmail.body);
  assert.deepEqual(byEmail.json(), { error: "role_conflict" });

  // 3. A staff record's enabled:false never switches the child off.
  const staffOff = await rosterUpsert(tenant.id, {
    sourcedId: shared,
    enabled: false,
    email: "t@x.test",
    primaryRole: "teacher",
  });
  assert.equal(staffOff.statusCode, 409, staffOff.body);
  assert.deepEqual(staffOff.json(), { error: "role_conflict" });

  // 4. The SCIM POST write path (role defaults to TEACHER) colliding on externalId.
  const scim = await applyUserUpsert(db, {
    tenantId: tenant.id,
    email: "idp-push@x.test",
    name: "IdP Push",
    role: "TEACHER",
    externalId: shared,
    provisionedBy: "scim",
  });
  assert.equal(scim.ok, false);
  assert.equal((scim as any).error.status, 409);
  assert.equal((scim as any).error.code, "role_conflict");

  // 5. The placeholder PARENT is protected the same way (email match).
  const [learnerRow] = await db.select().from(dbm.learners).where(drizzle.eq(dbm.learners.id, learnerId));
  const parentEmail = `fam-${randomUUID().slice(0, 8)}@d.test`;
  await db.update(dbm.users).set({ email: parentEmail }).where(drizzle.eq(dbm.users.id, learnerRow.parentId));
  const parentClash = await applyUserUpsert(db, {
    tenantId: tenant.id,
    email: parentEmail,
    name: "Staff",
    role: "TEACHER",
    provisionedBy: "sis",
  });
  assert.equal(parentClash.ok, false);
  assert.equal((parentClash as any).error.code, "role_conflict");
  const [parentAfter] = await db.select().from(dbm.users).where(drizzle.eq(dbm.users.id, learnerRow.parentId));
  assert.equal(parentAfter.role, "PARENT");

  const child = await readChild();
  assert.equal(child.role, "LEARNER", "never re-roled");
  assert.equal(child.email, childEmail, "never re-emailed");
  assert.equal(child.name, "Kid One", "never renamed");
  assert.equal(child.deactivatedAt, null, "never deactivated by a staff record");

  // 6. A later LTI TEACHER launch carrying that sourcedId cannot adopt it.
  const teacherLaunch = await linkUser({
    tenantId: tenant.id,
    provider: "lti",
    issuer: ISSUER,
    externalUserId: `sub-${randomUUID()}`,
    role: "TEACHER",
    rosterSourcedId: shared,
  });
  assert.equal(teacherLaunch.statusCode, 409, teacherLaunch.body);
  assert.deepEqual(teacherLaunch.json(), { error: "role_conflict" });
  assert.equal(
    (await linksFor(tenant.id)).filter((l: any) => l.aivoUserId === userId).length,
    0,
    "no LMS identity linked to the child's account",
  );
});
