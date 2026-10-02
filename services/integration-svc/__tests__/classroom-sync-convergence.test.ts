/**
 * LMS-to-canonical convergence (syllabus-sync WS6, Slice 4) — DB-backed.
 *
 * Proves the truth rules of `convergeCourseCurriculum`:
 *   - a CONFIRMED-mapped course converges into ONE NEEDS_REVIEW draft with
 *     units per provider topic and "optional" objectives per ASSIGNMENT/QUIZ
 *     item — and NO curriculum_assignments, NO standards, source left
 *     "unverified";
 *   - re-running without provider changes is a no-op (same draft id, empty
 *     diff, no duplicate source/draft rows);
 *   - a provider tombstone surfaces as a `source_tombstoned` diff row;
 *   - a due-date move surfaces as `pacing_changed`;
 *   - the PUBLISHED version for the mapped scope is never mutated — it only
 *     ever appears as a diff baseline;
 *   - the external_course.curriculum_changed outbox event is written with
 *     the draft (transactional outbox).
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without a DB.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  adaptiveEventOutbox,
  classrooms,
  createDb,
  closeDb,
  curriculumAssignments,
  curriculumSources,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  externalClassworkItems,
  externalCourseMappings,
  externalCourses,
  externalTopics,
  integrationConnections,
  schools,
  tenants,
  users,
} from "@aivo/db";
import { convergeCourseCurriculum, ConvergenceError } from "../src/instructional/convergence.js";

import { dbSuiteDatabaseUrl } from "../src/__tests__/helpers/db-gate.js";
const URL = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const describeIf = URL ? describe : describe.skip;

describeIf("convergeCourseCurriculum (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let tenantId: string;
  let adminId: string;
  let teacherId: string;
  let schoolId: string;
  let classroomId: string;
  let connectionId: string;
  let courseId: string;
  // Second course without a teacher-anchored classroom (school authority).
  let anchorlessCourseId: string;
  let unmappedCourseId: string;

  const T1 = "topic-alpha";
  const T2 = "topic-beta";
  const ITEM_A = "item-assignment-1"; // ASSIGNMENT in topic 1
  const ITEM_M = "item-material-1"; // MATERIAL in topic 1 (never an objective)
  const ITEM_Q = "item-quiz-1"; // QUIZ in topic 2
  const ITEM_LOOSE = "item-loose-1"; // ASSIGNMENT without a topic

  beforeAll(async () => {
    db = createDb(URL);
    const [tenant] = await db
      .insert(tenants)
      .values({ name: "WS6 Convergence Tenant", type: "B2B_DISTRICT" })
      .returning();
    tenantId = tenant.id;
    const [admin] = await db
      .insert(users)
      .values({ tenantId, name: "WS6 Admin", role: "DISTRICT_ADMIN", email: `ws6-admin-${tenantId}@test.local` })
      .returning();
    adminId = admin.id;
    const [teacher] = await db
      .insert(users)
      .values({ tenantId, name: "WS6 Teacher", role: "TEACHER", email: `ws6-teacher-${tenantId}@test.local` })
      .returning();
    teacherId = teacher.id;
    const [school] = await db.insert(schools).values({ tenantId, name: "WS6 School" }).returning();
    schoolId = school.id;
    const [classroom] = await db
      .insert(classrooms)
      .values({ schoolId, tenantId: school.tenantId, name: "Room 4B", teacherId })
      .returning();
    classroomId = classroom.id;
    const [connection] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        config: { syncMode: "classwork" },
      })
      .returning();
    connectionId = connection.id;

    const [course] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalId: "gc-course-1",
        name: "Math 4 — Fractions and Beyond",
        section: "Period 2",
        subject: "math",
        gradeLevels: ["4"],
        alternateUrl: "https://classroom.google.com/c/abc",
      })
      .returning();
    courseId = course.id;
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: courseId,
      aivoClassId: classroomId,
      schoolId,
      mappingStatus: "CONFIRMED",
      mappedBy: adminId,
      mappedAt: new Date(),
    });

    const [anchorless] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalId: "gc-course-2",
        name: "Science 4",
        subject: "science",
      })
      .returning();
    anchorlessCourseId = anchorless.id;
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: anchorlessCourseId,
      schoolId,
      mappingStatus: "CONFIRMED",
      mappedBy: adminId,
      mappedAt: new Date(),
    });

    const [unmapped] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalId: "gc-course-3",
        name: "Art 4",
      })
      .returning();
    unmappedCourseId = unmapped.id;
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: unmappedCourseId,
      mappingStatus: "PENDING",
    });

    const [topic1] = await db
      .insert(externalTopics)
      .values({ tenantId, connectionId, externalCourseId: courseId, externalId: T1, title: "Unit: Fractions", position: 0 })
      .returning();
    const [topic2] = await db
      .insert(externalTopics)
      .values({ tenantId, connectionId, externalCourseId: courseId, externalId: T2, title: "Unit: Decimals", position: 1 })
      .returning();

    const itemBase = { tenantId, connectionId, provider: "google_classroom", externalCourseId: courseId, sourceState: "PUBLISHED" };
    await db.insert(externalClassworkItems).values([
      {
        ...itemBase,
        externalId: ITEM_A,
        itemKind: "ASSIGNMENT",
        title: "Add fractions worksheet",
        externalTopicId: topic1.id,
        dueAt: new Date("2026-09-10T15:00:00Z"),
        sourceCreatedAt: new Date("2026-08-01T00:00:00Z"),
        contentFingerprint: "fp-a-1",
      },
      {
        ...itemBase,
        externalId: ITEM_M,
        itemKind: "MATERIAL",
        title: "Fraction strips video",
        externalTopicId: topic1.id,
        sourceCreatedAt: new Date("2026-08-02T00:00:00Z"),
        contentFingerprint: "fp-m-1",
      },
      {
        ...itemBase,
        externalId: ITEM_Q,
        itemKind: "QUIZ",
        title: "Decimals check-in quiz",
        externalTopicId: topic2.id,
        dueAt: new Date("2026-09-20T15:00:00Z"),
        sourceCreatedAt: new Date("2026-08-03T00:00:00Z"),
        contentFingerprint: "fp-q-1",
      },
      {
        ...itemBase,
        externalId: ITEM_LOOSE,
        itemKind: "ASSIGNMENT",
        title: "Untopiced practice set",
        sourceCreatedAt: new Date("2026-08-04T00:00:00Z"),
        contentFingerprint: "fp-l-1",
      },
    ]);
  });

  afterAll(async () => {
    // Reverse-dependency cleanup: this suite owns everything under its tenant.
    if (tenantId) {
      await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.tenantId, tenantId));
      await db.delete(externalCourses).where(eq(externalCourses.tenantId, tenantId));
      await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantId));
      await db.delete(curriculumAssignments).where(eq(curriculumAssignments.tenantId, tenantId));
      await db.delete(curriculumVersions).where(eq(curriculumVersions.tenantId, tenantId));
      await db.delete(curriculumSources).where(eq(curriculumSources.tenantId, tenantId));
      await db.delete(classrooms).where(eq(classrooms.schoolId, schoolId));
      await db.delete(schools).where(eq(schools.tenantId, tenantId));
      await db.delete(users).where(eq(users.tenantId, tenantId));
      await db.delete(tenants).where(eq(tenants.id, tenantId));
    }
    await closeDb(db);
  });

  it("refuses a course whose mapping is not CONFIRMED", async () => {
    await expect(
      convergeCourseCurriculum(db, { connectionId, externalCourseId: unmappedCourseId, tenantId, actorId: adminId }),
    ).rejects.toMatchObject({ code: "mapping_not_confirmed" });
  });

  it("refuses a course that is not on the connection/tenant", async () => {
    await expect(
      convergeCourseCurriculum(db, {
        connectionId,
        externalCourseId: "00000000-0000-0000-0000-000000000000",
        tenantId,
        actorId: adminId,
      }),
    ).rejects.toBeInstanceOf(ConvergenceError);
  });

  it("converges provider truth into ONE reviewable NEEDS_REVIEW draft", async () => {
    const result = await convergeCourseCurriculum(db, {
      connectionId,
      externalCourseId: courseId,
      tenantId,
      actorId: adminId,
    });
    expect(result.noop).toBe(false);
    expect(result.counts.units).toBe(3); // 2 topics + ungrouped
    expect(result.counts.objectives).toBe(3); // 2 assignments + 1 quiz; material excluded

    // Source: one row, teacher authority (mapping has a teacher anchor),
    // honest source_type, verification untouched.
    const sources = await db
      .select()
      .from(curriculumSources)
      .where(
        and(
          eq(curriculumSources.tenantId, tenantId),
          sql`${curriculumSources.licensing} -> 'classroomSync' ->> 'externalCourseId' = ${courseId}`,
        ),
      );
    expect(sources).toHaveLength(1);
    expect(sources[0].authorityType).toBe("classroom_teacher");
    expect(sources[0].authorityRef).toBe(teacherId);
    expect(sources[0].sourceType).toBe("teacher_upload");
    expect(sources[0].verificationStatus).toBe("unverified");

    const [draft] = await db
      .select()
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, result.draftVersionId));
    expect(draft.status).toBe("NEEDS_REVIEW");
    expect(draft.subject).toBe("math");
    expect(draft.gradeLevel).toBe("4");
    const provenance = (draft.provenance as any).classroomSync;
    expect(provenance.provider).toBe("google_classroom");
    expect(provenance.connectionId).toBe(connectionId);
    expect(provenance.externalCourseId).toBe(courseId);
    expect(provenance.convergedAt).toBeTruthy();
    expect(provenance.contentFingerprints[ITEM_A]).toBe("fp-a-1");
    expect(provenance.contentFingerprints[ITEM_Q]).toBe("fp-q-1");

    // Units: topic order preserved; topics jsonb lists item titles.
    const units = await db
      .select()
      .from(curriculumVersionUnits)
      .where(eq(curriculumVersionUnits.versionId, draft.id))
      .orderBy(curriculumVersionUnits.orderIndex);
    expect(units.map((u: any) => u.title)).toEqual(["Unit: Fractions", "Unit: Decimals", "Ungrouped classwork"]);
    expect(units[0].topics).toEqual(["Add fractions worksheet", "Fraction strips video"]);

    // Objectives: ASSIGNMENT/QUIZ only, requirement "optional" always.
    const objectives = await db
      .select()
      .from(curriculumUnitObjectives)
      .where(inArray(curriculumUnitObjectives.unitId, units.map((u: any) => u.id)));
    expect(objectives).toHaveLength(3);
    expect(objectives.every((o: any) => o.requirement === "optional")).toBe(true);
    expect(objectives.map((o: any) => o.objectiveText).sort()).toEqual([
      "Add fractions worksheet",
      "Decimals check-in quiz",
      "Untopiced practice set",
    ]);

    // NEVER any curriculum_assignments from convergence (publication is human-only).
    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(eq(curriculumAssignments.curriculumVersionId, draft.id));
    expect(assignments).toHaveLength(0);

    // The change event rode the SAME transaction as the draft.
    const outbox = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, `course-curriculum-changed|${courseId}|${draft.id}`));
    expect(outbox).toHaveLength(1);
    expect(outbox[0].eventType).toBe("external_course.curriculum_changed");
    expect((outbox[0].payload as any).draftVersionId).toBe(draft.id);
  });

  it("is idempotent: a re-run without provider changes is a no-op with an empty diff", async () => {
    const first = await convergeCourseCurriculum(db, { connectionId, externalCourseId: courseId, tenantId, actorId: adminId });
    const again = await convergeCourseCurriculum(db, { connectionId, externalCourseId: courseId, tenantId, actorId: adminId });
    expect(again.noop).toBe(true);
    expect(again.draftVersionId).toBe(first.draftVersionId);
    expect(again.diff).toEqual([]);

    // Exactly one convergence draft and one source — no pile-up.
    const drafts = await db
      .select()
      .from(curriculumVersions)
      .where(
        and(
          eq(curriculumVersions.tenantId, tenantId),
          eq(curriculumVersions.status, "NEEDS_REVIEW"),
          sql`${curriculumVersions.provenance} -> 'classroomSync' ->> 'externalCourseId' = ${courseId}`,
        ),
      );
    expect(drafts).toHaveLength(1);
    const units = await db
      .select()
      .from(curriculumVersionUnits)
      .where(eq(curriculumVersionUnits.versionId, first.draftVersionId));
    expect(units).toHaveLength(3);
  });

  it("surfaces a provider due-date move as pacing_changed and updates the draft in place", async () => {
    await db
      .update(externalClassworkItems)
      .set({ dueAt: new Date("2026-09-12T15:00:00Z"), contentFingerprint: "fp-a-2" })
      .where(and(eq(externalClassworkItems.externalCourseId, courseId), eq(externalClassworkItems.externalId, ITEM_A)));
    const result = await convergeCourseCurriculum(db, { connectionId, externalCourseId: courseId, tenantId, actorId: adminId });
    expect(result.noop).toBe(false);
    const pacing = result.diff.filter((r) => r.kind === "pacing_changed");
    expect(pacing).toHaveLength(1);
    expect(pacing[0].ref).toBe(ITEM_A);
    expect(pacing[0].baseline).toBe("previous_draft");
  });

  it("surfaces a provider tombstone as source_tombstoned and drops the objective", async () => {
    await db
      .update(externalClassworkItems)
      .set({ deletedAt: new Date() })
      .where(and(eq(externalClassworkItems.externalCourseId, courseId), eq(externalClassworkItems.externalId, ITEM_Q)));
    const result = await convergeCourseCurriculum(db, { connectionId, externalCourseId: courseId, tenantId, actorId: adminId });
    expect(result.noop).toBe(false);
    const tombstoned = result.diff.filter((r) => r.kind === "source_tombstoned");
    expect(tombstoned.map((r) => r.ref)).toContain(ITEM_Q);

    const units = await db
      .select()
      .from(curriculumVersionUnits)
      .where(eq(curriculumVersionUnits.versionId, result.draftVersionId));
    const objectives = await db
      .select()
      .from(curriculumUnitObjectives)
      .where(inArray(curriculumUnitObjectives.unitId, units.map((u: any) => u.id)));
    expect(objectives.map((o: any) => o.objectiveText)).not.toContain("Decimals check-in quiz");
  });

  it("never mutates the PUBLISHED version — it is only a diff baseline", async () => {
    // A human-published version assigned to the mapped classroom scope.
    const [publishedSource] = await db
      .insert(curriculumSources)
      .values({
        tenantId,
        authorityType: "classroom_teacher",
        authorityName: "Ms. Rivera",
        authorityRef: teacherId,
        sourceType: "authored",
        createdBy: teacherId,
      })
      .returning();
    const [published] = await db
      .insert(curriculumVersions)
      .values({
        sourceId: publishedSource.id,
        tenantId,
        title: "Math 4 published plan",
        subject: "math",
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedBy: teacherId,
        createdBy: teacherId,
      })
      .returning();
    await db.insert(curriculumVersionUnits).values([
      { versionId: published.id, orderIndex: 0, title: "Unit: Fractions", topics: [] },
      { versionId: published.id, orderIndex: 1, title: "Unit: Geometry", topics: [] },
    ]);
    await db.insert(curriculumAssignments).values({
      curriculumVersionId: published.id,
      tenantId,
      scopeType: "CLASSROOM",
      scopeId: classroomId,
      subject: "math",
      effectiveFrom: "2026-08-01",
      status: "active",
      assignedBy: teacherId,
    });

    // A provider-side change so this run is not an idempotent no-op (a no-op
    // run deliberately returns an empty diff).
    await db
      .update(externalClassworkItems)
      .set({ title: "Fraction strips video (updated)", contentFingerprint: "fp-m-2" })
      .where(and(eq(externalClassworkItems.externalCourseId, courseId), eq(externalClassworkItems.externalId, ITEM_M)));

    const before = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, published.id));
    const result = await convergeCourseCurriculum(db, { connectionId, externalCourseId: courseId, tenantId, actorId: adminId });
    const after = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, published.id));

    // Byte-identical published row + intact units: convergence wrote a draft, not the truth.
    expect(after[0]).toEqual(before[0]);
    const publishedUnits = await db
      .select()
      .from(curriculumVersionUnits)
      .where(eq(curriculumVersionUnits.versionId, published.id));
    expect(publishedUnits).toHaveLength(2);
    expect(result.draftVersionId).not.toBe(published.id);

    // The published baseline shows up in the diff: "Unit: Geometry" exists
    // only in the published plan; "Unit: Decimals"/"Ungrouped classwork"
    // exist only in the imported plan.
    const vsPublished = result.diff.filter((r) => r.baseline === "published");
    expect(vsPublished.some((r) => r.kind === "removed_unit" && r.label === "Unit: Geometry")).toBe(true);
    expect(vsPublished.some((r) => r.kind === "added_unit" && r.label === "Ungrouped classwork")).toBe(true);
    // The shared unit is not reported as added or removed.
    expect(vsPublished.some((r) => r.label === "Unit: Fractions" && r.kind !== "reordered_unit")).toBe(false);
  });

  it("uses school authority when the confirmed mapping has no teacher anchor", async () => {
    const result = await convergeCourseCurriculum(db, {
      connectionId,
      externalCourseId: anchorlessCourseId,
      tenantId,
      actorId: adminId,
    });
    const [source] = await db.select().from(curriculumSources).where(eq(curriculumSources.id, result.sourceId));
    expect(source.authorityType).toBe("school");
    expect(source.authorityRef).toBe(schoolId);
    // A course with no topics and no items still yields an (empty) honest draft.
    expect(result.counts.units).toBe(0);
    expect(result.counts.objectives).toBe(0);
  });
  it("carries the provider course syllabus as a reviewable context unit (never an objective)", async () => {
    const [course] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalId: "gc-course-syllabus",
        name: "Reading 4",
        metadata: { syllabusText: "Week 1 covers main idea. Week 2 covers inference and evidence." },
      })
      .returning();
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: course.id,
      schoolId,
      mappingStatus: "CONFIRMED",
      mappedBy: adminId,
      mappedAt: new Date(),
    });

    const first = await convergeCourseCurriculum(db, { connectionId, externalCourseId: course.id, tenantId, actorId: adminId });
    expect(first.noop).toBe(false);
    expect(first.counts).toMatchObject({ units: 1, objectives: 0 });
    const units = await db
      .select()
      .from(curriculumVersionUnits)
      .where(eq(curriculumVersionUnits.versionId, first.draftVersionId));
    expect(units).toHaveLength(1);
    expect(units[0].title).toBe("Course syllabus");
    expect(units[0].topics).toEqual(["Week 1 covers main idea. Week 2 covers inference and evidence."]);
    const objectives = await db
      .select()
      .from(curriculumUnitObjectives)
      .where(eq(curriculumUnitObjectives.unitId, units[0].id));
    expect(objectives).toHaveLength(0);
    const [version] = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, first.draftVersionId));
    expect(version.status).toBe("NEEDS_REVIEW");
    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(eq(curriculumAssignments.curriculumVersionId, first.draftVersionId));
    expect(assignments).toHaveLength(0);

    const again = await convergeCourseCurriculum(db, { connectionId, externalCourseId: course.id, tenantId, actorId: adminId });
    expect(again.noop).toBe(true);

    await db
      .update(externalCourses)
      .set({ metadata: { syllabusText: "Week 1 covers main idea. Week 2 now covers theme." } })
      .where(eq(externalCourses.id, course.id));
    const changed = await convergeCourseCurriculum(db, { connectionId, externalCourseId: course.id, tenantId, actorId: adminId });
    expect(changed.noop).toBe(false);
    expect(changed.draftVersionId).toBe(first.draftVersionId);
  });
});
