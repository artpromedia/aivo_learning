/**
 * IX04 — LMS assignments (contract §F3).
 *
 * POST  /api/lms/assignments       teacher creates an AIVO assignment on an
 *                                  API connection (Google Classroom / Canvas /
 *                                  Schoology): provider coursework/assignment +
 *                                  an `lms_assignments` row. Gated on
 *                                  classroomSync AND classroomSyncSubmissions
 *                                  (409 feature_disabled while either is off).
 * GET   /api/lms/assignments?classroomId=
 * GET   /api/lms/assignments/:id
 * PATCH /api/lms/assignments/:id   {gradingMode?, status?} — creator teacher
 *                                  or a school/district admin.
 *
 * Self-authenticating with the identity JWT (like the classroom-sync routes).
 * The tenant is the JWT's tenant ONLY; every read/write is scoped by it, and
 * the connection must belong to it. Provider calls go through
 * instructional/lms-write.ts (SSRF-guarded, redirect-refusing) with bodies
 * from passback/payloads.ts (allowlisted: title, points, grading type and the
 * AIVO activity URL — nothing about any learner).
 *
 * The LTI deep-link flow creates LTI rows (lti-jit area); the reads and the
 * PATCH serve both.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, desc, eq, isNull } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import type { OutboundLookup } from "@aivo/security/outbound-url";
import {
  LMS_ACTIVITY_TYPES,
  LMS_GRADING_MODES,
  classroomEnrollments,
  classrooms,
  integrationConnections,
  learners,
  lmsAssignments,
  type LmsActivityType,
  type LmsGradingMode,
} from "@aivo/db";
import { ENTERPRISE_FLAG_ENV_VARS } from "@aivo/feature-flags";
import { isFeatureEnabled } from "../lib/feature-gate.js";
import { buildCtx } from "../instructional/sync-runner.js";
import {
  apiProviderIssuer,
  canvasCreateAssignment,
  classroomCreateCourseWork,
  providerBearer,
  schoologyCreateAssignment,
  type LmsHttpOutcome,
} from "../instructional/lms-write.js";
import {
  buildCanvasAssignmentBody,
  buildClassroomCourseWorkBody,
  buildSchoologyAssignmentBody,
} from "../passback/payloads.js";
import { requestCourseLink } from "../passback/course-link-client.js";
import { isUuid } from "../passback/event.js";

const CREATOR_ROLES = ["TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN"];
const ADMIN_ROLES = ["SCHOOL_ADMIN", "DISTRICT_ADMIN"];
const READ_ROLES = [...CREATOR_ROLES, "PLATFORM_ADMIN", "LEARNER"];

/** integration_connections.connector_id → lms provider. */
const CONNECTOR_PROVIDER: Record<string, "google_classroom" | "canvas" | "schoology"> = {
  google_classroom: "google_classroom",
  canvas_lms: "canvas",
  schoology: "schoology",
};

export interface LmsAssignmentRouteOptions {
  fetchImpl?: typeof fetch;
  lookup?: OutboundLookup;
  tenantSvcUrl?: string;
  appUrl?: string;
}

function appUrl(opts: LmsAssignmentRouteOptions): string {
  const url = opts.appUrl ?? process.env.APP_URL ?? (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000");
  return url.replace(/\/$/, "");
}

async function authenticate(req: any, reply: any, roles: string[]): Promise<any | null> {
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "unauthorized" });
    return null;
  }
  let user: any;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    reply.code(401).send({ error: "unauthorized" });
    return null;
  }
  if (!roles.includes(String(user.role)) || !isUuid(user.tenantId) || !isUuid(user.sub)) {
    reply.code(403).send({ error: "forbidden" });
    return null;
  }
  return user;
}

/** classroomSync AND classroomSyncSubmissions, one uniform envelope. */
async function requireSubmissionWrites(_req: any, reply: any): Promise<void> {
  for (const feature of ["classroomSync", "classroomSyncSubmissions"] as const) {
    if (!isFeatureEnabled(feature)) {
      reply.code(409).send({
        error: "feature_disabled",
        feature,
        detail: `Set ${ENTERPRISE_FLAG_ENV_VARS[feature]}=true to enable this capability.`,
      });
      return;
    }
  }
}

function serialize(row: any) {
  return {
    id: row.id,
    provider: row.provider,
    activityType: row.activityType,
    activityId: row.activityId,
    title: row.title,
    gradingMode: row.gradingMode,
    scoreMaximum: Number(row.scoreMaximum),
    status: row.status,
    classroomId: row.classroomId ?? null,
  };
}

function boundedString(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length >= 1 && value.length <= max;
}

interface CreateBody {
  connectionId: string;
  externalCourseId: string;
  activityType: LmsActivityType;
  activityId: string;
  title: string;
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
  dueAt?: Date;
}

function parseCreateBody(body: any): { ok: true; value: CreateBody } | { ok: false; field: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, field: "body" };
  if (!isUuid(body.connectionId)) return { ok: false, field: "connectionId" };
  if (!boundedString(body.externalCourseId, 255)) return { ok: false, field: "externalCourseId" };
  if (!(LMS_ACTIVITY_TYPES as readonly unknown[]).includes(body.activityType)) return { ok: false, field: "activityType" };
  if (!boundedString(body.activityId, 256)) return { ok: false, field: "activityId" };
  if (!boundedString(body.title, 500)) return { ok: false, field: "title" };
  if (!(LMS_GRADING_MODES as readonly unknown[]).includes(body.gradingMode)) return { ok: false, field: "gradingMode" };
  let scoreMaximum = 100;
  if (body.scoreMaximum !== undefined && body.scoreMaximum !== null) {
    if (typeof body.scoreMaximum !== "number" || !Number.isFinite(body.scoreMaximum) || body.scoreMaximum <= 0 || body.scoreMaximum > 100_000) {
      return { ok: false, field: "scoreMaximum" };
    }
    scoreMaximum = Math.round(body.scoreMaximum * 100) / 100;
  }
  let dueAt: Date | undefined;
  if (body.dueAt !== undefined && body.dueAt !== null) {
    if (typeof body.dueAt !== "string") return { ok: false, field: "dueAt" };
    dueAt = new Date(body.dueAt);
    if (Number.isNaN(dueAt.getTime())) return { ok: false, field: "dueAt" };
  }
  return {
    ok: true,
    value: {
      connectionId: body.connectionId,
      externalCourseId: body.externalCourseId.trim(),
      activityType: body.activityType,
      activityId: body.activityId.trim(),
      title: body.title.trim(),
      gradingMode: body.gradingMode,
      scoreMaximum,
      dueAt,
    },
  };
}

/** Provider id from a create response (all three answer `{ id }`). */
function createdId(outcome: LmsHttpOutcome): string | null {
  if (outcome.kind !== "ok") return null;
  const id = (outcome.json as { id?: unknown } | null)?.id;
  return id === undefined || id === null || String(id).length === 0 || String(id).length > 255 ? null : String(id);
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

export function registerLmsAssignmentRoutes(
  app: FastifyInstance,
  db: any,
  opts: LmsAssignmentRouteOptions = {},
): void {
  app.post("/api/lms/assignments", { preHandler: requireSubmissionWrites }, async (req: any, reply: any) => {
    const user = await authenticate(req, reply, CREATOR_ROLES);
    if (!user) return reply;
    if (!db) return reply.code(503).send({ error: "database_unavailable" });
    const parsed = parseCreateBody(req.body);
    if (!parsed.ok) return reply.code(400).send({ error: "invalid_request", field: parsed.field });
    const input = parsed.value;
    const tenantId = String(user.tenantId);

    const [connection] = await db
      .select()
      .from(integrationConnections)
      .where(and(eq(integrationConnections.id, input.connectionId), eq(integrationConnections.tenantId, tenantId)))
      .limit(1);
    const provider = connection ? CONNECTOR_PROVIDER[String(connection.connectorId)] : undefined;
    if (!connection || !provider) return reply.code(404).send({ error: "connection_not_found" });
    if (connection.status !== "active" && connection.status !== "authorized") {
      return reply.code(409).send({ error: "connection_inactive" });
    }
    const config = (connection.config ?? {}) as Record<string, unknown>;
    const issuer = apiProviderIssuer(provider, config);
    if (!issuer) return reply.code(409).send({ error: "connection_misconfigured" });

    // Course → AIVO classroom (tenant-svc). defaultSchoolId only ever comes
    // from the verified connection config, never from the request body.
    const defaultSchoolId = isUuid(config.defaultSchoolId) ? config.defaultSchoolId : undefined;
    const link = await requestCourseLink(
      {
        tenantId,
        provider,
        issuer,
        externalCourseId: input.externalCourseId,
        title: input.title,
        teacherUserId: user.role === "TEACHER" ? String(user.sub) : undefined,
        defaultSchoolId,
      },
      { fetchImpl: opts.fetchImpl, tenantSvcUrl: opts.tenantSvcUrl },
    );
    if (!link.ok) return reply.code(link.status).send({ error: link.error });

    const [classroom] = await db
      .select({ id: classrooms.id, teacherId: classrooms.teacherId })
      .from(classrooms)
      .where(and(eq(classrooms.id, link.classroomId), eq(classrooms.tenantId, tenantId)))
      .limit(1);
    if (!classroom) return reply.code(409).send({ error: "classroom_not_in_tenant" });
    if (user.role === "TEACHER" && classroom.teacherId !== user.sub) {
      return reply.code(403).send({ error: "not_course_teacher" });
    }

    const assignmentId = randomUUID();
    const base = appUrl(opts);
    if (!base) return reply.code(503).send({ error: "app_url_unconfigured" });
    const createInput = {
      title: input.title,
      scoreMaximum: input.scoreMaximum,
      gradingMode: input.gradingMode,
      activityUrl: `${base}/lti/activities/${assignmentId}`,
      dueAt: input.dueAt,
    };

    const ctx = await buildCtx(db, connection, opts.fetchImpl);
    const bearer = providerBearer(provider, ctx);
    if (!bearer) return reply.code(409).send({ error: "credentials_missing" });
    const writeOpts = { fetchImpl: opts.fetchImpl, lookup: opts.lookup };
    const outcome =
      provider === "google_classroom"
        ? await classroomCreateCourseWork(ctx, bearer, input.externalCourseId, buildClassroomCourseWorkBody(createInput), writeOpts)
        : provider === "canvas"
          ? await canvasCreateAssignment(ctx, bearer, input.externalCourseId, buildCanvasAssignmentBody(createInput), writeOpts)
          : await schoologyCreateAssignment(ctx, bearer, input.externalCourseId, buildSchoologyAssignmentBody(createInput), writeOpts);
    if (outcome.kind === "http" && outcome.status >= 400 && outcome.status < 500) {
      return reply.code(502).send({ error: "provider_rejected", status: outcome.status });
    }
    if (outcome.kind === "unsafe_url") return reply.code(502).send({ error: "provider_url_unsafe" });
    const externalAssignmentId = createdId(outcome);
    if (!externalAssignmentId) return reply.code(503).send({ error: "provider_unavailable" });

    try {
      await db.insert(lmsAssignments).values({
        id: assignmentId,
        tenantId,
        provider,
        connectionId: connection.id,
        issuer,
        externalCourseId: input.externalCourseId,
        externalAssignmentId,
        classroomId: classroom.id,
        activityType: input.activityType,
        activityId: input.activityId,
        title: input.title,
        gradingMode: input.gradingMode,
        scoreMaximum: input.scoreMaximum,
        createdByUserId: String(user.sub),
        status: "active",
      });
    } catch (err) {
      if (isUniqueViolation(err)) return reply.code(409).send({ error: "assignment_exists" });
      throw err;
    }
    return reply.code(201).send({ assignmentId, externalAssignmentId });
  });

  /** Can this user read assignments of `classroomId` (tenant already checked)? */
  async function canReadClassroom(user: any, classroomId: string | null): Promise<boolean> {
    if (user.role !== "LEARNER") return true;
    if (!classroomId) return false;
    const [row] = await db
      .select({ id: classroomEnrollments.id })
      .from(classroomEnrollments)
      .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
      .where(
        and(
          eq(classroomEnrollments.classroomId, classroomId),
          isNull(classroomEnrollments.removedAt),
          eq(learners.userId, String(user.sub)),
          eq(learners.tenantId, String(user.tenantId)),
        ),
      )
      .limit(1);
    return !!row;
  }

  app.get("/api/lms/assignments", async (req: any, reply: any) => {
    const user = await authenticate(req, reply, READ_ROLES);
    if (!user) return reply;
    if (!db) return reply.code(503).send({ error: "database_unavailable" });
    const classroomId = req.query?.classroomId;
    if (classroomId !== undefined && !isUuid(classroomId)) {
      return reply.code(400).send({ error: "invalid_request", field: "classroomId" });
    }
    if (user.role === "LEARNER" && !(await canReadClassroom(user, classroomId ?? null))) {
      return reply.code(403).send({ error: "forbidden" });
    }
    const filters = [eq(lmsAssignments.tenantId, String(user.tenantId))];
    if (classroomId) filters.push(eq(lmsAssignments.classroomId, classroomId));
    if (user.role === "LEARNER") filters.push(eq(lmsAssignments.status, "active"));
    const rows = await db
      .select()
      .from(lmsAssignments)
      .where(and(...filters))
      .orderBy(desc(lmsAssignments.createdAt))
      .limit(200);
    return { assignments: (rows as any[]).map(serialize) };
  });

  app.get("/api/lms/assignments/:id", async (req: any, reply: any) => {
    const user = await authenticate(req, reply, READ_ROLES);
    if (!user) return reply;
    if (!db) return reply.code(503).send({ error: "database_unavailable" });
    if (!isUuid(req.params?.id)) return reply.code(404).send({ error: "not_found" });
    const [row] = await db
      .select()
      .from(lmsAssignments)
      .where(and(eq(lmsAssignments.id, req.params.id), eq(lmsAssignments.tenantId, String(user.tenantId))))
      .limit(1);
    if (!row || !(await canReadClassroom(user, row.classroomId ?? null))) {
      return reply.code(404).send({ error: "not_found" });
    }
    return serialize(row);
  });

  app.patch("/api/lms/assignments/:id", async (req: any, reply: any) => {
    const user = await authenticate(req, reply, CREATOR_ROLES);
    if (!user) return reply;
    if (!db) return reply.code(503).send({ error: "database_unavailable" });
    if (!isUuid(req.params?.id)) return reply.code(404).send({ error: "not_found" });
    const body = req.body ?? {};
    const patch: Record<string, unknown> = {};
    if (body.gradingMode !== undefined) {
      if (!(LMS_GRADING_MODES as readonly unknown[]).includes(body.gradingMode)) {
        return reply.code(400).send({ error: "invalid_request", field: "gradingMode" });
      }
      patch.gradingMode = body.gradingMode;
    }
    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "archived") {
        return reply.code(400).send({ error: "invalid_request", field: "status" });
      }
      patch.status = body.status;
    }
    if (Object.keys(patch).length === 0) return reply.code(400).send({ error: "invalid_request", field: "body" });

    const [row] = await db
      .select()
      .from(lmsAssignments)
      .where(and(eq(lmsAssignments.id, req.params.id), eq(lmsAssignments.tenantId, String(user.tenantId))))
      .limit(1);
    if (!row) return reply.code(404).send({ error: "not_found" });
    if (!ADMIN_ROLES.includes(String(user.role)) && row.createdByUserId !== user.sub) {
      return reply.code(403).send({ error: "forbidden" });
    }
    if (patch.status === "active" && row.provider === "lti" && !row.lineitemUrl) {
      // An LTI row becomes active only once a launch bound its line item.
      return reply.code(409).send({ error: "lineitem_missing" });
    }
    const [updated] = await db
      .update(lmsAssignments)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(lmsAssignments.id, row.id), eq(lmsAssignments.tenantId, String(user.tenantId))))
      .returning();
    return serialize(updated);
  });
}
