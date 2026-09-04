process.env.NODE_ENV = "test";

/**
 * S12 + S7 on real Postgres — the implementation loop (red-team P0-08 /
 * P0-05): responsibility assignment, activation coverage gate, idempotent
 * acknowledgment with the receipt-not-consent copy, blocker escalation and
 * response, reassignment, supersession, and the classroom-teacher
 * projection keyed on the active roster relationship + active version.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditEvents, learnerAccessGrants, spedAccommodations, spedIepPlans, spedIepVersions, spedOutbox } from "@aivo/db";
import { ACKNOWLEDGEMENT_STATEMENT, BLOCKER_RECEIPT_STATEMENT } from "../../lib/implementation.js";
import { createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

/** Accommodation CRUD lands in slice S9; until then the row is a fixture. */
async function insertAccommodation(db: TestStack["db"], identity: SeededIdentity, versionId: string, name: string) {
  const [version] = await db.select().from(spedIepVersions).where(eq(spedIepVersions.id, versionId)).limit(1);
  const [row] = await db
    .insert(spedAccommodations)
    .values({
      tenantId: version!.tenantId,
      districtId: version!.districtId,
      schoolId: version!.schoolId,
      learnerId: version!.learnerId,
      planId: version!.planId,
      versionId,
      name,
      description: `${name} — all written assessments and multi-step independent work`,
      contexts: ["assessment", "instruction"],
      frequency: "every occurrence",
      settings: ["classroom", "testing"],
      createdBy: identity.caseManager.id,
      source: "human_entry",
    })
    .returning();
  return row!;
}

/** The full activation gate is proven in the real-infra e2e; here the version is pinned active as a fixture. */
async function pinActive(db: TestStack["db"], planId: string, versionId: string, state: "active" | "superseded" = "active") {
  await db.update(spedIepVersions).set({ state, activatedAt: new Date(), supersededAt: state === "superseded" ? new Date() : null }).where(eq(spedIepVersions.id, versionId));
  await db.update(spedIepPlans).set({ activeVersionId: state === "active" ? versionId : null, lifecycleState: state === "active" ? "active" : "superseded" }).where(eq(spedIepPlans.id, planId));
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` });

describe("implementation responsibilities", () => {
  it("case manager assigns (idempotent), the coverage gate blocks activation until every accommodation has an implementer, teacher acknowledges once", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db, { app });
    const planId = identity.planId!;
    const versionId = await createDraftVersion(app, identity.caseManager.token, planId);
    const accommodation = await insertAccommodation(db, identity, versionId, "Extended time — 1.5×");

    // Dry-run activation reports the uncovered accommodation as a structured blocker.
    const dry = await app.inject({ method: "POST", url: `/api/iep/plans/${planId}/activate`, headers: auth(identity.caseManager.token), payload: { dryRun: true } });
    expect(dry.statusCode, dry.body).toBe(200);
    const coverageCheck = dry.json().checks.find((c: { ruleId: string }) => c.ruleId === "JOURNEY-RESPONSIBILITIES-ASSIGNED");
    expect(coverageCheck?.passed).toBe(false);
    expect(dry.json().readinessBlockers).toEqual([
      expect.objectContaining({ code: "responsibility_missing", subjectKind: "accommodation", subjectId: accommodation.id, section: "accommodations", action: "responsibility.assign" }),
    ]);

    // A classroom teacher cannot assign — not even to themself.
    const teacherAssign = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/responsibilities`,
      headers: auth(identity.teacher.token),
      payload: { personId: identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: accommodation.id },
    });
    expect(teacherAssign.statusCode).toBe(403);
    expect(teacherAssign.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    // The case manager assigns; a retried request with the same key returns the same row.
    const idempotencyKey = `assign-${crypto.randomUUID()}`;
    const assigned = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/responsibilities`,
      headers: auth(identity.caseManager.token),
      payload: { personId: identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: accommodation.id, classContext: "Grade 5 homeroom · Rm 114", idempotencyKey },
    });
    expect(assigned.statusCode, assigned.body).toBe(201);
    const responsibility = assigned.json().responsibility;
    expect(responsibility.state).toBe("pending_ack");
    expect(responsibility.subjectSummary).toBe("Extended time — 1.5×");
    expect(responsibility.assignedBy).toBe(identity.caseManager.id);
    expect(assigned.json().receipt.authorityBasis).toBe("case_manager");
    const replay = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/responsibilities`,
      headers: auth(identity.caseManager.token),
      payload: { personId: identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: accommodation.id, idempotencyKey },
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().responsibility.id).toBe(responsibility.id);
    expect(replay.json().idempotent).toBe(true);
    // Same person + subject without a key is also collapsed, never duplicated.
    const dup = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/responsibilities`,
      headers: auth(identity.caseManager.token),
      payload: { personId: identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: accommodation.id },
    });
    expect(dup.statusCode).toBe(200);
    expect(dup.json().responsibility.id).toBe(responsibility.id);

    // Subject must live on this version; implementer must be a staff identity.
    const badSubject = await app.inject({ method: "POST", url: `/api/iep/versions/${versionId}/responsibilities`, headers: auth(identity.caseManager.token), payload: { personId: identity.teacher.id, staffRole: "x", subjectKind: "accommodation", subjectId: crypto.randomUUID() } });
    expect(badSubject.statusCode).toBe(400);
    expect(badSubject.json().code).toBe("subject_not_found");
    const badPerson = await app.inject({ method: "POST", url: `/api/iep/versions/${versionId}/responsibilities`, headers: auth(identity.caseManager.token), payload: { personId: identity.guardian.id, staffRole: "x", subjectKind: "accommodation", subjectId: accommodation.id } });
    expect(badPerson.statusCode).toBe(400);
    expect(badPerson.json().code).toBe("invalid_implementer_identity");

    // Coverage now passes on dry run.
    const dry2 = await app.inject({ method: "POST", url: `/api/iep/plans/${planId}/activate`, headers: auth(identity.caseManager.token), payload: { dryRun: true } });
    expect(dry2.json().checks.find((c: { ruleId: string }) => c.ruleId === "JOURNEY-RESPONSIBILITIES-ASSIGNED")?.passed).toBe(true);
    expect(dry2.json().readinessBlockers).toEqual([]);

    // Not delivered until the version is active.
    const early = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibility.id}/acknowledge`, headers: auth(identity.teacher.token), payload: {} });
    expect(early.statusCode).toBe(409);
    expect(early.json().code).toBe("not_yet_delivered");

    await pinActive(db, planId, versionId);

    // Only the assignee acknowledges — the case manager and the provider are refused with the generic body.
    for (const token of [identity.caseManager.token, identity.provider.token]) {
      const other = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibility.id}/acknowledge`, headers: auth(token), payload: {} });
      expect(other.statusCode).toBe(403);
      expect(other.json().code).toBe("IEP_CAPABILITY_REQUIRED");
    }
    const ack = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibility.id}/acknowledge`, headers: auth(identity.teacher.token), payload: { note: "Read and understood." } });
    expect(ack.statusCode, ack.body).toBe(200);
    expect(ack.json().responsibility.state).toBe("acknowledged");
    expect(ack.json().responsibility.revision).toBe(2);
    expect(ack.json().receipt.statement).toBe(ACKNOWLEDGEMENT_STATEMENT);
    expect(ack.json().receipt.acknowledgedAt).toBeTruthy();
    expect(ack.json().idempotent).toBe(false);
    const ackAgain = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibility.id}/acknowledge`, headers: auth(identity.teacher.token), payload: {} });
    expect(ackAgain.statusCode).toBe(200);
    expect(ackAgain.json().idempotent).toBe(true);
    expect(ackAgain.json().receipt.acknowledgedAt).toBe(ack.json().receipt.acknowledgedAt);
    expect(ackAgain.json().responsibility.revision).toBe(2);

    const acks = await db.select().from(spedOutbox).where(and(eq(spedOutbox.tenantId, identity.tenantId), eq(spedOutbox.eventType, "iep.implementation.acknowledged")));
    expect(acks.length).toBe(1);
    const audits = await db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, identity.tenantId), eq(auditEvents.eventType, "IEP_RESPONSIBILITY_ACKNOWLEDGED")));
    expect(audits.length).toBe(1);
    expect((audits[0]!.details as Record<string, unknown>).authorityBasis).toBe("teacher");

    // A guardian never reads the responsibility roster.
    const guardianList = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/responsibilities`, headers: auth(identity.guardian.token) });
    expect(guardianList.statusCode).toBe(403);
    const cmList = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/responsibilities`, headers: auth(identity.caseManager.token) });
    expect(cmList.statusCode).toBe(200);
    expect(cmList.json().length).toBe(1);
  }, 30_000);

  it("blocker escalation notifies the case manager and never pauses the plan; response restores the responsibility; reassignment supersedes", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db, { app });
    const planId = identity.planId!;
    const versionId = await createDraftVersion(app, identity.caseManager.token, planId);
    const accommodation = await insertAccommodation(db, identity, versionId, "Small-group testing setting");
    const assigned = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/responsibilities`,
      headers: auth(identity.caseManager.token),
      payload: { personId: identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: accommodation.id },
    });
    const responsibilityId = assigned.json().responsibility.id as string;
    await pinActive(db, planId, versionId);
    await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibilityId}/acknowledge`, headers: auth(identity.teacher.token), payload: {} });

    // Only the assignee raises; idempotent on key.
    const cmRaise = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibilityId}/blockers`, headers: auth(identity.caseManager.token), payload: { reasonCode: "scheduling", reason: "x", urgency: "today" } });
    expect(cmRaise.statusCode).toBe(403);
    const key = `blk-${crypto.randomUUID()}`;
    const raised = await app.inject({
      method: "POST",
      url: `/api/iep/responsibilities/${responsibilityId}/blockers`,
      headers: auth(identity.teacher.token),
      payload: { reasonCode: "scheduling", reason: "No small-group room is free during 3rd-period testing.", urgency: "this_week", contextCode: "testing", temporaryMitigation: "Quiet corner with a divider until a room is booked.", idempotencyKey: key },
    });
    expect(raised.statusCode, raised.body).toBe(201);
    expect(raised.json().blocker.state).toBe("open");
    expect(raised.json().blocker.notifiedCaseManagerId).toBe(identity.caseManager.id);
    expect(raised.json().receipt.statement).toBe(BLOCKER_RECEIPT_STATEMENT);
    const raisedAgain = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibilityId}/blockers`, headers: auth(identity.teacher.token), payload: { reasonCode: "scheduling", reason: "dup", urgency: "today", idempotencyKey: key } });
    expect(raisedAgain.statusCode).toBe(200);
    expect(raisedAgain.json().blocker.id).toBe(raised.json().blocker.id);

    // The plan is untouched; the responsibility shows blocked.
    const [plan] = await db.select().from(spedIepPlans).where(eq(spedIepPlans.id, planId));
    expect(plan!.lifecycleState).toBe("active");
    expect(plan!.activeVersionId).toBe(versionId);
    const listed = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/responsibilities`, headers: auth(identity.caseManager.token) });
    expect(listed.json()[0].state).toBe("blocked");
    const raisedEvents = await db.select().from(spedOutbox).where(and(eq(spedOutbox.tenantId, identity.tenantId), eq(spedOutbox.eventType, "iep.blocker.raised")));
    expect(raisedEvents.length).toBe(1);
    expect(JSON.stringify(raisedEvents[0])).not.toContain("small-group room"); // no narrative in telemetry (whole outbox row)

    // Teacher cannot respond; the case manager responds and resolves.
    const teacherRespond = await app.inject({ method: "POST", url: `/api/iep/blockers/${raised.json().blocker.id}/respond`, headers: auth(identity.teacher.token), payload: { response: "x" } });
    expect(teacherRespond.statusCode).toBe(403);
    const responded = await app.inject({ method: "POST", url: `/api/iep/blockers/${raised.json().blocker.id}/respond`, headers: auth(identity.caseManager.token), payload: { response: "Room 12 booked from Monday.", resolve: true } });
    expect(responded.statusCode, responded.body).toBe(200);
    expect(responded.json().blocker.state).toBe("resolved");
    const afterResolve = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/responsibilities`, headers: auth(identity.caseManager.token) });
    expect(afterResolve.json()[0].state).toBe("acknowledged");
    const again = await app.inject({ method: "POST", url: `/api/iep/blockers/${raised.json().blocker.id}/respond`, headers: auth(identity.caseManager.token), payload: { response: "again", resolve: true } });
    expect(again.statusCode).toBe(409);

    // Reassignment: the old row is superseded (history kept), the new assignee gets a fresh pending row.
    const reassigned = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibilityId}/reassign`, headers: auth(identity.caseManager.token), payload: { personId: identity.provider.id, staffRole: "related_service_provider", reason: "coverage change" } });
    expect(reassigned.statusCode, reassigned.body).toBe(201);
    expect(reassigned.json().supersededResponsibilityId).toBe(responsibilityId);
    expect(reassigned.json().responsibility.state).toBe("pending_ack");
    expect(reassigned.json().responsibility.personId).toBe(identity.provider.id);
    const rows = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/responsibilities`, headers: auth(identity.caseManager.token) });
    const old = rows.json().find((r: { id: string }) => r.id === responsibilityId);
    expect(old.state).toBe("reassigned");
    expect(old.supersededById).toBe(reassigned.json().responsibility.id);
    // The former assignee can no longer acknowledge it.
    const staleAck = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibilityId}/acknowledge`, headers: auth(identity.teacher.token), payload: {} });
    expect(staleAck.statusCode).toBe(409);
    expect(staleAck.json().code).toBe("responsibility_superseded");
  }, 30_000);
});

describe("classroom-teacher implementation projection", () => {
  it("shows only rostered learners with an active version, this teacher's duties and measures, no drafts; access ends with the roster or the version", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db, { app });
    const planId = identity.planId!;
    const versionId = await createDraftVersion(app, identity.caseManager.token, planId);
    const accommodation = await insertAccommodation(db, identity, versionId, "Visual timer for multi-step tasks");

    // Draft only: the learner is on the roster but has no active version.
    const before = await app.inject({ method: "GET", url: "/api/iep/teachers/me/implementation", headers: auth(identity.teacher.token) });
    expect(before.statusCode, before.body).toBe(200);
    expect(before.json().rosterLearnerCount).toBe(1);
    expect(before.json().learners).toEqual([]);
    const detailBefore = await app.inject({ method: "GET", url: `/api/iep/teachers/me/implementation/${identity.learnerId}`, headers: auth(identity.teacher.token) });
    expect(detailBefore.statusCode).toBe(200);
    expect(detailBefore.json().state).toBe("no_active_version");

    const assigned = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/responsibilities`,
      headers: auth(identity.caseManager.token),
      payload: { personId: identity.teacher.id, staffRole: "general_education_teacher", subjectKind: "accommodation", subjectId: accommodation.id, classContext: "Grade 5 homeroom" },
    });
    const responsibilityId = assigned.json().responsibility.id as string;
    await pinActive(db, planId, versionId);

    const inbox = await app.inject({ method: "GET", url: "/api/iep/teachers/me/implementation", headers: auth(identity.teacher.token) });
    expect(inbox.statusCode).toBe(200);
    expect(inbox.json().learners.length).toBe(1);
    const row = inbox.json().learners[0];
    expect(row.learnerId).toBe(identity.learnerId);
    expect(row.learnerName).toBe("Test Learner");
    expect(row.activeVersion.id).toBe(versionId);
    expect(row.activeVersion.contentHash8).toHaveLength(8);
    expect(row.caseManager.personId).toBe(identity.caseManager.id);
    expect(row.pendingAcknowledgmentCount).toBe(1);
    expect(row.accommodationCount).toBe(1);
    expect(row.responsibilities[0].id).toBe(responsibilityId);

    const detail = await app.inject({ method: "GET", url: `/api/iep/teachers/me/implementation/${identity.learnerId}`, headers: auth(identity.teacher.token) });
    expect(detail.statusCode).toBe(200);
    const body = detail.json();
    expect(body.state).toBe("active");
    expect(body.accommodations[0]).toMatchObject({ id: accommodation.id, name: "Visual timer for multi-step tasks", responsibilityId, responsibilityState: "pending_ack" });
    expect(body.measures).toEqual([]);
    expect(body).not.toHaveProperty("presentLevels");
    expect(body).not.toHaveProperty("meetings");
    expect(JSON.stringify(body)).not.toContain("decisions");

    // A guardian is not an implementer; the case manager may read (case_manager relationship).
    expect((await app.inject({ method: "GET", url: `/api/iep/teachers/me/implementation/${identity.learnerId}`, headers: auth(identity.guardian.token) })).statusCode).toBe(403);
    expect((await app.inject({ method: "GET", url: `/api/iep/teachers/me/implementation/${identity.learnerId}`, headers: auth(identity.caseManager.token) })).statusCode).toBe(200);

    // Roster relationship ends → the learner disappears immediately and the detail is denied.
    await db.update(learnerAccessGrants).set({ status: "REVOKED" }).where(and(eq(learnerAccessGrants.userId, identity.teacher.id), eq(learnerAccessGrants.learnerId, identity.learnerId)));
    const afterRevoke = await app.inject({ method: "GET", url: "/api/iep/teachers/me/implementation", headers: auth(identity.teacher.token) });
    expect(afterRevoke.json().rosterLearnerCount).toBe(0);
    expect(afterRevoke.json().learners).toEqual([]);
    const deniedDetail = await app.inject({ method: "GET", url: `/api/iep/teachers/me/implementation/${identity.learnerId}`, headers: auth(identity.teacher.token) });
    expect(deniedDetail.statusCode).toBe(403);
    expect(deniedDetail.json().code).toBe("IEP_CAPABILITY_REQUIRED");

    // Restore the roster, supersede the version → superseded state, nothing to acknowledge.
    await db.update(learnerAccessGrants).set({ status: "ACCEPTED" }).where(and(eq(learnerAccessGrants.userId, identity.teacher.id), eq(learnerAccessGrants.learnerId, identity.learnerId)));
    await pinActive(db, planId, versionId, "superseded");
    const superseded = await app.inject({ method: "GET", url: `/api/iep/teachers/me/implementation/${identity.learnerId}`, headers: auth(identity.teacher.token) });
    expect(superseded.json().state).toBe("no_active_version");
    const staleAck = await app.inject({ method: "POST", url: `/api/iep/responsibilities/${responsibilityId}/acknowledge`, headers: auth(identity.teacher.token), payload: {} });
    expect(staleAck.statusCode).toBe(409);
    expect(staleAck.json().code).toBe("version_superseded");
  }, 30_000);
});
