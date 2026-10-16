/**
 * F5 — human case resolution against REAL Postgres through the real app
 * (`buildApp`: enterprise auth hook dev headers, canonical
 * resolveLearnerAccess over the relationship tables, Drizzle store,
 * `notification_tasks` dedupe index, open-dedup unique index).
 *
 * Requires DATABASE_URL (migrated, e.g.
 * postgres://postgres:postgres@127.0.0.1:5433/aivo_f5_test); skipped otherwise.
 */
import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  adaptiveEventOutbox,
  adaptiveMasteryEvidence,
  brainStates,
  createDb,
  learnerAdaptiveProfiles,
  learnerObservedStateCheckpoints,
  learnerSkillMastery,
  learnerTeachers,
  learners,
  learningSupportCaseEvents,
  learningSupportCases,
  mainBrainFindings,
  notificationTasks,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  resolveLearnerAccess,
  schoolAdminAssignments,
  schools,
  supportReviewerAvailability,
  tenants,
  users,
  type LearnerAccessInput,
  type Database,
} from "@aivo/db";
import { buildApp } from "../server.js";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { evaluateLearner } from "../services/main-brain-monitor.js";
import { runSupportCaseSweepOnce } from "../services/support-cases/sweep.js";
import { actorHeaders } from "./test-auth-headers.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;
const H = 3_600_000;

describeDb("F5 — human case resolution (Postgres)", () => {
  let db: Database;
  let app: FastifyInstance;
  let tenantId: string;
  let schoolId: string;
  let spedLeadId: string;
  let teacherId: string;
  let backupTeacherId: string;
  let strangerId: string;
  let parentId: string;
  let learnerUserId: string;
  let learnerId: string;
  let emptyLearnerId: string;
  let emptyLearnerUserId: string;
  let resolveAccessSpy: ReturnType<typeof vi.fn>;

  const serviceHeaders = (service = "learning-svc") => ({
    "x-service-token": process.env.INTERNAL_SERVICE_TOKEN ?? "aivo-internal-dev-token",
    "x-internal-service": service,
    "x-aivo-audience": "recommendation-svc",
  });
  const human = (role: string, id: string, requestTenantId = tenantId) => actorHeaders(role, id, requestTenantId);

  function signal(findingId: string, skillId = "ccss-math.4.nbt.b.4") {
    return {
      tenantId,
      learnerId,
      schoolId,
      category: "instructional_plateau",
      subjectKey: "math",
      skillId,
      evidence: { findingIds: [findingId], observationIds: [], recommendationIds: [] },
    };
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    schoolId = randomUUID();
    spedLeadId = randomUUID();
    teacherId = randomUUID();
    backupTeacherId = randomUUID();
    strangerId = randomUUID();
    parentId = randomUUID();
    learnerUserId = randomUUID();
    learnerId = randomUUID();
    emptyLearnerId = randomUUID();
    emptyLearnerUserId = randomUUID();

    await db.insert(tenants).values({ id: tenantId, name: "f5-cases", type: "B2B_DISTRICT" });
    await db.insert(schools).values({ id: schoolId, tenantId, name: "F5 Elementary" });
    await db.insert(users).values([
      { id: spedLeadId, tenantId, name: "SPED Lead", role: "SPED_LEAD", email: `sl-${tenantId}@t.local`, schoolId },
      { id: teacherId, tenantId, name: "Teacher", role: "TEACHER", email: `t-${tenantId}@t.local`, schoolId },
      { id: backupTeacherId, tenantId, name: "Backup Teacher", role: "TEACHER", email: `tb-${tenantId}@t.local`, schoolId },
      { id: strangerId, tenantId, name: "Unlinked Teacher", role: "TEACHER", email: `tx-${tenantId}@t.local`, schoolId },
      { id: parentId, tenantId, name: "Parent", role: "PARENT", email: `p-${tenantId}@t.local` },
      { id: learnerUserId, tenantId, name: "Learner", role: "LEARNER", email: `l-${tenantId}@t.local` },
      { id: emptyLearnerUserId, tenantId, name: "Empty learner", role: "LEARNER", email: `le-${tenantId}@t.local` },
    ]);
    await db.insert(learners).values([
      {
        id: learnerId,
        tenantId,
        userId: learnerUserId,
        parentId,
        schoolId,
        name: "F5 Learner",
        gradeLevel: "4",
        curriculumAlignment: { grade_band: "4", delivery_level: "2", delivery_levels: { math: "2" } },
      },
      { id: emptyLearnerId, tenantId, userId: emptyLearnerUserId, parentId, name: "F5 Empty Learner" },
    ]);
    await db.insert(schoolAdminAssignments).values({ tenantId, userId: spedLeadId, schoolId, role: "SPED_LEAD" });
    for (const id of [teacherId, backupTeacherId]) {
      await db.insert(learnerTeachers).values({ tenantId, learnerId, teacherEmail: `${id}@t.local`, teacherUserId: id, invitedBy: parentId, status: "ACCEPTED" });
    }
    // Monitor wiring needs the governed profile the recommendation pipeline reads.
    await db.insert(brainStates).values({ tenantId, learnerId, curriculumAlignment: { grade_band: "4", delivery_level: "2" }, masteryLevels: { math: 0.6 } });
    await db.insert(learnerAdaptiveProfiles).values({ tenantId, learnerId, profileVersion: 1, enrolledGrade: "4", targetCurriculumGrade: "4", reviewStatus: "approved" });

    resolveAccessSpy = vi.fn((input: LearnerAccessInput) => resolveLearnerAccess(db, input));
    app = await buildApp({ skipJobs: true, supportCaseResolveAccess: resolveAccessSpy });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await db.delete(learningSupportCases).where(eq(learningSupportCases.tenantId, tenantId)); // cascades events/actions
    await db.delete(supportReviewerAvailability).where(eq(supportReviewerAvailability.tenantId, tenantId));
    await db.delete(notificationTasks).where(eq(notificationTasks.tenantId, tenantId));
    await db.delete(profileRecommendationSnapshots).where(eq(profileRecommendationSnapshots.learnerId, learnerId));
    await db.delete(profileRecommendationsV2).where(eq(profileRecommendationsV2.learnerId, learnerId));
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
    await db.delete(mainBrainFindings).where(eq(mainBrainFindings.learnerId, learnerId));
    await db.delete(learnerObservedStateCheckpoints).where(eq(learnerObservedStateCheckpoints.learnerId, learnerId));
    await db.delete(adaptiveMasteryEvidence).where(eq(adaptiveMasteryEvidence.learnerId, learnerId));
    await db.delete(learnerSkillMastery).where(eq(learnerSkillMastery.learnerId, learnerId));
    await db.delete(learnerAdaptiveProfiles).where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learnerTeachers).where(eq(learnerTeachers.learnerId, learnerId));
    await db.delete(schoolAdminAssignments).where(eq(schoolAdminAssignments.tenantId, tenantId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(learners).where(eq(learners.id, emptyLearnerId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(schools).where(eq(schools.id, schoolId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("F5-B1 one open case per (learner, key) under the unique index; full lifecycle through the real resolver", async () => {
    const f1 = randomUUID();
    const first = await app.inject({ method: "POST", url: "/api/support-cases/signals", headers: serviceHeaders(), payload: signal(f1) });
    expect(first.statusCode).toBe(201);
    const caseId = first.json().case.id as string;
    // Concurrent repeated signals: still ONE row (open-dedup unique index), merges counted.
    const repeats = await Promise.all(
      [randomUUID(), randomUUID(), randomUUID()].map((fid) =>
        app.inject({ method: "POST", url: "/api/support-cases/signals", headers: serviceHeaders("recommendation-svc"), payload: signal(fid) }),
      ),
    );
    for (const r of repeats) expect([200, 409]).toContain(r.statusCode);
    const rows = await db.select().from(learningSupportCases).where(and(eq(learningSupportCases.learnerId, learnerId), eq(learningSupportCases.dedupKey, "instructional_plateau:math:ccss-math.4.nbt.b.4")));
    expect(rows).toHaveLength(1);
    expect(rows[0].signalCount).toBeGreaterThanOrEqual(2);
    const opened = await db.select().from(notificationTasks).where(eq(notificationTasks.dedupeKey, `case:${caseId}:opened:sped_lead`));
    expect(opened).toHaveLength(1);
    expect(opened[0].audienceRole).toBe("sped_lead");

    // Unlinked teacher as assignee → 409; the SPED lead (school scope via school_admin_assignments) assigns the linked teacher.
    let c = (await db.select().from(learningSupportCases).where(eq(learningSupportCases.id, caseId)))[0];
    const noAccess = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/assign`, headers: human("sped_lead", spedLeadId), payload: { expectedVersion: c.version, ownerUserId: strangerId, ownerRole: "teacher" } });
    expect(noAccess.statusCode).toBe(409);
    expect(noAccess.json().error.code).toBe("ASSIGNEE_HAS_NO_ACCESS");
    const assigned = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/assign`, headers: human("sped_lead", spedLeadId), payload: { expectedVersion: c.version, ownerUserId: teacherId, ownerRole: "teacher" } });
    expect(assigned.statusCode).toBe(200);
    expect(assigned.json().case.status).toBe("assigned");

    // Stale version → 409 STALE_VERSION (F5-B6 on the real CAS).
    const stale = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/acknowledge`, headers: human("teacher", teacherId), payload: { expectedVersion: c.version, nextAction: "x", nextActionDueAt: new Date().toISOString() } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().error.code).toBe("STALE_VERSION");

    const ack = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/acknowledge`, headers: human("teacher", teacherId), payload: { expectedVersion: assigned.json().case.version, nextAction: "scaffold", nextActionDueAt: new Date(Date.now() + 24 * H).toISOString() } });
    expect(ack.statusCode).toBe(200);
    expect(ack.json().case.status).toBe("acknowledged");

    const noReceipt = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/actions`, headers: human("teacher", teacherId), payload: { expectedVersion: ack.json().case.version, kind: "instructional_adjustment", receipt: {} } });
    expect(noReceipt.statusCode).toBe(400);
    expect(noReceipt.json().error.code).toBe("RECEIPT_REQUIRED");
    const action = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/actions`, headers: human("teacher", teacherId), payload: { expectedVersion: ack.json().case.version, kind: "instructional_adjustment", receipt: { requestId: `req:${randomUUID()}` } } });
    expect(action.statusCode).toBe(201);
    expect(action.json().case.status).toBe("awaiting_outcome");

    const early = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/close`, headers: human("teacher", teacherId), payload: { expectedVersion: action.json().case.version, reason: "resolved_with_evidence" } });
    expect(early.statusCode).toBe(409);
    expect(early.json().error.code).toBe("CLOSURE_CRITERIA_UNMET");
    expect(early.json().error.fields).toEqual([{ field: "closureCriteria", code: "outcome_check" }]);

    const outcome = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/actions/${action.json().action.id}/outcome`, headers: human("teacher", teacherId), payload: { expectedVersion: action.json().case.version, observedAt: new Date().toISOString(), evidenceIds: [randomUUID()], verdict: "improved" } });
    expect(outcome.statusCode).toBe(200);
    const resolved = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/resolve`, headers: human("teacher", teacherId), payload: { expectedVersion: outcome.json().case.version, reason: "recovered" } });
    expect(resolved.statusCode).toBe(200);
    expect(resolved.json().case.status).toBe("resolved");
    const closed = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/close`, headers: human("teacher", teacherId), payload: { expectedVersion: resolved.json().case.version, reason: "resolved_with_evidence" } });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().case.status).toBe("closed");

    const events = await db.select().from(learningSupportCaseEvents).where(eq(learningSupportCaseEvents.caseId, caseId)).orderBy(learningSupportCaseEvents.createdAt);
    const kinds = events.map((e) => e.kind);
    expect(kinds[0]).toBe("created");
    expect(kinds.slice(-5)).toEqual(["acknowledged", "action_recorded", "outcome_recorded", "resolved", "closed"]);
    expect(kinds).toEqual(expect.arrayContaining(["signal_merged", "assigned", "deadline_set", "acknowledged", "action_recorded", "outcome_recorded", "resolved", "closed"]));

    // F5-B7: the same finding again on the closed case is ignored; a new one reopens.
    const same = await app.inject({ method: "POST", url: "/api/support-cases/signals", headers: serviceHeaders(), payload: signal(f1) });
    expect(same.json()).toMatchObject({ ignored: true, reason: "no_new_evidence" });
    const fresh = await app.inject({ method: "POST", url: "/api/support-cases/signals", headers: serviceHeaders(), payload: signal(randomUUID()) });
    expect(fresh.json()).toMatchObject({ reopened: true });
    c = (await db.select().from(learningSupportCases).where(eq(learningSupportCases.id, caseId)))[0];
    expect(c.status).toBe("open");
    expect(c.reopenCount).toBe(1);
  });

  it("F5-B2 / F5-B3 refusals + revoked relationship: learner 403, parent reads a projection, owner loses access ⇒ 403 and the sweep escalates", async () => {
    const res = await app.inject({ method: "POST", url: "/api/support-cases/signals", headers: serviceHeaders(), payload: signal(randomUUID(), "skill-b3") });
    expect(res.statusCode).toBe(201);
    const caseId = res.json().case.id as string;
    const version = res.json().case.version as number;

    expect((await app.inject({ method: "GET", url: `/api/support-cases/${caseId}`, headers: human("learner", learnerUserId) })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: `/api/support-cases/${caseId}`, headers: human("teacher", strangerId) })).statusCode).toBe(403);
    const parentRead = await app.inject({ method: "GET", url: `/api/support-cases/${caseId}`, headers: human("parent", parentId) });
    expect(parentRead.statusCode).toBe(200);
    expect(parentRead.json().case.evidenceRefs).toEqual({ findingCount: 1, observationCount: 0, recommendationCount: 0 });
    expect(parentRead.json().case.ownerUserId).toBeUndefined();

    const assigned = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/assign`, headers: human("sped_lead", spedLeadId), payload: { expectedVersion: version, ownerUserId: backupTeacherId, ownerRole: "teacher" } });
    expect(assigned.statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: `/api/support-cases/${caseId}`, headers: human("teacher", backupTeacherId) })).statusCode).toBe(200);

    // Revoke the owner's ACCEPTED teacher link → the real resolver denies → 403, and the sweep moves the case on.
    await db.delete(learnerTeachers).where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.teacherUserId, backupTeacherId)));
    expect((await app.inject({ method: "GET", url: `/api/support-cases/${caseId}`, headers: human("teacher", backupTeacherId) })).statusCode).toBe(403);
    const ack = await app.inject({ method: "POST", url: `/api/support-cases/${caseId}/acknowledge`, headers: human("teacher", backupTeacherId), payload: { expectedVersion: assigned.json().case.version, nextAction: "x", nextActionDueAt: new Date().toISOString() } });
    expect(ack.statusCode).toBe(403);

    const r = await runSupportCaseSweepOnce(db, new Date());
    expect(r.escalated).toBeGreaterThanOrEqual(1);
    const after = (await db.select().from(learningSupportCases).where(eq(learningSupportCases.id, caseId)))[0];
    expect(after.status).toBe("escalated");
    expect(after.ownerUserId).toBeNull();
    expect(after.escalationLevel).toBe(1);
    const task = await db.select().from(notificationTasks).where(eq(notificationTasks.dedupeKey, `case:${caseId}:escalated:1`));
    expect(task).toHaveLength(1);
  });

  it("F5-B8 learner case list requires a live relationship, includes all statuses, and scopes every projection", async () => {
    const parentList = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${learnerId}`,
      headers: human("parent", parentId),
    });
    expect(parentList.statusCode).toBe(200);
    expect(parentList.json().cases.length).toBeGreaterThan(0);
    expect(parentList.json().cases[0].evidenceRefs).toMatchObject({ findingCount: expect.any(Number) });
    expect(parentList.json().cases[0].ownerUserId).toBeUndefined();

    const empty = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${emptyLearnerId}`,
      headers: human("parent", parentId),
    });
    expect(empty.statusCode).toBe(200);
    expect(empty.json().cases).toEqual([]);

    for (const skillId of ["ccss-math.4.nbt.b.5", "ccss-math.4.nbt.b.6"]) {
      const created = await app.inject({
        method: "POST",
        url: "/api/support-cases/signals",
        headers: serviceHeaders(),
        payload: { ...signal(randomUUID(), skillId), learnerId: emptyLearnerId },
      });
      expect(created.statusCode).toBe(201);
    }
    resolveAccessSpy.mockClear();
    const twoCases = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${emptyLearnerId}`,
      headers: human("parent", parentId),
    });
    expect(twoCases.statusCode).toBe(200);
    expect(twoCases.json().cases).toHaveLength(2);
    expect(resolveAccessSpy).toHaveBeenCalledTimes(1);

    resolveAccessSpy.mockClear();
    const caseAdminList = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${learnerId}`,
      headers: human("sped_lead", spedLeadId),
    });
    expect(caseAdminList.statusCode).toBe(200);
    expect(resolveAccessSpy).toHaveBeenCalledTimes(1);
    expect(resolveAccessSpy).toHaveBeenCalledWith(expect.objectContaining({ supportReason: `support_case_list:${learnerId}` }));

    const unknown = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${randomUUID()}`,
      headers: human("parent", parentId),
    });
    expect(unknown.statusCode).toBe(404);
    const crossTenant = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${learnerId}`,
      headers: human("parent", parentId, randomUUID()),
    });
    expect(crossTenant.statusCode).toBe(403);
    const learner = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${learnerId}`,
      headers: human("learner", learnerUserId),
    });
    expect(learner.statusCode).toBe(403);
    const stranger = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${learnerId}`,
      headers: human("teacher", strangerId),
    });
    expect(stranger.statusCode).toBe(403);

    await db.delete(learnerTeachers).where(
      and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.teacherUserId, teacherId)),
    );
    const revoked = await app.inject({
      method: "GET",
      url: `/api/support-cases/learners/${learnerId}`,
      headers: human("teacher", teacherId),
    });
    expect(revoked.statusCode).toBe(403);
    await db.insert(learnerTeachers).values({
      tenantId,
      learnerId,
      teacherEmail: `${teacherId}@t.local`,
      teacherUserId: teacherId,
      invitedBy: parentId,
      status: "ACCEPTED",
    });
  });

  it("F5-B4 / F5-B5 route exhausted ⇒ reviewer_unavailable + safePolicyApplied; sweep twice escalates once (DB dedupe)", async () => {
    const res = await app.inject({ method: "POST", url: "/api/support-cases/signals", headers: serviceHeaders(), payload: signal(randomUUID(), "skill-b5") });
    expect(res.statusCode).toBe(201);
    const caseId = res.json().case.id as string;
    const later = new Date(Date.now() + 100 * H);
    const r1 = await app.inject({ method: "POST", url: "/api/support-cases/internal/sweep", headers: serviceHeaders("recommendation-svc"), payload: { now: later.toISOString() } });
    expect(r1.statusCode).toBe(200);
    const r2 = await app.inject({ method: "POST", url: "/api/support-cases/internal/sweep", headers: serviceHeaders("recommendation-svc"), payload: { now: later.toISOString() } });
    expect(r2.statusCode).toBe(200);
    const escalatedEvents = await db.select().from(learningSupportCaseEvents).where(and(eq(learningSupportCaseEvents.caseId, caseId), eq(learningSupportCaseEvents.kind, "escalated")));
    expect(escalatedEvents).toHaveLength(1);
    const tasks = await db.select().from(notificationTasks).where(like(notificationTasks.dedupeKey, `case:${caseId}:escalated:%`));
    expect(tasks).toHaveLength(1);

    // Walk the rest of the default route: level 2, level 3, then nobody → reviewer_unavailable.
    let t = later.getTime();
    for (let i = 0; i < 3; i += 1) {
      t += 100 * H;
      await runSupportCaseSweepOnce(db, new Date(t));
    }
    const after = (await db.select().from(learningSupportCases).where(eq(learningSupportCases.id, caseId)))[0];
    expect(after.status).toBe("reviewer_unavailable");
    expect(after.ownerUserId).toBeNull();
    expect(after.escalationLevel).toBe(3);
    expect(after.safePolicyApplied).toMatchObject({ policy: "authored_only+safe_unknown", reason: "no_qualified_reviewer:acknowledgement_overdue" });
    const safe = await db.select().from(learningSupportCaseEvents).where(and(eq(learningSupportCaseEvents.caseId, caseId), eq(learningSupportCaseEvents.kind, "safe_policy_applied")));
    expect(safe).toHaveLength(1);
    const routeTasks = await db.select().from(notificationTasks).where(like(notificationTasks.dedupeKey, `case:${caseId}:escalated:%`));
    expect(routeTasks.map((x) => x.audienceRole).sort()).toEqual(["district_admin", "school_admin", "sped_lead"]);
  });

  it("monitor wiring: an ACTIONABLE finding raises ONE case signal; re-evaluation never duplicates", async () => {
    const log = { info: vi.fn(), warn: vi.fn() };
    const store = new DrizzleRecommendationStore(db);
    const skillId = "ccss-math.4.oa.a.3";
    await db.insert(learnerSkillMastery).values({
      learnerId,
      tenantId,
      skillId,
      subject: "math",
      pMastery: 0.38,
      theta: 0.2,
      pInit: 0.4,
      nObs: 8,
      independentObs: 8,
      supportedObs: 0,
      lastTrend: "declining",
      recentP: [0.78, 0.72, 0.63, 0.52, 0.38],
      uncertainty: 0.12,
    });
    for (let i = 0; i < 4; i += 1) {
      await db.insert(adaptiveMasteryEvidence).values({ tenantId, learnerId, lessonSessionId: randomUUID(), subjectKey: "math", skillId, supportLevel: 1, attempted: 4, correct: 1, outcome: "emerging" });
    }
    await evaluateLearner(db, store, log, learnerId);
    const findings = await db.select().from(mainBrainFindings).where(and(eq(mainBrainFindings.learnerId, learnerId), eq(mainBrainFindings.skillId, skillId), eq(mainBrainFindings.status, "open")));
    expect(findings).toHaveLength(1);
    expect(findings[0].findingType).toBe("sustained_regression");
    const cases = await db.select().from(learningSupportCases).where(and(eq(learningSupportCases.learnerId, learnerId), eq(learningSupportCases.skillId, skillId)));
    expect(cases).toHaveLength(1);
    expect(cases[0].category).toBe("repeated_uncertainty");
    expect(cases[0].dedupKey).toBe(`repeated_uncertainty:math:${skillId}`);
    expect((cases[0].evidenceRefs as { findingIds: string[] }).findingIds).toEqual([findings[0].id]);
    expect(cases[0].urgency).toBe("elevated");
    // Re-running the monitor with the same evidence: same finding, same case, no second notification.
    await evaluateLearner(db, store, log, learnerId);
    const again = await db.select().from(learningSupportCases).where(and(eq(learningSupportCases.learnerId, learnerId), eq(learningSupportCases.skillId, skillId)));
    expect(again).toHaveLength(1);
    expect(again[0].signalCount).toBe(1);
    const opened = await db.select().from(notificationTasks).where(like(notificationTasks.dedupeKey, `case:${cases[0].id}:opened:%`));
    expect(opened).toHaveLength(1);
  });
});
