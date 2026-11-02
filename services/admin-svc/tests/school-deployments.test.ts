/**
 * F7 — school deployment routes over real Postgres (DATABASE_URL-gated).
 *
 *   F7-B1  synthetic pilot (tenant, school, teacher with an accepted
 *          invite, a parent invite only SENT, one classroom enrollment, one
 *          teacher_lesson_assignments row, one COMPLETED lesson session, a
 *          learner with nothing completed) → create deployment →
 *          refresh-signals observes roster/first assignment/first completed
 *          learning, leaves guardians_onboarded not_started (with a task),
 *          reads devices_ready as unavailable → attest → block → preview
 *          (stubbed billing) → extend review with execute stores ONE billing
 *          receipt and a replay with the same reviewId never calls billing
 *          again.
 *   F7-B2  refusals: PARENT / DISTRICT_ADMIN 403 in the platform namespace,
 *          SUPPORT reads (tenants.read) but cannot write, anonymous 401.
 *   F7-B3  partial: billing write fails ⇒ review recorded with a failed
 *          receipt, deployment status and version unchanged.
 *   F7-B4  refresh twice opens a blocker task once; the telemetry task
 *          auto-closes when the condition clears; manual tasks survive.
 *   F7-B5  stale expectedVersion ⇒ 409 STALE_VERSION; `end` without a
 *          preview ⇒ 409 PREVIEW_REQUIRED; evidence never carries learner ids.
 *
 * Fixed ids + onConflictDoNothing for the tenant / school / users (the
 * hash-chained audit log references the tenant and is append-only, like the
 * other admin-svc route tests); volatile telemetry rows are reset per run.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import Fastify from "fastify";
import { eq, inArray } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  createDb,
  districtAdminInvites,
  learners,
  lessonSessions,
  schoolDeployments,
  schools,
  subscriptions,
  teacherLessonAssignments,
  tenants,
  users,
} from "@aivo/db";
import { signJWT } from "@aivo/security";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerSchoolDeploymentRoutes } from "../src/routes/school-deployments.js";
import type { BillingTransport, ExecuteRequest, PreviewRequest } from "../src/lib/school-deployments/billing.js";

const SKIP = !process.env.DATABASE_URL;
const BASE = "/api/admin-svc/platform/deployments";
const DAY = 86_400_000;

// Fixed synthetic ids (never real customers).
const TENANT = "f7000000-0000-4000-8000-00000000000a";
const TENANT_B4 = "f7000000-0000-4000-8000-00000000000b";
const SCHOOL = "f7000000-0000-4000-8000-000000000100";
const SCHOOL_B4 = "f7000000-0000-4000-8000-000000000101";
const DISTRICT_ADMIN = "f7000000-0000-4000-8000-000000000200";
const TEACHER = "f7000000-0000-4000-8000-000000000201";
const PARENT = "f7000000-0000-4000-8000-000000000202";
const LEARNER_USER_1 = "f7000000-0000-4000-8000-000000000203";
const LEARNER_USER_2 = "f7000000-0000-4000-8000-000000000204";
const LEARNER_USER_3 = "f7000000-0000-4000-8000-000000000205";
const LEARNER_1 = "f7000000-0000-4000-8000-000000000301";
const LEARNER_2 = "f7000000-0000-4000-8000-000000000302";
const LEARNER_3 = "f7000000-0000-4000-8000-000000000303";
const CLASSROOM = "f7000000-0000-4000-8000-000000000400";
const CLASSROOM_B4 = "f7000000-0000-4000-8000-000000000401";
const SUBSCRIPTION = "f7000000-0000-4000-8000-000000000500";
const LEARNER_IDS = [LEARNER_1, LEARNER_2, LEARNER_3];

type Json = Record<string, any>;

async function tokenFor(role: string, extra: Record<string, unknown> = {}) {
  return `Bearer ${await signJWT({ sub: "11119999-0000-4000-8000-0000000000f7", role, email: `${role.toLowerCase()}@aivo.test`, ...extra } as any)}`;
}

function fakeDigest(parts: unknown): string {
  return `sha256:${createHash("sha256").update(JSON.stringify(parts)).digest("hex")}`;
}

/** Billing stub: previews are computed locally; execution is scripted (ok | fail) and every call is recorded. */
function stubBilling() {
  const calls: { preview: PreviewRequest[]; execute: ExecuteRequest[] } = { preview: [], execute: [] };
  let mode: "ok" | "fail" = "ok";
  const periodEnd = new Date(Date.now() + 40 * DAY).toISOString();
  const transport: BillingTransport = {
    async preview(req) {
      calls.preview.push(req);
      const destructive = req.outcome === "pause" || req.outcome === "end" || (typeof req.proposed.seatLimit === "number" && req.proposed.seatLimit < 2);
      const before = { seatLimit: 20, seatsUsed: 2, periodEnd, status: "active", planId: "enterprise" };
      const extendDays = typeof req.proposed.extendDays === "number" ? req.proposed.extendDays : 0;
      const after = {
        ...before,
        seatLimit: typeof req.proposed.seatLimit === "number" ? req.proposed.seatLimit : before.seatLimit,
        periodEnd: req.outcome === "end" ? new Date().toISOString() : new Date(new Date(periodEnd).getTime() + extendDays * DAY).toISOString(),
        status: req.outcome === "pause" ? "paused" : req.outcome === "end" ? "ended" : "active",
      };
      return {
        ok: true,
        status: 200,
        data: {
          tenantId: req.tenantId,
          outcome: req.outcome,
          proposed: req.proposed,
          before,
          after,
          learnersAffected: destructive ? 2 : 0,
          accessLossAt: destructive ? new Date().toISOString() : null,
          retentionRule: "learning records retained per existing retention policy; access ends, data is not deleted by this transition",
          destructive,
          warnings: [],
          digest: fakeDigest({ outcome: req.outcome, proposed: req.proposed, before, after }),
          asOf: new Date().toISOString(),
        },
      };
    },
    async execute(req) {
      calls.execute.push(req);
      if (mode === "fail") return { ok: false, status: 503, error: "http_503", retryable: true };
      return { ok: true, status: 200, data: { receiptRef: `REVIEW-${req.reviewId.replace(/-/g, "").toUpperCase()}`, provisioned: true, expiresAt: req.after.periodEnd, seatLimit: req.after.seatLimit } };
    },
  };
  return { transport, calls, setMode: (m: "ok" | "fail") => (mode = m) };
}

async function resetTelemetry(db: any) {
  await db.delete(schoolDeployments).where(inArray(schoolDeployments.tenantId, [TENANT, TENANT_B4]));
  await db.delete(lessonSessions).where(inArray(lessonSessions.tenantId, [TENANT, TENANT_B4]));
  await db.delete(teacherLessonAssignments).where(inArray(teacherLessonAssignments.tenantId, [TENANT, TENANT_B4]));
  await db.delete(districtAdminInvites).where(inArray(districtAdminInvites.tenantId, [TENANT, TENANT_B4]));
  await db.delete(classroomEnrollments).where(inArray(classroomEnrollments.classroomId, [CLASSROOM, CLASSROOM_B4]));
  await db.delete(classrooms).where(inArray(classrooms.id, [CLASSROOM, CLASSROOM_B4]));
  await db.delete(subscriptions).where(eq(subscriptions.id, SUBSCRIPTION));
}

async function seed(db: any) {
  await db
    .insert(tenants)
    .values([
      { id: TENANT, name: "F7 Pilot District", type: "B2B_SCHOOL", seatLimit: 20 },
      { id: TENANT_B4, name: "F7 Empty District", type: "B2B_SCHOOL", seatLimit: 10 },
    ])
    .onConflictDoNothing();
  await db
    .insert(schools)
    .values([
      { id: SCHOOL, tenantId: TENANT, name: "F7 Pilot Elementary" },
      { id: SCHOOL_B4, tenantId: TENANT_B4, name: "F7 Empty Elementary" },
    ])
    .onConflictDoNothing();
  await db
    .insert(users)
    .values([
      { id: DISTRICT_ADMIN, tenantId: TENANT, email: "f7-da@aivo.test", name: "F7 District Admin", role: "DISTRICT_ADMIN" },
      { id: TEACHER, tenantId: TENANT, email: "f7-teacher@aivo.test", name: "F7 Teacher", role: "TEACHER", schoolId: SCHOOL },
      { id: PARENT, tenantId: TENANT, email: "f7-parent@aivo.test", name: "F7 Parent", role: "PARENT" },
      { id: LEARNER_USER_1, tenantId: TENANT, email: "f7-l1@aivo.test", name: "F7 Learner One", role: "LEARNER" },
      { id: LEARNER_USER_2, tenantId: TENANT, email: "f7-l2@aivo.test", name: "F7 Learner Two", role: "LEARNER" },
      { id: LEARNER_USER_3, tenantId: TENANT_B4, email: "f7-l3@aivo.test", name: "F7 Learner Three", role: "LEARNER" },
    ])
    .onConflictDoNothing();
  await db
    .insert(learners)
    .values([
      { id: LEARNER_1, tenantId: TENANT, userId: LEARNER_USER_1, parentId: PARENT, name: "F7 Learner One", schoolId: SCHOOL },
      { id: LEARNER_2, tenantId: TENANT, userId: LEARNER_USER_2, parentId: PARENT, name: "F7 Learner Two", schoolId: SCHOOL },
      { id: LEARNER_3, tenantId: TENANT_B4, userId: LEARNER_USER_3, parentId: PARENT, name: "F7 Learner Three", schoolId: SCHOOL_B4 },
    ])
    .onConflictDoNothing();
  await resetTelemetry(db);

  // Roster: one classroom with one enrolled learner.
  await db.insert(classrooms).values({ id: CLASSROOM, schoolId: SCHOOL, tenantId: TENANT, name: "Room 3", teacherId: TEACHER });
  await db.insert(classroomEnrollments).values({ classroomId: CLASSROOM, learnerId: LEARNER_1 });
  // Invitations: the teacher ACCEPTED, the parent invite was only SENT.
  const expiresAt = new Date(Date.now() + 7 * DAY);
  await db.insert(districtAdminInvites).values([
    { tenantId: TENANT, email: "f7-teacher@aivo.test", name: "F7 Teacher", role: "TEACHER", schoolId: SCHOOL, invitedBy: DISTRICT_ADMIN, tokenHash: "f7-teacher-token", expiresAt, acceptedAt: new Date(Date.now() - 20 * DAY), acceptedUserId: TEACHER },
    { tenantId: TENANT, email: "f7-parent@aivo.test", name: "F7 Parent", role: "PARENT", schoolId: SCHOOL, learnerId: LEARNER_1, invitedBy: DISTRICT_ADMIN, tokenHash: "f7-parent-token", expiresAt },
  ]);
  // Learning telemetry: one assignment, one COMPLETED session for learner 1, nothing for learner 2.
  await db.insert(teacherLessonAssignments).values({ tenantId: TENANT, teacherId: TEACHER, title: "Fractions week 1", subject: "math", learnerIds: [], createdAt: new Date(Date.now() - 18 * DAY) });
  await db.insert(lessonSessions).values({
    tenantId: TENANT,
    learnerId: LEARNER_1,
    tutorSku: "math-tutor",
    subject: "math",
    status: "COMPLETED",
    startedAt: new Date(Date.now() - 10 * DAY),
    completedAt: new Date(Date.now() - 10 * DAY + 600_000),
  });
  // Entitlement: an ACTIVE enterprise subscription with 40 days left.
  await db.insert(subscriptions).values({ id: SUBSCRIPTION, tenantId: TENANT, userId: DISTRICT_ADMIN, plan: "enterprise", status: "ACTIVE", currentPeriodEnd: new Date(Date.now() + 40 * DAY), metadata: { provisionedBy: "pilot" } });
}

function createBody(tenantId: string, schoolId: string | null, overrides: Record<string, unknown> = {}) {
  return {
    tenantId,
    schoolId,
    schoolContact: { name: "Principal Vega", email: "vega@school.test", role: "principal" },
    aivoOwnerUserId: "aivo-csm-1",
    aivoOwnerRole: "SALES",
    launchScope: { subjects: ["math"], gradeBands: ["3"], learnersPlanned: 25, language: "en", accommodations: [] },
    objectives: [{ id: "obj-1", text: "Fluency with fractions", measure: "mastery", target: "70% of learners", protocolId: "f4-protocol-1" }],
    milestonePlan: { roster_ready: "2026-10-01T00:00:00.000Z", first_assignment: "2026-10-15T00:00:00.000Z" },
    reviewSchedule: [
      { at: new Date(Date.now() + 15 * DAY).toISOString(), kind: "midpoint" },
      { at: new Date(Date.now() + 35 * DAY).toISOString(), kind: "renewal" },
    ],
    ...overrides,
  };
}

function hasLearnerId(body: string): boolean {
  return LEARNER_IDS.some((id) => body.includes(id)) || /learnerId|learner_id/.test(body);
}

test("F7 school deployment routes", { skip: SKIP }, async (t) => {
  const db = createDb(process.env.DATABASE_URL!);
  const billing = stubBilling();
  const app = Fastify({ logger: false });
  await app.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerSchoolDeploymentRoutes(platform, db, { billing: billing.transport });
  });
  await app.ready();
  const admin = await tokenFor("PLATFORM_ADMIN");
  const call = (method: "GET" | "POST" | "PATCH", url: string, auth: string | null, payload?: unknown) =>
    app.inject({ method, url, headers: auth ? { authorization: auth } : {}, payload });

  await seed(db);
  try {
    let deploymentId = "";
    let version = 0;

    await t.test("F7-B1 provision → create → refresh → attest → block → preview → extend review with execute (receipt once)", async () => {
      const created = await call("POST", BASE, admin, createBody(TENANT, SCHOOL));
      assert.equal(created.statusCode, 201, created.body);
      const cb = created.json() as Json;
      assert.deepEqual(cb.source, { service: "admin-svc", contract: "product-success/f7@1" });
      assert.equal(cb.replayed, false);
      assert.equal(cb.operation.auditStatus, "confirmed");
      assert.equal(cb.deployment.status, "planning");
      assert.equal(cb.deployment.version, 1);
      assert.equal(cb.milestones.length, 7, "a milestone row per key from creation");
      assert.ok(cb.milestones.every((m: Json) => m.status === "not_started"));
      assert.ok(cb.deployment.nextReviewAt);
      deploymentId = cb.deployment.id;
      version = 1;

      // One active deployment per (tenant, school): the second create replays.
      const replay = await call("POST", BASE, admin, createBody(TENANT, SCHOOL, { aivoOwnerUserId: "someone-else" }));
      assert.equal(replay.statusCode, 200);
      assert.equal((replay.json() as Json).replayed, true);
      assert.equal((replay.json() as Json).deployment.id, deploymentId);
      assert.equal((replay.json() as Json).deployment.aivoOwnerUserId, "aivo-csm-1");

      // Refresh: telemetry counts become observations; nothing is fabricated.
      const refreshed = await call("POST", `${BASE}/${deploymentId}/refresh-signals`, admin, { expectedVersion: version });
      assert.equal(refreshed.statusCode, 200, refreshed.body);
      const rb = refreshed.json() as Json;
      version = rb.deployment.version;
      assert.equal(version, 2);
      const byKey = Object.fromEntries(rb.milestones.map((m: Json) => [m.key, m]));
      assert.equal(byKey.roster_ready.status, "observed");
      assert.equal(byKey.roster_ready.observed.source.detail.enrollments, 1);
      assert.equal(byKey.first_assignment.status, "observed");
      assert.equal(byKey.first_assignment.observed.source.table, "teacher_lesson_assignments");
      assert.equal(byKey.first_assignment.observed.source.count, 1);
      assert.ok(new Date(byKey.first_assignment.observed.at).getTime() < Date.now() - 17 * DAY, "observedAt is the first assignment row's timestamp");
      assert.equal(byKey.first_completed_learning.status, "observed");
      assert.equal(byKey.first_completed_learning.observed.source.count, 1);
      assert.equal(byKey.teachers_prepared.status, "observed", "accepted invite + an assignment row");
      assert.equal(byKey.guardians_onboarded.status, "not_started", "a SENT invite is never participation");
      assert.equal(byKey.guardians_onboarded.observed.status, "not_observed");
      assert.equal(byKey.guardians_onboarded.observed.source.detail.sentNotAccepted, 1);
      assert.equal(byKey.devices_ready.status, "not_started");
      assert.equal(byKey.devices_ready.observed.status, "unavailable");
      assert.match(byKey.devices_ready.observed.source.reason, /web app/);
      assert.equal(byKey.review_scheduled.status, "observed");
      assert.deepEqual(rb.tasks, { opened: 1, closed: 0 }, "guardians blocker opened; roster present, assignment present, learning present");
      assert.equal(rb.deployment.signals.learnersProvisioned, 2);
      assert.equal(rb.deployment.signals.learnersWithCompletedLearning, 1, "the learner with no completion is not counted");
      assert.equal(rb.deployment.signals.teachersActive, 1);
      assert.equal(rb.deployment.signals.guardiansAccepted, 0);
      assert.ok(!hasLearnerId(refreshed.body), "no learner id on the deployment surface");

      // Attestation is stored apart from observation; learner ids are refused as evidence refs.
      const badAttest = await call("POST", `${BASE}/${deploymentId}/milestones/teachers_prepared/attest`, admin, { expectedVersion: version, evidenceRefs: [LEARNER_1], note: "x" });
      assert.equal(badAttest.statusCode, 400);
      const attested = await call("POST", `${BASE}/${deploymentId}/milestones/teachers_prepared/attest`, admin, {
        expectedVersion: version,
        evidenceRefs: ["training-session-2026-10-02", "lms:course/aivo-101"],
        note: "All four teachers completed onboarding",
      });
      assert.equal(attested.statusCode, 200, attested.body);
      const ab = attested.json() as Json;
      version = ab.deployment.version;
      assert.equal(ab.milestone.status, "attested");
      assert.equal(ab.milestone.observed.status, "observed", "observation survives attestation");
      assert.equal(ab.milestone.attested.by, "11119999-0000-4000-8000-0000000000f7");
      assert.deepEqual(ab.milestone.attested.evidenceRefs, ["training-session-2026-10-02", "lms:course/aivo-101"]);

      const blocked = await call("POST", `${BASE}/${deploymentId}/milestones/guardians_onboarded/block`, admin, { expectedVersion: version, blocker: "Consent forms not yet distributed" });
      assert.equal(blocked.statusCode, 200, blocked.body);
      version = (blocked.json() as Json).deployment.version;
      assert.equal((blocked.json() as Json).milestone.status, "blocked");
      assert.ok((blocked.json() as Json).milestone.blockerSince);

      // A second refresh keeps the human statuses and does not duplicate the open task.
      const refreshed2 = await call("POST", `${BASE}/${deploymentId}/refresh-signals`, admin, { expectedVersion: version });
      assert.equal(refreshed2.statusCode, 200);
      version = (refreshed2.json() as Json).deployment.version;
      const byKey2 = Object.fromEntries((refreshed2.json() as Json).milestones.map((m: Json) => [m.key, m]));
      assert.equal(byKey2.teachers_prepared.status, "attested");
      assert.equal(byKey2.guardians_onboarded.status, "blocked");
      assert.deepEqual((refreshed2.json() as Json).tasks, { opened: 0, closed: 0 });

      // Server-owned transitions.
      const skip = await call("PATCH", `${BASE}/${deploymentId}`, admin, { expectedVersion: version, status: "active" });
      assert.equal(skip.statusCode, 409);
      assert.equal((skip.json() as Json).error.code, "ILLEGAL_TRANSITION");
      for (const status of ["launching", "active"]) {
        const moved = await call("PATCH", `${BASE}/${deploymentId}`, admin, { expectedVersion: version, status });
        assert.equal(moved.statusCode, 200, moved.body);
        assert.equal((moved.json() as Json).deployment.status, status);
        version = (moved.json() as Json).deployment.version;
      }

      // Preview via the (stubbed) billing transport; the digest is stored on the deployment.
      const preview = await call("POST", `${BASE}/${deploymentId}/reviews/preview`, admin, { outcome: "extend", proposedEntitlement: { extendDays: 90 } });
      assert.equal(preview.statusCode, 200, preview.body);
      const pb = preview.json() as Json;
      assert.equal(billing.calls.preview.length, 1);
      assert.equal(billing.calls.preview[0].tenantId, TENANT);
      assert.equal(pb.entitlementPreview.destructive, false);
      assert.match(pb.entitlementPreview.digest, /^sha256:[0-9a-f]{64}$/);
      assert.equal(typeof pb.entitlementPreview.learnersAffected, "number");
      assert.equal(pb.deployment.entitlementPreviews[0].digest, pb.entitlementPreview.digest);
      assert.equal(pb.deployment.version, version, "a preview does not move the deployment version");

      // Review with execute: ONE billing receipt; the deployment moves to `extended`.
      const reviewId = randomUUID();
      const reviewBody = {
        reviewId,
        expectedVersion: version,
        kind: "midpoint",
        outcome: "extend",
        reasons: ["Teachers engaged; guardians still onboarding"],
        evidence: { objectives: [{ id: "obj-1", status: "on_track", protocolId: "f4-protocol-1", exportDigest: "sha256:" + "a".repeat(64) }], notes: "midpoint" },
        entitlementPreviewDigest: pb.entitlementPreview.digest,
        execute: true,
      };
      const review = await call("POST", `${BASE}/${deploymentId}/reviews`, admin, reviewBody);
      assert.equal(review.statusCode, 201, review.body);
      const rv = review.json() as Json;
      assert.equal(rv.review.id, reviewId);
      assert.equal(rv.review.outcome, "extend");
      assert.equal(rv.review.billingReceipt.status, "applied");
      assert.equal(rv.review.billingReceipt.idempotencyKey, `review:${reviewId}`);
      assert.equal(rv.review.billingReceipt.receiptRef, `REVIEW-${reviewId.replace(/-/g, "").toUpperCase()}`);
      assert.equal(rv.review.entitlementPreview.digest, pb.entitlementPreview.digest);
      assert.equal(rv.deployment.status, "extended");
      assert.equal(rv.deployment.version, version + 1);
      version = rv.deployment.version;
      assert.equal(billing.calls.execute.length, 1);
      assert.equal(billing.calls.execute[0].idempotencyKey, `review:${reviewId}`);
      assert.equal(billing.calls.execute[0].outcome, "extend");
      assert.deepEqual(billing.calls.execute[0].proposed, { extendDays: 90 });
      assert.deepEqual(rv.review.evidence.milestones.teachers_prepared, { status: "attested", observedAt: rv.review.evidence.milestones.teachers_prepared.observedAt, attested: true });
      assert.equal(rv.review.evidence.signals.learnersProvisioned, 2);
      assert.deepEqual(rv.review.evidence.openCases, { count: 0, byCategory: {} });
      assert.ok(!hasLearnerId(review.body), "review evidence is aggregates only");

      // Replay with the same reviewId: the stored review comes back; billing is NOT called again.
      const replayed = await call("POST", `${BASE}/${deploymentId}/reviews`, admin, { ...reviewBody, expectedVersion: version });
      assert.equal(replayed.statusCode, 200, replayed.body);
      assert.equal((replayed.json() as Json).replayed, true);
      assert.equal((replayed.json() as Json).review.id, reviewId);
      assert.equal(billing.calls.execute.length, 1, "no second billing write");

      // Detail read: everything in one envelope, still no learner ids.
      const detail = await call("GET", `${BASE}/${deploymentId}`, admin);
      assert.equal(detail.statusCode, 200);
      const dv = detail.json() as Json;
      assert.equal(dv.deployment.id, deploymentId);
      assert.equal(dv.milestones.length, 7);
      assert.equal(dv.reviews.length, 1);
      assert.equal(dv.tasks.filter((x: Json) => x.kind === "guardians_not_onboarded" && x.status === "open").length, 1);
      assert.equal(dv.signals.learnersProvisioned, 2);
      assert.ok(!hasLearnerId(detail.body));
      const list = await call("GET", `${BASE}?tenantId=${TENANT}`, admin);
      assert.equal(list.statusCode, 200);
      assert.ok((list.json() as Json).deployments.some((d: Json) => d.id === deploymentId));
    });

    await t.test("F7-B2 refusals: namespace, role family and capability", async () => {
      const anon = await call("GET", `${BASE}/${deploymentId}`, null);
      assert.equal(anon.statusCode, 401);

      for (const role of ["PARENT", "DISTRICT_ADMIN", "SCHOOL_ADMIN", "TEACHER"]) {
        const read = await call("GET", `${BASE}/${deploymentId}`, await tokenFor(role, { permissions: ["*"], tenantId: TENANT }));
        assert.equal(read.statusCode, 403, `${role} read`);
        assert.equal((read.json() as Json).error, "platform_namespace_forbidden");
        const write = await call("POST", `${BASE}/${deploymentId}/refresh-signals`, await tokenFor(role, { tenantId: TENANT }), { expectedVersion: version });
        assert.equal(write.statusCode, 403, `${role} write`);
      }

      // SUPPORT holds tenants.read: reads pass, every write is refused with the capability named.
      const support = await tokenFor("SUPPORT");
      const supportRead = await call("GET", `${BASE}/${deploymentId}`, support);
      assert.equal(supportRead.statusCode, 200);
      const supportList = await call("GET", BASE, support);
      assert.equal(supportList.statusCode, 200);
      const supportWrite = await call("POST", `${BASE}/${deploymentId}/refresh-signals`, support, { expectedVersion: version });
      assert.equal(supportWrite.statusCode, 403);
      assert.deepEqual(supportWrite.json(), { error: "forbidden", code: "capability_required", required_capability: "tenants.manage", reason: "missing_permission" });
      const supportCreate = await call("POST", BASE, support, createBody(TENANT, null));
      assert.equal(supportCreate.statusCode, 403);
      const supportReview = await call("POST", `${BASE}/${deploymentId}/reviews`, support, { expectedVersion: version, kind: "final", outcome: "end", reasons: ["x"] });
      assert.equal(supportReview.statusCode, 403);

      // Revoked (empty bag) and impersonation tokens never pass.
      const revoked = await call("GET", `${BASE}/${deploymentId}`, await tokenFor("PLATFORM_ADMIN", { permissions: [] }));
      assert.equal(revoked.statusCode, 403);
      const imp = await call("GET", `${BASE}/${deploymentId}`, await tokenFor("PLATFORM_ADMIN", { impersonatedBy: "op-1" }));
      assert.equal(imp.statusCode, 403);
      assert.equal((imp.json() as Json).reason, "impersonated_token");
      assert.equal(billing.calls.execute.length, 1, "no refused request reached billing");
    });

    let tenantWideId = "";
    let tenantWideVersion = 0;
    await t.test("F7-B3 partial failure: billing write fails ⇒ review recorded with a failed receipt, deployment unchanged", async () => {
      // A tenant-wide deployment (no school) is a distinct active row.
      const created = await call("POST", BASE, admin, createBody(TENANT, null));
      assert.equal(created.statusCode, 201, created.body);
      tenantWideId = (created.json() as Json).deployment.id;
      tenantWideVersion = 1;
      for (const status of ["launching", "active"]) {
        const moved = await call("PATCH", `${BASE}/${tenantWideId}`, admin, { expectedVersion: tenantWideVersion, status });
        assert.equal(moved.statusCode, 200, moved.body);
        tenantWideVersion = (moved.json() as Json).deployment.version;
      }
      const preview = await call("POST", `${BASE}/${tenantWideId}/reviews/preview`, admin, { outcome: "expand", proposedEntitlement: { seatLimit: 40 } });
      assert.equal(preview.statusCode, 200, preview.body);
      const digest = (preview.json() as Json).entitlementPreview.digest;

      billing.setMode("fail");
      const executeCallsBefore = billing.calls.execute.length;
      const reviewId = randomUUID();
      const review = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, {
        reviewId,
        expectedVersion: tenantWideVersion,
        kind: "renewal",
        outcome: "expand",
        reasons: ["Second cohort"],
        evidence: {},
        entitlementPreviewDigest: digest,
        execute: true,
      });
      billing.setMode("ok");
      assert.equal(review.statusCode, 201, review.body);
      const rv = review.json() as Json;
      assert.equal(billing.calls.execute.length, executeCallsBefore + 1);
      assert.equal(rv.review.billingReceipt.status, "failed");
      assert.equal(rv.review.billingReceipt.idempotencyKey, `review:${reviewId}`);
      assert.equal(rv.review.billingReceipt.error, "http_503");
      assert.equal(rv.deployment.status, "active", "deployment unchanged");
      assert.equal(rv.deployment.version, tenantWideVersion, "deployment version unchanged");
      assert.ok(Array.isArray(rv.warnings) && rv.warnings.length === 1);

      const detail = await call("GET", `${BASE}/${tenantWideId}`, admin);
      const dv = detail.json() as Json;
      assert.equal(dv.deployment.status, "active");
      assert.equal(dv.reviews.length, 1);
      assert.equal(dv.reviews[0].billingReceipt.status, "failed");
    });

    await t.test("F7-B4 refresh twice opens a blocker once; the telemetry task auto-closes when the condition clears; manual tasks survive", async () => {
      const created = await call("POST", BASE, admin, createBody(TENANT_B4, SCHOOL_B4, { reviewSchedule: [] }));
      assert.equal(created.statusCode, 201, created.body);
      const id = (created.json() as Json).deployment.id;
      let v = 1;

      const first = await call("POST", `${BASE}/${id}/refresh-signals`, admin, { expectedVersion: v });
      assert.equal(first.statusCode, 200, first.body);
      v = (first.json() as Json).deployment.version;
      assert.equal((first.json() as Json).tasks.opened, 2, "roster_missing + guardians_not_onboarded (one learner provisioned, nobody accepted)");
      const second = await call("POST", `${BASE}/${id}/refresh-signals`, admin, { expectedVersion: v });
      assert.equal(second.statusCode, 200);
      v = (second.json() as Json).deployment.version;
      assert.deepEqual((second.json() as Json).tasks, { opened: 0, closed: 0 }, "deduplicated");

      const manual = await call("POST", `${BASE}/${id}/tasks`, admin, { kind: "contract_signature", title: "Collect signed DPA", ownerUserId: "aivo-csm-1", evidence: { refs: ["docusign:123"] } });
      assert.equal(manual.statusCode, 201, manual.body);
      const manualTask = (manual.json() as Json).task;
      assert.equal(manualTask.source, "manual");
      assert.equal(manualTask.evidence.history[0].actorId, "11119999-0000-4000-8000-0000000000f7");
      const manualAgain = await call("POST", `${BASE}/${id}/tasks`, admin, { kind: "contract_signature", title: "Collect signed DPA" });
      assert.equal(manualAgain.statusCode, 200);
      assert.equal((manualAgain.json() as Json).replayed, true);

      // The roster arrives ⇒ roster_missing clears on the next refresh.
      await db.insert(classrooms).values({ id: CLASSROOM_B4, schoolId: SCHOOL_B4, tenantId: TENANT_B4, name: "Room 1" });
      await db.insert(classroomEnrollments).values({ classroomId: CLASSROOM_B4, learnerId: LEARNER_3 });
      const third = await call("POST", `${BASE}/${id}/refresh-signals`, admin, { expectedVersion: v });
      assert.equal(third.statusCode, 200, third.body);
      v = (third.json() as Json).deployment.version;
      assert.deepEqual((third.json() as Json).tasks, { opened: 0, closed: 1 });
      const byKey = Object.fromEntries((third.json() as Json).milestones.map((m: Json) => [m.key, m]));
      assert.equal(byKey.roster_ready.status, "observed");

      const detail = (await call("GET", `${BASE}/${id}`, admin)).json() as Json;
      const roster = detail.tasks.find((x: Json) => x.kind === "roster_missing");
      assert.equal(roster.status, "done");
      assert.equal(roster.evidence.autoClosedBy, "telemetry");
      assert.ok(roster.completedAt);
      const guardians = detail.tasks.find((x: Json) => x.kind === "guardians_not_onboarded");
      assert.equal(guardians.status, "open");
      assert.equal(detail.tasks.find((x: Json) => x.id === manualTask.id).status, "open", "manual tasks are never auto-closed");

      // Manual task update carries actor + timestamp; illegal moves are refused.
      const done = await call("PATCH", `${BASE}/${id}/tasks/${manualTask.id}`, admin, { status: "done", note: "signed", evidence: { refs: ["docusign:123:completed"] } });
      assert.equal(done.statusCode, 200, done.body);
      assert.equal((done.json() as Json).task.status, "done");
      assert.equal((done.json() as Json).task.evidence.history.length, 2);
      assert.deepEqual((done.json() as Json).task.evidence.refs, ["docusign:123", "docusign:123:completed"]);
      const illegal = await call("PATCH", `${BASE}/${id}/tasks/${manualTask.id}`, admin, { status: "in_progress" });
      assert.equal(illegal.statusCode, 409);
      assert.equal((illegal.json() as Json).error.code, "ILLEGAL_TRANSITION");
    });

    await t.test("F7-B5 stale version, preview required for destructive outcomes, evidence holds no learner ids", async () => {
      const stale = await call("PATCH", `${BASE}/${tenantWideId}`, admin, { expectedVersion: tenantWideVersion + 7, aivoOwnerRole: "FINANCE" });
      assert.equal(stale.statusCode, 409);
      assert.equal((stale.json() as Json).error.code, "STALE_VERSION");
      const staleRefresh = await call("POST", `${BASE}/${tenantWideId}/refresh-signals`, admin, { expectedVersion: 0 });
      assert.equal(staleRefresh.statusCode, 409);
      assert.equal((staleRefresh.json() as Json).error.code, "STALE_VERSION");
      const missing = await call("PATCH", `${BASE}/${tenantWideId}`, admin, { aivoOwnerRole: "FINANCE" });
      assert.equal(missing.statusCode, 400);

      // `end` without a preview ⇒ PREVIEW_REQUIRED; a stale/foreign digest too; a seat reduction below use too.
      const endNoPreview = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, { expectedVersion: tenantWideVersion, kind: "final", outcome: "end", reasons: ["budget"], evidence: {} });
      assert.equal(endNoPreview.statusCode, 409, endNoPreview.body);
      assert.equal((endNoPreview.json() as Json).error.code, "PREVIEW_REQUIRED");
      const wrongDigest = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, {
        expectedVersion: tenantWideVersion,
        kind: "final",
        outcome: "end",
        reasons: ["budget"],
        evidence: {},
        entitlementPreviewDigest: `sha256:${"0".repeat(64)}`,
      });
      assert.equal(wrongDigest.statusCode, 409);
      assert.equal((wrongDigest.json() as Json).error.code, "PREVIEW_REQUIRED");
      const reduce = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, {
        expectedVersion: tenantWideVersion,
        kind: "renewal",
        outcome: "revise",
        reasons: ["fewer learners"],
        evidence: {},
        proposedEntitlement: { seatLimit: 1 },
      });
      assert.equal(reduce.statusCode, 409);
      assert.equal((reduce.json() as Json).error.code, "PREVIEW_REQUIRED");

      // Learner ids are refused as evidence.
      const leaky = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, {
        expectedVersion: tenantWideVersion,
        kind: "midpoint",
        outcome: "revise",
        reasons: ["x"],
        evidence: { learnerIds: [LEARNER_1], struggling: [LEARNER_2] },
      });
      assert.equal(leaky.statusCode, 400, leaky.body);
      assert.ok((leaky.json() as Json).error.fields.some((f: Json) => /learnerIds/.test(f.field)));
      assert.ok((leaky.json() as Json).error.fields.some((f: Json) => /struggling/.test(f.field)));

      // A non-destructive recorded decision needs no preview; its evidence is aggregates only.
      const preview = await call("POST", `${BASE}/${tenantWideId}/reviews/preview`, admin, { outcome: "end", proposedEntitlement: {} });
      assert.equal(preview.statusCode, 200);
      const endDigest = (preview.json() as Json).entitlementPreview.digest;
      assert.equal((preview.json() as Json).entitlementPreview.destructive, true);
      const mismatch = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, { expectedVersion: tenantWideVersion, kind: "final", outcome: "pause", reasons: ["x"], evidence: {}, entitlementPreviewDigest: endDigest });
      assert.equal(mismatch.statusCode, 409, "a preview for another outcome does not count");
      const ended = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, {
        expectedVersion: tenantWideVersion,
        kind: "final",
        outcome: "end",
        reasons: ["Budget not renewed"],
        evidence: { objectives: [{ id: "obj-1", status: "partially_met" }], findings: { protocols: 1 } },
        entitlementPreviewDigest: endDigest,
      });
      assert.equal(ended.statusCode, 201, ended.body);
      const ev = ended.json() as Json;
      assert.equal(ev.deployment.status, "ended");
      assert.equal(ev.review.billingReceipt, null, "no execute ⇒ no billing write");
      assert.equal(ev.review.entitlementPreview.learnersAffected, 2);
      assert.ok(!hasLearnerId(ended.body));
      const stored = (await call("GET", `${BASE}/${tenantWideId}`, admin)).body;
      assert.ok(!hasLearnerId(stored), "stored review evidence contains no learner ids");

      // An ended deployment is terminal.
      const after = await call("POST", `${BASE}/${tenantWideId}/reviews`, admin, { expectedVersion: ev.deployment.version, kind: "final", outcome: "extend", reasons: ["x"], evidence: {} });
      assert.equal(after.statusCode, 409);
      assert.equal((after.json() as Json).error.code, "ILLEGAL_TRANSITION");
      const unknown = await call("GET", `${BASE}/00000000-0000-4000-8000-000000000000`, admin);
      assert.equal(unknown.statusCode, 404);
      assert.equal((unknown.json() as Json).error.code, "DEPLOYMENT_NOT_FOUND");
    });
  } finally {
    await resetTelemetry(db);
    await app.close();
  }
});
