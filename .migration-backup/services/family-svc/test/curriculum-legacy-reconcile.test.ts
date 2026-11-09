/**
 * Legacy-curriculum reconcile script (syllabus-sync WS7) against real
 * Postgres: `--migrate` must be idempotent (rerun creates nothing new),
 * migrate only ACTIVE curriculum_uploads rows into NEEDS_REVIEW canonical
 * versions stamped { legacy: { store, id }, label: "legacy_supplemental" },
 * reuse one classroom_teacher source per uploader, never touch the legacy
 * rows, and never create assignments. `--report` must link legacy rows to
 * their canonical counterparts and report lastRuntimeUse honestly as null.
 *
 * DB-gated: skipped without DATABASE_URL; auto-migrates via
 * provisionTestDatabase. Assertions are keyed on this test's own legacy row
 * ids so parallel suites sharing the database cannot interfere.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  buildReconcileReport,
  migrateLegacyCurriculumUploads,
} from "../../../packages/db/scripts/curriculum-legacy-reconcile.mjs";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { db: any; teardown: () => Promise<void> } | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase } = await import("@aivo/db");
  _shared = await provisionTestDatabase();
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

/** Tenant + teacher (uploader) + parent + learner, plus three legacy uploads. */
async function seedWorld(db: any) {
  const { tenants, users, learners, curriculumUploads, syllabusUploads, termSyllabi } =
    await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: uniq("ws7"), type: "B2C_FAMILY" } as any)
    .returning();
  const [teacher] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Legacy Teacher",
      role: "TEACHER",
      email: `${uniq("ws7-teacher")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Legacy Parent",
      role: "PARENT",
      email: `${uniq("ws7-parent")}@test.local`,
      emailVerified: true,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "Legacy Kid",
      role: "LEARNER",
      email: `${uniq("ws7-kid")}@test.local`,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Legacy Kid",
      gradeLevel: "5",
      schoolingMode: "in_school",
    } as any)
    .returning();

  const [withTopics] = await db
    .insert(curriculumUploads)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      uploadedBy: teacher.id,
      uploaderRole: "TEACHER",
      subject: "math",
      title: "Fractions focus week",
      sourceType: "text",
      rawText: "This week: fractions and decimals",
      parsedFocus: {
        title: "Fractions focus week",
        topics: ["fractions", "decimals"],
        keywords: ["numerator"],
        standards: ["CCSS.MATH.5.NF.1"],
      },
      status: "ACTIVE",
    } as any)
    .returning();
  const [withoutTopics] = await db
    .insert(curriculumUploads)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      uploadedBy: teacher.id,
      uploaderRole: "TEACHER",
      subject: "ela",
      sourceType: "text",
      rawText: "Reading week",
      parsedFocus: {},
      status: "ACTIVE",
    } as any)
    .returning();
  const [archived] = await db
    .insert(curriculumUploads)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      uploadedBy: teacher.id,
      uploaderRole: "TEACHER",
      subject: "math",
      title: "Old week",
      sourceType: "text",
      parsedFocus: { topics: ["old topic"] },
      status: "ARCHIVED",
    } as any)
    .returning();
  // Post-0181 legacy rows in the other two stores: created after the
  // backfill migration ran, so the report must flag the missing linkage.
  const [syllabus] = await db
    .insert(syllabusUploads)
    .values({
      tenantId: tenant.id,
      teacherUserId: teacher.id,
      filename: "term-plan.pdf",
      contentType: "application/pdf",
      storageKey: uniq("ws7-syllabus"),
      bytes: 128,
      alignment: [{ subject: "math", tutorId: "t1", tutorName: "Math", confidence: 0.9 }],
      status: "aligned",
    } as any)
    .returning();
  const [termSyllabus] = await db
    .insert(termSyllabi)
    .values({
      tenantId: tenant.id,
      learnerId: learner.id,
      uploadedBy: teacher.id,
      uploaderRole: "TEACHER",
      subject: "science",
      title: "Spring term",
      status: "PARSED",
    } as any)
    .returning();

  return { tenant, teacher, learner, withTopics, withoutTopics, archived, syllabus, termSyllabus };
}

function markerFilter(cv: any, legacyId: string) {
  return and(
    sql`${cv.provenance}->'legacy'->>'store' = 'curriculum_uploads'`,
    sql`${cv.provenance}->'legacy'->>'id' = ${legacyId}`,
  );
}

test("reconcile --migrate is idempotent and honors the review gate", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const {
    curriculumSources,
    curriculumVersions,
    curriculumVersionUnits,
    curriculumAssignments,
    curriculumUploads,
  } = await import("@aivo/db");
  const world = await seedWorld(db);

  const first = await migrateLegacyCurriculumUploads(db);
  assert.equal(first.problems.length, 0);
  const second = await migrateLegacyCurriculumUploads(db);
  assert.equal(second.problems.length, 0);

  // Exactly one canonical version per ACTIVE legacy row, even after rerun.
  const topicsVersions = await db
    .select()
    .from(curriculumVersions)
    .where(markerFilter(curriculumVersions, world.withTopics.id));
  const plainVersions = await db
    .select()
    .from(curriculumVersions)
    .where(markerFilter(curriculumVersions, world.withoutTopics.id));
  const archivedVersions = await db
    .select()
    .from(curriculumVersions)
    .where(markerFilter(curriculumVersions, world.archived.id));
  assert.equal(topicsVersions.length, 1);
  assert.equal(plainVersions.length, 1);
  assert.equal(archivedVersions.length, 0, "ARCHIVED legacy rows must not be migrated");

  // NEEDS_REVIEW + provenance marker + label — never auto-published.
  for (const v of [topicsVersions[0], plainVersions[0]]) {
    assert.equal(v.status, "NEEDS_REVIEW");
    assert.equal((v.provenance as any).label, "legacy_supplemental");
    assert.equal((v.provenance as any).legacy.store, "curriculum_uploads");
    assert.equal(v.createdBy, world.teacher.id);
    assert.equal(v.tenantId, world.tenant.id);
  }
  assert.equal((topicsVersions[0].provenance as any).legacy.id, world.withTopics.id);
  assert.equal(topicsVersions[0].subject, "math");
  assert.equal(topicsVersions[0].title, "Fractions focus week");
  assert.equal(plainVersions[0].subject, "ela");
  assert.equal(plainVersions[0].title, "ela weekly focus");

  // One shared classroom_teacher source for the uploader (0181 convention).
  const sources = await db
    .select()
    .from(curriculumSources)
    .where(
      and(
        eq(curriculumSources.authorityType, "classroom_teacher"),
        eq(curriculumSources.authorityRef, world.teacher.id),
        eq(curriculumSources.tenantId, world.tenant.id),
      ),
    );
  assert.equal(sources.length, 1);
  assert.equal(sources[0].sourceType, "teacher_upload");
  assert.equal(sources[0].verificationStatus, "unverified");
  assert.equal(topicsVersions[0].sourceId, sources[0].id);
  assert.equal(plainVersions[0].sourceId, sources[0].id);

  // One unit from parsed topics; none when the legacy row had no topics.
  const units = await db
    .select()
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, topicsVersions[0].id));
  assert.equal(units.length, 1);
  assert.deepEqual(units[0].topics, ["fractions", "decimals"]);
  assert.equal((units[0].sourceAnchor as any).legacy.id, world.withTopics.id);
  const noUnits = await db
    .select()
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, plainVersions[0].id));
  assert.equal(noUnits.length, 0);

  // Never any assignments — publication stays a human decision.
  const assignments = await db
    .select()
    .from(curriculumAssignments)
    .where(
      inArray(curriculumAssignments.curriculumVersionId, [
        topicsVersions[0].id,
        plainVersions[0].id,
      ]),
    );
  assert.equal(assignments.length, 0);

  // Legacy rows are preserved untouched (read-only source of history).
  const legacyRows = await db
    .select()
    .from(curriculumUploads)
    .where(
      inArray(curriculumUploads.id, [
        world.withTopics.id,
        world.withoutTopics.id,
        world.archived.id,
      ]),
    );
  assert.equal(legacyRows.length, 3);
  assert.deepEqual(
    legacyRows.map((r: any) => r.status).sort(),
    ["ACTIVE", "ACTIVE", "ARCHIVED"],
  );

  // Report reflects the linkage — and reports runtime use honestly as null.
  const report = await buildReconcileReport(db);
  assert.match(report.notes.lastRuntimeUse, /no tracking exists/);
  const byId = new Map(report.rows.map((r: any) => [r.legacyId, r]));
  const topicsRow: any = byId.get(world.withTopics.id);
  assert.equal(topicsRow.store, "curriculum_uploads");
  assert.equal(topicsRow.canonicalSourceId, sources[0].id);
  assert.equal(topicsRow.canonicalVersionId, topicsVersions[0].id);
  assert.equal(topicsRow.reviewState, "NEEDS_REVIEW");
  assert.equal(topicsRow.assignmentState, "none");
  assert.equal(topicsRow.lastRuntimeUse, null);
  assert.equal(topicsRow.migrationProblem, null);
  const archivedRow: any = byId.get(world.archived.id);
  assert.equal(archivedRow.canonicalVersionId, null);
  assert.equal(archivedRow.status, "ARCHIVED");
  // Rows written to the other legacy stores after 0181 ran have no canonical
  // counterpart yet — the report must say so instead of hiding them.
  const syllabusRow: any = byId.get(world.syllabus.id);
  assert.equal(syllabusRow.store, "syllabus_uploads");
  assert.equal(syllabusRow.subject, "math");
  assert.equal(syllabusRow.migrationProblem, "no_canonical_document");
  const termRow: any = byId.get(world.termSyllabus.id);
  assert.equal(termRow.store, "term_syllabi");
  assert.equal(termRow.migrationProblem, "no_canonical_version");
});
