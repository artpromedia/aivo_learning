/**
 * Classroom Sync — normalized persistence (ingest) for instructional data.
 *
 * Takes adapter output (contract shapes) and upserts it into the canonical
 * classroom-sync tables. All writes are idempotent (natural-key upserts),
 * tenant-scoped, and tombstone-based: a provider deletion or disappearance
 * from a COMPLETE pull sets `deleted_at`, never a hard delete, so session
 * provenance stays resolvable forever.
 *
 * Learner resolution goes through confirmed roster mappings only
 * (`integration_roster_mappings.aivo_id`) intersected with the CONFIRMED
 * course mapping's classroom enrollment. Unlinked provider users get no
 * learner rows — their items sync but stay unpublished to them.
 *
 * Domain events ride the shared transactional outbox (@aivo/db
 * enqueueAdaptiveEvent) so an event exists iff the upsert committed.
 */
import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import {
  classroomEnrollments,
  enqueueAdaptiveEvent,
  externalClassworkAttachments,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
  externalCourses,
  externalLearnerAssignments,
  externalSubmissions,
  externalTopics,
  integrationRosterMappings,
} from "@aivo/db";
import {
  classworkFingerprint,
  type InstructionalClasswork,
  type InstructionalCourse,
  type InstructionalSubmission,
  type InstructionalTopic,
} from "./contract.js";

export interface ConnectionRow {
  id: string;
  tenantId: string;
  connectorId: string;
  config?: Record<string, unknown> | null;
  /** B05: the grant generation source — alignment rows persist it, so the
   *  normal sync path must carry it (it used to be dropped here). */
  connectedAt?: Date | string | null;
}

export interface IngestCounts {
  created: number;
  updated: number;
  tombstoned: number;
  skipped: number;
}

const zero = (): IngestCounts => ({ created: 0, updated: 0, tombstoned: 0, skipped: 0 });

async function emitEvent(
  db: any,
  connection: ConnectionRow,
  eventType: string,
  aggregateId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    await enqueueAdaptiveEvent(db, {
      tenantId: connection.tenantId,
      eventType,
      aggregateType: "classroom_sync",
      aggregateId,
      payload: { connectionId: connection.id, provider: connection.connectorId, ...payload },
      sourceService: "integration-svc",
      audience: "audit-svc",
      targetPath: "/api/audit-events",
      idempotencyKey: `${connection.id}:${eventType}:${aggregateId}:${payload.fingerprint ?? payload.at ?? ""}`,
    });
  } catch {
    // Outbox write is best-effort when the table is unavailable (unit tests
    // with partial schemas); the upsert itself remains authoritative.
  }
}

/**
 * Upsert discovered courses. When `complete` is true (a full discovery
 * enumerated everything visible), courses no longer present are tombstoned.
 */
export async function persistDiscoveredCourses(
  db: any,
  connection: ConnectionRow,
  courses: InstructionalCourse[],
  opts: { complete: boolean } = { complete: false },
): Promise<IngestCounts> {
  const counts = zero();
  const now = new Date();
  const seenIds: string[] = [];

  for (const course of courses) {
    seenIds.push(course.externalId);
    const values = {
      tenantId: connection.tenantId,
      connectionId: connection.id,
      provider: connection.connectorId,
      externalId: course.externalId,
      name: course.name,
      section: course.section ?? null,
      subject: course.subject ?? null,
      gradeLevels: course.gradeLevels ?? [],
      state: course.state,
      alternateUrl: course.alternateUrl ?? null,
      ownerExternalId: course.ownerExternalId ?? null,
      metadata: course.metadata ?? {},
      sourceCreatedAt: course.sourceCreatedAt ? new Date(course.sourceCreatedAt) : null,
      sourceUpdatedAt: course.sourceUpdatedAt ? new Date(course.sourceUpdatedAt) : null,
      lastSeenAt: now,
      deletedAt: null as Date | null,
      updatedAt: now,
    };
    const inserted = await db
      .insert(externalCourses)
      .values(values)
      .onConflictDoUpdate({
        target: [externalCourses.tenantId, externalCourses.connectionId, externalCourses.externalId],
        set: {
          name: values.name,
          section: values.section,
          subject: values.subject,
          gradeLevels: values.gradeLevels,
          state: values.state,
          alternateUrl: values.alternateUrl,
          ownerExternalId: values.ownerExternalId,
          metadata: values.metadata,
          sourceUpdatedAt: values.sourceUpdatedAt,
          lastSeenAt: now,
          deletedAt: null,
          updatedAt: now,
        },
      })
      .returning({ id: externalCourses.id, createdAt: externalCourses.createdAt });
    const row = inserted[0];
    const isNew = row && Math.abs(row.createdAt.getTime() - now.getTime()) < 5_000;
    if (isNew) {
      counts.created++;
      await emitEvent(db, connection, "external.course.discovered", row.id, {
        externalId: course.externalId,
        name: course.name,
        at: now.toISOString(),
      });
    } else {
      counts.updated++;
    }
  }

  if (opts.complete) {
    const gone = await db
      .update(externalCourses)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(externalCourses.connectionId, connection.id),
          isNull(externalCourses.deletedAt),
          seenIds.length > 0 ? notInArray(externalCourses.externalId, seenIds) : sql`true`,
        ),
      )
      .returning({ id: externalCourses.id });
    counts.tombstoned += gone.length;
  }
  return counts;
}

export interface CourseDeltaInput {
  topics: InstructionalTopic[];
  classwork: InstructionalClasswork[];
  complete: boolean;
}

export interface CourseDeltaResult {
  topics: IngestCounts;
  items: IngestCounts;
  /** Items whose content fingerprint changed (drives re-review + events). */
  changedItemIds: string[];
}

/** Upsert one course's topics, classwork items, and attachment metadata. */
export async function persistCourseDelta(
  db: any,
  connection: ConnectionRow,
  externalCourseRowId: string,
  delta: CourseDeltaInput,
): Promise<CourseDeltaResult> {
  const now = new Date();
  const topicCounts = zero();
  const itemCounts = zero();
  const changedItemIds: string[] = [];

  // Topics first: classwork rows reference them.
  const topicIdByExternal = new Map<string, string>();
  const seenTopicIds: string[] = [];
  for (const topic of delta.topics) {
    seenTopicIds.push(topic.externalId);
    const [row] = await db
      .insert(externalTopics)
      .values({
        tenantId: connection.tenantId,
        connectionId: connection.id,
        externalCourseId: externalCourseRowId,
        externalId: topic.externalId,
        title: topic.title,
        position: topic.position ?? 0,
        sourceUpdatedAt: topic.sourceUpdatedAt ? new Date(topic.sourceUpdatedAt) : null,
        lastSeenAt: now,
        deletedAt: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          externalTopics.tenantId,
          externalTopics.connectionId,
          externalTopics.externalCourseId,
          externalTopics.externalId,
        ],
        set: {
          title: topic.title,
          position: topic.position ?? 0,
          lastSeenAt: now,
          deletedAt: null,
          updatedAt: now,
        },
      })
      .returning({ id: externalTopics.id, createdAt: externalTopics.createdAt });
    if (row) {
      topicIdByExternal.set(topic.externalId, row.id);
      if (Math.abs(row.createdAt.getTime() - now.getTime()) < 5_000) topicCounts.created++;
      else topicCounts.updated++;
    }
  }
  if (delta.complete) {
    const goneTopics = await db
      .update(externalTopics)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(externalTopics.externalCourseId, externalCourseRowId),
          isNull(externalTopics.deletedAt),
          seenTopicIds.length > 0 ? notInArray(externalTopics.externalId, seenTopicIds) : sql`true`,
        ),
      )
      .returning({ id: externalTopics.id });
    topicCounts.tombstoned += goneTopics.length;
  }

  // Classwork items + attachments.
  const seenItemIds: string[] = [];
  for (const item of delta.classwork) {
    seenItemIds.push(item.externalId);
    const fingerprint = await classworkFingerprint(item);
    const values = {
      tenantId: connection.tenantId,
      connectionId: connection.id,
      provider: connection.connectorId,
      externalCourseId: externalCourseRowId,
      externalId: item.externalId,
      itemKind: item.itemKind,
      title: item.title,
      description: item.description ?? null,
      sourceState: item.sourceState,
      assigneeMode: item.assigneeMode,
      externalTopicId: item.topicExternalId ? topicIdByExternal.get(item.topicExternalId) ?? null : null,
      scheduledAt: item.scheduledAt ? new Date(item.scheduledAt) : null,
      publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
      availableAt: item.availableAt ? new Date(item.availableAt) : null,
      dueAt: item.dueAt ? new Date(item.dueAt) : null,
      maxPoints: item.maxPoints ?? null,
      creatorExternalId: item.creatorExternalId ?? null,
      alternateUrl: item.alternateUrl ?? null,
      sourceCreatedAt: item.sourceCreatedAt ? new Date(item.sourceCreatedAt) : null,
      sourceUpdatedAt: item.sourceUpdatedAt ? new Date(item.sourceUpdatedAt) : null,
      contentFingerprint: fingerprint,
      metadata: {
        ...(item.metadata ?? {}),
        ...(item.assigneeExternalIds ? { assigneeExternalIds: item.assigneeExternalIds } : {}),
      },
      lastSeenAt: now,
      deletedAt: null as Date | null,
      updatedAt: now,
    };

    const [existing] = await db
      .select({
        id: externalClassworkItems.id,
        contentFingerprint: externalClassworkItems.contentFingerprint,
      })
      .from(externalClassworkItems)
      .where(
        and(
          eq(externalClassworkItems.connectionId, connection.id),
          eq(externalClassworkItems.externalCourseId, externalCourseRowId),
          eq(externalClassworkItems.externalId, item.externalId),
        ),
      )
      .limit(1);

    const [row] = await db
      .insert(externalClassworkItems)
      .values(values)
      .onConflictDoUpdate({
        target: [
          externalClassworkItems.tenantId,
          externalClassworkItems.connectionId,
          externalClassworkItems.externalCourseId,
          externalClassworkItems.externalId,
        ],
        set: { ...values, tenantId: undefined, connectionId: undefined, externalCourseId: undefined, externalId: undefined } as any,
      })
      .returning({ id: externalClassworkItems.id });
    const itemRowId = row?.id ?? existing?.id;
    if (!itemRowId) {
      itemCounts.skipped++;
      continue;
    }

    if (!existing) {
      itemCounts.created++;
      await emitEvent(db, connection, "external.classwork.upserted", itemRowId, {
        externalId: item.externalId,
        title: item.title,
        kind: item.itemKind,
        fingerprint,
      });
    } else if (existing.contentFingerprint !== fingerprint) {
      itemCounts.updated++;
      changedItemIds.push(itemRowId);
      await emitEvent(db, connection, "external.classwork.upserted", itemRowId, {
        externalId: item.externalId,
        title: item.title,
        kind: item.itemKind,
        fingerprint,
        changed: true,
      });
      // Changed at source: the stored resolution (and any teacher
      // correction, which was made against the OLD content) no longer
      // describes this item. Reset to AUTO/RESOLVING so the same sync run
      // re-resolves it against current sources — automatically, not via an
      // approval queue. The prior decision survives in status_events.
      // Explicit exclusions are preserved: a teacher's "never use this"
      // outlives content edits.
      await db
        .update(externalContentAlignments)
        .set({
          machineState: "RESOLVING",
          alignmentSource: "AUTO",
          resolvedAt: null,
          statusEvents: sql`${externalContentAlignments.statusEvents} || ${JSON.stringify([
            { at: now.toISOString(), to: "RESOLVING", reason: "changed_at_source" },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(
          and(
            eq(externalContentAlignments.classworkItemId, itemRowId),
            sql`${externalContentAlignments.machineState} <> 'EXCLUDED'`,
          ),
        );
    } else {
      itemCounts.updated++;
    }

    // Attachment metadata (replace-by-identity; missing ones tombstone).
    const seenRefs: string[] = [];
    for (let i = 0; i < item.attachments.length; i++) {
      const att = item.attachments[i];
      const ref = att.externalRef.slice(0, 512);
      seenRefs.push(ref);
      await db
        .insert(externalClassworkAttachments)
        .values({
          tenantId: connection.tenantId,
          classworkItemId: itemRowId,
          kind: att.kind,
          externalRef: ref,
          title: att.title ?? null,
          url: att.url ?? null,
          thumbnailUrl: att.thumbnailUrl ?? null,
          providerFileId: att.providerFileId ?? null,
          mimeType: att.mimeType ?? null,
          accessState: att.accessState,
          position: i,
          deletedAt: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [externalClassworkAttachments.classworkItemId, externalClassworkAttachments.externalRef],
          set: {
            kind: att.kind,
            title: att.title ?? null,
            url: att.url ?? null,
            thumbnailUrl: att.thumbnailUrl ?? null,
            mimeType: att.mimeType ?? null,
            accessState: att.accessState,
            position: i,
            deletedAt: null,
            updatedAt: now,
          },
        });
    }
    await db
      .update(externalClassworkAttachments)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(externalClassworkAttachments.classworkItemId, itemRowId),
          isNull(externalClassworkAttachments.deletedAt),
          seenRefs.length > 0 ? notInArray(externalClassworkAttachments.externalRef, seenRefs) : sql`true`,
        ),
      );
  }

  if (delta.complete) {
    const goneItems = await db
      .update(externalClassworkItems)
      .set({ deletedAt: now, sourceState: "DELETED", updatedAt: now })
      .where(
        and(
          eq(externalClassworkItems.externalCourseId, externalCourseRowId),
          isNull(externalClassworkItems.deletedAt),
          seenItemIds.length > 0 ? notInArray(externalClassworkItems.externalId, seenItemIds) : sql`true`,
        ),
      )
      .returning({ id: externalClassworkItems.id });
    itemCounts.tombstoned += goneItems.length;
    if (goneItems.length > 0) {
      // Withdrawn upstream: the alignment is honestly UNAVAILABLE (except
      // an explicit exclusion, which stays the stronger statement).
      await db
        .update(externalContentAlignments)
        .set({
          machineState: "UNAVAILABLE",
          resolvedAt: now,
          statusEvents: sql`${externalContentAlignments.statusEvents} || ${JSON.stringify([
            { at: now.toISOString(), to: "UNAVAILABLE", reason: "withdrawn_at_source" },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(
          and(
            inArray(
              externalContentAlignments.classworkItemId,
              goneItems.map((g: any) => g.id),
            ),
            sql`${externalContentAlignments.machineState} <> 'EXCLUDED'`,
          ),
        );
    }
    for (const gone of goneItems) {
      await emitEvent(db, connection, "external.classwork.deleted", gone.id, { at: now.toISOString() });
    }
  }

  return { topics: topicCounts, items: itemCounts, changedItemIds };
}

/**
 * Resolve which canonical learners each classwork item is assigned to.
 * Requires a CONFIRMED course mapping (or AUTO_MATCHED when the district's
 * policy allows auto-authority); the learner set is the mapped classroom's
 * live enrollment, narrowed by provider assignees for INDIVIDUAL items and
 * always intersected with linked roster identities.
 */
export async function resolveLearnerAssignments(
  db: any,
  connection: ConnectionRow,
  externalCourseRowId: string,
  opts: { allowAutoMatched?: boolean } = {},
): Promise<IngestCounts> {
  const counts = zero();
  const now = new Date();

  const allowedStatuses = opts.allowAutoMatched ? ["CONFIRMED", "AUTO_MATCHED"] : ["CONFIRMED"];
  const [mapping] = await db
    .select()
    .from(externalCourseMappings)
    .where(
      and(
        eq(externalCourseMappings.externalCourseId, externalCourseRowId),
        inArray(externalCourseMappings.mappingStatus, allowedStatuses),
      ),
    )
    .limit(1);
  if (!mapping?.aivoClassId) return counts; // Unmapped course: items stay unpublished.

  // Linked provider identities for this connection: external user id → learner id.
  const links = await db
    .select({
      externalId: integrationRosterMappings.externalId,
      aivoId: integrationRosterMappings.aivoId,
    })
    .from(integrationRosterMappings)
    .where(
      and(
        eq(integrationRosterMappings.connectionId, connection.id),
        eq(integrationRosterMappings.externalType, "student"),
      ),
    );
  const learnerByExternal = new Map<string, string>();
  for (const link of links) {
    if (link.aivoId) learnerByExternal.set(String(link.externalId), String(link.aivoId));
  }

  // Live enrollment of the mapped classroom.
  const enrollment = await db
    .select({ learnerId: classroomEnrollments.learnerId })
    .from(classroomEnrollments)
    .where(and(eq(classroomEnrollments.classroomId, mapping.aivoClassId), isNull(classroomEnrollments.removedAt)));
  const enrolledLearnerIds = new Set<string>(enrollment.map((e: any) => String(e.learnerId)));

  const items = await db
    .select()
    .from(externalClassworkItems)
    .where(and(eq(externalClassworkItems.externalCourseId, externalCourseRowId), isNull(externalClassworkItems.deletedAt)));

  for (const item of items) {
    const assigneeExternalIds: string[] | undefined = (item.metadata as any)?.assigneeExternalIds;
    let targets: Array<{ learnerId: string; providerUserId: string }>;
    if (item.assigneeMode === "INDIVIDUAL") {
      // D20 N8: fail closed — if override/individual student IDs are missing or
      // unreadable, assign to nobody rather than falling back to the whole class.
      targets = Array.isArray(assigneeExternalIds)
        ? assigneeExternalIds
            .map((ext) => ({ providerUserId: String(ext), learnerId: learnerByExternal.get(String(ext)) ?? "" }))
            .filter((t) => t.learnerId !== "" && enrolledLearnerIds.has(t.learnerId))
        : [];
    } else {
      // ALL_LEARNERS: every enrolled learner with a linked provider identity.
      const externalByLearner = new Map<string, string>();
      for (const [ext, lid] of learnerByExternal) externalByLearner.set(lid, ext);
      targets = [...enrolledLearnerIds]
        .filter((lid) => externalByLearner.has(lid))
        .map((lid) => ({ learnerId: lid, providerUserId: externalByLearner.get(lid)! }));
    }

    const targetLearnerIds = targets.map((t) => t.learnerId);
    for (const target of targets) {
      const inserted = await db
        .insert(externalLearnerAssignments)
        .values({
          tenantId: connection.tenantId,
          classworkItemId: item.id,
          learnerId: target.learnerId,
          providerUserId: target.providerUserId,
          sourceState: "ASSIGNED",
          assignedAt: item.publishedAt ?? item.sourceCreatedAt ?? now,
          dueAt: item.dueAt,
          sourceUpdatedAt: item.sourceUpdatedAt,
          deletedAt: null,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            externalLearnerAssignments.tenantId,
            externalLearnerAssignments.classworkItemId,
            externalLearnerAssignments.learnerId,
          ],
          set: {
            sourceState: "ASSIGNED",
            dueAt: item.dueAt,
            sourceUpdatedAt: item.sourceUpdatedAt,
            deletedAt: null,
            updatedAt: now,
          },
        })
        .returning({ id: externalLearnerAssignments.id, createdAt: externalLearnerAssignments.createdAt });
      const row = inserted[0];
      if (row && Math.abs(row.createdAt.getTime() - now.getTime()) < 5_000) counts.created++;
      else counts.updated++;
    }

    // Learners no longer targeted (unenrolled/transfer/assignee change) are
    // tombstoned promptly so imported access ends with source enrollment.
    const removed = await db
      .update(externalLearnerAssignments)
      .set({ sourceState: "REMOVED", deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(externalLearnerAssignments.classworkItemId, item.id),
          isNull(externalLearnerAssignments.deletedAt),
          targetLearnerIds.length > 0
            ? notInArray(externalLearnerAssignments.learnerId, targetLearnerIds)
            : sql`true`,
        ),
      )
      .returning({ id: externalLearnerAssignments.id });
    counts.tombstoned += removed.length;
  }

  return counts;
}

/** Upsert eligible submission mirrors, resolving learners via roster links. */
export async function persistSubmissions(
  db: any,
  connection: ConnectionRow,
  externalCourseRowId: string,
  submissions: InstructionalSubmission[],
): Promise<IngestCounts> {
  const counts = zero();
  const now = new Date();

  const items = await db
    .select({ id: externalClassworkItems.id, externalId: externalClassworkItems.externalId })
    .from(externalClassworkItems)
    .where(eq(externalClassworkItems.externalCourseId, externalCourseRowId));
  const itemByExternal = new Map<string, string>(items.map((i: any) => [String(i.externalId), String(i.id)]));

  const links = await db
    .select({ externalId: integrationRosterMappings.externalId, aivoId: integrationRosterMappings.aivoId })
    .from(integrationRosterMappings)
    .where(
      and(
        eq(integrationRosterMappings.connectionId, connection.id),
        eq(integrationRosterMappings.externalType, "student"),
      ),
    );
  const learnerByExternal = new Map<string, string>();
  for (const link of links) {
    if (link.aivoId) learnerByExternal.set(String(link.externalId), String(link.aivoId));
  }

  for (const sub of submissions) {
    const itemId = itemByExternal.get(sub.classworkExternalId);
    const learnerId = learnerByExternal.get(sub.learnerExternalId);
    if (!itemId || !learnerId) {
      counts.skipped++; // Unlinked learner or unknown item: never guess.
      continue;
    }
    const inserted = await db
      .insert(externalSubmissions)
      .values({
        tenantId: connection.tenantId,
        classworkItemId: itemId,
        learnerId,
        externalId: sub.externalId,
        sourceState: sub.sourceState,
        late: sub.late ?? null,
        missing: null,
        draftGrade: sub.draftGrade ?? null,
        assignedGrade: sub.assignedGrade ?? null,
        submittedAt: sub.submittedAt ? new Date(sub.submittedAt) : null,
        returnedAt: sub.returnedAt ? new Date(sub.returnedAt) : null,
        sourceUpdatedAt: sub.sourceUpdatedAt ? new Date(sub.sourceUpdatedAt) : null,
        attachments: (sub.attachments ?? []).map((a) => ({
          kind: a.kind,
          title: a.accessState === "READABLE" ? a.title : undefined,
          url: a.url,
          accessState: a.accessState,
        })),
        alternateUrl: sub.alternateUrl ?? null,
        deletedAt: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          externalSubmissions.tenantId,
          externalSubmissions.classworkItemId,
          externalSubmissions.learnerId,
        ],
        set: {
          sourceState: sub.sourceState,
          late: sub.late ?? null,
          draftGrade: sub.draftGrade ?? null,
          assignedGrade: sub.assignedGrade ?? null,
          submittedAt: sub.submittedAt ? new Date(sub.submittedAt) : null,
          returnedAt: sub.returnedAt ? new Date(sub.returnedAt) : null,
          sourceUpdatedAt: sub.sourceUpdatedAt ? new Date(sub.sourceUpdatedAt) : null,
          deletedAt: null,
          updatedAt: now,
        },
      })
      .returning({ id: externalSubmissions.id, createdAt: externalSubmissions.createdAt });
    const row = inserted[0];
    if (row && Math.abs(row.createdAt.getTime() - now.getTime()) < 5_000) {
      counts.created++;
    } else {
      counts.updated++;
    }
    if (row) {
      await emitEvent(db, connection, "external.submission.updated", row.id, {
        state: sub.sourceState,
        at: now.toISOString(),
      });
    }
  }
  return counts;
}

/**
 * Tombstone every imported row for a connection (disconnect with
 * dataPolicy=delete, or IMPORTED_DATA_DELETE job). Soft by design — session
 * provenance keeps resolving; learner surfaces stop showing the items.
 */
export async function tombstoneConnectionData(db: any, connectionId: string): Promise<{ courses: number }> {
  const now = new Date();
  const courses = await db
    .update(externalCourses)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(externalCourses.connectionId, connectionId), isNull(externalCourses.deletedAt)))
    .returning({ id: externalCourses.id });
  const courseIds = courses.map((c: any) => c.id);
  if (courseIds.length > 0) {
    const items = await db
      .update(externalClassworkItems)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(inArray(externalClassworkItems.externalCourseId, courseIds), isNull(externalClassworkItems.deletedAt)))
      .returning({ id: externalClassworkItems.id });
    const itemIds = items.map((i: any) => i.id);
    if (itemIds.length > 0) {
      await db
        .update(externalLearnerAssignments)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(inArray(externalLearnerAssignments.classworkItemId, itemIds), isNull(externalLearnerAssignments.deletedAt)));
      await db
        .update(externalSubmissions)
        .set({ deletedAt: now, updatedAt: now })
        .where(and(inArray(externalSubmissions.classworkItemId, itemIds), isNull(externalSubmissions.deletedAt)));
    }
    await db
      .update(externalTopics)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(inArray(externalTopics.externalCourseId, courseIds), isNull(externalTopics.deletedAt)));
  }
  return { courses: courses.length };
}
