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
 *   parent routes   PARENT | CAREGIVER — the canonical learner read policy
 *                   (@aivo/db authorizeLearnerRead, CAREGIVER_ASSIGNMENTS_READ):
 *                   the owner / co-parent, or a caregiver whose grant covers
 *                   assignments (decision 3, workstream G)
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
  adaptiveOutboxBacklog,
  classroomCoTeachers,
  classroomEnrollments,
  classrooms,
  curriculumAssignments,
  curriculumVersions,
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
  schools,
  users,
  authorizeLearnerRead as authorizeCanonicalLearnerRead,
  CAREGIVER_ASSIGNMENTS_READ,
} from "@aivo/db";
import {
  ENTERPRISE_FLAG_ENV_VARS,
  killSwitchEnvVar,
  readBooleanFromSource,
} from "@aivo/feature-flags";
import { isFeatureKilled } from "../lib/feature-gate.js";
import { createTenantFeatureGate } from "../lib/tenant-feature-gate.js";
import { decryptConnectionCredentials } from "../lib/credentials.js";
import { getInstructionalConnector } from "../instructional/registry.js";
import {
  listEffectiveConnectors,
  providerPolicyRejection,
  resolvePublishedProviderPolicy,
} from "../lib/provider-policy.js";
import {
  catalogCapabilities,
  resolveCapabilities,
  resolveTenantSyncFlags,
} from "../instructional/capabilities.js";
import { AlignmentEditValidationError, reviewAlignment, type ReviewAction } from "../instructional/alignment.js";
import { convergeCourseCurriculum, ConvergenceError } from "../instructional/convergence.js";
import { rebuildQueuesForCourse } from "../instructional/focus.js";
import { resolveLearnerAssignments } from "../instructional/ingest.js";
import {
  expireConnectionNotificationRegistrations,
  runInstructionalJob,
} from "../instructional/sync-runner.js";
import {
  removeUnlinkedCoTeacherForConnection,
  syncClassroomCoTeachersForConnection,
} from "../instructional/co-teachers.js";
import { calendarReadiness } from "../instructional/calendar-sync.js";
import { InMemorySyncQueue, type SyncQueue, type SyncJobType } from "../queue/retry.js";
import {
  bulkAcceptSchema,
  bulkReviewSchema,
  connectionConvergenceSchema,
  connectionHealthSchema,
  connectionReadinessSchema,
  convergeCourseSchema,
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
  retryFailedSchema,
  reviewAlignmentSchema,
  teacherCoursesSchema,
  teacherItemDetailSchema,
  teacherItemsSchema,
  teacherModuleChangesSchema,
  triggerDiscoverySchema,
  triggerSyncSchema,
  updatePolicySchema,
} from "./classroom-sync-schemas.js";
import { integrationRouteLog } from "../lib/route-log.js";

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
          machineState: alignment.machineState ?? null,
          resolvedAt: alignment.resolvedAt ?? null,
          reviewStatus: alignment.reviewStatus,
          reviewedAt: alignment.reviewedAt,
          pinnedAt: alignment.pinnedAt,
        }
      : null,
  };
}

export type ProviderConnectionState = "connected" | "disconnected" | "unknown";
export type ProviderConnectionReason = "no_provider_linked" | "pending_authorization" | "status_unreadable";

/**
 * C8 (mobile Classwork): collapse the connection rows that feed a learner's
 * classwork into one state. Pure. Live statuses win (any connected provider
 * keeps classwork flowing); a set that is entirely disconnected/error is
 * `disconnected`; nothing, or only pending rows, is `unknown` with a reason.
 */
export function deriveProviderConnection(
  rows: ReadonlyArray<{ connectorId: string; status: string; lastSyncAt: Date | string | null }>,
): {
  providerConnection: ProviderConnectionState;
  providerConnectionReason: ProviderConnectionReason | null;
  providers: Array<{ provider: string; status: string; lastSyncAt: string | null }>;
} {
  const providers = rows.map((r) => ({
    provider: r.connectorId,
    status: r.status,
    lastSyncAt: r.lastSyncAt ? new Date(r.lastSyncAt).toISOString() : null,
  }));
  if (rows.length === 0) return { providerConnection: "unknown", providerConnectionReason: "no_provider_linked", providers };
  const LIVE = new Set(["active", "syncing", "authorized"]);
  const DOWN = new Set(["disconnected", "error"]);
  if (rows.some((r) => LIVE.has(r.status))) return { providerConnection: "connected", providerConnectionReason: null, providers };
  if (rows.every((r) => DOWN.has(r.status))) return { providerConnection: "disconnected", providerConnectionReason: null, providers };
  return { providerConnection: "unknown", providerConnectionReason: "pending_authorization", providers };
}

export function registerClassroomSyncRoutes(
  app: FastifyInstance,
  db: any,
  queue: SyncQueue | null = null,
) {
  const tenantFlags = createTenantFeatureGate(db);
  const gate = tenantFlags.require("classroomSync");

  async function enqueueOrRun(
    connection: any,
    type: SyncJobType,
    reply: AnyReply,
    user: any,
    externalCourseRowId?: string,
  ) {
    if (type !== "instructional.delete") {
      const policy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
      if (policy && !policy.allowed) {
        return reply.code(409).send(providerPolicyRejection(policy).body);
      }
    }
    // R04: a targeted course row must belong to THIS connection (and so this
    // tenant) before any job is accepted — a supplied row id is not authority.
    if (externalCourseRowId) {
      const [course] = await db
        .select({ id: externalCourses.id })
        .from(externalCourses)
        .where(
          and(
            eq(externalCourses.id, externalCourseRowId),
            eq(externalCourses.connectionId, connection.id),
          ),
        )
        .limit(1);
      if (!course) {
        return reply.code(404).send({ error: "Course not found on this connection" });
      }
    }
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
          // R04: immutable connection + grant binding. The worker refuses a
          // job whose connection or grant generation no longer matches, so
          // reconnect history can never redirect old work to a new grant.
          connectionId: connection.id,
          grantGeneration: connection.connectedAt
            ? new Date(connection.connectedAt).toISOString()
            : null,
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

  app.get("/api/classroom-sync/providers", { schema: listProvidersSchema }, async (req: AnyReq) => {
    const auth = req.headers?.authorization;
    let tenantId: string | undefined;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      try {
        const claims = await verifyJWT(auth.slice(7));
        tenantId = claims.tenantId ? String(claims.tenantId) : undefined;
      } catch {
        // Public catalog probe falls back gracefully without tenant scoping.
      }
    }
    const effective = await listEffectiveConnectors(db, tenantId, { includePaused: false });
    const providers = effective
      .filter((item) => getInstructionalConnector(item.adapterFamily ?? item.id) !== null)
      .map((item) => {
        const family = item.adapterFamily ?? item.id;
        const connector = getInstructionalConnector(family)!;
        const catalogCaps = catalogCapabilities(connector);
        const publishedCaps =
          item.capabilities && item.capabilities.length > 0 ? new Set(item.capabilities) : null;
        return {
          id: item.id,
          name: item.name,
          adapterFamily: family,
          instructional: true,
          capabilities: publishedCaps
            ? catalogCaps.map((c) =>
                publishedCaps.has(c.capability)
                  ? c
                  : { ...c, status: "NOT_SUPPORTED" as const },
              )
            : catalogCaps,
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
    const policy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
    const adapterFamily = policy?.adapterFamily ?? connection.connectorId;
    const connector = getInstructionalConnector(adapterFamily);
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
    const capabilities = resolveCapabilities({
      connector,
      ctx,
      connectionStatus: connection.status,
      probe,
      flags: await tenantFlags.flagsFor(connection.tenantId),
    });
    return {
      connectionId: connection.id,
      provider: connection.connectorId,
      adapterFamily,
      ...(policy && !policy.allowed ? { providerPolicy: { allowed: false, reason: policy.reason, lifecycle: policy.lifecycle } } : {}),
      rosterOnly: false,
      probe,
      capabilities,
    };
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
      // R04: a supplied class ID is not authority. The confirmation target
      // must be a real classroom whose school belongs to the MAPPING's
      // tenant, and a delegated school admin stays inside their own school.
      const effectiveClassId = body.aivoClassId ?? (mapping.aivoClassId ? String(mapping.aivoClassId) : null);
      let targetClassroom: { id: string; schoolId: string } | null = null;
      if (effectiveClassId) {
        const [target] = await db
          .select({ id: classrooms.id, schoolId: classrooms.schoolId, tenantId: schools.tenantId })
          .from(classrooms)
          .innerJoin(schools, eq(classrooms.schoolId, schools.id))
          .where(eq(classrooms.id, effectiveClassId))
          .limit(1);
        if (!target || String(target.tenantId) !== String(mapping.tenantId)) {
          return reply.code(400).send({ error: "aivoClassId is not a class in this mapping's tenant" });
        }
        targetClassroom = { id: String(target.id), schoolId: String(target.schoolId) };
        if (
          user.role === "SCHOOL_ADMIN" &&
          user.schoolId &&
          String(target.schoolId) !== String(user.schoolId)
        ) {
          return reply.code(403).send({ error: "class is outside your delegated school scope" });
        }
      }
      if (
        user.role === "SCHOOL_ADMIN" &&
        user.schoolId &&
        mapping.schoolId &&
        String(mapping.schoolId) !== String(user.schoolId)
      ) {
        return reply.code(404).send({ error: "Mapping not found" });
      }
      const [updated] = await db
        .update(externalCourseMappings)
        .set({
          mappingStatus: "CONFIRMED",
          ...(body.aivoClassId ? { aivoClassId: body.aivoClassId } : {}),
          // Keep the course→school binding consistent with the validated class.
          ...(body.aivoClassId && targetClassroom ? { schoolId: targetClassroom.schoolId } : {}),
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
      const [courseRow] = await db
        .select({ connectionId: externalCourses.connectionId })
        .from(externalCourses)
        .where(eq(externalCourses.id, mapping.externalCourseId))
        .limit(1);
      if (courseRow?.connectionId) {
        const [conn] = await db
          .select()
          .from(integrationConnections)
          .where(eq(integrationConnections.id, courseRow.connectionId))
          .limit(1);
        if (conn) {
          await syncClassroomCoTeachersForConnection(db, conn, {
            actorUserId: String(user.sub ?? user.userId ?? ""),
          });
        }
      }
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
      // R04: delegated school admins act only inside their own school.
      if (
        user.role === "SCHOOL_ADMIN" &&
        user.schoolId &&
        mapping.schoolId &&
        String(mapping.schoolId) !== String(user.schoolId)
      ) {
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
      if (accepted.length > 0) {
        await syncClassroomCoTeachersForConnection(db, connection, {
          actorUserId: String(user.sub ?? user.userId ?? ""),
        });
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
    // 2026-09 model: the "backlog" is unresolved/ambiguous alignments that
    // would benefit from a teacher correction — nothing waits for approval.
    const [reviewBacklog] = await db
      .select({ pending: sql<number>`count(*)` })
      .from(externalContentAlignments)
      .innerJoin(externalClassworkItems, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
      .where(
        and(
          eq(externalClassworkItems.connectionId, connection.id),
          eq(externalContentAlignments.machineState, "UNRESOLVED"),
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

  // ── Readiness + convergence (syllabus-sync WS6, Slice 4) ─────────────────

  // Server-computed readiness thresholds (Slice 2 §13: freshness floor 48h,
  // review-backlog floor 25). Outbox floor is this service's own judgment of
  // "delivery is keeping up" — the detail always carries the raw numbers.
  const FRESHNESS_FLOOR_HOURS = 48;
  const REVIEW_BACKLOG_FLOOR = 25;
  const OUTBOX_PENDING_FLOOR = 250;
  const RESOLVER_TIMEOUT_MS = 1500;

  type ReadinessRow = { key: string; state: string; detail?: string; actionTab?: string };

  /** Evaluate one readiness check; a check that cannot run reports "unknown" — never a fabricated state. */
  async function readinessCheck(
    key: string,
    actionTab: string | undefined,
    fn: () => Promise<{ state: string; detail?: string }>,
  ): Promise<ReadinessRow> {
    try {
      const result = await fn();
      return { key, ...(actionTab ? { actionTab } : {}), ...result };
    } catch (err: any) {
      return {
        key,
        ...(actionTab ? { actionTab } : {}),
        state: "unknown",
        detail: `check could not be evaluated: ${String(err?.message ?? err).slice(0, 200)}`,
      };
    }
  }

  /** Latest curriculum version produced by convergence for a course (any status — an approved draft still holds the latest diff). */
  async function latestConvergenceVersion(course: any) {
    const [version] = await db
      .select()
      .from(curriculumVersions)
      .where(
        and(
          eq(curriculumVersions.tenantId, course.tenantId),
          sql`${curriculumVersions.provenance} -> 'classroomSync' ->> 'externalCourseId' = ${String(course.id)}`,
        ),
      )
      .orderBy(desc(curriculumVersions.updatedAt))
      .limit(1);
    return version ?? null;
  }

  const readinessGate = async (req: AnyReq, reply: AnyReply): Promise<void> => {
    if (isFeatureKilled("districtReadinessCenter")) {
      reply.code(409).send({
        error: "feature_disabled",
        feature: "districtReadinessCenter",
        detail: "districtReadinessCenter is disabled by platform kill switch.",
      });
      return;
    }
    let callerTenantId: string | null = null;
    let callerRole: string | null = null;
    const auth = req.headers.authorization;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      try {
        const payload = (await verifyJWT(auth.slice(7))) as { tenantId?: unknown; role?: unknown };
        callerTenantId =
          typeof payload.tenantId === "string" && payload.tenantId ? payload.tenantId : null;
        callerRole = typeof payload.role === "string" ? payload.role : null;
      } catch {
        callerTenantId = null;
      }
    }
    if (callerRole === "PLATFORM_ADMIN") {
      // Verified against connection.tenantId once loaded in handler.
      return;
    }
    const [readinessOn, syncOn] = await Promise.all([
      tenantFlags.enabledFor(callerTenantId, "districtReadinessCenter"),
      tenantFlags.enabledFor(callerTenantId, "classroomSync"),
    ]);
    if (readinessOn || syncOn) return;
    reply.code(409).send({
      error: "feature_disabled",
      feature: "districtReadinessCenter",
      detail: `Enable districtReadinessCenter or classroomSync for this district (district_settings.feature_overrides) or set ${ENTERPRISE_FLAG_ENV_VARS.districtReadinessCenter}=true.`,
    });
  };

  app.get(
    "/api/classroom-sync/connections/:connectionId/readiness",
    { schema: connectionReadinessSchema, preHandler: readinessGate },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, SCHOOL_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });
      const [readinessOn, syncOn] = await Promise.all([
        tenantFlags.enabledFor(connection.tenantId, "districtReadinessCenter"),
        tenantFlags.enabledFor(connection.tenantId, "classroomSync"),
      ]);
      if (!readinessOn && !syncOn) {
        return reply.code(409).send({
          error: "feature_disabled",
          feature: "districtReadinessCenter",
          detail: `Enable districtReadinessCenter or classroomSync for this district (district_settings.feature_overrides) or set ${ENTERPRISE_FLAG_ENV_VARS.districtReadinessCenter}=true.`,
        });
      }

      const rows: ReadinessRow[] = [];

      // 1 provider_auth — connection status truth. The connection row stores
      // no dedicated last-auth-error column, so the detail reports status only.
      rows.push(
        await readinessCheck("provider_auth", "health", async () => {
          const status = String(connection.status);
          if (status === "error" || status === "disconnected") {
            return { state: "REAUTH_NEEDED", detail: `connection status: ${status} — reconnect (OAuth), not retry` };
          }
          if (status === "active" || status === "authorized" || status === "syncing") {
            return { state: "READY", detail: `connection status: ${status}` };
          }
          return { state: "PENDING", detail: `connection status: ${status}` };
        }),
      );

      // 2 capabilities — grant/policy truth without a live probe (list-view
      // resolution, same contract the sync runner uses).
      const providerPolicy = await resolvePublishedProviderPolicy(db, connection.connectorId, connection.tenantId);
      const adapterFamily = providerPolicy?.adapterFamily ?? connection.connectorId;
      rows.push(
        await readinessCheck("capabilities", "health", async () => {
          const connector = getInstructionalConnector(adapterFamily);
          if (!connector) {
            return { state: "NOT_SUPPORTED", detail: "roster-only provider — no instructional adapter" };
          }
          const ctx = {
            tenantId: connection.tenantId,
            connectionId: connection.id,
            credentials: decryptConnectionCredentials(connection.credentials) as Record<string, unknown>,
            config: (connection.config ?? {}) as Record<string, unknown>,
          };
          const states = resolveCapabilities({
            connector,
            ctx,
            connectionStatus: String(connection.status),
            probe: null,
            flags: await tenantFlags.flagsFor(connection.tenantId),
          });
          const required = ["COURSE_DISCOVERY", "CLASSWORK_READ"] as const;
          const blocking = required
            .map((cap) => states.find((s) => s.capability === cap))
            .filter((s): s is NonNullable<typeof s> => s !== undefined && s.status !== "ACTIVE");
          if (blocking.length === 0) {
            return { state: "READY", detail: "required capabilities active (COURSE_DISCOVERY, CLASSWORK_READ)" };
          }
          return {
            state: blocking[0].status,
            detail: blocking.map((s) => `${s.capability}: ${s.status}${s.reason ? ` (${s.reason})` : ""}`).join(" · "),
          };
        }),
      );

      // 3 course_mappings — CONFIRMED vs PENDING/AUTO_MATCHED vs CONFLICT counts.
      rows.push(
        await readinessCheck("course_mappings", "courses", async () => {
          const [mappingCounts] = await db
            .select({
              confirmed: sql<number>`count(*) filter (where ${externalCourseMappings.mappingStatus} = 'CONFIRMED')`,
              pending: sql<number>`count(*) filter (where ${externalCourseMappings.mappingStatus} in ('PENDING', 'AUTO_MATCHED'))`,
              conflict: sql<number>`count(*) filter (where ${externalCourseMappings.mappingStatus} = 'CONFLICT')`,
            })
            .from(externalCourseMappings)
            .innerJoin(externalCourses, eq(externalCourseMappings.externalCourseId, externalCourses.id))
            .where(and(eq(externalCourses.connectionId, connection.id), isNull(externalCourses.deletedAt)));
          const confirmed = Number(mappingCounts?.confirmed ?? 0);
          const pending = Number(mappingCounts?.pending ?? 0);
          const conflict = Number(mappingCounts?.conflict ?? 0);
          const detail = `${confirmed} confirmed · ${pending} pending · ${conflict} conflict`;
          if (conflict > 0) return { state: "MAPPING_CONFLICT", detail };
          if (confirmed === 0) return { state: "PENDING", detail };
          return { state: "READY", detail };
        }),
      );

      // 4 calendar — per-mapped-classroom truth (IX03): every classroom this
      // connection feeds needs a governing calendar WITH terms (CLASSROOM —
      // LMS-imported or hand-entered — else SCHOOL, else DISTRICT); a missing
      // one names why from its course's CALENDAR cursor.
      rows.push(
        await readinessCheck("calendar", "calendar", async () => {
          const flags = await tenantFlags.flagsFor(connection.tenantId);
          return calendarReadiness(db, connection, {
            calendarsOn: flags.classroomSync && flags.classroomSyncCalendars,
            providerReadsCalendar: Boolean(getInstructionalConnector(adapterFamily)?.fetchCourseCalendar),
          });
        }),
      );

      // 5 curriculum_published — any ACTIVE curriculum assignment in tenant.
      rows.push(
        await readinessCheck("curriculum_published", "curriculum", async () => {
          const [assignmentCount] = await db
            .select({ n: sql<number>`count(*)` })
            .from(curriculumAssignments)
            .where(and(eq(curriculumAssignments.tenantId, connection.tenantId), eq(curriculumAssignments.status, "active")));
          const n = Number(assignmentCount?.n ?? 0);
          return n > 0
            ? { state: "READY_PUBLISHED_CURRICULUM", detail: `${n} active curriculum assignment(s) in tenant` }
            : { state: "NO_AUTHORITATIVE_SOURCE", detail: "no active curriculum_assignments row in tenant" };
        }),
      );

      // 6 sync_freshness — last cursor success ≤48h is fresh; older is STALE.
      rows.push(
        await readinessCheck("sync_freshness", "health", async () => {
          const cursorRows = await db
            .select({
              lastIncrementalSyncAt: integrationSyncCursors.lastIncrementalSyncAt,
              lastFullReconciliationAt: integrationSyncCursors.lastFullReconciliationAt,
            })
            .from(integrationSyncCursors)
            .where(eq(integrationSyncCursors.connectionId, connection.id));
          let lastSuccessMs: number | null = null;
          for (const c of cursorRows) {
            for (const at of [c.lastIncrementalSyncAt, c.lastFullReconciliationAt]) {
              if (at) lastSuccessMs = Math.max(lastSuccessMs ?? 0, new Date(at).getTime());
            }
          }
          if (lastSuccessMs === null) {
            return { state: "unknown", detail: "no successful sync has ever been recorded for this connection" };
          }
          const ageHours = Math.floor((Date.now() - lastSuccessMs) / 3600_000);
          return ageHours <= FRESHNESS_FLOOR_HOURS
            ? { state: "READY", detail: `last successful sync ${ageHours}h ago` }
            : { state: "STALE", detail: `last successful sync ${ageHours}h ago (floor ${FRESHNESS_FLOOR_HOURS}h)` };
        }),
      );

      // 7 review_backlog — PENDING alignments on this connection's items.
      rows.push(
        await readinessCheck("review_backlog", "curriculum", async () => {
          const [backlog] = await db
            .select({ n: sql<number>`count(*)` })
            .from(externalContentAlignments)
            .innerJoin(externalClassworkItems, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
            .where(
              and(
                eq(externalClassworkItems.connectionId, connection.id),
                eq(externalContentAlignments.machineState, "UNRESOLVED"),
              ),
            );
          const n = Number(backlog?.n ?? 0);
          return n <= REVIEW_BACKLOG_FLOOR
            ? { state: "READY", detail: `${n} unresolved alignment(s) (floor ${REVIEW_BACKLOG_FLOOR})` }
            : { state: "PENDING_REVIEW", detail: `${n} unresolved alignment(s) exceed the ${REVIEW_BACKLOG_FLOOR}-item floor` };
        }),
      );

      // 8 resolver_health — best-effort live probe of brain-svc; an
      // unconfigured URL is honestly "unknown", never "healthy".
      rows.push(
        await readinessCheck("resolver_health", undefined, async () => {
          const base = process.env.BRAIN_SVC_URL;
          if (!base) {
            return { state: "unknown", detail: "BRAIN_SVC_URL not configured — resolver health not checked" };
          }
          try {
            const res = await fetch(`${base.replace(/\/$/, "")}/health`, {
              signal: AbortSignal.timeout(RESOLVER_TIMEOUT_MS),
            });
            return res.ok
              ? { state: "READY", detail: `brain-svc /health answered ${res.status}` }
              : { state: "RESOLVER_UNAVAILABLE", detail: `brain-svc /health answered ${res.status}` };
          } catch (err: any) {
            return {
              state: "RESOLVER_UNAVAILABLE",
              detail: `brain-svc unreachable within ${RESOLVER_TIMEOUT_MS}ms: ${String(err?.message ?? err).slice(0, 120)}`,
            };
          }
        }),
      );

      // 9 queue_outbox — this service's adaptive-outbox delivery backlog.
      rows.push(
        await readinessCheck("queue_outbox", "health", async () => {
          const backlog = await adaptiveOutboxBacklog(db, "integration-svc");
          const detail = `${backlog.pending} pending · ${backlog.deadLetter} dead-letter${
            backlog.oldestPendingSeconds !== null ? ` · oldest ${backlog.oldestPendingSeconds}s` : ""
          }`;
          return backlog.pending <= OUTBOX_PENDING_FLOOR && backlog.deadLetter === 0
            ? { state: "READY", detail }
            : { state: "BACKLOG", detail: `${detail} (floor ${OUTBOX_PENDING_FLOOR} pending, 0 dead-letter)` };
        }),
      );

      // 10 rollout — classroomSyncFocus effective state for THIS district
      // (kill switch > district override > env default), with its source.
      rows.push(
        await readinessCheck("rollout", undefined, async () => {
          const focusOn = await tenantFlags.enabledFor(connection.tenantId, "classroomSyncFocus");
          const override = await tenantFlags.overrideFor(connection.tenantId, "classroomSyncFocus");
          const source =
            override === null
              ? "env default — no district override"
              : `district override ${override ? "on" : "off"}${override && !focusOn ? ", kill switch engaged" : ""}`;
          return {
            state: focusOn ? "READY" : "FEATURE_DISABLED",
            detail: `classroomSyncFocus ${focusOn ? "on" : "off"} (${source})`,
          };
        }),
      );

      // 11 kill_switch — the classroomSyncFocus kill env, honestly reported.
      rows.push(
        await readinessCheck("kill_switch", undefined, async () => {
          const envVar = killSwitchEnvVar("classroomSyncFocus");
          const engaged = readBooleanFromSource(process.env as Record<string, string | undefined>, envVar, false);
          return engaged
            ? { state: "FEATURE_DISABLED", detail: `${envVar} engaged — focus influence forced off everywhere` }
            : { state: "READY", detail: `${envVar} not engaged (kill switch available)` };
        }),
      );

      // 12 program_flags — the syllabus-sync program flags' effective server
      // state (staged activation is the intended posture, so off-by-default
      // surface flags are LISTED, not failed; only a killed curriculumTargetV2
      // — the canonical decision plane itself — degrades this row).
      rows.push(
        await readinessCheck("program_flags", undefined, async () => {
          const flags = await tenantFlags.flagsFor(connection.tenantId);
          const program = {
            curriculumTargetV2: flags.curriculumTargetV2,
            whyLessonPanel: flags.whyLessonPanel,
            holidayPlans: flags.holidayPlans,
            districtReadinessCenter: flags.districtReadinessCenter,
            teacherWillTeachPreview: flags.teacherWillTeachPreview,
          };
          const detail = Object.entries(program)
            .map(([key, on]) => `${key} ${on ? "on" : "off"}`)
            .join(" · ");
          return program.curriculumTargetV2
            ? { state: "READY", detail: `${detail} (district-resolved: kill switch > district override > env default)` }
            : {
                state: "FEATURE_DISABLED",
                detail: `${detail} — curriculumTargetV2 is killed: lessons run on pre-program selection`,
              };
        }),
      );

      const ready = rows.filter((r) => r.state === "READY" || r.state === "READY_PUBLISHED_CURRICULUM").length;
      return {
        connectionId: connection.id,
        provider: connection.connectorId,
        generatedAt: new Date().toISOString(),
        rows,
        overall: { ready, total: rows.length },
      };
    },
  );

  app.get(
    "/api/classroom-sync/connections/:connectionId/convergence",
    { schema: connectionConvergenceSchema, preHandler: gate },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, SCHOOL_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });

      const mapped = await db
        .select({ course: externalCourses, mapping: externalCourseMappings })
        .from(externalCourses)
        .innerJoin(externalCourseMappings, eq(externalCourseMappings.externalCourseId, externalCourses.id))
        .where(
          and(
            eq(externalCourses.connectionId, connection.id),
            isNull(externalCourses.deletedAt),
            inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
          ),
        );

      const courses = [];
      for (const { course, mapping } of mapped) {
        // Published authority for the mapped classroom scope (if any).
        let publishedVersionId: string | null = null;
        if (mapping.aivoClassId) {
          const [published] = await db
            .select({ versionId: curriculumVersions.id })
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
          publishedVersionId = published ? String(published.versionId) : null;
        }

        const latest = await latestConvergenceVersion(course);
        const provenance = (latest?.provenance as any)?.classroomSync ?? null;

        const [alignmentCounts] = await db
          .select({
            approvedFocus: sql<number>`count(*) filter (where ${externalContentAlignments.machineState} = 'ALIGNED')`,
            supplemental: sql<number>`count(*) filter (where ${externalContentAlignments.machineState} = 'UNRESOLVED')`,
            unreviewed: sql<number>`count(*) filter (where ${externalContentAlignments.machineState} = 'RESOLVING')`,
          })
          .from(externalContentAlignments)
          .innerJoin(externalClassworkItems, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
          .where(and(eq(externalClassworkItems.externalCourseId, course.id), isNull(externalClassworkItems.deletedAt)));

        courses.push({
          externalCourseId: course.id,
          providerCourseId: course.externalId,
          courseName: course.name,
          provider: course.provider,
          mappingStatus: mapping.mappingStatus,
          aivoClassId: mapping.aivoClassId,
          publishedVersionId,
          // Only a still-pending NEEDS_REVIEW convergence draft counts as
          // "draft"; once a human moved it on, there is no open draft.
          draftVersionId: latest && latest.status === "NEEDS_REVIEW" ? String(latest.id) : null,
          counts: {
            approvedFocus: Number(alignmentCounts?.approvedFocus ?? 0),
            supplemental: Number(alignmentCounts?.supplemental ?? 0),
            unreviewed: Number(alignmentCounts?.unreviewed ?? 0),
          },
          diffSummary: provenance?.lastDiff?.summary ?? null,
          convergedAt: provenance?.convergedAt ?? null,
        });
      }
      return { connectionId: connection.id, courses };
    },
  );

  app.post(
    "/api/classroom-sync/connections/:connectionId/courses/:externalCourseId/converge",
    {
      schema: convergeCourseSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.course_converged", {
        entityType: "external_course",
        entityId: (r: AnyReq) => r.params?.externalCourseId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ADMIN_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });
      try {
        // The producer of "send to teacher review": the NEEDS_REVIEW draft
        // lands in the teacher's existing review workspace.
        return await convergeCourseCurriculum(db, {
          connectionId: connection.id,
          externalCourseId: req.params.externalCourseId,
          tenantId: connection.tenantId,
          actorId: String(user.sub ?? user.userId ?? ""),
        });
      } catch (err) {
        if (err instanceof ConvergenceError) {
          if (err.code === "course_not_found") return reply.code(404).send({ error: err.message });
          return reply.code(409).send({ error: err.message });
        }
        throw err;
      }
    },
  );

  app.post(
    "/api/classroom-sync/connections/:connectionId/retry-failed",
    {
      schema: retryFailedSchema,
      preHandler: gate,
      ...audited("integration.classroom_sync.retry_failed_triggered", {
        entityType: "connection",
        entityId: (r: AnyReq) => r.params?.connectionId ?? "",
      }),
    },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ADMIN_ROLES);
      if (!user) return;
      const connection = await loadConnection(db, user, req.params.connectionId);
      if (!connection) return reply.code(404).send({ error: "Connection not found" });

      // The sync engine has no single "failed-only" job type; what it DOES
      // support is per-course targeting via externalCourseRowId. So retry
      // scoping = enumerate ERROR-state cursors and re-trigger each failed
      // resource individually (never a blanket full sync).
      const failedCursors = await db
        .select()
        .from(integrationSyncCursors)
        .where(and(eq(integrationSyncCursors.connectionId, connection.id), eq(integrationSyncCursors.status, "ERROR")));

      const retried: Array<Record<string, unknown>> = [];
      const skipped: Array<Record<string, unknown>> = [];
      for (const cursor of failedCursors) {
        if (cursor.resourceType === "COURSES") {
          // Connection-level discovery cursor: re-run discovery itself.
          const outcome = await enqueueOrRun(connection, "instructional.discovery", reply, user);
          if (reply.sent) return; // queue unavailable — 503 already answered
          retried.push({ resourceType: cursor.resourceType, courseKey: cursor.courseKey, ...(outcome as object) });
          continue;
        }
        const [course] = await db
          .select()
          .from(externalCourses)
          .where(
            and(
              eq(externalCourses.connectionId, connection.id),
              eq(externalCourses.externalId, cursor.courseKey),
              isNull(externalCourses.deletedAt),
            ),
          )
          .limit(1);
        if (!course) {
          skipped.push({
            resourceType: cursor.resourceType,
            courseKey: cursor.courseKey,
            reason: "course no longer present on this connection",
          });
          continue;
        }
        // SUBMISSIONS cursors retry the submissions job; every other
        // course-scoped resource (COURSEWORK/TOPICS/MATERIALS) is repaired by
        // a per-course full pull, which re-fetches topics + classwork and
        // reconciles tombstones.
        const jobType: SyncJobType =
          cursor.resourceType === "SUBMISSIONS" ? "instructional.submissions" : "instructional.full";
        const outcome = await enqueueOrRun(connection, jobType, reply, user, String(course.id));
        if (reply.sent) return;
        retried.push({ resourceType: cursor.resourceType, courseKey: cursor.courseKey, ...(outcome as object) });
      }
      return { connectionId: connection.id, retried, skipped };
    },
  );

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
    const teacherUserId = String(user.sub ?? user.userId ?? "");
    const rows = await db
      .select()
      .from(classrooms)
      .where(eq(classrooms.teacherId, teacherUserId));
    const map = new Map<string, any>(rows.map((c: any) => [String(c.id), c]));
    try {
      const coTaught = await db
        .select({ classroom: classrooms })
        .from(classroomCoTeachers)
        .innerJoin(classrooms, eq(classroomCoTeachers.classroomId, classrooms.id))
        .where(
          and(
            eq(classroomCoTeachers.userId, teacherUserId),
            eq(classroomCoTeachers.status, "active"),
          ),
        );
      for (const { classroom } of coTaught) {
        map.set(String(classroom.id), classroom);
      }
    } catch {
      // Partial test schemas without classroom_co_teachers fall back to primary teacherId.
    }
    return map;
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
            eq(externalContentAlignments.machineState, "UNRESOLVED"),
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
    // Legacy filter names mapped onto machine states (D03 replaces this UI):
    // "pending" = needs attention (unresolved/still resolving),
    // "approved" = aligned, "conflicts" = excluded, "supplemental" = unresolved.
    if (filter === "pending")
      items = items.filter(
        (i: any) => ["UNRESOLVED", "RESOLVING"].includes(i.alignment?.machineState) && !i.deletedAt,
      );
    if (filter === "approved") items = items.filter((i: any) => i.alignment?.machineState === "ALIGNED");
    if (filter === "conflicts") items = items.filter((i: any) => i.alignment?.machineState === "EXCLUDED");
    if (filter === "deleted") items = items.filter((i: any) => i.deletedAt);
    if (filter === "supplemental") items = items.filter((i: any) => i.alignment?.machineState === "UNRESOLVED");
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
      // R04: a teacher's review authority is their OWN classes, not the
      // whole tenant — supplying another class's alignment ID must fail.
      const authorizedClassIds =
        user.role === "TEACHER" ? [...(await teacherClassrooms(user)).keys()] : undefined;
      let updated;
      try {
        updated = await reviewAlignment(db, tenantOf(user), req.params.alignmentId, {
          action: body.action,
          reviewerId: String(user.sub ?? user.userId ?? ""),
          edit: body.edit,
          note: body.note,
          authorizedClassIds,
        });
      } catch (err) {
        if (err instanceof AlignmentEditValidationError) {
          return reply.code(400).send({ error: err.message, field: err.field });
        }
        throw err;
      }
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
      // R04: same class-scoped authority as the single-review route.
      const authorizedClassIds =
        user.role === "TEACHER" ? [...(await teacherClassrooms(user)).keys()] : undefined;
      for (const id of body.alignmentIds) {
        try {
          const updated = await reviewAlignment(db, tenantOf(user), id, {
            action: body.action,
            reviewerId: String(user.sub ?? user.userId ?? ""),
            note: body.note,
            authorizedClassIds,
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

  app.get(
    "/api/classroom-sync/teacher/module-changes",
    { schema: teacherModuleChangesSchema, preHandler: gate },
    async (req: AnyReq, reply: AnyReply) => {
      const user = await requireRole(req, reply, ["TEACHER", ...ADMIN_ROLES]);
      if (!user) return;
      const { externalCourseId } = req.query as { externalCourseId?: string };
      if (!externalCourseId) return reply.code(400).send({ error: "externalCourseId is required" });
      const [course] = await db
        .select()
        .from(externalCourses)
        .where(eq(externalCourses.id, externalCourseId))
        .limit(1);
      if (!course || (!isPlatform(user) && course.tenantId !== tenantOf(user))) {
        return reply.code(404).send({ error: "Course not found" });
      }
      if (user.role === "TEACHER") {
        // Same course-mapped-to-own-classroom rule the teacher item detail
        // enforces: no mapping to a class this teacher owns → 404 (no
        // existence leak).
        const myClassrooms = await teacherClassrooms(user);
        const [mapping] = await db
          .select()
          .from(externalCourseMappings)
          .where(
            and(
              eq(externalCourseMappings.externalCourseId, course.id),
              inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
            ),
          )
          .limit(1);
        if (!mapping?.aivoClassId || !myClassrooms.has(String(mapping.aivoClassId))) {
          return reply.code(404).send({ error: "Course not found" });
        }
      }
      const latest = await latestConvergenceVersion(course);
      if (!latest) {
        // Honest empty state: the course has never been converged.
        return {
          externalCourseId: course.id,
          courseName: course.name,
          provider: course.provider,
          draftVersionId: null,
          status: null,
          convergedAt: null,
          diff: [],
          summary: null,
        };
      }
      const provenance = (latest.provenance as any)?.classroomSync ?? {};
      return {
        externalCourseId: course.id,
        courseName: course.name,
        provider: course.provider,
        draftVersionId: String(latest.id),
        status: latest.status,
        convergedAt: provenance.convergedAt ?? null,
        diff: provenance.lastDiff?.rows ?? [],
        summary: provenance.lastDiff?.summary ?? null,
      };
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
    if (user.role === "TEACHER") {
      // B04: this sibling read returns learner names/progress — it needs the
      // same course-mapped-to-own-classroom rule as the item detail route.
      // No mapping to a class this teacher owns → 404 (no existence leak).
      const myClassrooms = await teacherClassrooms(user);
      const [mapping] = await db
        .select()
        .from(externalCourseMappings)
        .where(
          and(
            eq(externalCourseMappings.externalCourseId, item.externalCourseId),
            inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
          ),
        )
        .limit(1);
      if (!mapping?.aivoClassId || !myClassrooms.has(String(mapping.aivoClassId))) {
        return reply.code(404).send({ error: "Item not found" });
      }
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
      // Round 2 / R: a learner released from the district is not on the teacher's roster.
      .where(
        and(
          eq(externalLearnerAssignments.classworkItemId, item.id),
          isNull(externalLearnerAssignments.deletedAt),
          isNull(learners.districtReleasedAt),
        ),
      );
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

  /**
   * Learner-scoped access for the classwork feed. `mode: "read"` serves the
   * GETs; `mode: "write"` serves the practice-state POST and keeps the rule
   * it always had (writes are not widened).
   *
   * READ (decision 3, workstream G — "anything granted is available to the
   * granted caregiver"): a PARENT / CAREGIVER / TEACHER caller who is not the
   * owning parent (and, for a teacher, not enrolled-teacher of the learner)
   * is decided on the canonical learner read policy — @aivo/db
   * `authorizeLearnerRead` with CAREGIVER_ASSIGNMENTS_READ, the policy
   * family-svc already uses for assignments shared with a learner. It admits
   * a co-parent, a live (tombstone-aware) teacher link and a caregiver grant
   * carrying `caregiver.assignments.view` / `caregiver.dashboard.view` /
   * `caregiver.progress.view`; a revoked, suspended or expired grant, or one
   * without those keys, keeps the typed 403 `learner_access_denied` with the
   * policy reason beside it. The learner-self, tenant fence and admin-role
   * paths are unchanged (this service has no support-drilldown audit of its
   * own; admins stay tenant-scoped exactly as before).
   */
  async function authorizeLearnerAccess(
    req: AnyReq,
    reply: AnyReply,
    learnerId: string,
    mode: "read" | "write",
  ): Promise<{ user: any; learner: any } | null> {
    const user = await requireRole(req, reply, ["LEARNER", "PARENT", "CAREGIVER", "TEACHER", ...SCHOOL_ROLES]);
    if (!user) return null;
    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
    if (!learner) {
      reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
      return null;
    }
    if (!isPlatform(user) && String(learner.tenantId) !== tenantOf(user)) {
      reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
      return null;
    }
    const uid = String(user.sub ?? user.userId ?? "");
    if (user.role === "LEARNER" && String(learner.userId) !== uid) {
      reply.code(403).send({ error: "You can only view your own classwork", code: "learner_access_denied" });
      return null;
    }
    const isGuardianRole = user.role === "PARENT" || user.role === "CAREGIVER";
    if (isGuardianRole && String(learner.parentId) === uid) return { user, learner };
    let enrolledTeacher = false;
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
      enrolledTeacher = enrolled.length > 0;
      if (enrolledTeacher) return { user, learner };
    }
    if (!isGuardianRole && user.role !== "TEACHER") return { user, learner };

    // Not the owner / enrolled teacher. Writes keep the old refusal.
    const denial =
      user.role === "TEACHER"
        ? "This learner is not in your classes"
        : "You can only view your own learners";
    if (mode === "write") {
      reply.code(403).send({ error: denial, code: "learner_access_denied" });
      return null;
    }
    let reason: string;
    try {
      const decision = await authorizeCanonicalLearnerRead(
        db,
        { sub: uid, tenantId: tenantOf(user), role: String(user.role), learnerId: undefined },
        learnerId,
        CAREGIVER_ASSIGNMENTS_READ,
      );
      if (decision.allow) return { user, learner };
      reason = decision.reason;
    } catch {
      reason = "authorization_unavailable";
    }
    reply.code(403).send({ error: denial, code: "learner_access_denied", reason });
    return null;
  }

  const authorizeLearnerRead = (req: AnyReq, reply: AnyReply, learnerId: string) =>
    authorizeLearnerAccess(req, reply, learnerId, "read");
  const authorizeLearnerWrite = (req: AnyReq, reply: AnyReply, learnerId: string) =>
    authorizeLearnerAccess(req, reply, learnerId, "write");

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

  /**
   * C8 (mobile Classwork): is the provider that feeds this learner's
   * classwork connected? Derived from stored connection rows only:
   *   - the connections behind the learner's own synced assignments, or —
   *     when nothing has synced for them yet — the tenant's classroom
   *     connections (google_classroom | canvas_lms | schoology);
   *   - `connected` when any is active/syncing/authorized; `disconnected`
   *     when every one is disconnected or in error; otherwise `unknown`
   *     (pending, none at all, or the status could not be read) with a
   *     `reason`. An empty feed with `connected` is a true "nothing due";
   *     with `disconnected` it is "reconnect to see classwork".
   */
  async function providerConnectionFor(learnerId: string, tenantId: string | null) {
    try {
      const viaAssignments = await db
        .selectDistinct({
          id: integrationConnections.id,
          connectorId: integrationConnections.connectorId,
          status: integrationConnections.status,
          lastSyncAt: integrationConnections.lastSyncAt,
        })
        .from(externalLearnerAssignments)
        .innerJoin(externalClassworkItems, eq(externalLearnerAssignments.classworkItemId, externalClassworkItems.id))
        .innerJoin(externalCourses, eq(externalClassworkItems.externalCourseId, externalCourses.id))
        .innerJoin(integrationConnections, eq(externalCourses.connectionId, integrationConnections.id))
        .where(eq(externalLearnerAssignments.learnerId, learnerId));
      const rows =
        viaAssignments.length > 0 || !tenantId
          ? viaAssignments
          : await db
              .select({
                id: integrationConnections.id,
                connectorId: integrationConnections.connectorId,
                status: integrationConnections.status,
                lastSyncAt: integrationConnections.lastSyncAt,
              })
              .from(integrationConnections)
              .where(
                and(
                  eq(integrationConnections.tenantId, tenantId),
                  inArray(integrationConnections.connectorId, ["google_classroom", "canvas_lms", "schoology"]),
                ),
              );
      return deriveProviderConnection(rows);
    } catch (err) {
      return {
        providerConnection: "unknown" as const,
        providerConnectionReason: "status_unreadable" as const,
        providers: [],
      };
    }
  }

  app.get("/api/classroom-sync/learner/:learnerId/classwork", { schema: learnerFeedSchema, preHandler: gate }, async (req: AnyReq, reply: AnyReply) => {
    const authorized = await authorizeLearnerRead(req, reply, req.params.learnerId);
    if (!authorized) return;
    const { tab } = req.query as { tab?: string };
    let entries: unknown[];
    try {
      entries = await learnerFeed(req.params.learnerId, tab);
    } catch (err) {
      // Fail closed: an unreadable feed is not an empty one.
      integrationRouteLog.logger.warn({ err }, "learner classwork feed unavailable");
      return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
    }
    const connection = await providerConnectionFor(req.params.learnerId, authorized.learner?.tenantId ?? null);
    return {
      learnerId: req.params.learnerId,
      entries,
      // Additive (C8).
      ...connection,
      readAt: new Date().toISOString(),
    };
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
    // R09: the SAME eligibility the feed applies — a live (non-tombstoned)
    // assignment, a current item/course, and a reached availability window.
    // A direct URL must not out-see the eligible feed.
    //
    // D04: an item that WAS this learner's assignment but was withdrawn at
    // the source (assignment tombstoned, or item/course deleted) is 410
    // source_unavailable — a distinct, no-fault state the client renders
    // calmly — while "never yours" stays an indistinguishable 404.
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
    if (
      assignment.deletedAt ||
      row.item.deletedAt ||
      row.course.deletedAt ||
      String(row.item.sourceState) === "DELETED"
    ) {
      return reply.code(410).send({ error: "source_unavailable" });
    }
    if (row.item.availableAt && new Date(row.item.availableAt).getTime() > Date.now()) {
      return reply.code(404).send({ error: "Item not found" });
    }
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
      // A WRITE (the learner's practice state): not widened by decision 3.
      const authorized = await authorizeLearnerWrite(req, reply, req.params.learnerId);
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
      // R09: transitions run forward from live states only — a SUPERSEDED
      // entry (withdrawn/changed source) cannot become SELECTED or COMPLETED
      // through a stale client or a race. Re-completing a COMPLETED entry
      // stays idempotent.
      const allowedStates =
        body.action === "started" ? ["ACTIVE", "SELECTED"] : ["ACTIVE", "SELECTED", "COMPLETED"];
      const [updated] = await db
        .update(learnerInstructionalQueue)
        .set(patch)
        .where(
          and(
            eq(learnerInstructionalQueue.learnerId, req.params.learnerId),
            eq(learnerInstructionalQueue.itemKey, String(req.params.itemId)),
            inArray(learnerInstructionalQueue.state, allowedStates),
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
      } else {
        // R04: teacher links previously wrote the supplied id unchecked. The
        // target must be a real user in the connection's own tenant — a
        // foreign or invented id must never become a provider identity link.
        const [target] = await db
          .select({ id: users.id, tenantId: users.tenantId })
          .from(users)
          .where(eq(users.id, body.aivoId))
          .limit(1);
        if (!target || String(target.tenantId) !== String(mapping.connection.tenantId)) {
          return reply.code(404).send({ error: "User not found in this tenant" });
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
      if (mapping.mapping.externalType === "teacher") {
        await syncClassroomCoTeachersForConnection(db, mapping.connection, {
          actorUserId: String(user.sub ?? user.userId ?? ""),
        });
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
      const previousAivoId = mapping.mapping.aivoId ? String(mapping.mapping.aivoId) : null;
      const updated = await db.transaction(async (tx: any) => {
        const [saved] = await tx
          .update(integrationRosterMappings)
          .set({ aivoId: null, updatedAt: new Date() })
          .where(eq(integrationRosterMappings.id, mapping.mapping.id))
          .returning();
        if (mapping.mapping.externalType === "teacher" && previousAivoId) {
          await removeUnlinkedCoTeacherForConnection(tx, mapping.connection, previousAivoId, String(user.sub ?? user.userId ?? ""));
        }
        return saved;
      });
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
    // Platform kill switch short-circuits immediately before any external JWKS or DB work.
    if (isFeatureKilled("classroomSync") || isFeatureKilled("classroomSyncNotifications")) {
      return reply.code(204).send();
    }
    if (!db) {
      // Without a DB handle, fall back to process-env check so unit tests with db=null
      // still acknowledge dark pushes with 204 when fleet flags are off.
      const envFlags = await resolveTenantSyncFlags(null, null);
      if (!envFlags.classroomSync || !envFlags.classroomSyncNotifications) {
        return reply.code(204).send();
      }
    }
    const audience = process.env.GC_PUBSUB_PUSH_AUDIENCE;
    const expectedSa = process.env.GC_PUBSUB_PUSH_SERVICE_ACCOUNT;
    if (!audience) {
      // When neither fleet flag is on and no push audience is provisioned,
      // acknowledge dark pushes with 204 so Pub/Sub stops redelivering.
      const envFlags = await resolveTenantSyncFlags(null, null);
      if (!envFlags.classroomSync || !envFlags.classroomSyncNotifications) {
        return reply.code(204).send();
      }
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

    // R06: durable inbox states. The event is recorded RECEIVED first and
    // becomes PROCESSED only after its delta jobs are actually enqueued —
    // the pre-fix code wrote PROCESSED before enqueueing, so a Redis
    // failure (or a crash in the window) made the redelivery read the dedup
    // row and acknowledge WITHOUT restoring the job. A redelivery of an
    // incomplete event now re-processes it under the same row.
    const inserted = await db
      .insert(integrationEventDedup)
      .values({
        provider: "google_classroom",
        eventId: messageId,
        outcome: "RECEIVED",
        expiresAt: new Date(Date.now() + 7 * 24 * 3600_000),
      })
      .onConflictDoNothing({ target: [integrationEventDedup.provider, integrationEventDedup.eventId] })
      .returning({ id: integrationEventDedup.id });
    let dedupRowId: string;
    if (inserted.length === 0) {
      const [existing] = await db
        .select({ id: integrationEventDedup.id, outcome: integrationEventDedup.outcome })
        .from(integrationEventDedup)
        .where(
          and(
            eq(integrationEventDedup.provider, "google_classroom"),
            eq(integrationEventDedup.eventId, messageId),
          ),
        )
        .limit(1);
      if (!existing) {
        // Row raced away (retention purge mid-request): let Pub/Sub redeliver.
        return reply.code(503).send({ error: "event inbox unavailable — will retry" });
      }
      if (existing.outcome !== "RECEIVED" && existing.outcome !== "ENQUEUE_FAILED") {
        // Terminal: already processed or deliberately skipped.
        return reply.code(200).send({ ok: true, deduplicated: true });
      }
      dedupRowId = String(existing.id);
    } else {
      dedupRowId = String(inserted[0].id);
    }
    const settleDedup = (patch: Record<string, unknown>) =>
      db.update(integrationEventDedup).set(patch).where(eq(integrationEventDedup.id, dedupRowId));

    let courseId: string | null = null;
    try {
      const decoded = JSON.parse(Buffer.from(String(body.message?.data ?? ""), "base64").toString("utf8"));
      const resourceCourse = decoded?.resourceId?.courseId;
      courseId = typeof resourceCourse === "string" && resourceCourse.length > 0 ? resourceCourse : null;
    } catch {
      courseId = null;
    }
    if (!courseId) {
      await settleDedup({ outcome: "SKIPPED_UNKNOWN" });
      return reply.code(200).send({ ok: true, skipped: "no courseId in payload" });
    }

    // R06: resolve the EXACT notification registrations for this upstream
    // course — never "the first course row sharing an externalId". Two
    // legitimate connections registered on one upstream course each get
    // their own delta, bound to their own connection and grant generation.
    const registrations = await db
      .select({
        registration: integrationNotificationRegistrations,
        connection: integrationConnections,
      })
      .from(integrationNotificationRegistrations)
      .innerJoin(
        integrationConnections,
        eq(integrationNotificationRegistrations.connectionId, integrationConnections.id),
      )
      .where(
        and(
          eq(integrationNotificationRegistrations.courseKey, String(courseId)),
          eq(integrationNotificationRegistrations.feedType, "COURSE_WORK_CHANGES"),
          eq(integrationNotificationRegistrations.status, "ACTIVE"),
          isNull(integrationNotificationRegistrations.deletedAt),
          eq(integrationConnections.connectorId, "google_classroom"),
        ),
      );
    const targets: Array<{ course: any; connection: any }> = [];
    for (const { registration, connection } of registrations) {
      if (connection.status === "disconnected") {
        await db
          .update(integrationNotificationRegistrations)
          .set({ status: "EXPIRED", deletedAt: new Date(), updatedAt: new Date() })
          .where(eq(integrationNotificationRegistrations.id, registration.id));
        continue;
      }
      const flags = await resolveTenantSyncFlags(db, connection.tenantId);
      const policy = await resolvePublishedProviderPolicy(
        db,
        connection.connectorId,
        connection.tenantId,
      ).catch(() => null);
      if (!flags.classroomSync || !flags.classroomSyncNotifications || (policy && !policy.allowed)) {
        await expireConnectionNotificationRegistrations(db, connection);
        continue;
      }
      const [course] = await db
        .select()
        .from(externalCourses)
        .where(
          and(
            eq(externalCourses.connectionId, connection.id),
            eq(externalCourses.externalId, String(courseId)),
            isNull(externalCourses.deletedAt),
          ),
        )
        .limit(1);
      if (course) targets.push({ course, connection });
    }
    if (targets.length === 0) {
      await settleDedup({ outcome: "SKIPPED_UNKNOWN" });
      return reply.code(200).send({ ok: true, skipped: "no active registration for course" });
    }

    for (const target of targets) {
      await db
        .update(integrationNotificationRegistrations)
        .set({ lastNotificationAt: new Date(), updatedAt: new Date() })
        .where(
          and(
            eq(integrationNotificationRegistrations.connectionId, target.connection.id),
            eq(integrationNotificationRegistrations.courseKey, String(courseId)),
          ),
        );
    }

    if (queue) {
      try {
        for (const target of targets) {
          await queue.enqueue({
            type: "instructional.delta",
            tenantId: target.connection.tenantId,
            connectorId: target.connection.connectorId,
            connectionId: target.connection.id,
            grantGeneration: target.connection.connectedAt
              ? new Date(target.connection.connectedAt).toISOString()
              : null,
            externalCourseRowId: target.course.id,
            attempt: 1,
          });
        }
      } catch (err: any) {
        // Enqueue failed (e.g. Redis down): keep the event recoverable and
        // let Pub/Sub redeliver — never acknowledge dropped work. A partial
        // multi-target enqueue is safe to repeat: delta jobs are idempotent.
        await settleDedup({ outcome: "ENQUEUE_FAILED" }).catch(() => undefined);
        integrationRouteLog.logger.error({ err, messageId }, "google push enqueue failed");
        return reply.code(503).send({ error: "sync queue unavailable — will retry" });
      }
    }
    await settleDedup({
      outcome: "PROCESSED",
      tenantId: targets[0].connection.tenantId,
      connectionId: targets[0].connection.id,
    });
    return reply.code(200).send({ ok: true, enqueued: queue ? targets.length : 0 });
  });
}
