/**
 * Invited co-parent ("Other parent or guardian") on the parent assessment +
 * baseline readiness surfaces:
 *   - an ACCEPTED learner_parents seat may GET status and POST a submission;
 *     it defaults submitterRelationship to "parent" and NEVER carries
 *     verified education decision authority (that stays learners.parentId);
 *   - an accepted caregiver still submits, attributed as "caregiver";
 *   - an unrelated user is refused 403 on both routes;
 *   - the status endpoint keeps its legacy learner-scoped fields and adds
 *     `mine` (caller-scoped) + `submitters` (per-submitter completions) so a
 *     second parent's completion is visible and distinguishable;
 *   - readAccessFor: a co-parent reads the FULL readiness projection (equal
 *     standing) and may PUT the parent slice of the requirements policy.
 *
 * DB-backed; skips cleanly without AIVO_TEST_DATABASE_URL/DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let teardown: (() => Promise<void>) | null = null;

const tenantId = randomUUID();
let primaryId = "";
let coParentId = "";
let coParentSeatId = "";
let caregiverId = "";
let strangerId = "";
let learnerId = "";
let primaryToken = "";
let coParentToken = "";
let caregiverToken = "";
let strangerToken = "";
let primaryAssessmentId = "";
let coParentAssessmentId = "";

before(async () => {
  if (SKIP) return;
  const { provisionTestDatabase, tenants, users, learners, learnerParents, learnerCaregivers } =
    await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const provisioned = await provisionTestDatabase(URL);
  db = provisioned.db;
  teardown = provisioned.teardown;
  app = await buildApp(db);
  await app.ready();

  await db.insert(tenants).values({ id: tenantId, name: "CoParent Tenant", type: "B2C_FAMILY" } as any);
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        name,
        role,
        email: `cop-${name.toLowerCase().replace(/\s+/g, "")}-${Date.now()}@test.local`,
      } as any)
      .returning();
    return u;
  };
  const primary = await mkUser("PARENT", "Primary Parent");
  const coParent = await mkUser("PARENT", "Other Guardian");
  const caregiver = await mkUser("CAREGIVER", "Care Giver");
  const stranger = await mkUser("PARENT", "Unrelated Adult");
  const learnerUser = await mkUser("LEARNER", "Cop Kid");
  primaryId = primary.id;
  coParentId = coParent.id;
  caregiverId = caregiver.id;
  strangerId = stranger.id;
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId,
      userId: learnerUser.id,
      parentId: primary.id,
      name: "Cop Kid",
      gradeLevel: "2",
    } as any)
    .returning();
  learnerId = learner.id;

  // The invited co-parent holds an ACCEPTED canonical parent seat.
  const [seat] = await db
    .insert(learnerParents)
    .values({
      tenantId,
      learnerId,
      userId: coParent.id,
      parentEmail: coParent.email,
      isPrimary: false,
      source: "family_invitation",
      status: "ACCEPTED",
      invitedBy: primary.id,
      acceptedAt: new Date(),
    } as any)
    .returning();
  coParentSeatId = seat.id;

  await db.insert(learnerCaregivers).values({
    tenantId,
    learnerId,
    caregiverEmail: caregiver.email,
    caregiverUserId: caregiver.id,
    invitedBy: primary.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);

  primaryToken = await signJWT({ sub: primaryId, role: "PARENT", tenantId } as any);
  coParentToken = await signJWT({ sub: coParentId, role: "PARENT", tenantId } as any);
  caregiverToken = await signJWT({ sub: caregiverId, role: "CAREGIVER", tenantId } as any);
  strangerToken = await signJWT({ sub: strangerId, role: "PARENT", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  await db.execute(sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_functioning_levels WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_caregivers WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_parents WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}`);
  await db.execute(sql`DELETE FROM users WHERE tenant_id = ${tenantId}`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`);
  await app.close();
  if (teardown) await teardown();
});

const auth = (t: string) => ({ authorization: `Bearer ${t}` });
const submitBody = (extra: Record<string, unknown> = {}) => ({
  learnerId,
  communicationMode: "verbal",
  deviceInteraction: "independent",
  responseMethod: "touch_select",
  ...extra,
});

test("accepted co-parent can read status; unrelated user is refused", { skip: SKIP }, async () => {
  const mine = await app.inject({
    method: "GET",
    url: `/api/assessments/parent/${learnerId}/status`,
    headers: auth(coParentToken),
  });
  assert.equal(mine.statusCode, 200, mine.body);
  const body = mine.json() as any;
  assert.equal(body.completed, false);
  assert.equal(body.mine.completed, false);
  assert.deepEqual(body.submitters, []);

  const denied = await app.inject({
    method: "GET",
    url: `/api/assessments/parent/${learnerId}/status`,
    headers: auth(strangerToken),
  });
  assert.equal(denied.statusCode, 403);
});

test("primary parent submits with verified authority; relationship 'parent'", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: auth(primaryToken),
    payload: submitBody(),
  });
  assert.equal(res.statusCode, 200, res.body);
  const a = (res.json() as any).assessment;
  primaryAssessmentId = a.id;
  assert.equal(a.submitterRelationship, "parent");
  assert.equal(a.verifiedEducationDecisionAuthority, true);
  assert.equal(a.submittedBy, primaryId);
});

test("co-parent submits: relationship defaults to 'parent', authority stays false", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: auth(coParentToken),
    payload: submitBody({ communicationMode: "limited_verbal" }),
  });
  assert.equal(res.statusCode, 200, res.body);
  const a = (res.json() as any).assessment;
  coParentAssessmentId = a.id;
  assert.equal(a.submitterRelationship, "parent", "co-parent is a parent voice, not a caregiver");
  assert.equal(
    a.verifiedEducationDecisionAuthority,
    false,
    "decision authority is strictly learners.parentId",
  );
  assert.equal(a.submittedBy, coParentId);
});

test("caregiver still submits, attributed as 'caregiver'; unrelated user 403", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: auth(caregiverToken),
    payload: submitBody(),
  });
  assert.equal(res.statusCode, 200, res.body);
  const a = (res.json() as any).assessment;
  assert.equal(a.submitterRelationship, "caregiver");
  assert.equal(a.verifiedEducationDecisionAuthority, false);

  const denied = await app.inject({
    method: "POST",
    url: "/api/assessments/parent",
    headers: auth(strangerToken),
    payload: submitBody(),
  });
  assert.equal(denied.statusCode, 403, denied.body);
});

test("status keeps the legacy learner-scoped fields and distinguishes each submitter", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/parent/${learnerId}/status`,
    headers: auth(primaryToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;

  // Legacy shape: any completed submission counts, latest wins.
  assert.equal(body.completed, true);
  assert.ok(body.completedAt);
  assert.ok(body.assessmentId);

  // Caller-scoped: the primary's own submission, not the co-parent's.
  assert.equal(body.mine.completed, true);
  assert.equal(body.mine.assessmentId, primaryAssessmentId);

  // Per-submitter: both parents' completions are visible and distinct.
  assert.equal(body.submitters.length, 3, JSON.stringify(body.submitters));
  const bySubmitter = new Map(body.submitters.map((s: any) => [s.submittedBy, s]));
  assert.equal((bySubmitter.get(primaryId) as any)?.submitterRelationship, "parent");
  assert.equal((bySubmitter.get(coParentId) as any)?.submitterRelationship, "parent");
  assert.equal((bySubmitter.get(caregiverId) as any)?.submitterRelationship, "caregiver");

  // The co-parent's `mine` resolves to THEIR submission.
  const theirs = await app.inject({
    method: "GET",
    url: `/api/assessments/parent/${learnerId}/status`,
    headers: auth(coParentToken),
  });
  assert.equal(theirs.statusCode, 200);
  assert.equal((theirs.json() as any).mine.assessmentId, coParentAssessmentId);
});

test("co-parent reads the FULL readiness projection; unrelated parent is refused", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness`,
    headers: auth(coParentToken),
  });
  assert.equal(res.statusCode, 200, res.body);
  const readiness = res.json() as any;
  assert.equal(typeof readiness.canStart, "boolean");
  assert.ok(Array.isArray(readiness.required), "full projection, not a contributor slice");

  const denied = await app.inject({
    method: "GET",
    url: `/api/assessments/baseline/${learnerId}/readiness`,
    headers: auth(strangerToken),
  });
  assert.equal(denied.statusCode, 403);
});

test("co-parent manages the parent policy slice (equal standing on PUT requirements)", { skip: SKIP }, async () => {
  const res = await app.inject({
    method: "PUT",
    url: `/api/assessments/baseline/${learnerId}/requirements`,
    headers: auth(coParentToken),
    payload: {
      requirements: [
        {
          evidenceType: "parent_assessment",
          requirementScope: "member_specific",
          relationshipId: coParentSeatId,
          assessorUserId: coParentId,
          required: false,
        },
      ],
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.equal(body.changed, true);
  const parentRow = body.requirements.find((r: any) => r.source === "parent");
  assert.ok(parentRow, "the co-parent's parent-source row was written");
  assert.equal(parentRow.required, false);
  // The system minimum is carried forward verbatim — equal standing never
  // means overriding org/system mandates.
  assert.ok(body.requirements.some((r: any) => r.source === "system"));
});
