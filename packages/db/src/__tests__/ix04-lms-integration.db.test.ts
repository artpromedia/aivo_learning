/**
 * IX04 — schema invariants of the LMS integration tables (migrations
 * 0347_ix04_lms_assignments_passback, 0348_ix04_lms_user_links) against REAL
 * Postgres: every closed vocabulary, the provider/reference shape, the
 * passback score rules (homework is completion-only; completion-only never
 * carries a score; a score never exceeds its maximum), machine-code-only
 * error columns, the idempotency key, the link uniqueness the passback
 * worker's reverse lookup depends on, and a privacy pin: no column in any
 * IX04 table can hold profile data.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { createDb } from "../index.js";
import {
  classrooms,
  integrationConnections,
  learners,
  lmsAssignments,
  lmsCourseLinks,
  lmsPassbackAttempts,
  lmsPassbackIdempotencyKey,
  lmsUserLinks,
  ltiContexts,
  ltiDeployments,
  ltiPlatforms,
  ltiResourceLinks,
  rosterEntityLinks,
  schools,
  tenants,
  tenantStudentDataConsent,
  users,
} from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the IX04 schema suite must execute, not skip",
  );
}

/** The constraint/index name a rejected write names (drizzle wraps the PG error). */
function violated(err: unknown): string {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const e = err as any;
  return String(
    e?.cause?.constraint_name ?? e?.constraint_name ?? e?.cause?.message ?? e?.message ?? e,
  );
}

async function expectViolation(p: Promise<unknown>, constraint: string): Promise<void> {
  let caught: unknown = null;
  try {
    await p;
  } catch (err) {
    caught = err;
  }
  expect(caught, `expected ${constraint} to refuse the write`).not.toBeNull();
  expect(violated(caught)).toContain(constraint);
}

const IX04_TABLES = [
  "lms_assignments",
  "lms_passback_attempts",
  "lms_user_links",
  "lms_course_links",
  "roster_entity_links",
  "tenant_student_data_consent",
];

describe.runIf(!!url)("IX04 LMS integration schema (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  let tenantId: string;
  let schoolId: string;
  let classroomId: string;
  let teacherId: string;
  let parentId: string;
  let learnerUserId: string;
  let learnerId: string;
  let platformId: string;
  let contextId: string;
  let resourceLinkId: string;
  let connectionId: string;
  const ISS = "https://lms.example.test";

  function ltiAssignment(over: Record<string, unknown> = {}) {
    return {
      tenantId,
      provider: "lti" as const,
      platformId,
      issuer: ISS,
      externalCourseId: `ctx-${randomUUID()}`,
      classroomId,
      activityType: "tutor_unit" as const,
      activityId: "math-tutor:unit-3",
      title: "Fractions unit",
      gradingMode: "graded" as const,
      scoreMaximum: 100,
      createdByUserId: teacherId,
      status: "pending_link" as const,
      ...over,
    };
  }

  function apiAssignment(over: Record<string, unknown> = {}) {
    return {
      tenantId,
      provider: "google_classroom" as const,
      connectionId,
      issuer: "https://classroom.googleapis.com",
      externalCourseId: "course-1",
      externalAssignmentId: `cw-${randomUUID()}`,
      classroomId,
      activityType: "skill_practice" as const,
      activityId: "skill.fractions.equivalent",
      title: "Equivalent fractions practice",
      gradingMode: "graded" as const,
      scoreMaximum: 10,
      status: "active" as const,
      ...over,
    };
  }

  async function newAssignmentId(): Promise<string> {
    const [row] = await db
      .insert(lmsAssignments)
      .values(ltiAssignment({ status: "active", lineitemUrl: `${ISS}/li/${randomUUID()}` }))
      .returning();
    return row.id;
  }

  function attempt(assignmentId: string, over: Record<string, unknown> = {}) {
    const eventId = randomUUID();
    return {
      tenantId,
      assignmentId,
      learnerId,
      sourceEventType: "learning.lesson_completed" as const,
      sourceEventId: eventId,
      idempotencyKey: lmsPassbackIdempotencyKey(assignmentId, "learning.lesson_completed", eventId),
      scoreBasis: "mastery" as const,
      scoreGiven: 82.5,
      scoreMaximum: 100,
      gradingProgress: "FullyGraded" as const,
      occurredAt: new Date(),
      ...over,
    };
  }

  beforeAll(async () => {
    db = createDb(url!);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: `ix04-${randomUUID()}`, type: "B2B_DISTRICT" })
      .returning();
    tenantId = tenant.id;
    const [school] = await db.insert(schools).values({ tenantId, name: "IX04 Elementary" }).returning();
    schoolId = school.id;
    const [teacher] = await db
      .insert(users)
      .values({ tenantId, email: `t-${randomUUID()}@example.test`, name: "Teacher", role: "TEACHER" })
      .returning();
    teacherId = teacher.id;
    const [classroom] = await db
      .insert(classrooms)
      .values({ tenantId, schoolId, name: "Grade 4 Math", teacherId })
      .returning();
    classroomId = classroom.id;
    const [parent] = await db
      .insert(users)
      .values({ tenantId, name: "Placeholder Family", role: "PARENT" })
      .returning();
    parentId = parent.id;
    const [learnerUser] = await db
      .insert(users)
      .values({ tenantId, name: "Learner", role: "LEARNER" })
      .returning();
    learnerUserId = learnerUser.id;
    const [learner] = await db
      .insert(learners)
      .values({ tenantId, userId: learnerUserId, parentId, name: "Learner" })
      .returning();
    learnerId = learner.id;
    const [platform] = await db
      .insert(ltiPlatforms)
      .values({
        tenantId,
        issuer: ISS,
        clientId: `client-${randomUUID()}`,
        jwksUrl: `${ISS}/jwks`,
        authTokenUrl: `${ISS}/token`,
        authLoginUrl: `${ISS}/auth`,
      })
      .returning();
    platformId = platform.id;
    const [deployment] = await db
      .insert(ltiDeployments)
      .values({ platformId, deploymentId: "dep-1", registered: true })
      .returning();
    const [context] = await db
      .insert(ltiContexts)
      .values({ deploymentId: deployment.id, ltiContextId: "ctx-1", title: "Grade 4 Math" })
      .returning();
    contextId = context.id;
    const [link] = await db
      .insert(ltiResourceLinks)
      .values({ contextId, resourceLinkId: "rl-1" })
      .returning();
    resourceLinkId = link.id;
    const [connection] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
      })
      .returning();
    connectionId = connection.id;
  });

  afterAll(async () => {
    if (!db) return;
    await db.delete(lmsPassbackAttempts).where(eq(lmsPassbackAttempts.tenantId, tenantId));
    await db.delete(lmsAssignments).where(eq(lmsAssignments.tenantId, tenantId));
    await db.delete(lmsUserLinks).where(eq(lmsUserLinks.tenantId, tenantId));
    await db.delete(lmsCourseLinks).where(eq(lmsCourseLinks.tenantId, tenantId));
    await db.delete(rosterEntityLinks).where(eq(rosterEntityLinks.tenantId, tenantId));
    await db.delete(tenantStudentDataConsent).where(eq(tenantStudentDataConsent.tenantId, tenantId));
    await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantId));
    await db.delete(ltiPlatforms).where(eq(ltiPlatforms.tenantId, tenantId));
    await db.delete(learners).where(eq(learners.tenantId, tenantId));
    await db.delete(classrooms).where(eq(classrooms.tenantId, tenantId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(schools).where(eq(schools.tenantId, tenantId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("lms_assignments: LTI rows bind on first launch; an ACTIVE lti row always has a line item", async () => {
    const [pending] = await db.insert(lmsAssignments).values(ltiAssignment()).returning();
    expect(pending.status).toBe("pending_link");
    expect(pending.scoreMaximum).toBe(100);
    expect(typeof pending.scoreMaximum).toBe("number");

    await expectViolation(
      db.update(lmsAssignments).set({ status: "active" }).where(eq(lmsAssignments.id, pending.id)),
      "lms_assignments_lti_active_lineitem_chk",
    );
    const [active] = await db
      .update(lmsAssignments)
      .set({ status: "active", resourceLinkId, lineitemUrl: `${ISS}/lineitems/1` })
      .where(eq(lmsAssignments.id, pending.id))
      .returning();
    expect(active.status).toBe("active");

    // One assignment per (tenant, provider, resource link).
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ resourceLinkId })),
      "lms_assignments_resource_link_uq",
    );
  });

  it("lms_assignments: provider reference shape is enforced both ways", async () => {
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ connectionId })),
      "lms_assignments_provider_ref_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ platformId: null })),
      "lms_assignments_provider_ref_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(apiAssignment({ connectionId: null })),
      "lms_assignments_provider_ref_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(apiAssignment({ platformId })),
      "lms_assignments_provider_ref_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(apiAssignment({ externalAssignmentId: null })),
      "lms_assignments_api_assignment_chk",
    );
  });

  it("lms_assignments: closed vocabularies and a positive score maximum", async () => {
    await expectViolation(
      db.insert(lmsAssignments).values(apiAssignment({ provider: "moodle" })),
      "lms_assignments_provider_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ activityType: "free_play" })),
      "lms_assignments_activity_type_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ gradingMode: "curved" })),
      "lms_assignments_grading_mode_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ scoreMaximum: 0 })),
      "lms_assignments_score_maximum_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ status: "deleted" })),
      "lms_assignments_status_chk",
    );
    await expectViolation(
      db.insert(lmsAssignments).values(ltiAssignment({ activityId: "" })),
      "lms_assignments_activity_id_chk",
    );
  });

  it("lms_assignments: provider assignment ids are unique per tenant+provider+issuer+course", async () => {
    const cw = `cw-${randomUUID()}`;
    await db.insert(lmsAssignments).values(apiAssignment({ externalAssignmentId: cw }));
    await expectViolation(
      db.insert(lmsAssignments).values(apiAssignment({ externalAssignmentId: cw })),
      "lms_assignments_external_assignment_uq",
    );
    // A second Canvas/Classroom instance (different issuer) never collides.
    const [other] = await db
      .insert(lmsAssignments)
      .values(apiAssignment({ externalAssignmentId: cw, issuer: "https://other.example.test" }))
      .returning();
    expect(other.id).toBeTruthy();
  });

  it("lms_passback_attempts: one attempt per (assignment, event) via the idempotency key", async () => {
    const assignmentId = await newAssignmentId();
    const row = attempt(assignmentId);
    const first = await db.insert(lmsPassbackAttempts).values(row).onConflictDoNothing().returning();
    expect(first).toHaveLength(1);
    expect(first[0].status).toBe("pending");
    expect(first[0].attempts).toBe(0);
    expect(first[0].maxAttempts).toBe(8);
    expect(first[0].activityProgress).toBe("Completed");
    expect(first[0].scoreGiven).toBe(82.5);
    const again = await db
      .insert(lmsPassbackAttempts)
      .values({ ...row, id: undefined })
      .onConflictDoNothing()
      .returning();
    expect(again).toHaveLength(0);
    expect(row.idempotencyKey).toBe(
      `lms-passback:${assignmentId}:learning.lesson_completed:${row.sourceEventId}`,
    );
  });

  it("lms_passback_attempts: homework is completion-only and completion-only never carries a score", async () => {
    const assignmentId = await newAssignmentId();
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(
        attempt(assignmentId, { sourceEventType: "homework.session.completed" }),
      ),
      "lms_passback_attempts_homework_chk",
    );
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(
        attempt(assignmentId, {
          sourceEventType: "homework.session.completed",
          scoreBasis: "completion_only",
          scoreGiven: 10,
        }),
      ),
      "lms_passback_attempts_score_chk",
    );
    const [hw] = await db
      .insert(lmsPassbackAttempts)
      .values(
        attempt(assignmentId, {
          sourceEventType: "homework.session.completed",
          scoreBasis: "completion_only",
          basisReason: "homework_completion_only",
          scoreGiven: null,
          gradingProgress: "PendingManual",
        }),
      )
      .returning();
    expect(hw.scoreGiven).toBeNull();
    // A mastery/completion-credit row must carry a score.
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(attempt(assignmentId, { scoreGiven: null })),
      "lms_passback_attempts_score_chk",
    );
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(attempt(assignmentId, { scoreGiven: 100.01 })),
      "lms_passback_attempts_score_chk",
    );
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(attempt(assignmentId, { scoreBasis: "vibes" })),
      "lms_passback_attempts_basis_chk",
    );
  });

  it("lms_passback_attempts: error and reason columns accept machine codes only", async () => {
    const assignmentId = await newAssignmentId();
    const [ok] = await db
      .insert(lmsPassbackAttempts)
      .values(attempt(assignmentId, { status: "failed", lastError: "http_503", lastStatusCode: 503 }))
      .returning();
    expect(ok.lastError).toBe("http_503");
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(
        attempt(assignmentId, { lastError: "Student jane.doe@example.test not found" }),
      ),
      "lms_passback_attempts_last_error_chk",
    );
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(
        attempt(assignmentId, { basisReason: "IEP accommodation: extended time" }),
      ),
      "lms_passback_attempts_basis_reason_chk",
    );
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(attempt(assignmentId, { status: "posted" })),
      "lms_passback_attempts_posted_chk",
    );
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(attempt(assignmentId, { status: "retrying" })),
      "lms_passback_attempts_status_chk",
    );
    await expectViolation(
      db.insert(lmsPassbackAttempts).values(attempt(assignmentId, { sourceEventType: "lesson.viewed" })),
      "lms_passback_attempts_event_type_chk",
    );
  });

  it("lms_passback_attempts: the worker's drain query sees due pending/failed rows only", async () => {
    const assignmentId = await newAssignmentId();
    const past = new Date(Date.now() - 60_000);
    const future = new Date(Date.now() + 3_600_000);
    await db.insert(lmsPassbackAttempts).values([
      attempt(assignmentId, { status: "pending", nextAttemptAt: past }),
      attempt(assignmentId, { status: "failed", nextAttemptAt: past, attempts: 2 }),
      attempt(assignmentId, { status: "failed", nextAttemptAt: future, attempts: 1 }),
      attempt(assignmentId, { status: "dead", nextAttemptAt: past, attempts: 8 }),
      attempt(assignmentId, { status: "posted", nextAttemptAt: past, postedAt: new Date() }),
    ]);
    const due = await db
      .select({ id: lmsPassbackAttempts.id, status: lmsPassbackAttempts.status })
      .from(lmsPassbackAttempts)
      .where(
        and(
          eq(lmsPassbackAttempts.assignmentId, assignmentId),
          inArray(lmsPassbackAttempts.status, ["pending", "failed"]),
          lte(lmsPassbackAttempts.nextAttemptAt, new Date()),
        ),
      );
    expect(due.map((r: { status: string }) => r.status).sort()).toEqual(["failed", "pending"]);
  });

  it("lms_user_links: role/learner shape and unambiguous identity in both directions", async () => {
    const sub = `sub-${randomUUID()}`;
    await expectViolation(
      db.insert(lmsUserLinks).values({
        tenantId,
        provider: "lti",
        issuer: ISS,
        externalUserId: sub,
        aivoUserId: learnerUserId,
        aivoRole: "LEARNER",
        matchedBy: "created",
      }),
      "lms_user_links_learner_chk",
    );
    await expectViolation(
      db.insert(lmsUserLinks).values({
        tenantId,
        provider: "lti",
        issuer: ISS,
        externalUserId: sub,
        aivoUserId: teacherId,
        aivoLearnerId: learnerId,
        aivoRole: "TEACHER",
        matchedBy: "email",
      }),
      "lms_user_links_learner_chk",
    );
    await expectViolation(
      db.insert(lmsUserLinks).values({
        tenantId,
        provider: "lti",
        issuer: ISS,
        externalUserId: sub,
        aivoUserId: teacherId,
        aivoRole: "DISTRICT_ADMIN",
        matchedBy: "email",
      }),
      "lms_user_links_role_chk",
    );
    const [link] = await db
      .insert(lmsUserLinks)
      .values({
        tenantId,
        provider: "lti",
        issuer: ISS,
        externalUserId: sub,
        aivoUserId: learnerUserId,
        aivoLearnerId: learnerId,
        aivoRole: "LEARNER",
        matchedBy: "created",
      })
      .returning();
    expect(link.matchedBy).toBe("created");
    // Same external identity twice → refused.
    await expectViolation(
      db.insert(lmsUserLinks).values({
        tenantId,
        provider: "lti",
        issuer: ISS,
        externalUserId: sub,
        aivoUserId: teacherId,
        aivoRole: "TEACHER",
        matchedBy: "email",
      }),
      "lms_user_links_identity_uq",
    );
    // Same AIVO user under a second external id of the same issuer → refused
    // (the passback worker's learner → sub lookup must be unambiguous).
    await expectViolation(
      db.insert(lmsUserLinks).values({
        tenantId,
        provider: "lti",
        issuer: ISS,
        externalUserId: `sub-${randomUUID()}`,
        aivoUserId: learnerUserId,
        aivoLearnerId: learnerId,
        aivoRole: "LEARNER",
        matchedBy: "roster",
      }),
      "lms_user_links_user_uq",
    );
    // A different provider is a different identity namespace.
    const [gc] = await db
      .insert(lmsUserLinks)
      .values({
        tenantId,
        provider: "google_classroom",
        issuer: "https://classroom.googleapis.com",
        externalUserId: "1234567890",
        aivoUserId: learnerUserId,
        aivoLearnerId: learnerId,
        aivoRole: "LEARNER",
        matchedBy: "roster",
      })
      .returning();
    expect(gc.id).toBeTruthy();
  });

  it("lms_course_links: one classroom per (tenant, provider, issuer, course)", async () => {
    await db.insert(lmsCourseLinks).values({
      tenantId,
      provider: "lti",
      issuer: ISS,
      externalCourseId: "ctx-1",
      ltiContextId: contextId,
      classroomId,
      title: "Grade 4 Math",
    });
    await expectViolation(
      db.insert(lmsCourseLinks).values({
        tenantId,
        provider: "lti",
        issuer: ISS,
        externalCourseId: "ctx-1",
        classroomId,
      }),
      "lms_course_links_identity_uq",
    );
    await expectViolation(
      db.insert(lmsCourseLinks).values({
        tenantId,
        provider: "blackboard",
        externalCourseId: "c",
        classroomId,
      }),
      "lms_course_links_provider_chk",
    );
  });

  it("roster_entity_links: classes need a classroom; inactive ⇔ deactivated_at", async () => {
    const [org] = await db
      .insert(rosterEntityLinks)
      .values({ tenantId, provider: "oneroster", entityKind: "orgs", sourcedId: "org-1", schoolId })
      .returning();
    expect(org.status).toBe("active");
    await expectViolation(
      db.insert(rosterEntityLinks).values({
        tenantId,
        provider: "oneroster",
        entityKind: "classes",
        sourcedId: "class-1",
      }),
      "roster_entity_links_class_chk",
    );
    await expectViolation(
      db
        .update(rosterEntityLinks)
        .set({ status: "inactive" })
        .where(eq(rosterEntityLinks.id, org.id)),
      "roster_entity_links_deactivated_chk",
    );
    await expectViolation(
      db.insert(rosterEntityLinks).values({
        tenantId,
        provider: "oneroster",
        entityKind: "orgs",
        sourcedId: "org-1",
        schoolId,
      }),
      "roster_entity_links_identity_uq",
    );
    await expectViolation(
      db.insert(rosterEntityLinks).values({
        tenantId,
        provider: "oneroster",
        entityKind: "users",
        sourcedId: "u-1",
      }),
      "roster_entity_links_kind_chk",
    );
  });

  it("tenant_student_data_consent: closed basis vocabulary; one row per tenant; revocation shape", async () => {
    await expectViolation(
      db.insert(tenantStudentDataConsent).values({
        tenantId,
        basis: "implied",
        recordedByUserId: teacherId,
      }),
      "tenant_student_data_consent_basis_chk",
    );
    await expectViolation(
      db.insert(tenantStudentDataConsent).values({
        tenantId,
        basis: "ferpa_school_official",
        recordedByUserId: teacherId,
        revokedByUserId: teacherId,
      }),
      "tenant_student_data_consent_revoked_chk",
    );
    const [row] = await db
      .insert(tenantStudentDataConsent)
      .values({ tenantId, basis: "ferpa_school_official", recordedByUserId: teacherId, evidenceRef: "DPA-2026-01" })
      .returning();
    expect(row.revokedAt).toBeNull();
    await expectViolation(
      db.insert(tenantStudentDataConsent).values({ tenantId, basis: "district_collected_parental_consent" }),
      "tenant_student_data_consent_pkey",
    );
    const [revoked] = await db
      .update(tenantStudentDataConsent)
      .set({ revokedAt: new Date(), revokedByUserId: teacherId })
      .where(eq(tenantStudentDataConsent.tenantId, tenantId))
      .returning();
    expect(revoked.revokedAt).toBeInstanceOf(Date);
  });

  it("privacy pin: no IX04 table has a column that could hold profile data", async () => {
    const rows = (await db.execute(sql`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN (${sql.join(
        IX04_TABLES.map((t) => sql`${t}`),
        sql`, `,
      )})
    `)) as Array<{ table_name: string; column_name: string }>;
    const tables = new Set(rows.map((r) => r.table_name));
    expect([...tables].sort()).toEqual([...IX04_TABLES].sort());
    const forbidden =
      /accommodat|functioning|iep|504|disab|diagnos|sensory|grade_band|delivery|enrolled_grade|grade_level|email|(^|_)name$|dob|birth|comment|note/;
    const offenders = rows.filter((r) => forbidden.test(r.column_name));
    expect(offenders).toEqual([]);
  });
});
