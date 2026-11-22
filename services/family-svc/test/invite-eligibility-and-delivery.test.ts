/**
 * Invitations: no silent acceptance for an account that did not verify the
 * address or does not hold the invited role, and an email-delivery status
 * that never says more than is known. Real routes, real Postgres.
 *
 * Before this, an invitation sent to ANY address that already had an account
 * was seated ACCEPTED at once — no link, no action by the invitee, no check of
 * the account's role or of whether it had verified the address — and the
 * response said the invitation email was "sent" although none went out. A
 * teacher invitation was accepted for a parent's (or a learner's) account; a
 * co-parent invitation seated whoever held the address on the family. And the
 * messaging service's "queued" (accepted into its own queue, not yet handed to
 * the provider) was reported and recorded as "sent".
 *
 * Pinned guarantees:
 *   - an account that VERIFIED the address and already HOLDS the invited role
 *     is still seated at once — and the response says no email was sent;
 *   - an account with another role, or an unverified address, gets the
 *     ordinary invitation: PENDING, a hashed single-use token, an expiry, no
 *     user bound, and a real invitation email;
 *   - a co-parent invitation never seats a learner's or a teacher's account;
 *   - the delivery status is what the messaging service said: sent, queued,
 *     not_sent (no provider) — each recorded as that on the outbox row.
 *   - the explicit accept is held to the same role rule: an account of
 *     another role that follows the link (or lists its pending invitations)
 *     does not bind the relationship. The invitation stays PENDING, the
 *     response names the account role it needs, and the right account can
 *     still accept it with the same single-use link.
 *
 * Skips without DATABASE_URL (same opt-in pattern as the other DB-gated suites).
 */
import { test, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;
const realFetch = globalThis.fetch;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerLearnerTeamRoutes } = await import("../src/routes/learner-team.js");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerLearnerTeamRoutes(app);
  await registerCollaborationRoutes(app);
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

const savedCommsUrl = process.env.COMMS_SVC_URL;
/** What the stubbed messaging service answers, and what it was sent. */
let commsAnswer: Record<string, unknown> = { status: "sent", messageId: "m-1" };
let commsCalls: Array<Record<string, any>> = [];
beforeEach(() => {
  process.env.COMMS_SVC_URL = "http://comms.test";
  commsAnswer = { status: "sent", messageId: "m-1" };
  commsCalls = [];
  globalThis.fetch = (async (_url: any, init: any) => {
    commsCalls.push(JSON.parse(String(init?.body ?? "{}")));
    return { ok: true, status: 200, json: async () => commsAnswer, text: async () => "", headers: { get: () => null } } as any;
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  if (savedCommsUrl === undefined) delete process.env.COMMS_SVC_URL;
  else process.env.COMMS_SVC_URL = savedCommsUrl;
});

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${(counter += 1)}`;

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

/** A family on a paid plan. Co-parent and teacher seats require `premium`. */
async function setupLearner(db: any, planId: "pro" | "premium" = "pro") {
  const { tenants, users, learners, learnerPlanAssignments } = await import("@aivo/db");
  const { PLAN_CATALOG_VERSION } = await import("@aivo/billing-entitlements");
  const [t] = await db.insert(tenants).values({ name: uniq("fam"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Parent", role: "PARENT", email: `${uniq("parent")}@test.local`, emailVerified: true } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Kid", role: "LEARNER", email: `${uniq("kid")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: learnerUser.id, parentId: parent.id, name: "Kid" } as any)
    .returning();
  await db.insert(learnerPlanAssignments).values({
    learnerId: learner.id,
    tenantId: t.id,
    accountOwnerId: parent.id,
    planId,
    planVersion: PLAN_CATALOG_VERSION,
    status: "active",
    sponsorshipType: "consumer",
  } as any);
  const token = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return { tenantId: t.id, learnerId: learner.id, token };
}

/** An account that already exists for an address, in some tenant of its own. */
async function existingAccount(db: any, role: string, emailVerified: boolean) {
  const { tenants, users } = await import("@aivo/db");
  const [t] = await db.insert(tenants).values({ name: uniq("other"), type: "B2C_FAMILY" } as any).returning();
  const email = `${uniq(role.toLowerCase())}@test.local`;
  const [user] = await db.insert(users).values({ tenantId: t.id, name: `Existing ${role}`, role, email, emailVerified } as any).returning();
  return { id: user.id as string, email };
}

const invite = (app: any, token: string, learnerId: string, kind: "teachers" | "caregivers" | "parents" | "therapists", email: string) =>
  app.inject({
    method: "POST",
    url: `/api/learners/${learnerId}/team/${kind}/invite`,
    headers: { authorization: `Bearer ${token}` },
    payload: { email },
  });

async function outboxFor(db: any, email: string) {
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  return db.select().from(emailOutbox).where(eq(emailOutbox.toEmail, email));
}

test("mayAutoAcceptInvite: only a verified account that already holds the invited role", () => {
  return import("../src/lib/invite-eligibility.js").then(({ mayAutoAcceptInvite }) => {
    const acct = (role: string | null, emailVerified: boolean | null) => ({ id: "u", role, emailVerified });
    assert.equal(mayAutoAcceptInvite(acct("TEACHER", true), "teacher"), true);
    assert.equal(mayAutoAcceptInvite(acct("teacher", true), "teacher"), true, "role casing does not matter");
    assert.equal(mayAutoAcceptInvite(acct("PARENT", true), "parent"), true);
    assert.equal(mayAutoAcceptInvite(acct("TEACHER", false), "teacher"), false, "unverified address");
    assert.equal(mayAutoAcceptInvite(acct("TEACHER", null), "teacher"), false, "verification not recorded");
    assert.equal(mayAutoAcceptInvite(acct("PARENT", true), "teacher"), false, "another role");
    assert.equal(mayAutoAcceptInvite(acct("LEARNER", true), "parent"), false, "a learner is never seated as a co-parent");
    assert.equal(mayAutoAcceptInvite(acct("TEACHER", true), "caregiver"), false);
    assert.equal(mayAutoAcceptInvite(acct(null, true), "teacher"), false);
    assert.equal(mayAutoAcceptInvite(null, "teacher"), false);
    assert.equal(mayAutoAcceptInvite(acct("TEACHER", true), "principal"), false, "an unknown invitation kind seats nobody");
  });
});

test("a verified account that already holds the invited role is seated at once — and the response says no email was sent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerId, token } = await setupLearner(db, "premium");
  const teacher = await existingAccount(db, "TEACHER", true);

  const res = await invite(app, token, learnerId, "teachers", teacher.email);
  assert.equal(res.statusCode, 201, res.body);
  const body = res.json();
  assert.equal(body.status, "ACCEPTED");
  assert.equal(body.teacherUserId, teacher.id);
  // No link was issued and no email went out; it used to report "sent".
  assert.deepEqual(body.emailDelivery, { status: "not_sent", reason: "seated_existing_account" });
  assert.equal(commsCalls.length, 0, "the messaging service was never called");
  assert.deepEqual(await outboxFor(db, teacher.email), []);
});

test("an account with another role, or an unverified address, is never seated silently: it gets the ordinary single-use invitation", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerTeachers, learnerParents, learnerCaregivers } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");

  for (const [label, kind, table, emailCol, userCol, account] of [
    ["a parent's account invited as a TEACHER", "teachers", learnerTeachers, learnerTeachers.teacherEmail, "teacherUserId", await existingAccount(db, "PARENT", true)],
    ["an unverified teacher account invited as a TEACHER", "teachers", learnerTeachers, learnerTeachers.teacherEmail, "teacherUserId", await existingAccount(db, "TEACHER", false)],
    ["a teacher's account invited as a CAREGIVER", "caregivers", learnerCaregivers, learnerCaregivers.caregiverEmail, "caregiverUserId", await existingAccount(db, "TEACHER", true)],
    ["a learner's account invited as a CO-PARENT", "parents", learnerParents, learnerParents.parentEmail, "userId", await existingAccount(db, "LEARNER", true)],
    ["a teacher's account invited as a CO-PARENT", "parents", learnerParents, learnerParents.parentEmail, "userId", await existingAccount(db, "TEACHER", true)],
  ] as const) {
    // The plan allows one seat per role, so each case has its own family
    // (co-parent and teacher seats need the premium plan).
    const { learnerId, token } = await setupLearner(db, kind === "caregivers" ? "pro" : "premium");
    commsCalls = [];
    const res = await invite(app, token, learnerId, kind, account.email);
    assert.equal(res.statusCode, 201, `${label}: ${res.body}`);
    const body = res.json();
    assert.equal(body.status, "PENDING", label);
    assert.equal(body.emailDelivery.status, "sent", `${label}: a real invitation email was dispatched`);

    const [row] = await db.select().from(table as any).where(and(eq((table as any).learnerId, learnerId), eq(emailCol as any, account.email)));
    assert.equal(row.status, "PENDING", label);
    assert.equal(row[userCol], null, `${label}: no account is bound until the invitee accepts`);
    assert.equal(row.acceptedAt, null, label);
    assert.match(String(row.tokenHash), /^[0-9a-f]{64}$/, `${label}: a hashed single-use token`);
    assert.ok(row.expiresAt instanceof Date && row.expiresAt.getTime() > Date.now(), `${label}: an expiry`);

    // The emailed link carries the raw token; only its hash is stored.
    assert.equal(commsCalls.length, 1, label);
    const acceptUrl = String(commsCalls[0].acceptUrl);
    const raw = new URL(acceptUrl).searchParams.get("token");
    assert.ok(raw && raw.length >= 32, `${label}: the link carries a token`);
    assert.notEqual(raw, row.tokenHash);
  }
});

test("the delivery status is what the messaging service said — queued is not sent, and no provider is not sent", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  // The plan allows one caregiver seat, so each outcome has its own family.
  const families = [await setupLearner(db), await setupLearner(db), await setupLearner(db)];

  // The service accepted the message into ITS queue: delivery to the provider
  // is not confirmed. This used to be reported and recorded as "sent".
  commsAnswer = { status: "queued", messageId: "outbox-42" };
  const queuedEmail = `${uniq("cg-queued")}@x.local`;
  const queued = await invite(app, families[0].token, families[0].learnerId, "caregivers", queuedEmail);
  assert.equal(queued.statusCode, 201, queued.body);
  assert.deepEqual(queued.json().emailDelivery, { status: "queued" });
  let rows = await outboxFor(db, queuedEmail);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "queued");
  assert.equal(rows[0].providerMessageId, "outbox-42");

  // The service has no provider at all (dev mode): nothing will go out.
  commsAnswer = { status: "dev_mode" };
  const devEmail = `${uniq("cg-dev")}@x.local`;
  const dev = await invite(app, families[1].token, families[1].learnerId, "caregivers", devEmail);
  assert.equal(dev.statusCode, 201, dev.body);
  assert.deepEqual(dev.json().emailDelivery, { status: "not_sent", reason: "provider_not_configured" });
  rows = await outboxFor(db, devEmail);
  assert.equal(rows[0].status, "not_sent");

  // Only an explicit provider acceptance is a send.
  commsAnswer = { status: "sent", messageId: "m-9" };
  const sentEmail = `${uniq("cg-sent")}@x.local`;
  const sent = await invite(app, families[2].token, families[2].learnerId, "caregivers", sentEmail);
  assert.deepEqual(sent.json().emailDelivery, { status: "sent" });
  rows = await outboxFor(db, sentEmail);
  assert.equal(rows[0].status, "sent");
  assert.equal(rows[0].providerMessageId, "m-9");

  // The invitation itself exists in every case: the grant and the mail are
  // separate facts.
  const { learnerCaregivers } = await import("@aivo/db");
  const { inArray, and } = await import("drizzle-orm");
  const invites = await db
    .select()
    .from(learnerCaregivers)
    .where(
      and(
        inArray(learnerCaregivers.learnerId, families.map((f) => f.learnerId)),
        inArray(learnerCaregivers.caregiverEmail, [queuedEmail, devEmail, sentEmail]),
      ),
    );
  assert.equal(invites.length, 3);
  assert.ok(invites.every((i: any) => i.status === "PENDING"));
});

test("the explicit accept binds only an account that holds the invited role; any other account leaves the invitation PENDING and is told which role it needs", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learnerTeachers, auditEvents } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const { learnerId, token } = await setupLearner(db, "premium");

  // A parent's verified account is invited as a TEACHER: the ordinary
  // single-use invitation goes out (it is not seated silently).
  const parentAccount = await existingAccount(db, "PARENT", true);
  const sent = await invite(app, token, learnerId, "teachers", parentAccount.email);
  assert.equal(sent.statusCode, 201, sent.body);
  assert.equal(sent.json().status, "PENDING");
  const rawToken = new URL(String(commsCalls[0].acceptUrl)).searchParams.get("token");
  assert.ok(rawToken);

  const accept = async (claims: Record<string, unknown>, payload: Record<string, unknown>) =>
    app.inject({
      method: "POST",
      url: "/api/family/collaboration/accept-invite",
      headers: { authorization: `Bearer ${await tokenFor(claims)}` },
      payload,
    });
  const inviteRow = async () => {
    const [row] = await db
      .select()
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.teacherEmail, parentAccount.email)));
    return row;
  };

  // The PARENT account follows the link. It used to become the learner's
  // accepted teacher, an account that can never submit the teacher instrument.
  const [parentUser] = await (async () => {
    const { users } = await import("@aivo/db");
    return db.select().from(users).where(eq(users.id, parentAccount.id));
  })();
  const refused = await accept(
    { sub: parentAccount.id, tenantId: parentUser.tenantId, role: "PARENT", email: parentAccount.email },
    { token: rawToken },
  );
  assert.equal(refused.statusCode, 200, refused.body);
  assert.deepEqual(refused.json(), {
    accepted: [],
    count: 0,
    notAccepted: [
      { role: "teacher", learnerId, reason: "account_role_mismatch", requiredAccountRole: "TEACHER" },
    ],
  });
  let row = await inviteRow();
  assert.equal(row.status, "PENDING", "the invitation is still open");
  assert.equal(row.teacherUserId, null, "no account was bound");
  assert.equal(row.acceptedAt, null);
  assert.match(String(row.tokenHash), /^[0-9a-f]{64}$/, "the single-use token was not consumed");

  // The refusal is on the audit trail with the role the account held.
  const audits = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "TEAM_INVITE_ACCEPT_REFUSED"), eq(auditEvents.userId, parentAccount.id)));
  assert.equal(audits.length, 1);
  assert.equal((audits[0].details as any).callerRole, "PARENT");

  // The same refusal without a token (the in-app pending list path).
  const refusedScoped = await accept(
    { sub: parentAccount.id, tenantId: parentUser.tenantId, role: "PARENT", email: parentAccount.email },
    { role: "teacher", learnerId },
  );
  assert.equal(refusedScoped.json().count, 0);
  assert.equal(refusedScoped.json().notAccepted[0].reason, "account_role_mismatch");
  assert.equal((await inviteRow()).status, "PENDING");

  // The address is later held by a TEACHER account (the invitee signed up as
  // a teacher): the same link is still good and binds that account.
  const { users } = await import("@aivo/db");
  await db.update(users).set({ role: "TEACHER" } as any).where(eq(users.id, parentAccount.id));
  const ok = await accept(
    { sub: parentAccount.id, tenantId: parentUser.tenantId, role: "TEACHER", email: parentAccount.email },
    { token: rawToken },
  );
  assert.equal(ok.statusCode, 200, ok.body);
  assert.deepEqual(ok.json().accepted, [{ role: "teacher", learnerId }]);
  assert.deepEqual(ok.json().notAccepted, []);
  row = await inviteRow();
  assert.equal(row.status, "ACCEPTED");
  assert.equal(row.teacherUserId, parentAccount.id);
});
