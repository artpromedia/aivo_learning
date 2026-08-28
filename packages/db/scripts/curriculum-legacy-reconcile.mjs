#!/usr/bin/env node
/**
 * Legacy-curriculum reconciliation report + idempotent migration
 * (syllabus-sync WS7 — legacy cutover).
 *
 * Covers the three legacy stores against the canonical curriculum domain
 * (curriculum_sources/documents/versions/units, ADR 0043):
 *
 *   curriculum_uploads — weekly teacher/parent focus. Migration 0181
 *     deliberately did NOT copy it; `--migrate` does, per ACTIVE row:
 *     find-or-create the 0181-convention classroom_teacher source, then a
 *     NEEDS_REVIEW curriculum_versions row whose provenance carries
 *     { legacy: { store: "curriculum_uploads", id }, label: "legacy_supplemental" }
 *     (the idempotency key — reruns are no-ops), plus one unit from the
 *     parsed topics when present. Nothing is ever published and no
 *     assignment rows are created: a human reviews first.
 *   syllabus_uploads — teacher document store; 0181 copied rows into
 *     curriculum_documents stamping error_meta.legacySyllabusUploadId.
 *   term_syllabi — dormant; 0181 copied rows into NEEDS_REVIEW
 *     curriculum_versions stamping provenance.legacyTermSyllabusId.
 *
 * `--report` (default) prints a JSON reconciliation report linking every
 * legacy row to its canonical counterparts via those provenance markers.
 * Legacy rows are read-only history: this script never mutates or deletes
 * them.
 *
 * Usage: DATABASE_URL=postgres://… node scripts/curriculum-legacy-reconcile.mjs [--report|--migrate]
 */
import { pathToFileURL } from "node:url";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  closeDb,
  createDb,
  curriculumAssignments,
  curriculumDocuments,
  curriculumSources,
  curriculumUploads,
  curriculumVersionUnits,
  curriculumVersions,
  syllabusUploads,
  termSyllabi,
  users,
} from "../dist/index.js";

export const LEGACY_SUPPLEMENTAL_LABEL = "legacy_supplemental";

/** No legacy store records reads, so "last used at runtime" is unknowable — not zero. */
const LAST_RUNTIME_USE_NOTE =
  "lastRuntimeUse is always null: none of the legacy stores (or their readers) " +
  "track read access, so runtime usage is unknown — null means 'no tracking exists', not 'never used'.";

function legacyMarkerFilter(store) {
  return sql`${curriculumVersions.provenance}->'legacy'->>'store' = ${store}`;
}

/** curriculum_versions carrying this script's marker, keyed by legacy row id. */
async function loadMigratedVersionsByLegacyId(db) {
  const rows = await db
    .select({
      id: curriculumVersions.id,
      sourceId: curriculumVersions.sourceId,
      status: curriculumVersions.status,
      legacyId: sql`${curriculumVersions.provenance}->'legacy'->>'id'`,
    })
    .from(curriculumVersions)
    .where(legacyMarkerFilter("curriculum_uploads"));
  const byLegacyId = new Map();
  for (const row of rows) {
    const list = byLegacyId.get(row.legacyId) ?? [];
    list.push(row);
    byLegacyId.set(row.legacyId, list);
  }
  return byLegacyId;
}

/** Distinct assignment statuses per version id ("none" when unassigned). */
async function loadAssignmentStates(db, versionIds) {
  const states = new Map();
  if (versionIds.length === 0) return states;
  const rows = await db
    .select({
      versionId: curriculumAssignments.curriculumVersionId,
      status: curriculumAssignments.status,
    })
    .from(curriculumAssignments)
    .where(inArray(curriculumAssignments.curriculumVersionId, versionIds));
  for (const row of rows) {
    const set = states.get(row.versionId) ?? new Set();
    set.add(row.status);
    states.set(row.versionId, set);
  }
  return states;
}

function assignmentStateFor(states, versionId) {
  if (!versionId) return null;
  const set = states.get(versionId);
  return set ? [...set].sort().join(",") : "none";
}

export async function buildReconcileReport(db) {
  const rows = [];

  // ── curriculum_uploads ──────────────────────────────────────────────────
  const uploads = await db
    .select({
      id: curriculumUploads.id,
      learnerId: curriculumUploads.learnerId,
      uploadedBy: curriculumUploads.uploadedBy,
      subject: curriculumUploads.subject,
      status: curriculumUploads.status,
      uploaderId: users.id,
    })
    .from(curriculumUploads)
    .leftJoin(users, eq(users.id, curriculumUploads.uploadedBy))
    .orderBy(asc(curriculumUploads.createdAt));
  const migratedVersions = await loadMigratedVersionsByLegacyId(db);

  // ── syllabus_uploads → curriculum_documents (0181 marker) ───────────────
  const syllabusRows = await db
    .select({
      id: syllabusUploads.id,
      teacherUserId: syllabusUploads.teacherUserId,
      alignment: syllabusUploads.alignment,
      status: syllabusUploads.status,
    })
    .from(syllabusUploads)
    .orderBy(asc(syllabusUploads.uploadedAt));
  const syllabusDocs = await db
    .select({
      id: curriculumDocuments.id,
      sourceId: curriculumDocuments.sourceId,
      legacyId: sql`${curriculumDocuments.errorMeta}->>'legacySyllabusUploadId'`,
    })
    .from(curriculumDocuments)
    .where(sql`${curriculumDocuments.errorMeta} ? 'legacySyllabusUploadId'`);
  const docByLegacyId = new Map(syllabusDocs.map((d) => [d.legacyId, d]));
  // A document only gains a version if the live pipeline later parses it.
  const versionsByDocId = new Map();
  if (syllabusDocs.length > 0) {
    const docVersions = await db
      .select({
        id: curriculumVersions.id,
        documentId: curriculumVersions.documentId,
        status: curriculumVersions.status,
      })
      .from(curriculumVersions)
      .where(
        inArray(
          curriculumVersions.documentId,
          syllabusDocs.map((d) => d.id),
        ),
      );
    for (const v of docVersions) {
      if (!versionsByDocId.has(v.documentId)) versionsByDocId.set(v.documentId, v);
    }
  }

  // ── term_syllabi → curriculum_versions (0181 marker) ────────────────────
  const termRows = await db
    .select({
      id: termSyllabi.id,
      learnerId: termSyllabi.learnerId,
      uploadedBy: termSyllabi.uploadedBy,
      subject: termSyllabi.subject,
      status: termSyllabi.status,
    })
    .from(termSyllabi)
    .orderBy(asc(termSyllabi.createdAt));
  const termVersions = await db
    .select({
      id: curriculumVersions.id,
      sourceId: curriculumVersions.sourceId,
      status: curriculumVersions.status,
      legacyId: sql`${curriculumVersions.provenance}->>'legacyTermSyllabusId'`,
    })
    .from(curriculumVersions)
    .where(sql`${curriculumVersions.provenance} ? 'legacyTermSyllabusId'`);
  const termVersionByLegacyId = new Map(termVersions.map((v) => [v.legacyId, v]));

  const allVersionIds = [
    ...[...migratedVersions.values()].flat().map((v) => v.id),
    ...[...versionsByDocId.values()].map((v) => v.id),
    ...termVersions.map((v) => v.id),
  ];
  const assignmentStates = await loadAssignmentStates(db, allVersionIds);

  for (const u of uploads) {
    const matches = migratedVersions.get(u.id) ?? [];
    const version = matches[0] ?? null;
    let migrationProblem = null;
    if (matches.length > 1) migrationProblem = `duplicate_canonical_versions:${matches.length}`;
    else if (!u.uploaderId) migrationProblem = "uploader_user_missing";
    else if (!String(u.subject ?? "").trim()) migrationProblem = "subject_missing";
    rows.push({
      store: "curriculum_uploads",
      legacyId: u.id,
      learnerId: u.learnerId,
      teacherId: u.uploadedBy,
      subject: u.subject,
      status: u.status,
      canonicalSourceId: version?.sourceId ?? null,
      canonicalDocumentId: null,
      canonicalVersionId: version?.id ?? null,
      reviewState: version?.status ?? null,
      assignmentState: assignmentStateFor(assignmentStates, version?.id ?? null),
      lastRuntimeUse: null,
      migrationProblem,
    });
  }

  for (const s of syllabusRows) {
    const doc = docByLegacyId.get(s.id) ?? null;
    const version = doc ? (versionsByDocId.get(doc.id) ?? null) : null;
    const subjects = Array.isArray(s.alignment)
      ? [...new Set(s.alignment.map((a) => a?.subject).filter(Boolean))]
      : [];
    rows.push({
      store: "syllabus_uploads",
      legacyId: s.id,
      learnerId: null,
      teacherId: s.teacherUserId,
      subject: subjects.length > 0 ? subjects.join(",") : null,
      status: s.status,
      canonicalSourceId: doc?.sourceId ?? null,
      canonicalDocumentId: doc?.id ?? null,
      canonicalVersionId: version?.id ?? null,
      reviewState: version?.status ?? null,
      assignmentState: assignmentStateFor(assignmentStates, version?.id ?? null),
      lastRuntimeUse: null,
      migrationProblem: doc ? null : "no_canonical_document",
    });
  }

  for (const t of termRows) {
    const version = termVersionByLegacyId.get(t.id) ?? null;
    rows.push({
      store: "term_syllabi",
      legacyId: t.id,
      learnerId: t.learnerId,
      teacherId: t.uploadedBy,
      subject: t.subject,
      status: t.status,
      canonicalSourceId: version?.sourceId ?? null,
      canonicalDocumentId: null,
      canonicalVersionId: version?.id ?? null,
      reviewState: version?.status ?? null,
      assignmentState: assignmentStateFor(assignmentStates, version?.id ?? null),
      lastRuntimeUse: null,
      migrationProblem: version ? null : "no_canonical_version",
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      curriculum_uploads: uploads.length,
      syllabus_uploads: syllabusRows.length,
      term_syllabi: termRows.length,
      linked: rows.filter((r) => r.canonicalVersionId || r.canonicalDocumentId).length,
      problems: rows.filter((r) => r.migrationProblem).length,
    },
    notes: { lastRuntimeUse: LAST_RUNTIME_USE_NOTE },
    rows,
  };
}

/** 0181 convention: one classroom_teacher source per (uploader, tenant). */
async function findOrCreateTeacherSource(tx, upload) {
  const tenantFilter =
    upload.tenantId == null
      ? isNull(curriculumSources.tenantId)
      : eq(curriculumSources.tenantId, upload.tenantId);
  const [existing] = await tx
    .select({ id: curriculumSources.id })
    .from(curriculumSources)
    .where(
      and(
        eq(curriculumSources.authorityType, "classroom_teacher"),
        eq(curriculumSources.authorityRef, upload.uploadedBy),
        tenantFilter,
      ),
    )
    .limit(1);
  if (existing) return existing.id;

  const [uploader] = await tx
    .select({ name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, upload.uploadedBy))
    .limit(1);
  const [created] = await tx
    .insert(curriculumSources)
    .values({
      tenantId: upload.tenantId ?? null,
      authorityType: "classroom_teacher",
      authorityName: uploader?.name || uploader?.email || "Teacher",
      authorityRef: upload.uploadedBy,
      sourceType: "teacher_upload",
      verificationStatus: "unverified",
      createdBy: upload.uploadedBy,
    })
    .returning({ id: curriculumSources.id });
  return created.id;
}

/**
 * Idempotently migrate every ACTIVE curriculum_uploads row into a
 * NEEDS_REVIEW canonical version (+ one unit when parsed topics exist).
 * Legacy rows are never touched; reruns skip on the provenance marker.
 */
export async function migrateLegacyCurriculumUploads(db) {
  const uploads = await db
    .select()
    .from(curriculumUploads)
    .orderBy(asc(curriculumUploads.createdAt));

  const summary = {
    scanned: uploads.length,
    migrated: 0,
    alreadyMigrated: 0,
    skippedNotActive: 0,
    migratedVersionIds: [],
    problems: [],
  };

  for (const upload of uploads) {
    if (upload.status !== "ACTIVE") {
      summary.skippedNotActive += 1;
      continue;
    }
    try {
      const versionId = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select({ id: curriculumVersions.id })
          .from(curriculumVersions)
          .where(
            and(
              legacyMarkerFilter("curriculum_uploads"),
              sql`${curriculumVersions.provenance}->'legacy'->>'id' = ${upload.id}`,
            ),
          )
          .limit(1);
        if (existing) return null;

        const sourceId = await findOrCreateTeacherSource(tx, upload);
        const parsed =
          upload.parsedFocus && typeof upload.parsedFocus === "object" ? upload.parsedFocus : {};
        const title =
          (upload.title ?? "").trim() ||
          (typeof parsed.title === "string" && parsed.title.trim()) ||
          `${upload.subject} weekly focus`;

        const [version] = await tx
          .insert(curriculumVersions)
          .values({
            sourceId,
            tenantId: upload.tenantId ?? null,
            title: title.slice(0, 255),
            subject: upload.subject,
            // curriculum_uploads never stored a grade level; leaving it NULL
            // is honest — the reviewer sets it, nothing is fabricated.
            gradeLevel: null,
            termCount: 1,
            status: "NEEDS_REVIEW",
            versionNumber: 1,
            changeSummary:
              "Migrated from legacy weekly curriculum upload (curriculum_uploads); a human must review before publication",
            provenance: {
              legacy: {
                store: "curriculum_uploads",
                id: upload.id,
                learnerId: upload.learnerId,
                uploaderRole: upload.uploaderRole,
                status: upload.status,
                weekStart: upload.weekStart ? new Date(upload.weekStart).toISOString() : null,
                weekEnd: upload.weekEnd ? new Date(upload.weekEnd).toISOString() : null,
              },
              label: LEGACY_SUPPLEMENTAL_LABEL,
            },
            createdBy: upload.uploadedBy,
            createdAt: upload.createdAt,
          })
          .returning({ id: curriculumVersions.id });

        const topics = Array.isArray(parsed.topics)
          ? parsed.topics.filter((t) => typeof t === "string" && t.trim())
          : [];
        if (topics.length > 0) {
          // One unit carrying the parsed weekly topics. Legacy standards /
          // skills are deliberately NOT attached — unvalidated codes never
          // enter the canonical model as if they were reviewed.
          await tx.insert(curriculumVersionUnits).values({
            versionId: version.id,
            termNumber: 1,
            orderIndex: 0,
            title: title.slice(0, 255),
            durationWeeks: 1,
            topics,
            sourceAnchor: { legacy: { store: "curriculum_uploads", id: upload.id } },
            createdAt: upload.createdAt,
          });
        }
        return version.id;
      });

      if (versionId === null) {
        summary.alreadyMigrated += 1;
      } else {
        summary.migrated += 1;
        summary.migratedVersionIds.push(versionId);
      }
    } catch (err) {
      summary.problems.push({ legacyId: upload.id, problem: String(err?.message ?? err) });
    }
  }
  return summary;
}

const isCliEntry = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isCliEntry) {
  const mode = process.argv.includes("--migrate") ? "migrate" : "report";
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("[curriculum-legacy-reconcile] DATABASE_URL is required");
    process.exit(2);
  }
  const db = createDb(url, { max: 1 });
  try {
    if (mode === "migrate") {
      const summary = await migrateLegacyCurriculumUploads(db);
      console.log(JSON.stringify(summary, null, 2));
      if (summary.problems.length > 0) process.exitCode = 1;
    } else {
      const report = await buildReconcileReport(db);
      console.log(JSON.stringify(report, null, 2));
    }
  } catch (err) {
    console.error("[curriculum-legacy-reconcile] failed:", err?.message ?? err);
    process.exitCode = 1;
  } finally {
    await closeDb(db);
  }
}
