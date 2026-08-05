/**
 * Classroom Sync — canonical HTTP surface (ADR 0044).
 *
 * ONE API for every client: district/school admin management, teacher
 * review, the learner classwork feed, and the parent read-only view. Web
 * and mobile both consume these routes through the BFF — no client talks to
 * a provider directly and no client ever receives provider credentials.
 *
 * Authorization model (wire roles from @aivo/security JWTs):
 *   admin routes    PLATFORM_ADMIN | DISTRICT_ADMIN (tenant-scoped);
 *                   SCHOOL_ADMIN gets read + mapping on its own school
 *   teacher routes  TEACHER — only courses mapped to classrooms they teach
 *   learner routes  LEARNER (own data), guardians, staff — all tenant-scoped
 *   parent routes   PARENT | CAREGIVER via learners.parent_id ownership
 *
 * Everything is gated on the classroomSync enterprise flag (uniform 409
 * feature_disabled while off), except imported-data deletion, which stays
 * available so operators can always unwind.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import { audited } from "@aivo/audit-client";
import {
  classroomEnrollments,
  classrooms,
  externalClassworkAttachments,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
  externalCourses,
  externalLearnerAssignments,
  externalSubmissions,
  integrationConnections,
  integrationEventDedup,
  integrationNotificationRegistrations,
  integrationRosterMappings,
  integrationSyncCursors,
  integrationSyncLogs,
  learnerInstructionalQueue,
  learners,
} from "@aivo/db";
import { requireFeature, isFeatureEnabled } from "../lib/feature-gate.js";
import { decryptConnectionCredentials } from "../lib/credentials.js";
import { getInstructionalConnector } from "../instructional/registry.js";
import { catalogCapabilities, resolveCapabilities } from "../instructional/capabilities.js";
import { reviewAlignment, type ReviewAction } from "../instructional/alignment.js";
import { rebuildQueuesForCourse } from "../instructional/focus.js";
import { resolveLearnerAssignments } from "../instructional/ingest.js";
import { runInstructionalJob } from "../instructional/sync-runner.js";
import { InMemorySyncQueue, type SyncQueue, type SyncJobType } from "../queue/retry.js";
import {
  bulkAcceptSchema,
  bulkReviewSchema,
  connectionHealthSchema,
  deleteImportedDataSchema,
  getCapabilitiesSchema,
  googlePushSchema,
  itemLearnersSchema,
  learnerFeedSchema,
  learnerItemDetailSchema,
  learnerItemStateSchema,
  listCoursesSchema,
  listProvidersSchema,
  mappingActionSchema,
  parentClassworkSchema,
  reviewAlignmentSchema,
  teacherCoursesSchema,
  teacherItemDetailSchema,
  teacherItemsSchema,
  triggerDiscoverySchema,
  triggerSyncSchema,
  updatePolicySchema,
} from "./classroom-sync-schemas.js";

const ADMIN_ROLES = ["PLATFORM_ADMIN", "DISTRICT_ADMIN"];
const SCHOOL_ROLES = [...ADMIN_ROLES, "SCHOOL_ADMIN"];

type AnyReq = any;
type AnyReply = any;

async function requireRole(req: AnyReq, reply: AnyReply, roles: string[]): Promise<any | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    if (!roles.includes(String(payload.role))) {
      reply.status(403).send({ error: "Insufficient role" });
      return null;
    }
    return payload;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
}

function tenantOf(user: any): string {
  return String(user.tenantId ?? "");
}

function isPlatform(user: any): boolean {
  return user.role === "PLATFORM_ADMIN";
}

async function loadConnection(db: any, user: any, connectionId: string) {
  const [connection] = await db
    .select()
    .from(integrationConnections)
    .where(eq(integrationConnections.id, connectionId))
    .limit(1);
  if (!connection) return null;
  if (!isPlatform(user) && connection.tenantId !== tenantOf(user)) return null;
  return connection;
}

/** Serialize an item + attachments with the ACCESS_RESTRICTED contract applied. */
function serializeAttachment(att: any) {
  const restricted = att.accessState === "ACCESS_RESTRICTED";
  return {
    id: att.id,
    kind: att.kind,
    // Restricted attachments render a generic label; the provider link (the
    // authorized way in) is preserved, the withheld title is not.
    title: restricted ? null : att.title,
    url: att.url,
    thumbnailUrl: restricted ? null : att.thumbnailUrl,
    mimeType: restricted ? null : att.mimeType,
    accessState: att.accessState,
    position: att.position,
  };
}

/** Re-derive learner targeting + queues for one course after a link change. */
async function resolveLearnerAssignmentsForCourse(
  db: any,
  connection: any,
  externalCourseRowId: string,
  allowAutoMatched: boolean,
): Promise<void> {
  await resolveLearnerAssignments(
    db,
    {
      id: connection.id,
      tenantId: connection.tenantId,
      connectorId: connection.connectorId,
      config: connection.config ?? {},
    },
    externalCourseRowId,
    { allowAutoMatched },
  );
  await rebuildQueuesForCourse(db, connection.tenantId, externalCourseRowId);
}

function serializeItem(item: any, course: any, alignment: any | null) {
  return {
    id: item.id,
    provider: item.provider,
    course: course
      ? { id: course.id, externalId: course.externalId, name: course.name, alternateUrl: course.alternateUrl }
      : null,
    externalId: item.externalId,
    itemKind: item.itemKind,
    title: item.title,
    description: item.description,
    sourceState: item.sourceState,
    assigneeMode: item.assigneeMode,
    scheduledAt: item.scheduledAt,
    publishedAt: item.publishedAt,
    availableAt: item.availableAt,
    dueAt: item.dueAt,
    maxPoints: item.maxPoints,
    alternateUrl: item.alternateUrl,
    sourceUpdatedAt: item.sourceUpdatedAt,
    contentFingerprint: item.contentFingerprint,
    deletedAt: item.deletedAt,
    alignment: alignment
      ? {
          id: alignment.id,
          subject: alignment.subject,
          curriculumVersionId: alignment.curriculumVersionId,
          unitId: alignment.unitId,
          objectiveIds: alignment.objectiveIds,
          standardIds: alignment.standardIds,
          alignmentSource: alignment.alignmentSource,
          confidence: alignment.confidence,
          rationale: alignment.rationale,
          reviewStatus: alignment.reviewStatus,
          reviewedAt: alignment.reviewedAt,
          pinnedAt: alignment.pinnedAt,
        }
      : null,
  };
}

export function registerClassroomSyncRoutes(
  app: FastifyInstance,
  db: any,
  queue: SyncQueue | null = null,
) {
  const gate = requireFeature("classroomSync");

  async function enqueueOrRun(
    connection: any,
    type: SyncJobType,
    reply: AnyReply,
    user: any,
    externalCourseRowId?: string,
  ) {
    const durable = queue !== null && !(queue instanceof InMemorySyncQueue);
    const [syncLog] = await db
      .insert(integrationSyncLogs)
      .values({
        connectionId: connection.id,
        syncType: type,
        status: durable ? "pending" : "running",
        triggeredBy: user.sub || user.userId,
      })
      .returning();
    if (durable) {
      try {
        await queue!.enqueue({
          type,
          tenantId: connection.tenantId,
          connectorId: connection.connectorId,
          syncLogId: syncLog.id,
          externalCourseRowId,
          attempt: 1,
        });
      } catch (err: any) {
        await db
          .update(integrationSyncLogs)
          .set({ status: "failed", errors: [`enqueue failed: ${err?.message ?? err}`], completedAt: new Date() })
          .where(eq(integrationSyncLogs.id, syncLog.id));
        return reply.code(503).send({ error: "sync queue unavailable — request not accepted" });
      }
      return { status: "queued", syncId: syncLog.id };
    }
    // Dev/test in-process execution (same code path the worker runs).
    const started = Date.now();
    const result = await runInstructionalJob(db, connection, { type: type as any, externalCourseRowId }, { syncLogId: syncLog.id });
    await db
      .update(integrationSyncLogs)
      .set({
        status: result.status === "skipped" ? "completed" : result.status,
        recordsSynced: Object.values(result.counts).reduce((a, b) => a + b, 0),
        recordsFailed: result.errors.length,
        errors: result.errors,
        details: { domain: type, counts: result.counts, skipped: result.status === "skipped" },
        completedAt: new Date(),
        durationMs: Date.now() - started,
      })
      .where(eq(integrationSyncLogs.id, syncLog.id));
    return { status: result.status, syncId: syncLog.id, counts: result.counts, errors: result.errors };
  }

  // ── Provider catalog truth ───────────────────────────────────────────────

  app.get("/api/classroom-sync/providers", { schema: listProvidersSchema }, async () => {
    // Static catalog claims are derived from the adapters themselves so
    // marketing copy can never outrun the code.
    const providers = ["google_classroom", "canvas_lms", "schoology"].map((id) => {
      const connector = getInstructionalConnector(id);
      return {
        id,
        instructional: connector !== null,
        capabilities: connector ? catalogCapabilities(connector) : [],
      };
    });
    return { providers };
  });

  // ── Admin: capabilities / courses / mappings / policy / sync / health ────

  app.get("/api/classroom-sync/connections/:connectionId/capabilities", { schema: getCapabilitiesSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, SCHOOL_ROLES);
    if (!user) return;
    const connection = await loadConnection(db, user, req.params.connectionId);
    if (!connection) return reply.code(404).send({ error: "Connection not found" });
    const connector = getInstructionalConnector(connection.connectorId);
    if (!connector) {
      return { connectionId: connection.id, provider: connection.connectorId, rosterOnly: true, capabilities: [] };
    }
    const ctx = {
      tenantId: connection.tenantId,
      connectionId: connection.id,
      credentials: decryptConnectionCredentials(connection.credentials) as Record<string, unknown>,
      config: (connection.config ?? {}) as Record<string, unknown>,
    };
    const probe = await connector.probe(ctx);
    const capabilities = resolveCapabilities({ connector, ctx, connectionStatus: connection.status, probe });
    return { connectionId: connection.id, provider: connection.connectorId, rosterOnly: false, probe, capabilities };
  });

  app.post(
    "/api/classroom-sync/connections/:connectionId/discover",
    {
      schema: triggerDiscoverySchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.discovery_triggered", {
        entityType: "connection",
        entityId: (r: AnyReq) => r.params?.connectionId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ADMIN_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });
      return enqueueOrRun(connection, "instructional.discovery", reply, user);
    },
  );

  app.get("/api/classroom-sync/connections/:connectionId/courses", { schema: listCoursesSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, SCHOOL_ROLES);
    if (!user) return;
    const connection = await loadConnection(db, user, req.params.connectionId);
    if (!connection) return reply.code(404).send({ error: "Connection not found" });
    const { state, q } = req.query as { state?: string; q?: string };
    const courses = await db
      .select()
      .from(externalCourses)
      .where(and(eq(externalCourses.connectionId, connection.id), isNull(externalCourses.deletedAt)))
      .orderBy(desc(externalCourses.lastSeenAt));
    const mappings = await db
      .select()
      .from(externalCourseMappings)
      .where(
        inArray(
          externalCourseMappings.externalCourseId,
          courses.map((c: any) => c.id),
        ),
      );
    const byCourse = new Map<string, any[]>();
    for (const m of mappings) {
      const list = byCourse.get(String(m.externalCourseId)) ?? [];
      list.push(m);
      byCourse.set(String(m.externalCourseId), list);
    }
    let rows = courses.map((c: any) => ({
      ...c,
      mappings: (byCourse.get(String(c.id)) ?? []).map((m: any) => ({
        id: m.id,
        aivoClassId: m.aivoClassId,
        schoolId: m.schoolId,
        mappingStatus: m.mappingStatus,
        confidence: m.confidence,
        matchReason: m.matchReason,
        mappedBy: m.mappedBy,
        mappedAt: m.mappedAt,
      })),
    }));
    if (state) rows = rows.filter((r: any) => r.state === state);
    if (q) {
      const needle = String(q).toLowerCase();
      rows = rows.filter((r: any) => `${r.name} ${r.section ?? ""}`.toLowerCase().includes(needle));
    }
    return { connectionId: connection.id, courses: rows };
  });

  app.post(
    "/api/classroom-sync/mappings/:mappingId/confirm",
    {
      schema: mappingActionSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.mapping_confirmed", {
        entityType: "external_course_mapping",
        entityId: (r: AnyReq) => r.params?.mappingId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, SCHOOL_ROLES);
      if (!user) return;
      const now = new Date();
      const [mapping] = await db
        .select()
        .from(externalCourseMappings)
        .where(eq(externalCourseMappings.id, req.params.mappingId))
        .limit(1);
      if (!mapping || (!isPlatform(user) && mapping.tenantId !== tenantOf(user))) {
        return reply.code(404).send({ error: "Mapping not found" });
      }
      const body = (req.body ?? {}) as { aivoClassId?: string };
      const [updated] = await db
        .update(externalCourseMappings)
        .set({
          mappingStatus: "CONFIRMED",
          ...(body.aivoClassId ? { aivoClassId: body.aivoClassId } : {}),
          mappedBy: user.sub || user.userId,
          mappedAt: now,
          statusEvents: sql`${externalCourseMappings.statusEvents} || ${JSON.stringify([
            { at: now.toISOString(), from: mapping.mappingStatus, to: "CONFIRMED", actorId: user.sub ?? null },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(eq(externalCourseMappings.id, mapping.id))
        .returning();
      // Sibling candidate rows for the same course are ignored — one class
      // holds instructional authority per course.
      await db
        .update(externalCourseMappings)
        .set({ mappingStatus: "IGNORED", updatedAt: now })
        .where(
          and(
            eq(externalCourseMappings.externalCourseId, mapping.externalCourseId),
            inArray(externalCourseMappings.mappingStatus, ["PENDING", "AUTO_MATCHED", "CONFLICT"]),
            sql`${externalCourseMappings.id} <> ${mapping.id}`,
          ),
        );
      return { mapping: updated };
    },
  );

  app.post(
    "/api/classroom-sync/mappings/:mappingId/ignore",
    {
      schema: mappingActionSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.mapping_ignored", {
        entityType: "external_course_mapping",
        entityId: (r: AnyReq) => r.params?.mappingId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, SCHOOL_ROLES);
      if (!user) return;
      const now = new Date();
      const [mapping] = await db
        .select()
        .from(externalCourseMappings)
        .where(eq(externalCourseMappings.id, req.params.mappingId))
        .limit(1);
      if (!mapping || (!isPlatform(user) && mapping.tenantId !== tenantOf(user))) {
        return reply.code(404).send({ error: "Mapping not found" });
      }
      const [updated] = await db
        .update(externalCourseMappings)
        .set({
          mappingStatus: "IGNORED",
          mappedBy: user.sub || user.userId,
          mappedAt: now,
          statusEvents: sql`${externalCourseMappings.statusEvents} || ${JSON.stringify([
            { at: now.toISOString(), from: mapping.mappingStatus, to: "IGNORED", actorId: user.sub ?? null },
          ])}::jsonb`,
          updatedAt: now,
        })
        .where(eq(externalCourseMappings.id, mapping.id))
        .returning();
      return { mapping: updated };
    },
  );

  app.post(
    "/api/classroom-sync/connections/:connectionId/mappings/bulk-accept",
    {
      schema: bulkAcceptSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.mappings_bulk_accepted", {
        entityType: "connection",
        entityId: (r: AnyReq) => r.params?.connectionId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ADMIN_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });
      const now = new Date();
      // Accept every unambiguous AUTO_MATCHED suggestion; CONFLICT rows are
      // untouched — nothing auto-resolves ambiguity.
      const candidates = await db
        .select({ mapping: externalCourseMappings })
        .from(externalCourseMappings)
        .innerJoin(externalCourses, eq(externalCourseMappings.externalCourseId, externalCourses.id))
        .where(
          and(
            eq(externalCourses.connectionId, connection.id),
            eq(externalCourseMappings.mappingStatus, "AUTO_MATCHED"),
          ),
        );
      const accepted: string[] = [];
      const failed: Array<{ id: string; reason: string }> = [];
      for (const { mapping } of candidates) {
        try {
          await db
            .update(externalCourseMappings)
            .set({
              mappingStatus: "CONFIRMED",
              mappedBy: user.sub || user.userId,
              mappedAt: now,
              statusEvents: sql`${externalCourseMappings.statusEvents} || ${JSON.stringify([
                { at: now.toISOString(), from: "AUTO_MATCHED", to: "CONFIRMED", actorId: user.sub ?? null, bulk: true },
              ])}::jsonb`,
              updatedAt: now,
            })
            .where(eq(externalCourseMappings.id, mapping.id));
          accepted.push(String(mapping.id));
        } catch (err: any) {
          failed.push({ id: String(mapping.id), reason: String(err?.message ?? err) });
        }
      }
      return { accepted, failed };
    },
  );

  app.put(
    "/api/classroom-sync/connections/:connectionId/policy",
    {
      schema: updatePolicySchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.policy_updated", {
        entityType: "connection",
        entityId: (r: AnyReq) => r.params?.connectionId ?? "",
        detailsAllowlist: ["syncMode"],
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ADMIN_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });
      const body = (req.body ?? {}) as {
        syncMode?: string;
        reviewPolicy?: { autoApprove?: boolean; autoApproveThreshold?: number; autoMatchedIsAuthoritative?: boolean };
        includeArchivedCourses?: boolean;
      };
      if (body.syncMode && !["roster", "classwork", "classwork_submissions"].includes(body.syncMode)) {
        return reply.code(400).send({ error: "syncMode must be roster | classwork | classwork_submissions" });
      }
      const threshold = body.reviewPolicy?.autoApproveThreshold;
      if (threshold !== undefined && (typeof threshold !== "number" || threshold < 0.5 || threshold > 1)) {
        return reply.code(400).send({ error: "autoApproveThreshold must be between 0.5 and 1" });
      }
      const config = {
        ...((connection.config as object) ?? {}),
        ...(body.syncMode ? { syncMode: body.syncMode } : {}),
        ...(body.includeArchivedCourses !== undefined ? { includeArchivedCourses: body.includeArchivedCourses } : {}),
        ...(body.reviewPolicy
          ? { reviewPolicy: { ...(connection.config as any)?.reviewPolicy, ...body.reviewPolicy } }
          : {}),
      };
      const [updated] = await db
        .update(integrationConnections)
        .set({ config, updatedAt: new Date() })
        .where(eq(integrationConnections.id, connection.id))
        .returning();
      const { credentials: _c, ...safe } = updated;
      return { connection: safe };
    },
  );

  app.post(
    "/api/classroom-sync/connections/:connectionId/sync",
    {
      schema: triggerSyncSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.sync_triggered", {
        entityType: "connection",
        entityId: (r: AnyReq) => r.params?.connectionId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ADMIN_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });
      const body = (req.body ?? {}) as { domain?: string; externalCourseRowId?: string };
      const domain = body.domain ?? "instructional.full";
      const allowed: SyncJobType[] = [
        "instructional.full",
        "instructional.delta",
        "instructional.submissions",
        "instructional.reconcile",
        "instructional.notifications",
      ];
      if (!allowed.includes(domain as SyncJobType)) {
        return reply.code(400).send({ error: `domain must be one of ${allowed.join(", ")}` });
      }
      return enqueueOrRun(connection, domain as SyncJobType, reply, user, body.externalCourseRowId);
    },
  );

  app.get("/api/classroom-sync/connections/:connectionId/health", { schema: connectionHealthSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, SCHOOL_ROLES);
    if (!user) return;
    const connection = await loadConnection(db, user, req.params.connectionId);
    if (!connection) return reply.code(404).send({ error: "Connection not found" });

    const cursors = await db
      .select()
      .from(integrationSyncCursors)
      .where(eq(integrationSyncCursors.connectionId, connection.id));
    const registrations = await db
      .select()
      .from(integrationNotificationRegistrations)
      .where(
        and(
          eq(integrationNotificationRegistrations.connectionId, connection.id),
          isNull(integrationNotificationRegistrations.deletedAt),
        ),
      );
    const [counts] = await db
      .select({
        courses: sql<number>`count(distinct ${externalCourses.id})`,
        mapped: sql<number>`count(distinct ${externalCourseMappings.externalCourseId}) filter (where ${externalCourseMappings.mappingStatus} = 'CONFIRMED')`,
      })
      .from(externalCourses)
      .leftJoin(externalCourseMappings, eq(externalCourseMappings.externalCourseId, externalCourses.id))
      .where(and(eq(externalCourses.connectionId, connection.id), isNull(externalCourses.deletedAt)));
    const [itemCount] = await db
      .select({ items: sql<number>`count(*)` })
      .from(externalClassworkItems)
      .where(and(eq(externalClassworkItems.connectionId, connection.id), isNull(externalClassworkItems.deletedAt)));
    const [reviewBacklog] = await db
      .select({ pending: sql<number>`count(*)` })
      .from(externalContentAlignments)
      .innerJoin(externalClassworkItems, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
      .where(
        and(
          eq(externalClassworkItems.connectionId, connection.id),
          eq(externalContentAlignments.reviewStatus, "PENDING"),
        ),
      );
    const lastSyncs = await db
      .select()
      .from(integrationSyncLogs)
      .where(eq(integrationSyncLogs.connectionId, connection.id))
      .orderBy(desc(integrationSyncLogs.startedAt))
      .limit(10);

    const lastSuccess = lastSyncs.find((l: any) => l.status === "completed" || l.status === "partial");
    const staleHours = lastSuccess?.completedAt
      ? Math.floor((Date.now() - new Date(lastSuccess.completedAt).getTime()) / 3600_000)
      : null;
    return {
      connectionId: connection.id,
      provider: connection.connectorId,
      status: connection.status,
      syncMode: (connection.config as any)?.syncMode ?? "roster",
      courses: Number(counts?.courses ?? 0),
      mappedCourses: Number(counts?.mapped ?? 0),
      items: Number(itemCount?.items ?? 0),
      reviewBacklog: Number(reviewBacklog?.pending ?? 0),
      lastSuccessAt: lastSuccess?.completedAt ?? null,
      staleHours,
      cursors: cursors.map((c: any) => ({
        resourceType: c.resourceType,
        courseKey: c.courseKey,
        status: c.status,
        lastIncrementalSyncAt: c.lastIncrementalSyncAt,
        lastFullReconciliationAt: c.lastFullReconciliationAt,
        lastError: c.lastError,
      })),
      notificationRegistrations: registrations.map((r: any) => ({
        courseKey: r.courseKey,
        feedType: r.feedType,
        status: r.status,
        expiresAt: r.expiresAt,
        renewalAttempts: r.renewalAttempts,
        lastNotificationAt: r.lastNotificationAt,
      })),
      recentRuns: lastSyncs.map((l: any) => ({
        id: l.id,
        syncType: l.syncType,
        status: l.status,
        recordsSynced: l.recordsSynced,
        recordsFailed: l.recordsFailed,
        startedAt: l.startedAt,
        completedAt: l.completedAt,
        durationMs: l.durationMs,
        details: l.details,
        errors: l.errors,
      })),
    };
  });

  app.delete(
    "/api/classroom-sync/connections/:connectionId/data",
    {
      schema: deleteImportedDataSchema,
      // Deliberately NOT flag-gated: operators can always unwind imports.
      ...audited("integration.classroom_sync.imported_data_deleted", {
        entityType: "connection",
        entityId: (r: AnyReq) => r.params?.connectionId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ADMIN_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });
      return enqueueOrRun(connection, "instructional.delete", reply, user);
    },
  );

  // ── Teacher review surface ───────────────────────────────────────────────

  async function teacherClassrooms(user: any): Promise<Map<string, any>> {
    const rows = await db
      .select()
      .from(classrooms)
      .where(eq(classrooms.teacherId, String(user.sub ?? user.userId ?? "")));
    return new Map(rows.map((c: any) => [String(c.id), c]));
  }

  app.get("/api/classroom-sync/teacher/courses", { schema: teacherCoursesSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
    if (!user) return;
    const myClassrooms = await teacherClassrooms(user);
    if (myClassrooms.size === 0) return { courses: [] };
    const rows = await db
      .select({ course: externalCourses, mapping: externalCourseMappings })
      .from(externalCourseMappings)
      .innerJoin(externalCourses, eq(externalCourseMappings.externalCourseId, externalCourses.id))
      .where(
        and(
          inArray(externalCourseMappings.aivoClassId, [...myClassrooms.keys()]),
          inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
          isNull(externalCourses.deletedAt),
        ),
      );
    const courses = [];
    for (const { course, mapping } of rows) {
      const [pendingCount] = await db
        .select({ n: sql<number>`count(*)` })
        .from(externalContentAlignments)
        .innerJoin(externalClassworkItems, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
        .where(
          and(
            eq(externalClassworkItems.externalCourseId, course.id),
            eq(externalContentAlignments.reviewStatus, "PENDING"),
            isNull(externalClassworkItems.deletedAt),
          ),
        );
      courses.push({
        id: course.id,
        externalId: course.externalId,
        provider: course.provider,
        name: course.name,
        section: course.section,
        alternateUrl: course.alternateUrl,
        state: course.state,
        lastSeenAt: course.lastSeenAt,
        mappingStatus: mapping.mappingStatus,
        aivoClassId: mapping.aivoClassId,
        aivoClassName: myClassrooms.get(String(mapping.aivoClassId))?.name ?? null,
        pendingReview: Number(pendingCount?.n ?? 0),
      });
    }
    return { courses };
  });

  app.get("/api/classroom-sync/teacher/items", { schema: teacherItemsSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
    if (!user) return;
    const { courseId, filter } = req.query as { courseId?: string; filter?: string };
    const myClassrooms = await teacherClassrooms(user);
    const mappingRows = await db
      .select()
      .from(externalCourseMappings)
      .where(
        and(
          user.role === "TEACHER"
            ? inArray(externalCourseMappings.aivoClassId, myClassrooms.size > 0 ? [...myClassrooms.keys()] : ["00000000-0000-0000-0000-000000000000"])
            : eq(externalCourseMappings.tenantId, tenantOf(user)),
          inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
        ),
      );
    let courseRowIds = mappingRows.map((m: any) => String(m.externalCourseId));
    if (courseId) courseRowIds = courseRowIds.filter((id: string) => id === courseId);
    if (courseRowIds.length === 0) return { items: [] };

    const rows = await db
      .select({
        item: externalClassworkItems,
        course: externalCourses,
        alignment: externalContentAlignments,
      })
      .from(externalClassworkItems)
      .innerJoin(externalCourses, eq(externalClassworkItems.externalCourseId, externalCourses.id))
      .leftJoin(externalContentAlignments, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
      .where(inArray(externalClassworkItems.externalCourseId, courseRowIds))
      .orderBy(desc(externalClassworkItems.sourceUpdatedAt));

    let items = rows.map(({ item, course, alignment }: any) => serializeItem(item, course, alignment));
    if (filter === "pending") items = items.filter((i: any) => i.alignment?.reviewStatus === "PENDING" && !i.deletedAt);
    if (filter === "approved") items = items.filter((i: any) => ["APPROVED", "EDITED"].includes(i.alignment?.reviewStatus));
    if (filter === "conflicts") items = items.filter((i: any) => i.alignment?.reviewStatus === "REJECTED");
    if (filter === "deleted") items = items.filter((i: any) => i.deletedAt);
    if (filter === "supplemental") items = items.filter((i: any) => i.alignment?.reviewStatus === "SUPPLEMENTAL");
    return { items };
  });

  app.get("/api/classroom-sync/teacher/items/:itemId", { schema: teacherItemDetailSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
    if (!user) return;
    const [row] = await db
      .select({ item: externalClassworkItems, course: externalCourses, alignment: externalContentAlignments })
      .from(externalClassworkItems)
      .innerJoin(externalCourses, eq(externalClassworkItems.externalCourseId, externalCourses.id))
      .leftJoin(externalContentAlignments, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
      .where(eq(externalClassworkItems.id, req.params.itemId))
      .limit(1);
    if (!row || (!isPlatform(user) && row.item.tenantId !== tenantOf(user))) {
      return reply.code(404).send({ error: "Item not found" });
    }
    if (user.role === "TEACHER") {
      const myClassrooms = await teacherClassrooms(user);
      const [mapping] = await db
        .select()
        .from(externalCourseMappings)
        .where(
          and(
            eq(externalCourseMappings.externalCourseId, row.item.externalCourseId),
            inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
          ),
        )
        .limit(1);
      if (!mapping?.aivoClassId || !myClassrooms.has(String(mapping.aivoClassId))) {
        return reply.code(404).send({ error: "Item not found" });
      }
    }
    const attachments = await db
      .select()
      .from(externalClassworkAttachments)
      .where(and(eq(externalClassworkAttachments.classworkItemId, row.item.id), isNull(externalClassworkAttachments.deletedAt)));
    return {
      item: {
        ...serializeItem(row.item, row.course, row.alignment),
        attachments: attachments.map(serializeAttachment),
      },
    };
  });

  app.post(
    "/api/classroom-sync/teacher/alignments/:alignmentId/review",
    {
      schema: reviewAlignmentSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.alignment_reviewed", {
        entityType: "external_content_alignment",
        entityId: (r: AnyReq) => r.params?.alignmentId ?? "",
        detailsAllowlist: ["action"],
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
      if (!user) return;
      const body = (req.body ?? {}) as { action?: ReviewAction; edit?: any; note?: string };
      const actions: ReviewAction[] = ["approve", "edit", "reject", "supplemental", "ignore", "pin", "unpin"];
      if (!body.action || !actions.includes(body.action)) {
        return reply.code(400).send({ error: `action must be one of ${actions.join(", ")}` });
      }
      const updated = await reviewAlignment(db, tenantOf(user), req.params.alignmentId, {
        action: body.action,
        reviewerId: String(user.sub ?? user.userId ?? ""),
        edit: body.edit,
        note: body.note,
      });
      if (!updated) return reply.code(404).send({ error: "Alignment not found" });
      // Review changes what learners see: rebuild the touched course's queues.
      const [item] = await db
        .select({ externalCourseId: externalClassworkItems.externalCourseId, tenantId: externalClassworkItems.tenantId })
        .from(externalClassworkItems)
        .where(eq(externalClassworkItems.id, (updated as any).classworkItemId))
        .limit(1);
      if (item) await rebuildQueuesForCourse(db, String(item.tenantId), String(item.externalCourseId));
      return { alignment: updated };
    },
  );

  app.post(
    "/api/classroom-sync/teacher/alignments/bulk-review",
    {
      schema: bulkReviewSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.alignments_bulk_reviewed", {
        entityType: "external_content_alignment",
        entityId: () => "bulk",
        detailsAllowlist: ["action"],
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
      if (!user) return;
      const body = (req.body ?? {}) as { alignmentIds?: string[]; action?: ReviewAction; note?: string };
      if (!Array.isArray(body.alignmentIds) || body.alignmentIds.length === 0 || body.alignmentIds.length > 100) {
        return reply.code(400).send({ error: "alignmentIds must contain 1–100 ids" });
      }
      if (!body.action || !["approve", "supplemental", "ignore", "reject"].includes(body.action)) {
        return reply.code(400).send({ error: "bulk action must be approve | supplemental | ignore | reject" });
      }
      const succeeded: string[] = [];
      const failed: Array<{ id: string; reason: string }> = [];
      const touchedCourses = new Map<string, string>();
      for (const id of body.alignmentIds) {
        try {
          const updated = await reviewAlignment(db, tenantOf(user), id, {
            action: body.action,
            reviewerId: String(user.sub ?? user.userId ?? ""),
            note: body.note,
          });
          if (!updated) {
            failed.push({ id, reason: "not_found" });
            continue;
          }
          succeeded.push(id);
          const [item] = await db
            .select({ externalCourseId: externalClassworkItems.externalCourseId, tenantId: externalClassworkItems.tenantId })
            .from(externalClassworkItems)
            .where(eq(externalClassworkItems.id, (updated as any).classworkItemId))
            .limit(1);
          if (item) touchedCourses.set(String(item.externalCourseId), String(item.tenantId));
        } catch (err: any) {
          failed.push({ id, reason: String(err?.message ?? err) });
        }
      }
      for (const [courseId, tenantId] of touchedCourses) {
        await rebuildQueuesForCourse(db, tenantId, courseId);
      }
      return { succeeded, failed };
    },
  );

  app.get("/api/classroom-sync/teacher/items/:itemId/learners", { schema: itemLearnersSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
    if (!user) return;
    const [item] = await db
      .select()
      .from(externalClassworkItems)
      .where(eq(externalClassworkItems.id, req.params.itemId))
      .limit(1);
    if (!item || (!isPlatform(user) && item.tenantId !== tenantOf(user))) {
      return reply.code(404).send({ error: "Item not found" });
    }
    const assignments = await db
      .select({
        assignment: externalLearnerAssignments,
        learner: learners,
        submission: externalSubmissions,
        queueEntry: learnerInstructionalQueue,
      })
      .from(externalLearnerAssignments)
      .innerJoin(learners, eq(externalLearnerAssignments.learnerId, learners.id))
      .leftJoin(
        externalSubmissions,
        and(
          eq(externalSubmissions.classworkItemId, externalLearnerAssignments.classworkItemId),
          eq(externalSubmissions.learnerId, externalLearnerAssignments.learnerId),
        ),
      )
      .leftJoin(
        learnerInstructionalQueue,
        and(
          eq(learnerInstructionalQueue.itemKey, sql`${externalLearnerAssignments.classworkItemId}::text`),
          eq(learnerInstructionalQueue.learnerId, externalLearnerAssignments.learnerId),
        ),
      )
      .where(and(eq(externalLearnerAssignments.classworkItemId, item.id), isNull(externalLearnerAssignments.deletedAt)));
    return {
      learners: assignments.map(({ assignment, learner, submission, queueEntry }: any) => ({
        learnerId: learner.id,
        name: learner.name,
        received: assignment.sourceState === "ASSIGNED",
        linkState: "LINKED",
        dueAt: assignment.dueAt,
        // Source-truth and AIVO practice are separate statuses, never merged.
        sourceStatus: submission ? submission.sourceState : null,
        practiceStatus: queueEntry?.state ?? "NOT_STARTED",
      })),
    };
  });

  // ── Learner feed ─────────────────────────────────────────────────────────

  async function authorizeLearnerRead(req: AnyReq, reply: AnyReply, learnerId: string): Promise<{ user: any; learner: any } | null> {
    const user = await requireRole(req, reply, ["LEARNER", "PARENT", "CAREGIVER", "TEACHER", ...SCHOOL_ROLES]);
    if (!user) return null;
    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
    if (!learner) {
      reply.code(404).send({ error: "Learner not found" });
      return null;
    }
    if (!isPlatform(user) && String(learner.tenantId) !== tenantOf(user)) {
      reply.code(404).send({ error: "Learner not found" });
      return null;
    }
    const uid = String(user.sub ?? user.userId ?? "");
    if (user.role === "LEARNER" && String(learner.userId) !== uid) {
      reply.code(403).send({ error: "You can only view your own classwork" });
      return null;
    }
    if ((user.role === "PARENT" || user.role === "CAREGIVER") && String(learner.parentId) !== uid) {
      reply.code(403).send({ error: "You can only view your own learners" });
      return null;
    }
    if (user.role === "TEACHER") {
      const enrolled = await db
        .select({ id: classroomEnrollments.id })
        .from(classroomEnrollments)
        .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
        .where(
          and(
            eq(classroomEnrollments.learnerId, learnerId),
            eq(classrooms.teacherId, uid),
            isNull(classroomEnrollments.removedAt),
          ),
        )
        .limit(1);
      if (enrolled.length === 0) {
        reply.code(403).send({ error: "This learner is not in your classes" });
        return null;
      }
    }
    return { user, learner };
  }

  async function learnerFeed(learnerId: string, tab?: string) {
    const rows = await db
      .select({
        entry: learnerInstructionalQueue,
        item: externalClassworkItems,
        course: externalCourses,
        submission: externalSubmissions,
      })
      .from(learnerInstructionalQueue)
      .leftJoin(externalClassworkItems, eq(learnerInstructionalQueue.classworkItemId, externalClassworkItems.id))
      .leftJoin(externalCourses, eq(externalClassworkItems.externalCourseId, externalCourses.id))
      .leftJoin(
        externalSubmissions,
        and(
          eq(externalSubmissions.classworkItemId, learnerInstructionalQueue.classworkItemId),
          eq(externalSubmissions.learnerId, learnerInstructionalQueue.learnerId),
        ),
      )
      .where(
        and(
          eq(learnerInstructionalQueue.learnerId, learnerId),
          inArray(learnerInstructionalQueue.sourceType, ["EXTERNAL_ASSIGNMENT", "EXTERNAL_MATERIAL"]),
          inArray(learnerInstructionalQueue.state, ["ACTIVE", "SELECTED", "COMPLETED"]),
        ),
      )
      .orderBy(learnerInstructionalQueue.priority);

    const now = Date.now();
    let entries = rows.map(({ entry, item, course, submission }: any) => ({
      id: entry.id,
      sourceType: entry.sourceType,
      priorityReason: entry.priorityReason,
      state: entry.state,
      dueAt: entry.dueAt,
      availableAt: entry.availableAt,
      selectedAt: entry.selectedAt,
      item: item
        ? {
            id: item.id,
            itemKind: item.itemKind,
            title: item.title,
            dueAt: item.dueAt,
            maxPoints: item.maxPoints,
            alternateUrl: item.alternateUrl,
            deletedAt: item.deletedAt,
          }
        : null,
      course: course ? { id: course.id, name: course.name, provider: course.provider, alternateUrl: course.alternateUrl } : null,
      // Source-truth chip only when a mirrored submission row exists (i.e. the
      // district granted submission read); otherwise the client renders the
      // "Check in Classroom" link — never an empty chip.
      sourceStatus: submission ? submission.sourceState : null,
      practiceStatus: entry.state === "COMPLETED" ? "COMPLETE" : entry.selectedAt ? "IN_PROGRESS" : "NOT_STARTED",
      provenance: entry.provenance,
    }));
    if (tab === "today") {
      entries = entries.filter(
        (e: any) => e.dueAt && new Date(e.dueAt).getTime() <= now + 48 * 3600_000 && e.state !== "COMPLETED",
      );
    }
    if (tab === "upcoming") {
      entries = entries.filter((e: any) => !e.dueAt || new Date(e.dueAt).getTime() > now + 48 * 3600_000);
    }
    if (tab === "needs-attention") {
      entries = entries.filter(
        (e: any) => e.state !== "COMPLETED" && e.dueAt && new Date(e.dueAt).getTime() < now && e.sourceStatus !== "TURNED_IN" && e.sourceStatus !== "RETURNED",
      );
    }
    if (tab === "completed") {
      entries = entries.filter((e: any) => e.state === "COMPLETED" || e.sourceStatus === "TURNED_IN" || e.sourceStatus === "RETURNED");
    }
    return entries;
  }

  app.get("/api/classroom-sync/learner/:learnerId/classwork", { schema: learnerFeedSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const authorized = await authorizeLearnerRead(req, reply, req.params.learnerId);
    if (!authorized) return;
    const { tab } = req.query as { tab?: string };
    const entries = await learnerFeed(req.params.learnerId, tab);
    return { learnerId: req.params.learnerId, entries };
  });

  app.get("/api/classroom-sync/learner/:learnerId/classwork/:itemId", { schema: learnerItemDetailSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const authorized = await authorizeLearnerRead(req, reply, req.params.learnerId);
    if (!authorized) return;
    const [row] = await db
      .select({ item: externalClassworkItems, course: externalCourses, alignment: externalContentAlignments })
      .from(externalClassworkItems)
      .innerJoin(externalCourses, eq(externalClassworkItems.externalCourseId, externalCourses.id))
      .leftJoin(externalContentAlignments, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
      .where(eq(externalClassworkItems.id, req.params.itemId))
      .limit(1);
    if (!row) return reply.code(404).send({ error: "Item not found" });
    // The learner must actually be assigned this item.
    const [assignment] = await db
      .select()
      .from(externalLearnerAssignments)
      .where(
        and(
          eq(externalLearnerAssignments.classworkItemId, row.item.id),
          eq(externalLearnerAssignments.learnerId, req.params.learnerId),
        ),
      )
      .limit(1);
    if (!assignment) return reply.code(404).send({ error: "Item not found" });
    const attachments = await db
      .select()
      .from(externalClassworkAttachments)
      .where(and(eq(externalClassworkAttachments.classworkItemId, row.item.id), isNull(externalClassworkAttachments.deletedAt)));
    const [submission] = await db
      .select()
      .from(externalSubmissions)
      .where(
        and(
          eq(externalSubmissions.classworkItemId, row.item.id),
          eq(externalSubmissions.learnerId, req.params.learnerId),
        ),
      )
      .limit(1);
    const [queueEntry] = await db
      .select()
      .from(learnerInstructionalQueue)
      .where(
        and(
          eq(learnerInstructionalQueue.learnerId, req.params.learnerId),
          eq(learnerInstructionalQueue.itemKey, String(row.item.id)),
        ),
      )
      .limit(1);
    return {
      item: {
        ...serializeItem(row.item, row.course, row.alignment),
        attachments: attachments.map(serializeAttachment),
      },
      dualStatus: {
        source: submission
          ? { state: submission.sourceState, late: submission.late, updatedAt: submission.sourceUpdatedAt, alternateUrl: submission.alternateUrl }
          : null,
        practice: {
          state: queueEntry?.state === "COMPLETED" ? "COMPLETE" : queueEntry?.selectedAt ? "IN_PROGRESS" : "NOT_STARTED",
          selectedAt: queueEntry?.selectedAt ?? null,
        },
      },
      dueAt: assignment.dueAt ?? row.item.dueAt,
    };
  });

  app.post(
    "/api/classroom-sync/learner/:learnerId/classwork/:itemId/state",
    { schema: learnerItemStateSchema, preHandler: gate },
    async (req: AnyReq, reply: AnyReply) => {
      const authorized = await authorizeLearnerRead(req, reply, req.params.learnerId);
      if (!authorized) return;
      const body = (req.body ?? {}) as { action?: string };
      if (!body.action || !["opened", "started", "completed"].includes(body.action)) {
        return reply.code(400).send({ error: "action must be opened | started | completed" });
      }
      const now = new Date();
      const patch =
        body.action === "completed"
          ? { state: "COMPLETED", updatedAt: now }
          : body.action === "started"
            ? { state: "SELECTED", selectedAt: now, updatedAt: now }
            : { updatedAt: now };
      const [updated] = await db
        .update(learnerInstructionalQueue)
        .set(patch)
        .where(
          and(
            eq(learnerInstructionalQueue.learnerId, req.params.learnerId),
            eq(learnerInstructionalQueue.itemKey, String(req.params.itemId)),
          ),
        )
        .returning();
      if (!updated) return reply.code(404).send({ error: "Feed entry not found" });
      return {
        entry: { id: updated.id, state: updated.state, selectedAt: updated.selectedAt },
        // AIVO practice state only — the provider's submission state is
        // untouched and unclaimed.
        provider: { affected: false },
      };
    },
  );

  // ── Parent / caregiver (read-only) ───────────────────────────────────────

  app.get("/api/classroom-sync/parent/learners/:learnerId/classwork", { schema: parentClassworkSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const authorized = await authorizeLearnerRead(req, reply, req.params.learnerId);
    if (!authorized) return;
    const entries = await learnerFeed(req.params.learnerId);
    // Parent surface: summary rows only; no review controls exist here and
    // freshness is expressed without sync mechanics.
    const [freshest] = await db
      .select({ at: sql<string>`max(${externalClassworkItems.lastSeenAt})` })
      .from(externalClassworkItems)
      .innerJoin(
        externalLearnerAssignments,
        eq(externalLearnerAssignments.classworkItemId, externalClassworkItems.id),
      )
      .where(eq(externalLearnerAssignments.learnerId, req.params.learnerId));
    return {
      learnerId: req.params.learnerId,
      updatedAt: freshest?.at ?? null,
      entries: entries.map((e: any) => ({
        id: e.id,
        title: e.item?.title ?? null,
        itemKind: e.item?.itemKind ?? null,
        courseName: e.course?.name ?? null,
        provider: e.course?.provider ?? null,
        dueAt: e.dueAt,
        sourceStatus: e.sourceStatus,
        practiceStatus: e.practiceStatus,
      })),
    };
  });

  // ── School-scoped people linking (S3) ────────────────────────────────────
  //
  // Provider identities that roster sync could not auto-link stay invisible
  // to learners (their items sync but never publish). School staff resolve
  // them here: list the unlinked queue, link to a canonical learner/teacher,
  // or unlink a mistake. Every action is audited and reversible.

  app.get("/api/classroom-sync/school/people", { preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const user = await requireRole(req, reply, SCHOOL_ROLES);
    if (!user) return;
    const { filter } = req.query as { filter?: string };
    const connections = await db
      .select({ id: integrationConnections.id, connectorId: integrationConnections.connectorId })
      .from(integrationConnections)
      .where(
        and(
          isPlatform(user) ? sql`true` : eq(integrationConnections.tenantId, tenantOf(user)),
          eq(integrationConnections.connectorType, "lms"),
        ),
      );
    if (connections.length === 0) return { people: [] };
    const providerByConnection = new Map(connections.map((c: any) => [String(c.id), String(c.connectorId)]));
    const rows = await db
      .select()
      .from(integrationRosterMappings)
      .where(
        and(
          inArray(
            integrationRosterMappings.connectionId,
            connections.map((c: any) => c.id),
          ),
          inArray(integrationRosterMappings.externalType, ["student", "teacher"]),
          filter === "linked"
            ? sql`${integrationRosterMappings.aivoId} IS NOT NULL`
            : filter === "all"
              ? sql`true`
              : sql`${integrationRosterMappings.aivoId} IS NULL`,
        ),
      )
      .orderBy(desc(integrationRosterMappings.lastSyncedAt))
      .limit(500);
    return {
      people: rows.map((m: any) => ({
        id: m.id,
        connectionId: m.connectionId,
        provider: providerByConnection.get(String(m.connectionId)) ?? null,
        externalId: m.externalId,
        externalType: m.externalType,
        // externalData carries only what roster sync stored (name/email) —
        // rendered to school staff who already see rosters.
        name: (m.externalData as any)?.name ?? null,
        email: (m.externalData as any)?.email ?? null,
        aivoId: m.aivoId,
        linked: m.aivoId != null,
        lastSyncedAt: m.lastSyncedAt,
      })),
    };
  });

  app.post(
    "/api/classroom-sync/school/people/:rosterMappingId/link",
    {
      preHandler: gate,
      ...audited("integration.classroom_sync.person_linked", {
        entityType: "integration_roster_mapping",
        entityId: (r: AnyReq) => r.params?.rosterMappingId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, SCHOOL_ROLES);
      if (!user) return;
      const body = (req.body ?? {}) as { aivoId?: string };
      if (!body.aivoId) return reply.code(400).send({ error: "aivoId is required" });
      const [mapping] = await db
        .select({ mapping: integrationRosterMappings, connection: integrationConnections })
        .from(integrationRosterMappings)
        .innerJoin(integrationConnections, eq(integrationRosterMappings.connectionId, integrationConnections.id))
        .where(eq(integrationRosterMappings.id, req.params.rosterMappingId))
        .limit(1);
      if (!mapping || (!isPlatform(user) && mapping.connection.tenantId !== tenantOf(user))) {
        return reply.code(404).send({ error: "Roster mapping not found" });
      }
      // The link target must exist in the SAME tenant with the right kind:
      // students link to learners, teachers to users. Cross-tenant ids 404.
      if (mapping.mapping.externalType === "student") {
        const [learner] = await db
          .select({ id: learners.id, tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, body.aivoId))
          .limit(1);
        if (!learner || String(learner.tenantId) !== String(mapping.connection.tenantId)) {
          return reply.code(404).send({ error: "Learner not found in this tenant" });
        }
      }
      const [updated] = await db
        .update(integrationRosterMappings)
        .set({ aivoId: body.aivoId, updatedAt: new Date() })
        .where(eq(integrationRosterMappings.id, mapping.mapping.id))
        .returning();
      // A new identity link changes learner targeting: refresh assignments +
      // queues for every mapped course of the connection.
      const courses = await db
        .select({ id: externalCourses.id })
        .from(externalCourses)
        .where(and(eq(externalCourses.connectionId, mapping.connection.id), isNull(externalCourses.deletedAt)));
      const allowAutoMatched =
        ((mapping.connection.config as any)?.reviewPolicy?.autoMatchedIsAuthoritative ?? false) === true;
      for (const course of courses) {
        await resolveLearnerAssignmentsForCourse(db, mapping.connection, course.id, allowAutoMatched);
      }
      return { mapping: { id: updated.id, aivoId: updated.aivoId, linked: true } };
    },
  );

  app.delete(
    "/api/classroom-sync/school/people/:rosterMappingId/link",
    {
      preHandler: gate,
      ...audited("integration.classroom_sync.person_unlinked", {
        entityType: "integration_roster_mapping",
        entityId: (r: AnyReq) => r.params?.rosterMappingId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, SCHOOL_ROLES);
      if (!user) return;
      const [mapping] = await db
        .select({ mapping: integrationRosterMappings, connection: integrationConnections })
        .from(integrationRosterMappings)
        .innerJoin(integrationConnections, eq(integrationRosterMappings.connectionId, integrationConnections.id))
        .where(eq(integrationRosterMappings.id, req.params.rosterMappingId))
        .limit(1);
      if (!mapping || (!isPlatform(user) && mapping.connection.tenantId !== tenantOf(user))) {
        return reply.code(404).send({ error: "Roster mapping not found" });
      }
      const [updated] = await db
        .update(integrationRosterMappings)
        .set({ aivoId: null, updatedAt: new Date() })
        .where(eq(integrationRosterMappings.id, mapping.mapping.id))
        .returning();
      // Unlinking removes targeting on the next resolution pass; do it now
      // so imported access ends immediately, not at the next sync.
      const courses = await db
        .select({ id: externalCourses.id })
        .from(externalCourses)
        .where(and(eq(externalCourses.connectionId, mapping.connection.id), isNull(externalCourses.deletedAt)));
      const allowAutoMatched =
        ((mapping.connection.config as any)?.reviewPolicy?.autoMatchedIsAuthoritative ?? false) === true;
      for (const course of courses) {
        await resolveLearnerAssignmentsForCourse(db, mapping.connection, course.id, allowAutoMatched);
      }
      return { mapping: { id: updated.id, aivoId: null, linked: false } };
    },
  );

  // ── Google Cloud Pub/Sub push endpoint ───────────────────────────────────
  //
  // Public by protocol; authenticated by the Google-signed OIDC token on the
  // push request. The payload is a HINT only — we extract the courseId,
  // dedupe the messageId, and enqueue a course-level delta that re-fetches
  // fresh provider state. Never trust the notification body as the item.
  app.post("/api/classroom-sync/notifications/google", { schema: googlePushSchema }, async (req: AnyReq, reply: AnyReply) => {
    if (!isFeatureEnabled("classroomSync") || !isFeatureEnabled("classroomSyncNotifications")) {
      // Feature dark: acknowledge with an empty 204 so Pub/Sub stops
      // redelivering a push we deliberately will not process — no body, no
      // success claim, nothing persisted.
      return reply.code(204).send();
    }
    const audience = process.env.GC_PUBSUB_PUSH_AUDIENCE;
    const expectedSa = process.env.GC_PUBSUB_PUSH_SERVICE_ACCOUNT;
    if (!audience) {
      // Refuse to process unauthenticated pushes rather than fake success.
      return reply.code(503).send({ error: "push endpoint not configured (GC_PUBSUB_PUSH_AUDIENCE unset)" });
    }
    const auth = String(req.headers.authorization ?? "");
    if (!auth.startsWith("Bearer ")) return reply.code(401).send({ error: "missing push token" });
    try {
      const jose = await import("jose");
      const jwks = jose.createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
      const { payload } = await jose.jwtVerify(auth.slice(7), jwks, {
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience,
      });
      if (expectedSa && payload.email !== expectedSa) {
        return reply.code(403).send({ error: "unexpected push identity" });
      }
    } catch {
      return reply.code(401).send({ error: "invalid push token" });
    }

    const body = (req.body ?? {}) as { message?: { messageId?: string; data?: string } };
    const messageId = body.message?.messageId;
    if (!messageId) return reply.code(400).send({ error: "not a Pub/Sub push envelope" });

    // Dedupe on the provider message id with a 7-day retention horizon.
    const inserted = await db
      .insert(integrationEventDedup)
      .values({
        provider: "google_classroom",
        eventId: messageId,
        outcome: "PROCESSED",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      })
      .onConflictDoNothing({ target: [integrationEventDedup.provider, integrationEventDedup.eventId] })
      .returning({ id: integrationEventDedup.id });
    if (inserted.length === 0) {
      return reply.code(200).send({ ok: true, deduplicated: true });
    }

    let courseId: string | null = null;
    try {
      const decoded = JSON.parse(Buffer.from(String(body.message?.data ?? ""), "base64").toString("utf8"));
      const resourceCourse = decoded?.resourceId?.courseId;
      courseId = typeof resourceCourse === "string" && resourceCourse.length > 0 ? resourceCourse : null;
    } catch {
      courseId = null;
    }
    if (!courseId) {
      await db
        .update(integrationEventDedup)
        .set({ outcome: "SKIPPED_UNKNOWN" })
        .where(eq(integrationEventDedup.id, inserted[0].id));
      return reply.code(200).send({ ok: true, skipped: "no courseId in payload" });
    }

    const [courseRow] = await db
      .select({ course: externalCourses, connection: integrationConnections })
      .from(externalCourses)
      .innerJoin(integrationConnections, eq(externalCourses.connectionId, integrationConnections.id))
      .where(and(eq(externalCourses.externalId, String(courseId)), eq(externalCourses.provider, "google_classroom")))
      .limit(1);
    if (!courseRow) {
      await db
        .update(integrationEventDedup)
        .set({ outcome: "SKIPPED_UNKNOWN" })
        .where(eq(integrationEventDedup.id, inserted[0].id));
      return reply.code(200).send({ ok: true, skipped: "unknown course" });
    }
    await db
      .update(integrationEventDedup)
      .set({ tenantId: courseRow.connection.tenantId, connectionId: courseRow.connection.id })
      .where(eq(integrationEventDedup.id, inserted[0].id));
    await db
      .update(integrationNotificationRegistrations)
      .set({ lastNotificationAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(integrationNotificationRegistrations.connectionId, courseRow.connection.id),
          eq(integrationNotificationRegistrations.courseKey, String(courseId)),
        ),
      );

    if (queue) {
      await queue.enqueue({
        type: "instructional.delta",
        tenantId: courseRow.connection.tenantId,
        connectorId: courseRow.connection.connectorId,
        externalCourseRowId: courseRow.course.id,
        attempt: 1,
      });
    }
    return reply.code(200).send({ ok: true });
  });
}
