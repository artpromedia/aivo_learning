/**
 * Classroom Sync — LMS-to-canonical curriculum convergence (syllabus-sync
 * WS6, Slice 4).
 *
 * Normalizes a CONFIRMED-mapped external course's provider truth (topics
 * ordered + classwork items grouped under them) into ONE reviewable
 * canonical snapshot: a `curriculum_versions` draft in NEEDS_REVIEW that
 * lands in the teacher's existing review workspace.
 *
 * Truth rules (constraints, not aspirations):
 *   * A PUBLISHED/APPROVED version is NEVER mutated. Convergence only ever
 *     creates a NEEDS_REVIEW draft, or updates the one NEEDS_REVIEW draft it
 *     itself created earlier for the same course (delete + reinsert its
 *     units) so re-runs don't pile up drafts.
 *   * `curriculum_sources.verification_status` stays "unverified" — a human
 *     verifies sources; convergence NEVER does.
 *   * NO `curriculum_assignments` rows are created — imported is not
 *     approved; publication is a human-only act elsewhere.
 *   * NO standards rows are created — nothing here has been validated
 *     against a catalogue.
 *   * Imported objectives are requirement "optional" — they are NOT
 *     published objectives.
 *   * Deterministic + idempotent: the same provider rows produce the same
 *     draft content; a re-run without provider changes is a no-op with an
 *     empty diff (detected via the provenance content hash).
 *   * The `external_course.curriculum_changed` outbox event is written in
 *     the SAME transaction as the draft write (transactional outbox).
 */
import { createHash } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  classrooms,
  curriculumAssignments,
  curriculumSources,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  enqueueAdaptiveEvent,
  externalClassworkItems,
  externalCourseMappings,
  externalCourses,
  externalTopics,
} from "@aivo/db";

/** Synthetic unit key for live items whose provider topic is gone or unset. */
const UNGROUPED_KEY = "__ungrouped__";
const UNGROUPED_TITLE = "Ungrouped classwork";

/**
 * Synthetic unit carrying the provider's course syllabus / description text
 * (Canvas `syllabus_body`, Classroom `description`). Reviewable context for
 * the teacher — it never becomes an objective, standard, or assignment.
 */
const SYLLABUS_KEY = "__syllabus__";
const SYLLABUS_TITLE = "Course syllabus";
const SYLLABUS_SEGMENT_MAX = 500;
const SYLLABUS_SEGMENT_CAP = 40;

/**
 * Split sanitized syllabus text into bounded, deterministic segments on
 * sentence boundaries (hard-wrapping any single over-long sentence).
 */
export function syllabusSegments(text: string): string[] {
  const sentences = text.split(/(?<=[.!?])\s+/).map((t) => t.trim()).filter(Boolean);
  const out: string[] = [];
  let current = "";
  const flush = () => {
    if (current) out.push(current);
    current = "";
  };
  for (const sentence of sentences) {
    for (let i = 0; i < sentence.length; i += SYLLABUS_SEGMENT_MAX) {
      const piece = sentence.slice(i, i + SYLLABUS_SEGMENT_MAX);
      if (current && current.length + 1 + piece.length > SYLLABUS_SEGMENT_MAX) flush();
      current = current ? `${current} ${piece}` : piece;
    }
    if (out.length >= SYLLABUS_SEGMENT_CAP) break;
  }
  flush();
  return out.slice(0, SYLLABUS_SEGMENT_CAP);
}

/** Item kinds that become draft objectives (materials/questions/announcements stay listed in the unit's topics only). */
const OBJECTIVE_ITEM_KINDS = new Set(["ASSIGNMENT", "QUIZ"]);

export type ConvergenceDiffKind =
  | "added_unit"
  | "removed_unit"
  | "reordered_unit"
  | "objective_added"
  | "objective_removed"
  | "pacing_changed"
  | "source_tombstoned";

export interface ConvergenceDiffRow {
  kind: ConvergenceDiffKind;
  /** Which truth this row is relative to. */
  baseline: "previous_draft" | "published";
  /** Stable reference: provider topic/item external id, or a unit title for published-baseline rows. */
  ref: string;
  label: string;
  detail?: string;
}

interface SnapshotObjective {
  /** Provider item external id — stable across runs. */
  key: string;
  title: string;
  dueAt: string | null;
}

interface SnapshotUnit {
  /** Provider topic external id, or UNGROUPED_KEY. */
  key: string;
  title: string;
  orderIndex: number;
  /** All live PUBLISHED item titles under this unit (materials included). */
  itemTitles: string[];
  objectives: SnapshotObjective[];
}

/** The structure persisted in draft provenance so the next run can diff. */
interface ProvenanceStructure {
  units: SnapshotUnit[];
}

interface ClassroomSyncProvenance {
  provider: string;
  connectionId: string;
  /** external_courses ROW id (uuid) — matches the API's course identifiers. */
  externalCourseId: string;
  syncRunId?: string | null;
  convergedAt: string;
  /** item external id → content fingerprint (null when the provider gave none). */
  contentFingerprints: Record<string, string | null>;
  /** sha256 over the normalized snapshot — the idempotency check. */
  contentHash: string;
  structure: ProvenanceStructure;
  lastDiff: {
    computedAt: string;
    summary: Record<string, number>;
    rows: ConvergenceDiffRow[];
    truncated: boolean;
  };
}

export interface ConvergeInput {
  connectionId: string;
  /** external_courses ROW id (uuid). */
  externalCourseId: string;
  tenantId: string;
  /** users.id of the acting admin — recorded as the draft's creator. */
  actorId: string;
  syncRunId?: string;
}

export interface ConvergeResult {
  draftVersionId: string;
  sourceId: string;
  diff: ConvergenceDiffRow[];
  counts: { units: number; objectives: number; diffRows: number; tombstonedSources: number };
  /** True when provider content is byte-identical to the existing draft. */
  noop: boolean;
}

export class ConvergenceError extends Error {
  constructor(
    public readonly code: "course_not_found" | "mapping_not_confirmed",
    message: string,
  ) {
    super(message);
    this.name = "ConvergenceError";
  }
}

/** Cap on diff rows persisted into provenance jsonb (never on the returned diff). */
const PERSISTED_DIFF_ROW_CAP = 200;

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Build the normalized snapshot of provider truth for one course. Ordering
 * is fully deterministic: topics by (position, title, externalId); items by
 * (sourceCreatedAt nulls-last, externalId) — so the same rows always yield
 * the same draft content.
 */
function buildSnapshot(
  topics: Array<typeof externalTopics.$inferSelect>,
  items: Array<typeof externalClassworkItems.$inferSelect>,
  syllabusText?: string,
): {
  units: SnapshotUnit[];
  contentFingerprints: Record<string, string | null>;
  tombstonedTopicKeys: Set<string>;
  tombstonedItemKeys: Map<string, string>; // key → title (for diff labels)
} {
  const liveTopics = topics
    .filter((t) => !t.deletedAt)
    .sort(
      (a, b) =>
        a.position - b.position ||
        a.title.localeCompare(b.title) ||
        a.externalId.localeCompare(b.externalId),
    );
  const tombstonedTopicKeys = new Set(topics.filter((t) => t.deletedAt).map((t) => t.externalId));
  const topicKeyByRowId = new Map(liveTopics.map((t) => [String(t.id), t.externalId]));

  // Tombstoned items (provider deletion) and items the provider itself marks
  // DELETED both count as removed source truth.
  const tombstonedItemKeys = new Map<string, string>();
  for (const item of items) {
    if (item.deletedAt || item.sourceState === "DELETED") {
      tombstonedItemKeys.set(item.externalId, item.title);
    }
  }

  // Only live PUBLISHED items enter the snapshot: drafts/archived items are
  // not part of what the class is being taught.
  const liveItems = items
    .filter((i) => !i.deletedAt && i.sourceState === "PUBLISHED")
    .sort((a, b) => {
      const aAt = a.sourceCreatedAt ? a.sourceCreatedAt.getTime() : Number.MAX_SAFE_INTEGER;
      const bAt = b.sourceCreatedAt ? b.sourceCreatedAt.getTime() : Number.MAX_SAFE_INTEGER;
      return aAt - bAt || a.externalId.localeCompare(b.externalId);
    });

  const contentFingerprints: Record<string, string | null> = {};
  for (const item of liveItems) contentFingerprints[item.externalId] = item.contentFingerprint ?? null;

  const itemsByUnitKey = new Map<string, Array<typeof externalClassworkItems.$inferSelect>>();
  for (const item of liveItems) {
    // Items on a tombstoned/unknown topic fall back to the ungrouped unit so
    // live provider truth never silently disappears from the draft.
    const key = (item.externalTopicId && topicKeyByRowId.get(String(item.externalTopicId))) || UNGROUPED_KEY;
    const list = itemsByUnitKey.get(key) ?? [];
    list.push(item);
    itemsByUnitKey.set(key, list);
  }

  const units: SnapshotUnit[] = [];
  let orderIndex = 0;
  const syllabus = syllabusText ? syllabusSegments(syllabusText) : [];
  if (syllabus.length > 0) {
    units.push({ key: SYLLABUS_KEY, title: SYLLABUS_TITLE, orderIndex: orderIndex++, itemTitles: syllabus, objectives: [] });
  }
  for (const topic of liveTopics) {
    const unitItems = itemsByUnitKey.get(topic.externalId) ?? [];
    units.push({
      key: topic.externalId,
      title: topic.title,
      orderIndex: orderIndex++,
      itemTitles: unitItems.map((i) => i.title),
      objectives: unitItems
        .filter((i) => OBJECTIVE_ITEM_KINDS.has(i.itemKind))
        .map((i) => ({ key: i.externalId, title: i.title, dueAt: i.dueAt ? i.dueAt.toISOString() : null })),
    });
  }
  const ungrouped = itemsByUnitKey.get(UNGROUPED_KEY) ?? [];
  if (ungrouped.length > 0) {
    units.push({
      key: UNGROUPED_KEY,
      title: UNGROUPED_TITLE,
      orderIndex: orderIndex++,
      itemTitles: ungrouped.map((i) => i.title),
      objectives: ungrouped
        .filter((i) => OBJECTIVE_ITEM_KINDS.has(i.itemKind))
        .map((i) => ({ key: i.externalId, title: i.title, dueAt: i.dueAt ? i.dueAt.toISOString() : null })),
    });
  }

  return { units, contentFingerprints, tombstonedTopicKeys, tombstonedItemKeys };
}

/** Diff the new snapshot against the previous convergence structure. */
function diffAgainstPreviousDraft(
  prev: ProvenanceStructure,
  next: SnapshotUnit[],
  tombstonedTopicKeys: Set<string>,
  tombstonedItemKeys: Map<string, string>,
): ConvergenceDiffRow[] {
  const rows: ConvergenceDiffRow[] = [];
  const prevByKey = new Map(prev.units.map((u) => [u.key, u]));
  const nextByKey = new Map(next.map((u) => [u.key, u]));

  for (const unit of next) {
    if (!prevByKey.has(unit.key)) {
      rows.push({ kind: "added_unit", baseline: "previous_draft", ref: unit.key, label: unit.title });
    }
  }
  for (const unit of prev.units) {
    if (nextByKey.has(unit.key)) continue;
    if (tombstonedTopicKeys.has(unit.key)) {
      rows.push({
        kind: "source_tombstoned",
        baseline: "previous_draft",
        ref: unit.key,
        label: unit.title,
        detail: "topic deleted in the provider",
      });
    } else {
      rows.push({ kind: "removed_unit", baseline: "previous_draft", ref: unit.key, label: unit.title });
    }
  }

  // Reorder detection over the shared-key subsequence, so a single removal
  // or insertion does not flag every other unit as moved.
  const sharedPrevOrder = prev.units.filter((u) => nextByKey.has(u.key)).map((u) => u.key);
  const sharedNextOrder = next.filter((u) => prevByKey.has(u.key)).map((u) => u.key);
  for (let i = 0; i < sharedNextOrder.length; i++) {
    const key = sharedNextOrder[i];
    const prevIndex = sharedPrevOrder.indexOf(key);
    if (prevIndex !== i) {
      rows.push({
        kind: "reordered_unit",
        baseline: "previous_draft",
        ref: key,
        label: nextByKey.get(key)!.title,
        detail: `position ${prevIndex + 1} → ${i + 1}`,
      });
    }
  }

  for (const unit of next) {
    const prevUnit = prevByKey.get(unit.key);
    if (!prevUnit) continue;
    const prevObj = new Map(prevUnit.objectives.map((o) => [o.key, o]));
    const nextObj = new Map(unit.objectives.map((o) => [o.key, o]));
    for (const obj of unit.objectives) {
      if (!prevObj.has(obj.key)) {
        rows.push({ kind: "objective_added", baseline: "previous_draft", ref: obj.key, label: obj.title, detail: `in unit "${unit.title}"` });
        continue;
      }
      const before = prevObj.get(obj.key)!;
      if (before.dueAt !== obj.dueAt) {
        rows.push({
          kind: "pacing_changed",
          baseline: "previous_draft",
          ref: obj.key,
          label: obj.title,
          detail: `due ${before.dueAt ?? "unset"} → ${obj.dueAt ?? "unset"}`,
        });
      }
      // A changed content fingerprint with an unchanged due date has no kind
      // in the fixed diff vocabulary; the updated draft text carries it.
    }
    for (const obj of prevUnit.objectives) {
      if (nextObj.has(obj.key)) continue;
      if (tombstonedItemKeys.has(obj.key)) {
        rows.push({
          kind: "source_tombstoned",
          baseline: "previous_draft",
          ref: obj.key,
          label: obj.title,
          detail: `deleted in the provider (was in unit "${unit.title}")`,
        });
      } else {
        rows.push({ kind: "objective_removed", baseline: "previous_draft", ref: obj.key, label: obj.title, detail: `was in unit "${unit.title}"` });
      }
    }
  }
  return rows;
}

/**
 * Unit-level structural diff against the currently PUBLISHED version for the
 * mapped scope. Published objective text is curated by humans while draft
 * objectives are raw item titles, so objective-level text diffs would drown
 * signal — this baseline reports unit structure only, with objective counts
 * in the detail.
 */
function diffAgainstPublished(
  publishedUnits: Array<{ title: string; orderIndex: number; objectiveCount: number }>,
  next: SnapshotUnit[],
): ConvergenceDiffRow[] {
  const rows: ConvergenceDiffRow[] = [];
  const pubByTitle = new Map(publishedUnits.map((u) => [normalizeTitle(u.title), u]));
  const nextByTitle = new Map(next.map((u) => [normalizeTitle(u.title), u]));

  for (const unit of next) {
    if (!pubByTitle.has(normalizeTitle(unit.title))) {
      rows.push({
        kind: "added_unit",
        baseline: "published",
        ref: unit.key,
        label: unit.title,
        detail: `${unit.objectives.length} imported objective(s); not in the published version`,
      });
    }
  }
  for (const unit of publishedUnits) {
    if (!nextByTitle.has(normalizeTitle(unit.title))) {
      rows.push({
        kind: "removed_unit",
        baseline: "published",
        ref: normalizeTitle(unit.title),
        label: unit.title,
        detail: `published unit (${unit.objectiveCount} objective(s)) has no counterpart in the imported plan`,
      });
    }
  }
  const sharedPubOrder = [...publishedUnits]
    .sort((a, b) => a.orderIndex - b.orderIndex)
    .map((u) => normalizeTitle(u.title))
    .filter((t) => nextByTitle.has(t));
  const sharedNextOrder = next.map((u) => normalizeTitle(u.title)).filter((t) => pubByTitle.has(t));
  for (let i = 0; i < sharedNextOrder.length; i++) {
    const title = sharedNextOrder[i];
    const pubIndex = sharedPubOrder.indexOf(title);
    if (pubIndex !== i) {
      rows.push({
        kind: "reordered_unit",
        baseline: "published",
        ref: title,
        label: nextByTitle.get(title)!.title,
        detail: `published position ${pubIndex + 1} → imported position ${i + 1}`,
      });
    }
  }
  return rows;
}

function summarizeDiff(rows: ConvergenceDiffRow[]): Record<string, number> {
  const summary: Record<string, number> = {};
  for (const row of rows) summary[row.kind] = (summary[row.kind] ?? 0) + 1;
  return summary;
}

/** The provenance marker every convergence draft carries (and is found by). */
function isConvergenceDraftFor(provenance: unknown, externalCourseRowId: string): boolean {
  const cs = (provenance as { classroomSync?: { externalCourseId?: string } } | null)?.classroomSync;
  return cs?.externalCourseId === externalCourseRowId;
}

/**
 * Converge one CONFIRMED-mapped external course into a reviewable canonical
 * NEEDS_REVIEW draft. See module header for the truth rules.
 */
export async function convergeCourseCurriculum(db: any, input: ConvergeInput): Promise<ConvergeResult> {
  const now = new Date();

  const [course] = await db
    .select()
    .from(externalCourses)
    .where(eq(externalCourses.id, input.externalCourseId))
    .limit(1);
  if (!course || String(course.tenantId) !== input.tenantId || String(course.connectionId) !== input.connectionId) {
    throw new ConvergenceError("course_not_found", "External course not found on this connection");
  }

  // Convergence requires an explicitly CONFIRMED mapping — AUTO_MATCHED is
  // never enough to start rewriting canonical curriculum drafts.
  const [mapping] = await db
    .select()
    .from(externalCourseMappings)
    .where(
      and(
        eq(externalCourseMappings.externalCourseId, course.id),
        eq(externalCourseMappings.mappingStatus, "CONFIRMED"),
      ),
    )
    .orderBy(sql`${externalCourseMappings.mappedAt} DESC NULLS LAST`)
    .limit(1);
  if (!mapping) {
    throw new ConvergenceError("mapping_not_confirmed", "Course mapping is not CONFIRMED — confirm the mapping before converging");
  }

  // Teacher anchor: the mapped classroom's teacher, when one exists.
  let teacherAnchorId: string | null = null;
  if (mapping.aivoClassId) {
    const [classroom] = await db
      .select({ teacherId: classrooms.teacherId })
      .from(classrooms)
      .where(eq(classrooms.id, mapping.aivoClassId))
      .limit(1);
    teacherAnchorId = classroom?.teacherId ? String(classroom.teacherId) : null;
  }

  const topics = await db
    .select()
    .from(externalTopics)
    .where(eq(externalTopics.externalCourseId, course.id))
    .orderBy(asc(externalTopics.position), asc(externalTopics.title));
  const items = await db
    .select()
    .from(externalClassworkItems)
    .where(eq(externalClassworkItems.externalCourseId, course.id));

  const syllabusText = (course.metadata as { syllabusText?: unknown } | null)?.syllabusText;
  const snapshot = buildSnapshot(topics, items, typeof syllabusText === "string" ? syllabusText : undefined);
  const contentHash = sha256(
    JSON.stringify({ units: snapshot.units, fingerprints: snapshot.contentFingerprints }),
  );

  // ── Find-or-create the ONE curriculum source for (tenant, provider, course) ──
  // Identity lives in the licensing/provenance jsonb (curriculum_sources has
  // no natural unique key for this); authority_ref stays what the column
  // means: the teacher users.id when a teacher anchors the mapping, else the
  // mapped school id.
  const [existingSource] = await db
    .select()
    .from(curriculumSources)
    .where(
      and(
        eq(curriculumSources.tenantId, input.tenantId),
        eq(curriculumSources.sourceType, "teacher_upload"),
        sql`${curriculumSources.licensing} -> 'classroomSync' ->> 'externalCourseId' = ${String(course.id)}`,
        sql`${curriculumSources.licensing} -> 'classroomSync' ->> 'provider' = ${String(course.provider)}`,
      ),
    )
    .limit(1);

  let sourceId: string;
  if (existingSource) {
    sourceId = String(existingSource.id);
    // verification_status is deliberately untouched: verification is a dated
    // human decision, and convergence never verifies.
  } else {
    const [created] = await db
      .insert(curriculumSources)
      .values({
        tenantId: input.tenantId,
        authorityType: teacherAnchorId ? "classroom_teacher" : "school",
        authorityName: `${course.name}${course.section ? ` — ${course.section}` : ""}`,
        authorityRef: teacherAnchorId ?? (mapping.schoolId ? String(mapping.schoolId) : null),
        // "teacher_upload" is the honest source_type for provider-imported
        // classwork: teacher-authored content arriving through an upload-like
        // channel. The provenance marker below records the true origin.
        sourceType: "teacher_upload",
        sourceUrl: course.alternateUrl ?? null,
        licensing: {
          classroomSync: {
            provider: course.provider,
            connectionId: input.connectionId,
            externalCourseId: String(course.id),
          },
        },
        // verificationStatus stays the schema default "unverified".
        createdBy: input.actorId,
      })
      .returning({ id: curriculumSources.id });
    sourceId = String(created.id);
  }

  // ── Locate the prior convergence draft (update-in-place target) ──────────
  const priorVersions = await db
    .select()
    .from(curriculumVersions)
    .where(and(eq(curriculumVersions.sourceId, sourceId), eq(curriculumVersions.status, "NEEDS_REVIEW")))
    .orderBy(sql`${curriculumVersions.updatedAt} DESC`);
  const priorDraft = priorVersions.find((v: any) => isConvergenceDraftFor(v.provenance, String(course.id)));
  const priorProvenance = priorDraft
    ? ((priorDraft.provenance as { classroomSync?: ClassroomSyncProvenance }).classroomSync ?? null)
    : null;

  const counts = {
    units: snapshot.units.length,
    objectives: snapshot.units.reduce((n, u) => n + u.objectives.length, 0),
    diffRows: 0,
    tombstonedSources: 0,
  };

  // Idempotent no-op: same provider rows → nothing to write, empty diff. The
  // change event for this draft was already enqueued when it last changed.
  if (priorDraft && priorProvenance?.contentHash === contentHash) {
    return { draftVersionId: String(priorDraft.id), sourceId, diff: [], counts, noop: true };
  }

  // ── Diff (a): against the previous convergence draft ─────────────────────
  const diff: ConvergenceDiffRow[] = [];
  if (priorProvenance?.structure) {
    diff.push(
      ...diffAgainstPreviousDraft(
        priorProvenance.structure,
        snapshot.units,
        snapshot.tombstonedTopicKeys,
        snapshot.tombstonedItemKeys,
      ),
    );
  }

  // ── Diff (b): against the current PUBLISHED version for the mapped scope ─
  if (mapping.aivoClassId) {
    const [publishedRow] = await db
      .select({ version: curriculumVersions })
      .from(curriculumAssignments)
      .innerJoin(curriculumVersions, eq(curriculumAssignments.curriculumVersionId, curriculumVersions.id))
      .where(
        and(
          eq(curriculumAssignments.scopeType, "CLASSROOM"),
          eq(curriculumAssignments.scopeId, String(mapping.aivoClassId)),
          eq(curriculumAssignments.status, "active"),
          eq(curriculumVersions.status, "PUBLISHED"),
        ),
      )
      .orderBy(sql`${curriculumAssignments.precedence} DESC`)
      .limit(1);
    if (publishedRow) {
      const publishedUnits = await db
        .select({
          id: curriculumVersionUnits.id,
          title: curriculumVersionUnits.title,
          orderIndex: curriculumVersionUnits.orderIndex,
        })
        .from(curriculumVersionUnits)
        .where(eq(curriculumVersionUnits.versionId, publishedRow.version.id))
        .orderBy(asc(curriculumVersionUnits.orderIndex));
      const withCounts = [] as Array<{ title: string; orderIndex: number; objectiveCount: number }>;
      for (const unit of publishedUnits) {
        const [objCount] = await db
          .select({ n: sql<number>`count(*)` })
          .from(curriculumUnitObjectives)
          .where(eq(curriculumUnitObjectives.unitId, unit.id));
        withCounts.push({ title: unit.title, orderIndex: unit.orderIndex, objectiveCount: Number(objCount?.n ?? 0) });
      }
      // The syllabus context unit has no published counterpart by design.
      diff.push(...diffAgainstPublished(withCounts, snapshot.units.filter((u) => u.key !== SYLLABUS_KEY)));
    }
  }

  counts.diffRows = diff.length;
  counts.tombstonedSources = diff.filter((r) => r.kind === "source_tombstoned").length;

  const provenanceBlob: { classroomSync: ClassroomSyncProvenance } = {
    classroomSync: {
      provider: String(course.provider),
      connectionId: input.connectionId,
      externalCourseId: String(course.id),
      syncRunId: input.syncRunId ?? null,
      convergedAt: now.toISOString(),
      contentFingerprints: snapshot.contentFingerprints,
      contentHash,
      structure: { units: snapshot.units },
      lastDiff: {
        computedAt: now.toISOString(),
        summary: summarizeDiff(diff),
        rows: diff.slice(0, PERSISTED_DIFF_ROW_CAP),
        truncated: diff.length > PERSISTED_DIFF_ROW_CAP,
      },
    },
  };

  const subject = course.subject ?? "general";
  const gradeLevels = Array.isArray(course.gradeLevels) ? (course.gradeLevels as unknown[]) : [];
  const gradeLevel = gradeLevels.length > 0 ? String(gradeLevels[0]) : null;

  // ── Atomic write: draft version + units + objectives + outbox event ──────
  const draftVersionId: string = await db.transaction(async (tx: any) => {
    let versionId: string;
    if (priorDraft) {
      // Update the existing NEEDS_REVIEW convergence draft in place: delete +
      // reinsert its units (objectives cascade) instead of piling up drafts.
      // Only a NEEDS_REVIEW draft carrying our provenance marker is ever
      // touched — PUBLISHED/APPROVED versions are immutable to this code.
      versionId = String(priorDraft.id);
      await tx.delete(curriculumVersionUnits).where(eq(curriculumVersionUnits.versionId, versionId));
      await tx
        .update(curriculumVersions)
        .set({
          title: course.name,
          subject,
          gradeLevel,
          courseName: course.name,
          provenance: provenanceBlob,
          updatedAt: now,
        })
        .where(and(eq(curriculumVersions.id, versionId), eq(curriculumVersions.status, "NEEDS_REVIEW")));
    } else {
      const [versionCount] = await tx
        .select({ n: sql<number>`count(*)` })
        .from(curriculumVersions)
        .where(eq(curriculumVersions.sourceId, sourceId));
      const [createdVersion] = await tx
        .insert(curriculumVersions)
        .values({
          sourceId,
          tenantId: input.tenantId,
          title: course.name,
          subject,
          gradeLevel,
          courseName: course.name,
          status: "NEEDS_REVIEW",
          versionNumber: Number(versionCount?.n ?? 0) + 1,
          submittedForReviewAt: now,
          submittedBy: input.actorId,
          provenance: provenanceBlob,
          createdBy: input.actorId,
        })
        .returning({ id: curriculumVersions.id });
      versionId = String(createdVersion.id);
    }

    for (const unit of snapshot.units) {
      const [createdUnit] = await tx
        .insert(curriculumVersionUnits)
        .values({
          versionId,
          termNumber: 1,
          orderIndex: unit.orderIndex,
          title: unit.title,
          durationWeeks: 1,
          topics: unit.itemTitles,
          // confidence stays NULL: nothing here was scored by a parser.
        })
        .returning({ id: curriculumVersionUnits.id });
      let objectiveIndex = 0;
      for (const objective of unit.objectives) {
        await tx.insert(curriculumUnitObjectives).values({
          unitId: createdUnit.id,
          orderIndex: objectiveIndex++,
          objectiveText: objective.title,
          // Imported items are NOT published objectives.
          requirement: "optional",
        });
      }
    }

    // Transactional outbox: the event exists iff the draft write committed.
    await enqueueAdaptiveEvent(tx, {
      tenantId: input.tenantId,
      eventType: "external_course.curriculum_changed",
      aggregateType: "curriculum_version",
      aggregateId: versionId,
      payload: {
        connectionId: input.connectionId,
        externalCourseId: String(course.id),
        tenantId: input.tenantId,
        draftVersionId: versionId,
        syncRunId: input.syncRunId ?? null,
      },
      sourceService: "integration-svc",
      audience: "audit-svc",
      targetPath: "/api/audit-events",
      idempotencyKey: `course-curriculum-changed|${String(course.id)}|${versionId}`,
    });

    return versionId;
  });

  return { draftVersionId, sourceId, diff, counts, noop: false };
}

export interface PostSyncConvergenceSummary {
  converged: number;
  unchanged: number;
  failed: number;
  draftVersionIds: string[];
  errors: Array<{ externalCourseId: string; message: string }>;
}

/**
 * D20 Phase B Proposal 2: after a classroom sync completes, automatically converge
 * every CONFIRMED-mapped external course on this connection into a NEEDS_REVIEW
 * `curriculum_versions` draft in the D16 syllabus review pipeline.
 *
 * Truth guarantees:
 * - Only CONFIRMED mappings are converged (SUGGESTED / UNMAPPED / REJECTED are skipped).
 * - Strictly tenant-scoped to `(tenantId, connectionId)`.
 * - Never auto-publishes or creates `curriculum_assignments`; the teacher must confirm
 *   the draft before imported work steers lessons (owner choice #3).
 */
export async function convergeConfirmedCoursesAfterSync(
  db: any,
  input: {
    tenantId: string;
    connectionId: string;
    syncRunId?: string | null;
    actorUserId?: string | null;
  },
): Promise<PostSyncConvergenceSummary> {
  const confirmedRows = await db
    .select({
      externalCourseId: externalCourses.id,
      mappedBy: externalCourseMappings.mappedBy,
      teacherId: classrooms.teacherId,
    })
    .from(externalCourseMappings)
    .innerJoin(
      externalCourses,
      and(
        eq(externalCourses.id, externalCourseMappings.externalCourseId),
        eq(externalCourses.tenantId, input.tenantId),
        eq(externalCourses.connectionId, input.connectionId),
      ),
    )
    .leftJoin(
      classrooms,
      and(
        eq(classrooms.id, externalCourseMappings.aivoClassId),
        eq(classrooms.tenantId, input.tenantId),
      ),
    )
    .where(
      and(
        eq(externalCourseMappings.tenantId, input.tenantId),
        eq(externalCourseMappings.mappingStatus, "CONFIRMED"),
      ),
    );

  const actorByCourse = new Map<string, string | null>();
  for (const r of confirmedRows as Array<any>) {
    const cid = String(r.externalCourseId);
    if (!actorByCourse.has(cid)) {
      actorByCourse.set(cid, input.actorUserId ?? r.mappedBy ?? r.teacherId ?? null);
    }
  }
  const summary: PostSyncConvergenceSummary = {
    converged: 0,
    unchanged: 0,
    failed: 0,
    draftVersionIds: [],
    errors: [],
  };

  for (const [externalCourseId, resolvedActorId] of actorByCourse.entries()) {
    if (!resolvedActorId) {
      summary.failed++;
      summary.errors.push({ externalCourseId, message: "missing_actor_id" });
      continue;
    }
    try {
      const res = await convergeCourseCurriculum(db, {
        tenantId: input.tenantId,
        connectionId: input.connectionId,
        externalCourseId,
        syncRunId: input.syncRunId ?? undefined,
        actorId: resolvedActorId,
      });
      if (res.noop) {
        summary.unchanged++;
      } else {
        summary.converged++;
      }
      if (res.draftVersionId) {
        summary.draftVersionIds.push(res.draftVersionId);
      }
    } catch (err: any) {
      summary.failed++;
      const causeMsg = err?.cause?.message ? ` (${err.cause.message})` : "";
      summary.errors.push({
        externalCourseId,
        message: `${String(err?.message ?? err).slice(0, 200)}${causeMsg}`.slice(0, 300),
      });
    }
  }

  return summary;
}
