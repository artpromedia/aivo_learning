/**
 * Syllabus-sync WS5 — atomic curriculum publication truth conditions,
 * against real Postgres: idempotency-key replay, concurrent publications
 * (deterministic winner, no duplicate live rows), scheduled cutover with NO
 * one-day overlap, outbox events committed with the state change, the audit
 * chain row, multi-learner assignment, cross-authority preservation, and
 * atomic rollback/archive.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase (exercises migration 0239 for real).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { db: any; teardown: () => Promise<void> } | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { db, teardown } = await provisionTestDatabase();
  _shared = { db, teardown };
  return _shared;
}

after(async () => {
  if (_shared) await _shared.teardown();
  _shared = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function setupWorld(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: uniq("pub"), type: "B2C_FAMILY" } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Ms Rivera",
      role: "TEACHER",
      email: `${uniq("teacher")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "District Admin",
      role: "DISTRICT_ADMIN",
      email: `${uniq("admin")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Parent",
      role: "PARENT",
      email: `${uniq("parent")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const mkLearner = async (name: string) => {
    const [learnerUser] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name,
        role: "LEARNER",
        email: `${uniq("kid")}@test.local`,
      } as any)
      .returning();
    const [learner] = await db
      .insert(learners)
      .values({
        tenantId: tenant.id,
        userId: learnerUser.id,
        parentId: parent.id,
        name,
        gradeLevel: "6",
        schoolingMode: "in_school",
      } as any)
      .returning();
    return learner;
  };
  return { tenant, teacher, admin, parent, mkLearner };
}

/** Directly seed a reviewable version with one unit/objective/valid standard. */
async function mkVersion(db: any, args: { tenantId: string; createdBy: string; title?: string; status?: string }) {
  const {
    curriculumSources,
    curriculumVersions,
    curriculumVersionUnits,
    curriculumUnitObjectives,
    curriculumObjectiveStandards,
  } = await import("@aivo/db");
  const [source] = await db
    .insert(curriculumSources)
    .values({
      tenantId: args.tenantId,
      authorityType: "classroom_teacher",
      authorityName: "Ms Rivera",
      authorityRef: args.createdBy,
      sourceType: "teacher_upload",
      verificationStatus: "verified",
      createdBy: args.createdBy,
    } as any)
    .returning();
  const [version] = await db
    .insert(curriculumVersions)
    .values({
      sourceId: source.id,
      tenantId: args.tenantId,
      title: args.title ?? uniq("Grade 6 Math"),
      subject: "math",
      gradeLevel: "6",
      status: args.status ?? "NEEDS_REVIEW",
      createdBy: args.createdBy,
    } as any)
    .returning();
  const [unit] = await db
    .insert(curriculumVersionUnits)
    .values({
      versionId: version.id,
      termNumber: 1,
      orderIndex: 0,
      title: "Ratios & unit rates",
      durationWeeks: 3,
      topics: ["unit rates"],
    } as any)
    .returning();
  const [objective] = await db
    .insert(curriculumUnitObjectives)
    .values({
      unitId: unit.id,
      orderIndex: 0,
      objectiveText: "Use ratio reasoning to solve unit-rate problems.",
      requirement: "required",
    } as any)
    .returning();
  await db.insert(curriculumObjectiveStandards).values({
    objectiveId: objective.id,
    standardCode: "6.RP.A.2",
    framework: "CCSS",
    validationStatus: "valid",
  } as any);
  return { source, version, unit, objective };
}

function baseInput(over: Record<string, unknown>) {
  return {
    effectiveTo: null,
    gradeLevel: "6",
    changeSummary: null,
    authorityLevel: "teacher" as const,
    reason: "teacher_publish",
    publishableStatuses: ["NEEDS_REVIEW", "APPROVED"],
    acceptUnverifiedStandards: false,
    separationOfDuty: { require: false },
    closeRequestsFor: null,
    sourceService: "family-svc-test",
    ...over,
  };
}

test("idempotency-key replay returns the same assignments, never duplicates", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion, curriculumAssignments } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const learner = await world.mkLearner("Idem Kid");
  const { version } = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id });

  const input = baseInput({
    versionId: version.id,
    actorId: world.teacher.id,
    actorRole: "TEACHER",
    tenantId: world.tenant.id,
    scopes: [{ scopeType: "LEARNER", scopeId: learner.id }],
    effectiveFrom: "2026-08-24",
    idempotencyKey: uniq("idem"),
  });
  const first = await publishCurriculumVersion(db, input as any);
  assert.equal(first.ok, true);
  if (!first.ok) return;
  assert.equal(first.assignmentIds.length, 1);
  assert.equal(first.idempotentReplay, false);

  const replay = await publishCurriculumVersion(db, input as any);
  assert.equal(replay.ok, true);
  if (!replay.ok) return;
  assert.equal(replay.idempotentReplay, true);
  assert.deepEqual(replay.assignmentIds, first.assignmentIds);

  const rows = await db
    .select()
    .from(curriculumAssignments)
    .where(eq(curriculumAssignments.scopeId, learner.id));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].authorityLevel, "teacher");
});

test("two concurrent publications produce one deterministic live winner, no partial state", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion, curriculumAssignments, curriculumVersions } = await import("@aivo/db");
  const { and, eq, inArray } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const learner = await world.mkLearner("Race Kid");
  const a = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id, title: "Race A" });
  const b = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id, title: "Race B" });

  const mk = (versionId: string, key: string) =>
    publishCurriculumVersion(
      db,
      baseInput({
        versionId,
        actorId: world.teacher.id,
        actorRole: "TEACHER",
        tenantId: world.tenant.id,
        scopes: [{ scopeType: "LEARNER", scopeId: learner.id }],
        effectiveFrom: "2026-08-24",
        idempotencyKey: key,
      }) as any,
    );
  const [ra, rb] = await Promise.all([mk(a.version.id, uniq("race-a")), mk(b.version.id, uniq("race-b"))]);
  assert.equal(ra.ok, true);
  assert.equal(rb.ok, true);

  // Exactly ONE live assignment survives — the advisory lock serialized the
  // two transactions, the second superseded the first (deterministic:
  // last-committed wins; no interleaved partial state possible).
  const live = await db
    .select()
    .from(curriculumAssignments)
    .where(
      and(
        eq(curriculumAssignments.scopeId, learner.id),
        inArray(curriculumAssignments.status, ["active", "scheduled"]),
      ),
    );
  assert.equal(live.length, 1, JSON.stringify(live));
  const ended = await db
    .select()
    .from(curriculumAssignments)
    .where(and(eq(curriculumAssignments.scopeId, learner.id), eq(curriculumAssignments.status, "ended")));
  assert.equal(ended.length, 1);
  // The loser's version is SUPERSEDED, the winner's PUBLISHED.
  const [va] = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, a.version.id));
  const [vb] = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, b.version.id));
  const statuses = [va.status, vb.status].sort();
  assert.deepEqual(statuses, ["PUBLISHED", "SUPERSEDED"]);
});

test("scheduled cutover: prior window ends the day BEFORE the new one begins (no overlap, no gap)", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion, curriculumAssignments } = await import("@aivo/db");
  const { eq, and, inArray } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const learner = await world.mkLearner("Cutover Kid");
  const v1 = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id, title: "Term 1" });
  const v2 = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id, title: "Term 2" });

  const r1 = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: v1.version.id,
      actorId: world.teacher.id,
      actorRole: "TEACHER",
      tenantId: world.tenant.id,
      scopes: [{ scopeType: "LEARNER", scopeId: learner.id }],
      effectiveFrom: "2026-08-24",
      idempotencyKey: uniq("cut-1"),
    }) as any,
  );
  assert.equal(r1.ok, true);

  // Future cutover: Jan 4 2100 (always future for this test's lifetime).
  const r2 = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: v2.version.id,
      actorId: world.teacher.id,
      actorRole: "TEACHER",
      tenantId: world.tenant.id,
      scopes: [{ scopeType: "LEARNER", scopeId: learner.id }],
      effectiveFrom: "2100-01-04",
      idempotencyKey: uniq("cut-2"),
    }) as any,
  );
  assert.equal(r2.ok, true);
  if (!r2.ok) return;
  assert.equal(r2.scheduled, true);

  const rows = await db
    .select()
    .from(curriculumAssignments)
    .where(eq(curriculumAssignments.scopeId, learner.id));
  const prior = rows.find((r: any) => r.curriculumVersionId === v1.version.id);
  const next = rows.find((r: any) => r.curriculumVersionId === v2.version.id);
  assert.ok(prior && next);
  // The prior assignment KEEPS TEACHING until the day before cutover — it
  // stays live (status active), only its window shortened. No gap.
  assert.equal(prior.status, "active");
  assert.equal(prior.effectiveTo, "2100-01-03");
  assert.equal(next.status, "scheduled");
  assert.equal(next.effectiveFrom, "2100-01-04");
  // Boundary semantics: the day before cutover belongs to prior only, the
  // cutover day to next only — never both (inclusive windows, disjoint).
  const covers = (r: any, d: string) =>
    (["active", "scheduled"] as string[]).includes(r.status) &&
    r.effectiveFrom <= d &&
    (!r.effectiveTo || d <= r.effectiveTo);
  assert.equal(covers(prior, "2100-01-03"), true);
  assert.equal(covers(next, "2100-01-03"), false);
  assert.equal(covers(prior, "2100-01-04"), false);
  assert.equal(covers(next, "2100-01-04"), true);
  const both = await db
    .select()
    .from(curriculumAssignments)
    .where(
      and(eq(curriculumAssignments.scopeId, learner.id), inArray(curriculumAssignments.status, ["active", "scheduled"])),
    );
  assert.equal(both.length, 2); // live prior + scheduled next — but disjoint windows
});

test("outbox events and audit chain row commit with the publication", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion, adaptiveEventOutbox, auditEvents } = await import("@aivo/db");
  const { eq, and, inArray, desc } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const learner = await world.mkLearner("Outbox Kid");
  const { version } = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id });

  const r = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: version.id,
      actorId: world.teacher.id,
      actorRole: "TEACHER",
      tenantId: world.tenant.id,
      scopes: [{ scopeType: "LEARNER", scopeId: learner.id }],
      effectiveFrom: "2026-08-24",
      idempotencyKey: uniq("outbox"),
    }) as any,
  );
  assert.equal(r.ok, true);
  if (!r.ok) return;

  const events = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(
      and(
        inArray(adaptiveEventOutbox.eventType, [
          "curriculum.assignment.published",
          "curriculum.assignment.scheduled",
        ]),
        eq(adaptiveEventOutbox.aggregateId, r.assignmentIds[0]),
      ),
    );
  assert.equal(events.length, 1);
  assert.equal(events[0].audience, "brain-svc");
  assert.equal(events[0].targetPath, "/api/brain/pacing/internal/curriculum-event");
  const payload = events[0].payload as Record<string, unknown>;
  assert.equal(payload.curriculumVersionId, version.id);
  assert.equal(payload.scopeId, learner.id);

  const [audit] = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "CURRICULUM_VERSION_PUBLISHED"), eq(auditEvents.resourceId, version.id)))
    .orderBy(desc(auditEvents.createdAt))
    .limit(1);
  assert.ok(audit, "audit chain row missing");
  assert.ok(audit.hash && audit.hash.length === 64);
  const details = audit.details as Record<string, unknown>;
  assert.deepEqual(details.assignmentIds, r.assignmentIds);
});

test("one version to multiple learners; cross-authority assignments preserved", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion, curriculumAssignments } = await import("@aivo/db");
  const { and, eq, inArray } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const l1 = await world.mkLearner("Multi A");
  const l2 = await world.mkLearner("Multi B");
  // Per-run district ref: the shared test database persists across suite
  // runs, so a hardcoded scope id accumulates one active assignment per
  // run and the exactly-one assertion below rots into a false failure.
  const districtRef = uniq("nces-district");
  const teacherVersion = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id, title: "Teacher Plan" });
  const districtVersion = await mkVersion(db, {
    tenantId: world.tenant.id,
    createdBy: world.admin.id,
    title: "District Plan",
    status: "APPROVED",
  });

  // District publishes at DISTRICT scope first.
  const rd = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: districtVersion.version.id,
      actorId: world.admin.id,
      actorRole: "DISTRICT_ADMIN",
      tenantId: world.tenant.id,
      scopes: [{ scopeType: "DISTRICT", scopeId: districtRef }],
      effectiveFrom: "2026-08-24",
      authorityLevel: "district",
      reason: "district_publish",
      publishableStatuses: ["APPROVED", "PUBLISHED", "SUPERSEDED"],
      idempotencyKey: uniq("multi-d"),
    }) as any,
  );
  assert.equal(rd.ok, true);

  // Teacher publishes the same subject to two learners.
  const rt = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: teacherVersion.version.id,
      actorId: world.teacher.id,
      actorRole: "TEACHER",
      tenantId: world.tenant.id,
      scopes: [
        { scopeType: "LEARNER", scopeId: l1.id },
        { scopeType: "LEARNER", scopeId: l2.id },
      ],
      effectiveFrom: "2026-08-24",
      idempotencyKey: uniq("multi-t"),
    }) as any,
  );
  assert.equal(rt.ok, true);
  if (!rt.ok) return;
  assert.equal(rt.assignmentIds.length, 2);

  // The district assignment is untouched by the teacher publish — the
  // supersede policy operates within ONE authority level only.
  const districtLive = await db
    .select()
    .from(curriculumAssignments)
    .where(
      and(
        eq(curriculumAssignments.scopeId, districtRef),
        inArray(curriculumAssignments.status, ["active", "scheduled"]),
      ),
    );
  assert.equal(districtLive.length, 1);
  assert.equal(districtLive[0].authorityLevel, "district");
});

test("atomic end/archive: assignments end, version archives, outbox event written", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion, endCurriculumAssignments, curriculumAssignments, curriculumVersions, adaptiveEventOutbox } =
    await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const learner = await world.mkLearner("End Kid");
  const { version } = await mkVersion(db, { tenantId: world.tenant.id, createdBy: world.teacher.id });
  const r = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: version.id,
      actorId: world.teacher.id,
      actorRole: "TEACHER",
      tenantId: world.tenant.id,
      scopes: [{ scopeType: "LEARNER", scopeId: learner.id }],
      effectiveFrom: "2026-08-24",
      idempotencyKey: uniq("end"),
    }) as any,
  );
  assert.equal(r.ok, true);
  if (!r.ok) return;

  const out = await endCurriculumAssignments(db, {
    actorId: world.teacher.id,
    actorRole: "TEACHER",
    tenantId: world.tenant.id,
    versionId: version.id,
    endedReason: "version_archived",
    archiveVersion: true,
    sourceService: "family-svc-test",
  });
  assert.equal(out.ok, true);
  if (!out.ok) return;
  assert.deepEqual(out.endedAssignmentIds, r.assignmentIds);

  const [row] = await db.select().from(curriculumAssignments).where(eq(curriculumAssignments.id, r.assignmentIds[0]));
  assert.equal(row.status, "ended");
  assert.equal(row.endedReason, "version_archived");
  const [ver] = await db.select().from(curriculumVersions).where(eq(curriculumVersions.id, version.id));
  assert.equal(ver.status, "ARCHIVED");
  const events = await db
    .select()
    .from(adaptiveEventOutbox)
    .where(
      and(
        eq(adaptiveEventOutbox.eventType, "curriculum.assignment.ended"),
        eq(adaptiveEventOutbox.aggregateId, r.assignmentIds[0]),
      ),
    );
  assert.equal(events.length, 1);
});

test("separation of duty: approver cannot publish without the acknowledgement", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion, curriculumVersions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const world = await setupWorld(db);
  const { version } = await mkVersion(db, {
    tenantId: world.tenant.id,
    createdBy: world.admin.id,
    status: "APPROVED",
  });
  await db
    .update(curriculumVersions)
    .set({ approvedBy: world.admin.id, approvedAt: new Date() })
    .where(eq(curriculumVersions.id, version.id));

  const denied = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: version.id,
      actorId: world.admin.id,
      actorRole: "DISTRICT_ADMIN",
      tenantId: world.tenant.id,
      scopes: [{ scopeType: "DISTRICT", scopeId: "nces-district-2" }],
      effectiveFrom: "2026-08-24",
      authorityLevel: "district",
      reason: "district_publish",
      publishableStatuses: ["APPROVED", "PUBLISHED", "SUPERSEDED"],
      separationOfDuty: { require: true },
      idempotencyKey: uniq("sod-a"),
    }) as any,
  );
  assert.equal(denied.ok, false);
  if (denied.ok) return;
  assert.equal(denied.code, "second_approval_required");

  const allowed = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: version.id,
      actorId: world.admin.id,
      actorRole: "DISTRICT_ADMIN",
      tenantId: world.tenant.id,
      scopes: [{ scopeType: "DISTRICT", scopeId: "nces-district-2" }],
      effectiveFrom: "2026-08-24",
      authorityLevel: "district",
      reason: "district_publish",
      publishableStatuses: ["APPROVED", "PUBLISHED", "SUPERSEDED"],
      separationOfDuty: { require: true, secondApprovalAcknowledged: true },
      idempotencyKey: uniq("sod-b"),
    }) as any,
  );
  assert.equal(allowed.ok, true);
});

test("cross-tenant version is unreachable through the publication op", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { publishCurriculumVersion } = await import("@aivo/db");
  const worldA = await setupWorld(db);
  const worldB = await setupWorld(db);
  const { version } = await mkVersion(db, { tenantId: worldB.tenant.id, createdBy: worldB.teacher.id });
  const learner = await worldA.mkLearner("Tenant A Kid");
  const r = await publishCurriculumVersion(
    db,
    baseInput({
      versionId: version.id,
      actorId: worldA.teacher.id,
      actorRole: "TEACHER",
      tenantId: worldA.tenant.id,
      scopes: [{ scopeType: "LEARNER", scopeId: learner.id }],
      effectiveFrom: "2026-08-24",
      idempotencyKey: uniq("xtenant"),
    }) as any,
  );
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.code, "version_not_found");
});
