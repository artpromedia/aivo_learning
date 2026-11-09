/**
 * R07/CC-05 (2026-09-17 recheck) — machine alignment states replace the
 * approval gate.
 *
 * The old pipeline defaulted every new alignment to PENDING unless an
 * autoApprove policy passed, kept pending items out of instructional focus,
 * and reset approved items to pending when the source changed — ordinary
 * synced classwork sat in an approval queue before it could steer
 * instruction. These cases pin the replacement:
 *
 *   - a confident, evidence-backed match binds ALIGNED automatically with
 *     NO review policy and NO approval endpoint, bound to the item's
 *     content fingerprint + policy version + grant generation;
 *   - an unalignable item is honestly UNRESOLVED (usable only as labeled
 *     supplemental work), never silently authoritative;
 *   - explicit exclusions and teacher corrections survive re-resolution;
 *   - a source change re-resolves AUTOMATICALLY in the same sync pass
 *     (RESOLVING → ALIGNED), with no human approval in the loop;
 *   - an upstream deletion lands UNAVAILABLE;
 *   - feed eligibility (planQueueEntry) follows the machine state, with a
 *     legacy fallback for pre-migration rows.
 *
 * Boots against AIVO_TEST_DATABASE_URL / DATABASE_URL; skips without a DB.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  adaptiveEventOutbox,
  classrooms,
  closeDb,
  createDb,
  curriculumAssignments,
  curriculumSources,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
  externalCourses,
  integrationConnections,
  schools,
  tenants,
  users,
} from "@aivo/db";
import {
  ALIGNMENT_POLICY_VERSION,
  reviewAlignment,
  upsertAlignmentSuggestions,
} from "../src/instructional/alignment.js";
import { persistCourseDelta } from "../src/instructional/ingest.js";
import { PRIORITY_BANDS, planQueueEntry } from "../src/instructional/focus.js";

import { dbSuiteDatabaseUrl } from "../src/__tests__/helpers/db-gate.js";
const URL = dbSuiteDatabaseUrl() ?? ""; // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1
const describeIf = URL ? describe : describe.skip;

const RUN = randomUUID().slice(0, 8);
const CONNECTED_AT = new Date("2026-09-01T08:00:00Z");

describeIf("alignment machine states (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let tenantId: string;
  let adminId: string;
  let teacherId: string;
  let schoolId: string;
  let classroomId: string;
  let connectionId: string;
  let mappedCourseId: string; // CONFIRMED-mapped, published curriculum
  let unmappedCourseId: string; // no mapping → no curriculum resolvable
  let versionId: string;
  let unitId: string;
  let objectiveMatchId: string; // vocabulary overlaps the test items
  let objectiveOtherId: string;

  const connection = () => ({
    id: connectionId,
    tenantId,
    connectorId: "google_classroom",
    config: null,
    connectedAt: CONNECTED_AT,
  });

  async function insertItem(courseId: string, externalId: string, title: string, fingerprint: string) {
    const [row] = await db
      .insert(externalClassworkItems)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalCourseId: courseId,
        externalId,
        itemKind: "ASSIGNMENT",
        title,
        sourceState: "PUBLISHED",
        contentFingerprint: fingerprint,
      })
      .returning();
    return row;
  }

  async function alignmentOf(itemRowId: string) {
    const [row] = await db
      .select()
      .from(externalContentAlignments)
      .where(eq(externalContentAlignments.classworkItemId, itemRowId))
      .limit(1);
    return row;
  }

  beforeAll(async () => {
    db = createDb(URL);

    const [tenant] = await db
      .insert(tenants)
      .values({ name: `Machine States ${RUN}`, type: "B2B_DISTRICT" })
      .returning();
    tenantId = tenant.id;
    const [admin] = await db
      .insert(users)
      .values({ tenantId, name: "MS Admin", role: "DISTRICT_ADMIN", email: `ms-admin-${RUN}@test.local` })
      .returning();
    adminId = admin.id;
    const [teacher] = await db
      .insert(users)
      .values({ tenantId, name: "MS Teacher", role: "TEACHER", email: `ms-teacher-${RUN}@test.local` })
      .returning();
    teacherId = teacher.id;
    const [school] = await db.insert(schools).values({ tenantId, name: `MS School ${RUN}` }).returning();
    schoolId = school.id;
    const [classroom] = await db
      .insert(classrooms)
      .values({ schoolId, tenantId: school.tenantId, name: "MS Room", teacherId })
      .returning();
    classroomId = classroom.id;

    const [conn] = await db
      .insert(integrationConnections)
      .values({
        tenantId,
        connectorId: "google_classroom",
        connectorName: "Google Classroom",
        connectorType: "lms",
        status: "active",
        connectedAt: CONNECTED_AT,
        config: {},
        credentials: {},
      })
      .returning();
    connectionId = conn.id;

    const [mapped] = await db
      .insert(externalCourses)
      .values({
        tenantId,
        connectionId,
        provider: "google_classroom",
        externalId: `ms-course-mapped-${RUN}`,
        name: "Math 4",
        subject: "math",
      })
      .returning();
    mappedCourseId = mapped.id;
    await db.insert(externalCourseMappings).values({
      tenantId,
      externalCourseId: mappedCourseId,
      aivoClassId: classroomId,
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
        externalId: `ms-course-unmapped-${RUN}`,
        name: "Art 4",
      })
      .returning();
    unmappedCourseId = unmapped.id;

    const [source] = await db
      .insert(curriculumSources)
      .values({ tenantId, authorityType: "school", authorityName: "MS School", sourceType: "authored", createdBy: adminId })
      .returning();
    const [version] = await db
      .insert(curriculumVersions)
      .values({
        sourceId: source.id,
        tenantId,
        title: "Published Math 4",
        subject: "math",
        status: "PUBLISHED",
        publishedAt: new Date(),
        createdBy: adminId,
      })
      .returning();
    versionId = version.id;
    await db.insert(curriculumAssignments).values({
      curriculumVersionId: versionId,
      tenantId,
      scopeType: "CLASSROOM",
      scopeId: classroomId,
      subject: "math",
      effectiveFrom: "2026-08-01",
      status: "active",
      assignedBy: adminId,
    });
    const [unit] = await db
      .insert(curriculumVersionUnits)
      .values({ versionId, orderIndex: 0, title: "Equivalent fractions practice", topics: [] })
      .returning();
    unitId = unit.id;
    const [objMatch] = await db
      .insert(curriculumUnitObjectives)
      .values({ unitId, orderIndex: 0, objectiveText: "Practice equivalent fractions with number lines" })
      .returning();
    objectiveMatchId = objMatch.id;
    const [objOther] = await db
      .insert(curriculumUnitObjectives)
      .values({ unitId, orderIndex: 1, objectiveText: "Compare decimals to the hundredths place" })
      .returning();
    objectiveOtherId = objOther.id;
  });

  afterAll(async () => {
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.tenantId, tenantId));
    await db.delete(externalContentAlignments).where(eq(externalContentAlignments.tenantId, tenantId));
    await db.delete(externalClassworkItems).where(eq(externalClassworkItems.tenantId, tenantId));
    await db.delete(externalCourseMappings).where(eq(externalCourseMappings.tenantId, tenantId));
    await db.delete(externalCourses).where(eq(externalCourses.tenantId, tenantId));
    await db.delete(integrationConnections).where(eq(integrationConnections.tenantId, tenantId));
    await db.delete(curriculumAssignments).where(eq(curriculumAssignments.tenantId, tenantId));
    await db.delete(curriculumVersions).where(eq(curriculumVersions.tenantId, tenantId));
    await db.delete(curriculumSources).where(eq(curriculumSources.tenantId, tenantId));
    await db.delete(classrooms).where(eq(classrooms.schoolId, schoolId));
    await db.delete(schools).where(eq(schools.tenantId, tenantId));
    await db.delete(users).where(eq(users.tenantId, tenantId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
    await closeDb(db);
  });

  it("a confident match binds ALIGNED automatically — no review policy, no approval call", async () => {
    const item = await insertItem(mappedCourseId, `ms-i-aligned-${RUN}`, "Equivalent fractions practice", `fp-a-${RUN}`);
    const result = await upsertAlignmentSuggestions(db, connection(), [item.id]);
    expect(result).toEqual({ suggested: 1, aligned: 1, unresolved: 0 });

    const alignment = await alignmentOf(item.id);
    expect(alignment.machineState).toBe("ALIGNED");
    expect(alignment.curriculumVersionId).toBe(versionId);
    expect(alignment.unitId).toBe(unitId);
    expect(alignment.objectiveIds).toContain(objectiveMatchId);
    // The resolution is bound: content fingerprint, policy, grant generation.
    expect(alignment.sourceFingerprint).toBe(`fp-a-${RUN}`);
    expect(alignment.policyVersion).toBe(ALIGNMENT_POLICY_VERSION);
    expect(alignment.authorizationGeneration).toBe(CONNECTED_AT.toISOString());
    expect(alignment.resolvedAt).toBeTruthy();
    // NOT a fabricated approval: no reviewer, review decision untouched.
    expect(alignment.reviewStatus).toBe("PENDING");
    expect(alignment.reviewedBy).toBeNull();
    expect(alignment.alignmentSource).toBe("AUTO");
    const events = alignment.statusEvents as Array<Record<string, unknown>>;
    expect(events.some((e) => e.to === "ALIGNED" && e.reason === "machine_resolution")).toBe(true);
  });

  it("an unalignable item (no mapped curriculum) is UNRESOLVED, never silently authoritative", async () => {
    const item = await insertItem(unmappedCourseId, `ms-i-unres-${RUN}`, "Collage self portrait", `fp-u-${RUN}`);
    const result = await upsertAlignmentSuggestions(db, connection(), [item.id]);
    expect(result).toEqual({ suggested: 1, aligned: 0, unresolved: 1 });
    const alignment = await alignmentOf(item.id);
    expect(alignment.machineState).toBe("UNRESOLVED");
    expect(alignment.curriculumVersionId).toBeNull();
    expect(alignment.rationale).toMatch(/link a syllabus|map the course/i);
  });

  it("an explicit exclusion survives re-resolution", async () => {
    const item = await insertItem(mappedCourseId, `ms-i-excl-${RUN}`, "Equivalent fractions practice quiz", `fp-e-${RUN}`);
    await upsertAlignmentSuggestions(db, connection(), [item.id]);
    let alignment = await alignmentOf(item.id);
    expect(alignment.machineState).toBe("ALIGNED");

    const reviewed = await reviewAlignment(db, tenantId, alignment.id, {
      action: "reject",
      reviewerId: teacherId,
      authorizedClassIds: [classroomId],
    });
    expect((reviewed as any).machineState).toBe("EXCLUDED");
    expect((reviewed as any).reviewStatus).toBe("REJECTED");

    // Machine refresh must NOT resurrect it.
    await upsertAlignmentSuggestions(db, connection(), [item.id]);
    alignment = await alignmentOf(item.id);
    expect(alignment.machineState).toBe("EXCLUDED");
    expect(alignment.reviewedBy).toBe(teacherId);
  });

  it("a teacher correction survives steady-state re-resolution", async () => {
    const item = await insertItem(mappedCourseId, `ms-i-edit-${RUN}`, "Equivalent fractions practice set", `fp-t-${RUN}`);
    await upsertAlignmentSuggestions(db, connection(), [item.id]);
    let alignment = await alignmentOf(item.id);

    const corrected = await reviewAlignment(db, tenantId, alignment.id, {
      action: "edit",
      reviewerId: teacherId,
      authorizedClassIds: [classroomId],
      edit: { curriculumVersionId: versionId, unitId, objectiveIds: [objectiveOtherId] },
    });
    expect((corrected as any).machineState).toBe("ALIGNED");
    expect((corrected as any).alignmentSource).toBe("TEACHER");

    // Same content re-resolved: the correction is not overwritten.
    await upsertAlignmentSuggestions(db, connection(), [item.id]);
    alignment = await alignmentOf(item.id);
    expect(alignment.alignmentSource).toBe("TEACHER");
    expect(alignment.objectiveIds).toEqual([objectiveOtherId]);
  });

  it("changed at source: re-resolves automatically in the sync pass — no approval queue", async () => {
    const item = await insertItem(mappedCourseId, `ms-i-chg-${RUN}`, "Equivalent fractions practice v1", `fp-c1-${RUN}`);
    await upsertAlignmentSuggestions(db, connection(), [item.id]);
    expect((await alignmentOf(item.id)).machineState).toBe("ALIGNED");

    // The item changes upstream (fingerprint differs) → ingest resets the
    // alignment to AUTO/RESOLVING…
    const delta = await persistCourseDelta(db, connection(), mappedCourseId, {
      topics: [],
      classwork: [
        {
          externalId: `ms-i-chg-${RUN}`,
          itemKind: "ASSIGNMENT",
          title: "Equivalent fractions practice v2",
          sourceState: "PUBLISHED",
          assigneeMode: "ALL_LEARNERS",
          attachments: [],
        },
      ],
      complete: false,
    });
    expect(delta.changedItemIds).toContain(item.id);
    let alignment = await alignmentOf(item.id);
    expect(alignment.machineState).toBe("RESOLVING");
    const events = alignment.statusEvents as Array<Record<string, unknown>>;
    expect(events.some((e) => e.to === "RESOLVING" && e.reason === "changed_at_source")).toBe(true);

    // …and the SAME sync run's resolution pass re-binds it with no human
    // in the loop, against the NEW fingerprint.
    await upsertAlignmentSuggestions(db, connection(), delta.changedItemIds);
    alignment = await alignmentOf(item.id);
    expect(alignment.machineState).toBe("ALIGNED");
    expect(alignment.sourceFingerprint).not.toBe(`fp-c1-${RUN}`);
    expect(alignment.reviewStatus).toBe("PENDING"); // still no fabricated approval
  });

  it("withdrawn upstream: a complete pull that omits the item lands UNAVAILABLE", async () => {
    const item = await insertItem(unmappedCourseId, `ms-i-gone-${RUN}`, "Old worksheet", `fp-g-${RUN}`);
    await upsertAlignmentSuggestions(db, connection(), [item.id]);

    await persistCourseDelta(db, connection(), unmappedCourseId, {
      topics: [],
      classwork: [], // complete enumeration without the item = deleted upstream
      complete: true,
    });
    const alignment = await alignmentOf(item.id);
    expect(alignment.machineState).toBe("UNAVAILABLE");
  });

  it("feed eligibility follows the machine state (planQueueEntry)", () => {
    const baseItem = {
      id: "item-1",
      itemKind: "ASSIGNMENT",
      sourceState: "PUBLISHED",
      deletedAt: null,
      dueAt: new Date(Date.now() + 24 * 3600_000),
      availableAt: null,
      publishedAt: new Date(),
      sourceCreatedAt: new Date(),
    };
    const entry = (machineState: string | null, reviewStatus = "PENDING") =>
      planQueueEntry({
        item: baseItem,
        alignment: { id: "a-1", reviewStatus, pinnedAt: null, machineState },
        provenance: {},
        focusInfluenceEnabled: true,
      });

    // ALIGNED is authoritative — an assignment due tomorrow ranks DUE_SOON.
    const aligned = entry("ALIGNED");
    expect(aligned?.priorityReason).toBe("DUE_SOON");
    expect(aligned?.provenance).toMatchObject({ supplemental: false, machineState: "ALIGNED" });

    // UNRESOLVED reaches the feed ONLY as labeled supplemental work in the
    // curriculum band — learning is not blocked, authority is not granted.
    const unresolved = entry("UNRESOLVED");
    expect(unresolved?.priorityReason).toBe("CURRICULUM_ACTIVE");
    expect(unresolved?.priority).toBeGreaterThanOrEqual(PRIORITY_BANDS.CURRICULUM_ACTIVE);
    expect(unresolved?.provenance).toMatchObject({ supplemental: true, machineState: "UNRESOLVED" });

    // Excluded / withdrawn / superseded / still-resolving never materialize.
    for (const state of ["EXCLUDED", "UNAVAILABLE", "SUPERSEDED", "RESOLVING"]) {
      expect(entry(state)).toBeNull();
    }

    // Legacy rows without machine_state fall back to the review decision.
    expect(entry(null, "APPROVED")?.priorityReason).toBe("DUE_SOON");
    expect(entry(null, "REJECTED")).toBeNull();
    expect(entry(null, "PENDING")).toBeNull();
  });
});
