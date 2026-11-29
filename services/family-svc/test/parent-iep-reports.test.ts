/**
 * Parent IEP progress report bundles (family offer).
 *
 *   Free      no IEP view, report or recommendation under the family plan
 *   Pro       one bundle per calendar month
 *   Premium   one bundle per week
 *
 * These tests drive the real library and routes against Postgres with a
 * controlled clock (every generation passes the instant it runs at):
 *
 *   - a five-week span, and the month-end boundary;
 *   - a duplicate worker run issues one bundle and one notification per parent;
 *   - no linked goals and low evidence are issued and say what is missing;
 *   - late evidence revises the same bundle and notifies no one again;
 *   - a missed delivery is retried for exactly the parent who was missed;
 *   - a tier change takes effect from the next period and back-fills nothing;
 *   - after a downgrade to Free a direct link to an issued bundle renders
 *     nothing, for the list, the detail and the export alike;
 *   - both parents read the same bundle with the same dates; nobody else can;
 *   - the existing family IEP routes are gated the same way, and a baseline
 *     purchase, an unactivated deployment and a school-sponsored learner
 *     are not.
 *
 * DB-gated: skipped without DATABASE_URL.
 */
import { test, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import {
  BASELINE_CONSUMER_OFFER_VERSION as BASE,
  CONSUMER_OFFER_VERSION_ENV,
  FAMILY_OFFER_2026_11_VERSION as NEW,
} from "@aivo/billing-entitlements";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _realTeardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
  __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerParentIepReportRoutes } = await import("../src/routes/parent-iep-reports.js");
  const { registerIepRoutes } = await import("../src/routes/iep.js");
  const { registerFamilyGoalsRoutes } = await import("../src/routes/family-goals.js");
  const { registerDataExportRoutes } = await import("../src/routes/data-export.js");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerParentIepReportRoutes(app);
  await registerIepRoutes(app);
  await registerFamilyGoalsRoutes(app);
  await registerReportsRecsRoutes(app);
  await registerDataExportRoutes(app);
  await app.ready();
  _realTeardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

const savedOffer = process.env[CONSUMER_OFFER_VERSION_ENV];
afterEach(() => {
  if (savedOffer === undefined) delete process.env[CONSUMER_OFFER_VERSION_ENV];
  else process.env[CONSUMER_OFFER_VERSION_ENV] = savedOffer;
});
after(async () => {
  if (_realTeardown) await _realTeardown();
});
const sell = (v: string | null) => {
  if (v == null) delete process.env[CONSUMER_OFFER_VERSION_ENV];
  else process.env[CONSUMER_OFFER_VERSION_ENV] = v;
};

const lib = () => import("../src/lib/parent-iep-reports.js");
const silent = { warn: () => {} };

let counter = 0;
const uniq = (p: string) => `${p}-${Date.now()}-${(counter += 1)}`;
const d = (iso: string) => new Date(iso);

/**
 * The fixtures live in 2027, ahead of the real clock, so the catch-up a
 * route performs on read (at the real "now") never adds a bundle of its own.
 * 1 February 2027 is a Monday.
 */
const PLAN_START = d("2027-01-15T00:00:00Z");

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function setupFamily(
  db: any,
  opts: {
    planId?: "free" | "pro" | "premium" | "enterprise";
    planVersion?: string;
    sponsorshipType?: string;
    timezone?: string | null;
    goals?: number;
  } = {},
) {
  const { tenants, users, learners, learnerPlanAssignments, iepGoals } = await import("@aivo/db");
  const [t] = await db.insert(tenants).values({ name: uniq("iepfam"), type: "B2C_FAMILY" } as any).returning();
  const mkParent = async (label: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name: label,
        role: "PARENT",
        email: `${uniq(label)}@iep.test.local`,
        emailVerified: true,
        timezone: opts.timezone ?? null,
      } as any)
      .returning();
    return u;
  };
  const parent = await mkParent("owner");
  const [kid] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Maya Kid", role: "LEARNER", email: `${uniq("kid")}@iep.test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: kid.id, parentId: parent.id, name: "Maya Kid" } as any)
    .returning();
  const planId = opts.planId ?? "free";
  if (planId !== "free") {
    await db.insert(learnerPlanAssignments).values({
      learnerId: learner.id,
      tenantId: t.id,
      accountOwnerId: parent.id,
      planId,
      planVersion: opts.planVersion ?? NEW,
      status: "active",
      sponsorshipType: opts.sponsorshipType ?? (planId === "enterprise" ? "enterprise" : "consumer"),
      effectiveAt: PLAN_START,
    } as any);
  }
  const goalIds: string[] = [];
  for (let i = 0; i < (opts.goals ?? 2); i += 1) {
    const [g] = await db
      .insert(iepGoals)
      .values({
        learnerId: learner.id,
        goalText: `Goal ${i + 1}: read a grade-level passage aloud`,
        domain: i === 0 ? "reading" : "math",
        baseline: "40 words per minute",
        targetCriteria: "70 words per minute",
        currentProgress: 30 + i * 10,
      } as any)
      .returning();
    goalIds.push(g.id);
  }
  const token = await tokenFor({ sub: parent.id, tenantId: t.id, role: "PARENT", email: parent.email });
  return {
    tenantId: t.id as string,
    parentId: parent.id as string,
    learnerId: learner.id as string,
    token,
    goalIds,
    mkParent,
  };
}

async function addCoParent(db: any, fam: { tenantId: string; learnerId: string; mkParent: (l: string) => Promise<any> }) {
  const { learnerParents } = await import("@aivo/db");
  const u = await fam.mkParent("coparent");
  await db.insert(learnerParents).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    userId: u.id,
    parentEmail: u.email,
    isPrimary: false,
    source: "family_invitation",
    status: "ACTIVE",
  } as any);
  const token = await tokenFor({ sub: u.id, tenantId: fam.tenantId, role: "PARENT", email: u.email });
  return { id: u.id as string, token };
}

async function addSession(db: any, fam: { tenantId: string; learnerId: string }, completedAt: Date, minutes = 20) {
  const { lessonSessions } = await import("@aivo/db");
  await db.insert(lessonSessions).values({
    tenantId: fam.tenantId,
    learnerId: fam.learnerId,
    tutorSku: "ADDON_TUTOR_ELA",
    subject: "ela",
    status: "COMPLETED",
    durationSeconds: minutes * 60,
    startedAt: new Date(completedAt.getTime() - minutes * 60_000),
    completedAt,
  } as any);
}

async function addNote(db: any, fam: { learnerId: string; parentId: string }, goalId: string, at: Date) {
  const { iepProfiles, iepProgressNotes } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  let [profile] = await db.select().from(iepProfiles).where(eq(iepProfiles.learnerId, fam.learnerId)).limit(1);
  if (!profile) {
    [profile] = await db.insert(iepProfiles).values({ learnerId: fam.learnerId } as any).returning();
  }
  await db.insert(iepProgressNotes).values({
    iepProfileId: profile.id,
    learnerId: fam.learnerId,
    goalId,
    authorId: fam.parentId,
    body: "Read the passage with two prompts.",
    visibility: "parent",
    createdAt: at,
  } as any);
}

async function bundlesFor(db: any, learnerId: string) {
  const { parentIepReportBundles } = await import("@aivo/db");
  const { eq, asc } = await import("drizzle-orm");
  return db
    .select()
    .from(parentIepReportBundles)
    .where(eq(parentIepReportBundles.learnerId, learnerId))
    .orderBy(asc(parentIepReportBundles.dueAt));
}

async function noticesFor(db: any, learnerId: string) {
  const { parentNotifications } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  return db
    .select()
    .from(parentNotifications)
    .where(and(eq(parentNotifications.learnerId, learnerId), eq(parentNotifications.type, "parent_iep_report_ready")));
}

/** Issue and deliver whatever is due for one learner at `at`. */
async function tick(db: any, learnerId: string, at: Date) {
  const { resolveParentIepAccess, ensureParentIepBundles, deliverParentIepBundle } = await lib();
  const access = (await resolveParentIepAccess(db, learnerId, at))!;
  const ensured = await ensureParentIepBundles(db, access, at);
  for (const bundle of ensured.created) {
    await deliverParentIepBundle(db, silent, { bundle, learner: access.learner, at });
  }
  return ensured;
}

const get = (app: any, token: string, url: string) =>
  app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });

// ── cadence ─────────────────────────────────────────────────────────────────

test("a five-week span: Premium receives five weekly bundles, Pro the month that closed", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const premium = await setupFamily(db, { planId: "premium" });
  const pro = await setupFamily(db, { planId: "pro" });

  // Monday 1 February to Monday 8 March 2027: five weeks close.
  const mondays = ["2027-02-08", "2027-02-15", "2027-02-22", "2027-03-01", "2027-03-08"];
  // A new subscriber's first bundle is the most recent closed period only.
  await tick(db, premium.learnerId, d("2027-02-01T00:00:00Z"));
  await tick(db, pro.learnerId, d("2027-02-01T00:00:00Z"));
  for (const monday of mondays) {
    await tick(db, premium.learnerId, d(`${monday}T00:00:00Z`));
    await tick(db, pro.learnerId, d(`${monday}T00:00:00Z`));
  }

  const weekly = await bundlesFor(db, premium.learnerId);
  assert.deepEqual(
    weekly.map((b: any) => b.periodKey),
    ["weekly:2027-01-25", "weekly:2027-02-01", "weekly:2027-02-08", "weekly:2027-02-15", "weekly:2027-02-22", "weekly:2027-03-01"],
  );
  assert.ok(weekly.every((b: any) => b.cadence === "weekly"));
  const feb1 = weekly[1];
  assert.deepEqual([feb1.periodStart, feb1.periodEnd], ["2027-02-01", "2027-02-07"]);
  assert.equal(feb1.dueAt.toISOString(), "2027-02-08T00:00:00.000Z");

  const monthly = await bundlesFor(db, pro.learnerId);
  assert.deepEqual(monthly.map((b: any) => b.periodKey), ["monthly:2027-01", "monthly:2027-02"]);
  assert.deepEqual([monthly[1].periodStart, monthly[1].periodEnd], ["2027-02-01", "2027-02-28"]);
});

test("month-end: nothing before the month closes, one bundle at the boundary, in the family's time zone", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const utc = await setupFamily(db, { planId: "pro" });
  const pacific = await setupFamily(db, { planId: "pro", timezone: "America/Los_Angeles" });
  // Get January out of the way so February is the period under test.
  await tick(db, utc.learnerId, d("2027-02-01T12:00:00Z"));
  await tick(db, pacific.learnerId, d("2027-02-01T12:00:00Z"));

  // The last instant of February (UTC): nothing new.
  await tick(db, utc.learnerId, d("2027-02-28T23:59:59Z"));
  assert.deepEqual((await bundlesFor(db, utc.learnerId)).map((b: any) => b.periodKey), ["monthly:2027-01"]);
  // The first instant of March: February's bundle.
  await tick(db, utc.learnerId, d("2027-03-01T00:00:00Z"));
  assert.deepEqual((await bundlesFor(db, utc.learnerId)).map((b: any) => b.periodKey), ["monthly:2027-01", "monthly:2027-02"]);

  // In Los Angeles the month closes eight hours later.
  await tick(db, pacific.learnerId, d("2027-03-01T07:59:59Z"));
  assert.equal((await bundlesFor(db, pacific.learnerId)).length, 1);
  await tick(db, pacific.learnerId, d("2027-03-01T08:00:00Z"));
  const rows = await bundlesFor(db, pacific.learnerId);
  assert.equal(rows.length, 2);
  assert.deepEqual(
    [rows[1].periodStart, rows[1].periodEnd, rows[1].timeZone, rows[1].dueAt.toISOString()],
    ["2027-02-01", "2027-02-28", "America/Los_Angeles", "2027-03-01T08:00:00.000Z"],
  );
});

// ── idempotency ─────────────────────────────────────────────────────────────

test("a duplicate worker run issues one bundle and one notification per parent", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const fam = await setupFamily(db, { planId: "premium" });
  const co = await addCoParent(db, fam);
  const at = d("2027-02-08T00:05:00Z");
  // Two workers reach the same period at the same time, then a third pass.
  await Promise.all([tick(db, fam.learnerId, at), tick(db, fam.learnerId, at)]);
  await tick(db, fam.learnerId, d("2027-02-08T01:05:00Z"));

  const bundles = await bundlesFor(db, fam.learnerId);
  assert.equal(bundles.length, 1);
  assert.equal(bundles[0].periodKey, "weekly:2027-02-01");
  assert.equal(bundles[0].revision, 1);
  const notices = await noticesFor(db, fam.learnerId);
  assert.equal(notices.length, 2, "one in-app notice for each of the two parents");
  assert.deepEqual(notices.map((n: any) => n.parentId).sort(), [fam.parentId, co.id].sort());
  assert.ok(notices.every((n: any) => n.actionUrl === `/parent/learners/${fam.learnerId}/iep/reports/${bundles[0].id}`));

  // Delivering the same bundle again creates nothing.
  const { deliverParentIepBundle, resolveParentIepAccess } = await lib();
  const access = (await resolveParentIepAccess(db, fam.learnerId, at))!;
  const again = await deliverParentIepBundle(db, silent, { bundle: bundles[0], learner: access.learner, at });
  assert.deepEqual([again.inAppCreated, again.emailQueued, again.duplicates], [0, 0, 2]);
  assert.equal((await noticesFor(db, fam.learnerId)).length, 2);
  const { emailOutbox } = await import("@aivo/db");
  const { like } = await import("drizzle-orm");
  const emails = await db.select().from(emailOutbox).where(like(emailOutbox.dedupeKey, `parent-iep-report|${bundles[0].id}|%`));
  assert.equal(emails.length, 2);
  assert.ok(emails.every((e: any) => e.templateAlias === "parent_iep_progress_report_ready"));
});

test("the scheduled pass finds the learner, issues what is due and is safe to repeat", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const { runParentIepReportsOnce } = await lib();
  const fam = await setupFamily(db, { planId: "premium" });
  const now = d("2027-02-08T02:00:00Z");
  const first = await runParentIepReportsOnce(db, { log: silent, now });
  assert.ok(first.learnersScanned >= 1);
  assert.ok(first.bundlesCreated >= 1);
  const second = await runParentIepReportsOnce(db, { log: silent, now });
  assert.equal((await bundlesFor(db, fam.learnerId)).length, 1);
  assert.equal((await noticesFor(db, fam.learnerId)).length, 1);
  assert.equal(second.failures, 0);
});

// ── what a bundle says ──────────────────────────────────────────────────────

test("no linked goals and low evidence are issued and say what is missing", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const noGoals = await setupFamily(db, { planId: "premium", goals: 0 });
  await addSession(db, noGoals, d("2027-02-03T16:00:00Z"));
  await tick(db, noGoals.learnerId, d("2027-02-08T00:00:00Z"));
  const [a] = await bundlesFor(db, noGoals.learnerId);
  assert.equal(a.evidenceState, "no_linked_goals");
  assert.deepEqual(a.missing, ["linked_goals"]);
  assert.deepEqual(a.goals, []);
  assert.equal((a.evidence as any).sessionCount, 1);

  const low = await setupFamily(db, { planId: "premium", goals: 2 });
  await addSession(db, low, d("2027-02-03T16:00:00Z"));
  await tick(db, low.learnerId, d("2027-02-08T00:00:00Z"));
  const [b] = await bundlesFor(db, low.learnerId);
  assert.equal(b.evidenceState, "low_evidence");
  assert.deepEqual(b.missing, ["practice_sessions", "goal_observations"]);
  assert.equal((b.goals as any[]).length, 2);
  // The goals are reported as recorded; no progress is invented for them.
  assert.deepEqual((b.goals as any[]).map((g) => g.observationsInPeriod), [0, 0]);

  const enough = await setupFamily(db, { planId: "premium", goals: 2 });
  await addSession(db, enough, d("2027-02-02T16:00:00Z"), 25);
  await addSession(db, enough, d("2027-02-04T16:00:00Z"), 15);
  await addNote(db, enough, enough.goalIds[0], d("2027-02-05T10:00:00Z"));
  // Practice outside the period is not counted.
  await addSession(db, enough, d("2027-02-09T16:00:00Z"), 60);
  await tick(db, enough.learnerId, d("2027-02-08T00:00:00Z"));
  const [c] = await bundlesFor(db, enough.learnerId);
  assert.equal(c.evidenceState, "sufficient");
  assert.deepEqual(c.missing, []);
  assert.deepEqual(
    [(c.evidence as any).sessionCount, (c.evidence as any).activeMinutes, (c.evidence as any).goalsWithEvidenceCount],
    [2, 40, 1],
  );
});

test("late evidence revises the same bundle and notifies no one again", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const fam = await setupFamily(db, { planId: "premium", goals: 1 });
  await addSession(db, fam, d("2027-02-02T16:00:00Z"));
  await tick(db, fam.learnerId, d("2027-02-08T00:00:00Z"));
  const [before] = await bundlesFor(db, fam.learnerId);
  assert.equal(before.revision, 1);
  assert.equal(before.evidenceState, "low_evidence");
  assert.equal((await noticesFor(db, fam.learnerId)).length, 1);

  // A session and a note for the closed week arrive two days late.
  await addSession(db, fam, d("2027-02-06T17:00:00Z"));
  await addNote(db, fam, fam.goalIds[0], d("2027-02-06T18:00:00Z"));
  const ensured = await tick(db, fam.learnerId, d("2027-02-10T09:00:00Z"));
  assert.equal(ensured.created.length, 0);
  assert.equal(ensured.revised.length, 1);

  const rows = await bundlesFor(db, fam.learnerId);
  assert.equal(rows.length, 1, "the same bundle, not a second one");
  const afterRow = rows[0];
  assert.equal(afterRow.id, before.id);
  assert.equal(afterRow.revision, 2);
  assert.equal(afterRow.evidenceState, "sufficient");
  assert.notEqual(afterRow.contentHash, before.contentHash);
  assert.equal((await noticesFor(db, fam.learnerId)).length, 1, "a revision does not notify again");

  // Unchanged evidence does not bump the revision.
  await tick(db, fam.learnerId, d("2027-02-10T10:00:00Z"));
  assert.equal((await bundlesFor(db, fam.learnerId))[0].revision, 2);
  // Outside the late-evidence window the bundle is settled.
  await addSession(db, fam, d("2027-02-07T12:00:00Z"));
  const settled = await tick(db, fam.learnerId, d("2027-02-16T00:00:00Z"));
  assert.equal(settled.revised.length, 0);
});

test("a missed delivery is retried for exactly the parent who was missed", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const { parentIepReportDeliveries, parentIepReportBundles, parentNotifications } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const { deliverParentIepBundle, resolveParentIepAccess } = await lib();
  const fam = await setupFamily(db, { planId: "premium" });
  const co = await addCoParent(db, fam);
  await tick(db, fam.learnerId, d("2027-02-08T00:00:00Z"));
  const [bundle] = await bundlesFor(db, fam.learnerId);

  // Simulate the second parent's delivery having been lost.
  await db
    .delete(parentIepReportDeliveries)
    .where(and(eq(parentIepReportDeliveries.bundleId, bundle.id), eq(parentIepReportDeliveries.parentUserId, co.id)));
  await db
    .delete(parentNotifications)
    .where(and(eq(parentNotifications.learnerId, fam.learnerId), eq(parentNotifications.parentId, co.id)));
  await db.update(parentIepReportBundles).set({ deliveryState: "failed" } as any).where(eq(parentIepReportBundles.id, bundle.id));

  const access = (await resolveParentIepAccess(db, fam.learnerId))!;
  const retry = await deliverParentIepBundle(db, silent, { bundle, learner: access.learner, at: d("2027-02-08T03:00:00Z") });
  assert.equal(retry.inAppCreated, 1, "only the missed parent is notified");
  assert.equal(retry.duplicates, 1);
  const notices = await noticesFor(db, fam.learnerId);
  assert.equal(notices.length, 2);
  const [afterRetry] = await bundlesFor(db, fam.learnerId);
  assert.equal(afterRetry.deliveryState, "delivered");
  assert.equal(afterRetry.deliveryAttempts, 2);
});

// ── plan changes ────────────────────────────────────────────────────────────

test("a tier change takes effect from the next period and back-fills nothing", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db, { planId: "pro" });
  await tick(db, fam.learnerId, d("2027-02-01T00:00:00Z")); // January's monthly bundle

  // Upgrade to Premium on Wednesday 17 February.
  await db.update(learnerPlanAssignments).set({ planId: "premium" } as any).where(eq(learnerPlanAssignments.learnerId, fam.learnerId));
  await tick(db, fam.learnerId, d("2027-02-17T12:00:00Z"));
  await tick(db, fam.learnerId, d("2027-02-22T00:00:00Z"));
  await tick(db, fam.learnerId, d("2027-03-01T00:00:00Z"));
  const keys = (await bundlesFor(db, fam.learnerId)).map((b: any) => b.periodKey);
  // The most recent closed week at the upgrade, then each week as it closes.
  // The earlier February weeks are not back-filled, and there is no monthly
  // bundle for February: weekly reports replaced it.
  assert.deepEqual(keys, ["monthly:2027-01", "weekly:2027-02-08", "weekly:2027-02-15", "weekly:2027-02-22"]);

  // Downgrade to Pro: the weeks stop and the next month closes as a month.
  await db.update(learnerPlanAssignments).set({ planId: "pro" } as any).where(eq(learnerPlanAssignments.learnerId, fam.learnerId));
  await tick(db, fam.learnerId, d("2027-03-08T00:00:00Z"));
  await tick(db, fam.learnerId, d("2027-03-15T00:00:00Z"));
  assert.equal((await bundlesFor(db, fam.learnerId)).length, 4, "no weekly bundle after the downgrade");
  await tick(db, fam.learnerId, d("2027-04-01T00:00:00Z"));
  assert.equal((await bundlesFor(db, fam.learnerId)).at(-1).periodKey, "monthly:2027-03");
});

test("after a downgrade to Free a direct link to an issued bundle renders nothing", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerPlanAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const fam = await setupFamily(db, { planId: "premium" });
  await tick(db, fam.learnerId, d("2027-02-08T00:00:00Z"));
  const [bundle] = await bundlesFor(db, fam.learnerId);
  const base = `/api/family/learners/${fam.learnerId}/iep-reports`;

  // While entitled: list, detail and export all work.
  const list = await get(app, fam.token, base);
  assert.equal(list.statusCode, 200, list.body);
  assert.equal(list.headers["cache-control"], "private, no-store");
  assert.deepEqual(list.json().bundles.map((b: any) => b.id), [bundle.id]);
  assert.equal(list.json().cadence, "weekly");
  const detail = await get(app, fam.token, `${base}/${bundle.id}`);
  assert.equal(detail.statusCode, 200);
  assert.equal(detail.json().documentKind, "parent_progress_report");
  const html = await get(app, fam.token, `${base}/${bundle.id}/export`);
  assert.equal(html.statusCode, 200);
  assert.match(html.headers["content-type"], /text\/html/);
  assert.match(html.headers["content-disposition"], /attachment/);
  assert.match(html.body, /not a school-issued IEP document/);
  assert.match(html.body, /Maya/);

  // The subscription ends: the learner is on Free.
  await db.update(learnerPlanAssignments).set({ status: "canceled" } as any).where(eq(learnerPlanAssignments.learnerId, fam.learnerId));
  for (const url of [base, `${base}/${bundle.id}`, `${base}/${bundle.id}/export`]) {
    const res = await get(app, fam.token, url);
    assert.equal(res.statusCode, 403, url);
    const body = res.json();
    assert.equal(body.code, "parent_iep_access_unavailable");
    assert.equal(body.recommendedPlanId, "pro");
    assert.equal(body.planId, "free");
    // No report data rides along on the refusal.
    for (const key of ["goals", "evidence", "recommendations", "bundles", "periodStart"]) {
      assert.equal(body[key], undefined, key);
    }
    assert.ok(!res.body.includes("read a grade-level passage"), "goal text never renders");
  }
  // The access summary still answers, with no report data, so the client can
  // show the locked state.
  const access = await get(app, fam.token, `/api/family/learners/${fam.learnerId}/iep-access`);
  assert.equal(access.statusCode, 200);
  assert.deepEqual(
    [access.json().allowed, access.json().access, access.json().cadence, access.json().recommendedPlanId],
    [false, "unavailable", "none", "pro"],
  );
  // The bundle is kept, not deleted: resubscribing restores it.
  assert.equal((await bundlesFor(db, fam.learnerId)).length, 1);
  await db.update(learnerPlanAssignments).set({ status: "active" } as any).where(eq(learnerPlanAssignments.learnerId, fam.learnerId));
  assert.equal((await get(app, fam.token, `${base}/${bundle.id}`)).statusCode, 200);
});

// ── who can read ────────────────────────────────────────────────────────────

test("both parents read the same bundle with the same dates; nobody else can", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const { learnerParents, users } = await import("@aivo/db");
  const { and, eq } = await import("drizzle-orm");
  const fam = await setupFamily(db, { planId: "pro", timezone: "America/Los_Angeles" });
  const co = await addCoParent(db, fam);
  await tick(db, fam.learnerId, d("2027-03-01T08:00:00Z"));
  const [bundle] = await bundlesFor(db, fam.learnerId);
  const url = `/api/family/learners/${fam.learnerId}/iep-reports/${bundle.id}`;

  const a = (await get(app, fam.token, url)).json();
  const second = await get(app, co.token, url);
  assert.equal(second.statusCode, 200, second.body);
  const b = second.json();
  // The same bundle, and the same civil dates whatever zone the viewer is in.
  for (const key of ["id", "periodStart", "periodEnd", "timeZone", "dueAt", "contentHash", "revision"]) {
    assert.deepEqual(b[key], a[key], key);
  }
  assert.deepEqual([a.periodStart, a.periodEnd, a.timeZone], ["2027-02-01", "2027-02-28", "America/Los_Angeles"]);

  // A parent in the same tenant with no seat for this learner.
  const [stranger] = await db
    .insert(users)
    .values({ tenantId: fam.tenantId, name: "Stranger", role: "PARENT", email: `${uniq("stranger")}@iep.test.local` } as any)
    .returning();
  const strangerToken = await tokenFor({ sub: stranger.id, tenantId: fam.tenantId, role: "PARENT", email: stranger.email });
  const refused = await get(app, strangerToken, url);
  assert.equal(refused.statusCode, 403);
  assert.equal(refused.json().code, "parent_owner_required");
  assert.ok(!refused.body.includes(bundle.contentHash));
  assert.equal((await get(app, strangerToken, `/api/family/learners/${fam.learnerId}/iep-access`)).statusCode, 403);

  // Another family's parent using this bundle id under their own learner.
  const other = await setupFamily(db, { planId: "pro" });
  const crossed = await get(app, other.token, `/api/family/learners/${other.learnerId}/iep-reports/${bundle.id}`);
  assert.equal(crossed.statusCode, 404);
  assert.equal(crossed.json().code, "report_not_found");
  assert.ok(!crossed.body.includes(bundle.contentHash));

  // No token at all.
  assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);

  // A revoked second parent loses access at once.
  await db
    .update(learnerParents)
    .set({ status: "REVOKED" } as any)
    .where(and(eq(learnerParents.learnerId, fam.learnerId), eq(learnerParents.userId, co.id)));
  const revoked = await get(app, co.token, url);
  assert.equal(revoked.statusCode, 403);
  assert.equal(revoked.json().code, "parent_owner_required");
  assert.equal((await get(app, fam.token, url)).statusCode, 200);
});

// ── the existing family IEP routes ──────────────────────────────────────────

test("Free family membership alone grants no IEP access, on the existing routes too", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const fam = await setupFamily(db, { planId: "free" });

  for (const path of ["goals", "profile", "documents", "progress", "report"]) {
    const res = await get(app, fam.token, `/api/family/iep/${fam.learnerId}/${path}`);
    assert.equal(res.statusCode, 403, path);
    assert.equal(res.json().code, "parent_iep_access_unavailable", path);
    assert.ok(!res.body.includes("read a grade-level passage"), `${path} must not render goal text`);
  }
  const goal = await get(app, fam.token, `/api/family/iep/${fam.learnerId}/goals/${fam.goalIds[0]}`);
  assert.equal(goal.statusCode, 403);

  // The reports list still serves the ordinary progress entry, without the IEP one.
  const reports = await get(app, fam.token, `/api/family/learners/${fam.learnerId}/reports`);
  assert.equal(reports.statusCode, 200);
  assert.ok(!reports.json().some((r: any) => r.type === "iep"));

  // The bundle routes refuse, and the job issues nothing for a Free learner.
  const list = await get(app, fam.token, `/api/family/learners/${fam.learnerId}/iep-reports`);
  assert.equal(list.statusCode, 403);
  await tick(db, fam.learnerId, d("2027-02-08T00:00:00Z"));
  assert.equal((await bundlesFor(db, fam.learnerId)).length, 0);
  assert.equal((await noticesFor(db, fam.learnerId)).length, 0);
});

test("paid family plans read the existing IEP routes", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  for (const planId of ["pro", "premium"] as const) {
    const fam = await setupFamily(db, { planId });
    const goals = await get(app, fam.token, `/api/family/iep/${fam.learnerId}/goals`);
    assert.equal(goals.statusCode, 200, planId);
    assert.equal(goals.json().length, 2);
    const reports = await get(app, fam.token, `/api/family/learners/${fam.learnerId}/reports`);
    assert.ok(reports.json().some((r: any) => r.type === "iep"), planId);
  }
});

test("with AIVO_CONSUMER_OFFER_VERSION unset, baseline 2026-11-22.1 IEP gating and schedule apply by default", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();

  sell(null);
  const pro = await setupFamily(db, { planId: "pro", planVersion: BASE });
  assert.equal((await get(app, pro.token, `/api/family/iep/${pro.learnerId}/goals`)).statusCode, 200);
  const access = (await get(app, pro.token, `/api/family/learners/${pro.learnerId}/iep-access`)).json();
  assert.deepEqual([access.allowed, access.cadence, access.offerVersion], [true, "monthly", BASE]);
  assert.ok(access.schedule.nextDueAt, "Pro has a monthly schedule by default");

  const free = await setupFamily(db, { planId: "free" });
  assert.equal((await get(app, free.token, `/api/family/iep/${free.learnerId}/goals`)).statusCode, 403);
  const reports = await get(app, free.token, `/api/family/learners/${free.learnerId}/reports`);
  assert.ok(!reports.json().some((r: any) => r.type === "iep"));
});

test("a school-sponsored learner is not gated by the family offer and gets no family schedule", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const fam = await setupFamily(db, { planId: "enterprise" });
  assert.equal((await get(app, fam.token, `/api/family/iep/${fam.learnerId}/goals`)).statusCode, 200);
  const access = (await get(app, fam.token, `/api/family/learners/${fam.learnerId}/iep-access`)).json();
  assert.deepEqual([access.allowed, access.source], [true, "organization"]);
  await tick(db, fam.learnerId, d("2027-03-01T00:00:00Z"));
  assert.equal((await bundlesFor(db, fam.learnerId)).length, 0);
});

test("the schedule a parent sees names the period in progress and the next due date", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  sell(NEW);
  const { resolveParentIepAccess, parentIepSchedule } = await lib();
  const pro = await setupFamily(db, { planId: "pro", timezone: "America/New_York" });
  const access = (await resolveParentIepAccess(db, pro.learnerId))!;
  const s = parentIepSchedule(access, d("2027-02-17T12:00:00Z"));
  assert.equal(s.cadence, "monthly");
  assert.deepEqual(s.currentPeriod, { periodKey: "monthly:2027-02", periodStart: "2027-02-01", periodEnd: "2027-02-28" });
  assert.equal(s.nextDueAt, "2027-03-01T05:00:00.000Z");
  assert.equal(s.timeZone, "America/New_York");
});


test("the parent receives the canonical goals and linked observations in force for the closed period", { skip: SKIP }, async (t) => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const fam = await setupFamily(db, { planId: "premium" });
  const { spedIepPlans, spedIepVersions, spedGoals, spedGoalObservations, spedProgressReports } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
  __setIepCutoverLoaderForTests(async (tenantId) => ({ iepCanonicalCutover: tenantId === fam.tenantId }));
  t.after(() => __setIepCutoverLoaderForTests(null));
  const scope = { tenantId: fam.tenantId, learnerId: fam.learnerId, districtId: fam.tenantId, schoolId: crypto.randomUUID() };
  const [plan] = await db.insert(spedIepPlans).values({ ...scope, lifecycleState: "active" }).returning();
  const [version] = await db.insert(spedIepVersions).values({ ...scope, planId: plan.id, versionNumber: 1, state: "active",
    activatedAt: d("2027-01-30T12:00Z"), effectiveStart: "2027-02-01", reason: "initial", contentHash: "period-one" }).returning();
  const [goal] = await db.insert(spedGoals).values({ ...scope, planId: plan.id, versionId: version.id, statement: "Name the initial sound",
    baselineStatement: "Two sounds", targetStatement: "Eight sounds", domain: "speech" }).returning();
  const obs = { ...scope, planId: plan.id, versionId: version.id, goalId: goal.id, sourceKind: "probe", instrument: "sound probe",
    observerRole: "provider", setting: "school", channel: "spoken", quality: "high", observedAt: d("2027-02-05T12:00Z") };
  await db.insert(spedGoalObservations).values([{ ...obs, sourceEventId: crypto.randomUUID() },
    { ...obs, sourceEventId: crypto.randomUUID(), excludedAt: d("2027-02-06T10:00Z") }]);
  const { spedServicePrescriptions, spedServiceDeliveries } = await import("@aivo/db");
  const providerId = crypto.randomUUID();
  const [prescription] = await db.insert(spedServicePrescriptions).values({
    ...scope, planId: plan.id, versionId: version.id, providerId, serviceType: "speech", category: "related_service",
    providerRole: "slp", frequencyCount: 1, frequencyPeriod: "weekly", sessionMinutes: 30, location: "school",
    groupSize: "individual", startDate: "2027-01-01", endDate: "2027-06-30",
  }).returning();
  const service = { ...scope, planId: plan.id, versionId: version.id, servicePrescriptionId: prescription.id,
    providerId, scheduledFor: d("2027-02-05T12:00Z"), learnerAttended: true, providerAttended: true, note: "Private provider note" };
  await db.insert(spedServiceDeliveries).values([
    { ...service, outcome: "partial", deliveredMinutes: 15, sourceEventId: crypto.randomUUID() },
    { ...service, outcome: "delivered", deliveredMinutes: 30, sourceEventId: crypto.randomUUID() },
    { ...service, outcome: "missed_provider_cancelled", providerAttended: false, deliveredMinutes: 0, sourceEventId: crypto.randomUUID() },
    { ...service, outcome: "delivered", deliveredMinutes: 50, scheduledFor: d("2027-02-08T00:00Z"), sourceEventId: crypto.randomUUID() },
  ]);
  const [future] = await db.insert(spedIepVersions).values({ ...scope, planId: plan.id, versionNumber: 2, state: "draft",
    reason: "amendment", contentHash: "draft" }).returning();
  await db.insert(spedGoals).values({ ...scope, planId: plan.id, versionId: future.id, statement: "Draft goal",
    baselineStatement: "Baseline", targetStatement: "Target", domain: "speech" });
  const [schoolReport] = await db.insert(spedProgressReports).values({
    ...scope, planId: plan.id, versionId: version.id, contentHash: "school-report",
    reportingPeriodStart: "2027-02-01", reportingPeriodEnd: "2027-02-07", reportingPeriodLabel: "First week",
    goals: [{ goalId: goal.id, status: "on_track", narrative: "Private draft narrative" }],
  }).returning();
  await tick(db, fam.learnerId, d("2027-02-08T00:00:00Z"));
  const bundle = (await bundlesFor(db, fam.learnerId)).find((row: { periodKey: string }) => row.periodKey === "weekly:2027-02-01");
  assert.ok(bundle);
  const res = await get(app, fam.token, `/api/family/learners/${fam.learnerId}/iep-reports/${bundle.id}`);
  assert.equal(res.statusCode, 200, res.body);
  assert.deepEqual(res.json().goals.map((g: BundleGoalView) => [g.goalId, g.goalText, g.observationsInPeriod, g.currentProgress]),
    [[goal.id, "Name the initial sound", 1, null]]);
  assert.equal(res.json().evidence.deliveredServiceMinutes, 45);
  assert.equal(res.json().evidence.activeMinutes, 0);
  assert.equal(res.json().goals[0].status, null);
  const copy = await get(app, fam.token, `/api/family/learners/${fam.learnerId}/iep-reports/${bundle.id}/export`);
  assert.equal(copy.statusCode, 200);
  assert.match(copy.body, /IEP service minutes delivered during this period: 45/);
  assert.doesNotMatch(res.body + copy.body, /Draft goal|read a grade-level passage|Private provider note/);

  // Late publication may update the bundle. A replacement that starts in the
  // next period must never change the goal attached to this closed period.
  await db.update(spedProgressReports).set({ releasedAt: d("2027-02-09T12:00Z") })
    .where(eq(spedProgressReports.id, schoolReport.id));
  await db.update(spedIepVersions).set({ state: "superseded", supersededAt: d("2027-02-05T10:00Z") })
    .where(eq(spedIepVersions.id, version.id));
  await db.update(spedIepVersions).set({ state: "active", activatedAt: d("2027-02-05T10:00Z"), effectiveStart: "2027-02-08" })
    .where(eq(spedIepVersions.id, future.id));
  await db.update(spedIepPlans).set({ activeVersionId: future.id }).where(eq(spedIepPlans.id, plan.id));
  await tick(db, fam.learnerId, d("2027-02-09T12:00Z"));
  const revised = await get(app, fam.token, `/api/family/learners/${fam.learnerId}/iep-reports/${bundle.id}`);
  assert.equal(revised.statusCode, 200, revised.body);
  assert.deepEqual(revised.json().goals.map((g: { goalId: string; status: string }) => [g.goalId, g.status]), [[goal.id, "on_track"]]);
  assert.doesNotMatch(revised.body, /Draft goal|Private draft narrative/);
});

type BundleGoalView = { goalId: string; goalText: string; observationsInPeriod: number; currentProgress: number | null };

test("cut-over family reads resolve active goals and old links, and expose only released reports", { skip: SKIP }, async (t) => {
  const { app, db } = await bootstrap();
  sell(NEW);
  const fam = await setupFamily(db, { planId: "premium", goals: 1 });
  const { iepProfiles, spedIepPlans, spedIepVersions, spedGoals, spedProgressReports } = await import("@aivo/db");
  const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
  __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
  t.after(() => __setIepCutoverLoaderForTests(null));
  const reports = () => get(app, fam.token, `/api/family/learners/${fam.learnerId}/reports`);
  const detail = () => get(app, fam.token, `/api/family/learners/${fam.learnerId}/detail`);
  const exportUrl = `/api/family/data-export/${fam.learnerId}`;
  const portable = () => get(app, fam.token, exportUrl);
  const [legacyProfile] = await db.insert(iepProfiles).values({ learnerId: fam.learnerId, placement: "Legacy placement" }).returning();
  const first = await portable();
  assert.equal(first.statusCode, 200, first.body);
  assert.equal((await detail()).json().hasIep, false);
  assert.equal(first.json().iep.profile, null, "an empty canonical workspace has no current plan");
  assert.deepEqual(first.json().iep.goals, []);
  assert.equal(first.json().iep.legacyHistory.profile.id, legacyProfile.id);
  assert.equal(first.json().iep.legacyHistory.goals[0].id, fam.goalIds[0]);
  assert.equal((await reports()).json().some((r: { type: string }) => r.type === "iep"), false);
  const unrelated = await setupFamily(db);
  assert.equal((await get(app, unrelated.token, exportUrl)).statusCode, 403);
  const scope = { tenantId: fam.tenantId, learnerId: fam.learnerId, districtId: fam.tenantId, schoolId: crypto.randomUUID() };
  const [plan] = await db.insert(spedIepPlans).values({ ...scope, lifecycleState: "active" }).returning();
  const [version] = await db.insert(spedIepVersions).values({ ...scope, planId: plan.id, versionNumber: 1,
    state: "active", reason: "initial", activatedAt: new Date("2025-01-01"), contentHash: "live" }).returning();
  assert.equal((await detail()).json().hasIep, true, "the active plan exists even before recording goals");
  const base = { ...scope, planId: plan.id, versionId: version.id };
  const [goal] = await db.insert(spedGoals).values({ ...base, domain: "motor", statement: "Throw a ball overhead",
    sourceTable: "iep_goals", sourceId: fam.goalIds[0], baselineStatement: "One throw", targetStatement: "Three throws" }).returning();
  const draft = { ...base, reportingPeriodStart: "2025-01-01", reportingPeriodEnd:"2025-02-01", reportingPeriodLabel:"Winter",
    goals:[{ goalId:goal.id, status:"on_track", narrative:"Unreleased clinical note" }], contentHash:"draft" };
  await db.insert(spedProgressReports).values(draft);
  const route = (suffix: string) => get(app, fam.token, `/api/family/iep/${fam.learnerId}/${suffix}`);
  assert.equal((await route("report")).statusCode,404);
  assert.deepEqual((await route("documents")).json(),[]);
  assert.equal((await route("goals/"+fam.goalIds[0])).json().id,goal.id);
  assert.equal((await route("goals/"+crypto.randomUUID())).statusCode,404);
  const live = await route("progress");
  assert.equal(live.statusCode,200,live.body);
  assert.equal(live.json().goals[0].progressPercent,null);
  assert.doesNotMatch(live.body,/Unreleased clinical note/);
  assert.equal((await route("dape/profile")).json().totalMotorGoals,1);
  assert.equal((await route("profile")).json().id,version.id);
  const [released] = await db.insert(spedProgressReports).values({ ...draft, reportingPeriodEnd:"2025-01-31", contentHash:"published", releasedAt:new Date(),
    goals:[{ goalId:goal.id, status:"on_track", narrative:"Shared with the family", evidence:[{ privateDetail:"internal" }] }] }).returning();
  const report = await route("report");
  assert.equal(report.statusCode,200,report.body);
  assert.equal(report.json().goals[0].evidence,"Shared with the family");
  assert.doesNotMatch(report.body,/Unreleased clinical note|privateDetail|internal/);
  assert.equal((await route("documents")).json()[0].fileUrl,`/api/iep-canonical/progress-reports/${released.id}/download`);
  const list = await reports();
  assert.equal(list.statusCode, 200, list.body);
  const entry = list.json().find((r: { type: string }) => r.type === "iep");
  assert.equal(entry.sourceAsOf, released.releasedAt.toISOString());
  assert.match(entry.domainLines[0], /Throw a ball overhead.*on track/);
  assert.doesNotMatch(list.body, /read a grade-level passage|Unreleased clinical note/);
  const exported = await portable();
  assert.equal(exported.statusCode, 200, exported.body);
  assert.match(exported.headers["content-disposition"], /attachment/);
  const { legacyHistory, ...current } = exported.json().iep;
  assert.equal(current.profile.id, version.id);
  assert.equal(current.goals[0].id, goal.id);
  assert.equal(current.goals[0].narrative, "Shared with the family");
  assert.doesNotMatch(JSON.stringify(current), /Legacy placement|read a grade-level passage|Unreleased clinical note|privateDetail/);
  assert.deepEqual(legacyHistory, first.json().iep.legacyHistory);
  __setIepCutoverLoaderForTests(async () => { throw new Error("offline"); });
  assert.equal((await route("goals")).statusCode,503);
  assert.equal((await reports()).statusCode,503);
  assert.equal((await detail()).statusCode,503);
  assert.equal((await portable()).statusCode,503);
  __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
  assert.equal((await route("goals/"+fam.goalIds[0])).json().id,fam.goalIds[0]);
  assert.match((await reports()).body, /read a grade-level passage/);
  assert.deepEqual((await portable()).json().iep, legacyHistory);
  assert.equal((await detail()).json().hasIep, true);
});

test(
  "the aggregate IEP goal list follows each authorized learner's cutover and preserves independent therapy goals",
  { skip: SKIP },
  async (t) => {
    const { app, db } = await bootstrap();
    const { learnerParents, spedIepPlans, spedIepVersions, spedGoals, therapyGoals } = await import(
      "@aivo/db"
    );
    const { __setIepCutoverLoaderForTests } = await import("../src/lib/iep-cutover.js");
    t.after(() => __setIepCutoverLoaderForTests(null));
    sell(NEW);
    const first = await setupFamily(db, { planId: "premium", goals: 1 });
    const second = await setupFamily(db, { goals: 1 });
    // The same adult is an accepted second parent in a separate family workspace.
    await db
      .insert(learnerParents)
      .values({
        tenantId: second.tenantId,
        learnerId: second.learnerId,
        userId: first.parentId,
        parentEmail: "fixture@aggregate.test",
        isPrimary: false,
        source: "family_invitation",
        status: "ACTIVE",
      });
    const stranger = await setupFamily(db, { goals: 1 });
    const scope = {
      tenantId: first.tenantId,
      learnerId: first.learnerId,
      districtId: first.tenantId,
      schoolId: crypto.randomUUID(),
    };
    const [plan] = await db
      .insert(spedIepPlans)
      .values({ ...scope, lifecycleState: "active" })
      .returning();
    const active = {
      ...scope,
      planId: plan.id,
      versionNumber: 1,
      state: "active",
      reason: "initial",
      activatedAt: new Date("2025-01-01"),
      contentHash: "aggregate-active",
    };
    const [version] = await db.insert(spedIepVersions).values(active).returning();
    const [draft] = await db
      .insert(spedIepVersions)
      .values({
        ...active,
        versionNumber: 2,
        state: "draft",
        activatedAt: null,
        contentHash: "aggregate-draft",
      })
      .returning();
    const goals = {
      ...scope,
      planId: plan.id,
      versionId: version.id,
      domain: "reading",
      baselineStatement: "2 words",
      targetStatement: "5 words",
    };
    const [published] = await db
      .insert(spedGoals)
      .values({ ...goals, statement: "Read five words independently" })
      .returning();
    await db.insert(spedGoals).values({ ...goals, versionId: draft.id, statement: "Private draft goal" });
    const [otherPlan] = await db.insert(spedIepPlans).values({ ...scope, lifecycleState: "draft" }).returning();
    await db.insert(spedGoals).values({ ...goals, planId: otherPlan.id, statement: "Mismatched plan record" });
    await db
      .insert(therapyGoals)
      .values({
        tenantId: first.tenantId,
        learnerId: first.learnerId,
        goalText: "Family therapy goal",
        status: "active",
      });
    const aggregate = () => get(app, first.token, "/api/family/iep-goals");
    __setIepCutoverLoaderForTests(async (tenantId) => ({ iepCanonicalCutover: tenantId === first.tenantId }));
    const result = await aggregate();
    assert.equal(result.statusCode, 200, result.body);
    const list = result.json().goals;
    assert.deepEqual(list.map((g: { id: string }) => g.id).sort(), [published.id, second.goalIds[0]].sort());
    assert.deepEqual(
      list.find((g: { id: string }) => g.id === published.id),
      {
        id: published.id,
        learnerId: first.learnerId,
        title: "Read five words independently",
        progressPct: null,
        status: "active",
      },
    );
    assert.equal(list.find((g: { id: string }) => g.id === second.goalIds[0]).progressPct, 30);
    assert.doesNotMatch(result.body, /Private draft goal|Mismatched plan record/);
    const detail = await get(app, first.token, `/api/family/iep/${first.learnerId}/goals`);
    assert.equal(detail.statusCode, 200, detail.body);
    assert.deepEqual(detail.json().map((g: { id: string }) => g.id), [published.id]);
    assert.ok(!list.some((g: { learnerId: string }) => g.learnerId === stranger.learnerId));
    __setIepCutoverLoaderForTests(async () => {
      throw new Error("Identity unavailable");
    });
    const unavailable = await aggregate();
    assert.equal(unavailable.statusCode, 503, unavailable.body);
    assert.equal(unavailable.json().goals, undefined);
    const therapy = await get(app, first.token, "/api/family/therapy-goals");
    assert.equal(therapy.statusCode, 200, therapy.body);
    assert.equal(therapy.json().goals[0].title, "Family therapy goal");
  },
);
