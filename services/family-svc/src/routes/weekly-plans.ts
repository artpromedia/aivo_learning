/**
 * Direct weekly lesson plans (CC-14 / D07, 2026-09-17) — the no-LMS
 * operating mode's weekly layer, plus the authorized learning-context list
 * the flow starts from.
 *
 * GET  /api/teacher/learning-contexts — the children/groups/classes this
 *   caller ACTUALLY teaches: owned classrooms + ACCEPTED learner-teacher
 *   grants. Relationship-based only; an upload never grants authority, and
 *   a name inside a document is not access permission.
 *
 * POST /api/teacher/weekly-plans — create a plan for a context. Typed
 *   objectives validate synchronously; a document-only plan uses the
 *   document's ALREADY-EXTRACTED text (traceable line provenance) — dates
 *   and objectives are never invented, missing ones become a
 *   NEEDS_CORRECTION state naming EXACTLY the missing field. An overlap
 *   with a live plan lands CONFLICT: an explicit pick resolves it, newest
 *   never silently wins. Ordinary save + successful validation activates
 *   the revision — no approval step. Idempotent on (scope, subject,
 *   weekStart, fingerprint).
 *
 * GET  /api/teacher/weekly-plans?contextType=&contextId= — list with the
 *   COMPUTED status (active/scheduled/expired derive from the week window
 *   at read time; expired can never render as current).
 * PATCH /api/teacher/weekly-plans/:id — corrections (only the missing or
 *   named fields); bumps revision in place so affected future targets
 *   re-resolve from live rows. A SUPERSEDED/WITHDRAWN plan is terminal —
 *   a late correction cannot reactivate it (409).
 * POST /api/teacher/weekly-plans/:id/withdraw
 * POST /api/teacher/weekly-plans/:id/resolve-conflict { keep: "this" | "existing" }
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  classrooms,
  curriculumDocuments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  learners,
  schools,
  weeklyPlans,
  withTenantContext,
  withoutTenantContext,
} from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
import { listTeacherLearnerIds, resolveTeacherLink } from "../lib/policy.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { gradeForScope, mapWeeklyPlanObjectivesSafe } from "../lib/objective-mapping.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

const LIVE_STATES = ["PROCESSING", "NEEDS_CORRECTION", "READY", "CONFLICT"] as const;
const MAX_OBJECTIVES = 20;
const MAX_OBJECTIVE_CHARS = 300;

import {
  isAdministrativeLine,
  objectivesFromExtractedText,
  weeklyPlanFingerprint,
  type PlanObjective,
} from "../lib/weekly-plan-parse-bridge.js";

// Re-exported for the hardening suite and any consumer that validated
// against this module before the helpers moved to the bridge lib.
export { isAdministrativeLine, objectivesFromExtractedText };

/**
 * B07: a real calendar date, not merely YYYY-MM-DD-shaped. An impossible
 * month used to throw RangeError out of the handler and February 30
 * silently normalized into March — both now answer 400.
 */
export function isValidCalendarDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
}

/** B07: only supported IANA timezones are stored — never free text. */
export function isSupportedTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The current calendar date IN THE GIVEN TIMEZONE (YYYY-MM-DD). */
export function todayInTimezone(timezone: string, now: Date = new Date()): string {
  try {
    // en-CA formats as YYYY-MM-DD.
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/**
 * ACTIVE/SCHEDULED/EXPIRED are read-time facts, never stored state.
 * B07: the boundary is the plan's OWN timezone — a Monday plan must not
 * activate while it is still Sunday where the class lives.
 */
function computedStatus(plan: {
  state: string;
  weekStart: string | null;
  weekEnd: string | null;
  timezone?: string | null;
}): string {
  if (plan.state !== "READY") return plan.state.toLowerCase();
  const today = todayInTimezone(String(plan.timezone ?? "UTC"));
  if (plan.weekStart && plan.weekStart > today) return "scheduled";
  if (plan.weekEnd && plan.weekEnd < today) return "expired";
  return "active";
}

function weekWindow(weekOf: string, timezone: string): { weekStart: string; weekEnd: string } {
  // weekOf is any date inside the intended week; normalize to Mon–Sun in
  // plain date math (the stored timezone governs the activation boundary in
  // computedStatus and downstream target selection).
  void timezone;
  const d = new Date(`${weekOf}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(d.getTime() - dow * 24 * 3600_000);
  const end = new Date(start.getTime() + 6 * 24 * 3600_000);
  return { weekStart: start.toISOString().slice(0, 10), weekEnd: end.toISOString().slice(0, 10) };
}

type InputPlanObjective = PlanObjective & { syllabusUnitId?: string; syllabusObjectiveId?: string };

function normalizeObjectives(raw: unknown): InputPlanObjective[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned = raw
    .map((o, i) => {
      const text = typeof o === "string" ? o : typeof (o as any)?.text === "string" ? String((o as any).text) : "";
      // BX06: a typed objective may point at the syllabus objective it
      // teaches; it then inherits that objective's reviewed skill mapping.
      // (Mapping fields themselves are never accepted from the client.)
      const syllabusObjectiveId = isUuid((o as any)?.syllabusObjectiveId) ? String((o as any).syllabusObjectiveId) : undefined;
      const syllabusUnitId = isUuid((o as any)?.syllabusUnitId) ? String((o as any).syllabusUnitId) : undefined;
      return {
        orderIndex: i,
        text: text.trim().slice(0, MAX_OBJECTIVE_CHARS),
        ...(syllabusUnitId ? { syllabusUnitId } : {}),
        ...(syllabusObjectiveId ? { syllabusObjectiveId } : {}),
      };
    })
    .filter((o) => o.text.length > 0)
    .slice(0, MAX_OBJECTIVES)
    .map((o, i) => ({ ...o, orderIndex: i }));
  return cleaned.length > 0 ? cleaned : null;
}

/** BX06: syllabus objective ids a plan cites must belong to its linked version. */
async function syllabusRefsOutsideVersion(
  db: any,
  objectives: ReadonlyArray<InputPlanObjective>,
  versionId: string | null,
): Promise<string[]> {
  const cited = objectives.map((o) => o.syllabusObjectiveId).filter((x): x is string => Boolean(x));
  if (cited.length === 0) return [];
  if (!versionId) return cited;
  const rows = await db
    .select({ id: curriculumUnitObjectives.id })
    .from(curriculumUnitObjectives)
    .innerJoin(curriculumVersionUnits, eq(curriculumUnitObjectives.unitId, curriculumVersionUnits.id))
    .where(and(inArray(curriculumUnitObjectives.id, cited), eq(curriculumVersionUnits.versionId, versionId)));
  const ok = new Set(rows.map((r: any) => String(r.id)));
  return cited.filter((id) => !ok.has(id));
}

export async function registerWeeklyPlanRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  const requireTeacher = async (request: any, reply: any) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    if (claims.role !== "TEACHER") {
      reply.code(403).send({ error: "Teacher role required" });
      return null;
    }
    return claims;
  };

  /** The caller's REAL authority over a context, checked at request time. */
  async function authorizeContext(
    claims: { sub: string; tenantId?: string },
    scopeType: string,
    scopeId: string,
  ): Promise<boolean> {
    if (scopeType === "CLASSROOM") {
      const [row] = await db
        .select({ classroom: classrooms, school: schools })
        .from(classrooms)
        .innerJoin(schools, eq(classrooms.schoolId, schools.id))
        .where(eq(classrooms.id, scopeId))
        .limit(1);
      return Boolean(
        row &&
          String(row.classroom.teacherId) === String(claims.sub) &&
          (!claims.tenantId || String(row.school.tenantId) === String(claims.tenantId)),
      );
    }
    if (scopeType === "LEARNER") {
      // Audit A01 (C01 fix round 3, F5): the CANONICAL teacher decision — a
      // REVOKED / EXPIRED / SUSPENDED canonical grant tombstones the stale
      // legacy learner_teachers row — plus the learner's tenant check. A
      // lookup failure is "no authority" (fail closed).
      if (!isUuid(scopeId) || !isUuid(claims.sub) || !isUuid(claims.tenantId ?? "")) return false;
      let live = false;
      try {
        live = (await resolveTeacherLink(db, { sub: claims.sub, tenantId: String(claims.tenantId) }, scopeId)).allow;
      } catch {
        return false;
      }
      if (!live) return false;
      const [learner] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, scopeId))
        .limit(1);
      return Boolean(learner && (!claims.tenantId || String(learner.tenantId) === String(claims.tenantId)));
    }
    return false;
  }

  async function loadOwnPlan(claims: { sub: string; tenantId?: string }, planId: string) {
    if (!isUuid(planId)) return null;
    const [plan] = await db.select().from(weeklyPlans).where(eq(weeklyPlans.id, planId)).limit(1);
    if (!plan) return null;
    if (claims.tenantId && String(plan.tenantId) !== String(claims.tenantId)) return null;
    const authorized = await authorizeContext(claims, String(plan.scopeType), String(plan.scopeId));
    return authorized ? plan : null;
  }

  function serialize(plan: any) {
    return {
      id: plan.id,
      scopeType: plan.scopeType,
      scopeId: plan.scopeId,
      subject: plan.subject,
      curriculumVersionId: plan.curriculumVersionId,
      documentId: plan.documentId,
      timezone: plan.timezone,
      weekStart: plan.weekStart,
      weekEnd: plan.weekEnd,
      objectives: plan.objectives,
      resourceLinks: plan.resourceLinks,
      state: plan.state,
      status: computedStatus(plan),
      needsCorrection: plan.needsCorrection,
      conflictWithId: plan.conflictWithId,
      revision: plan.revision,
      updatedAt: plan.updatedAt,
    };
  }

  app.get(
    "/api/teacher/learning-contexts",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherLearningContexts",
        summary: "The classes and directly-taught learners this teacher actually has authority over",
        response: { 200: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      // Audit A01 (C01 fix round 3, F5): the directly-taught learners are the
      // CANONICAL teacher decision (tombstone-aware), not ACCEPTED legacy rows,
      // decided FIRST; a lookup failure is a closed read, never an empty (or
      // classroom-only) context list.
      let liveIds: string[];
      try {
        liveIds = await listTeacherLearnerIds(db, claims);
      } catch {
        return sendLearnerReadDenied(reply, { allow: false, reason: "authorization_unavailable" });
      }
      const ownClassrooms = await db
        .select({ classroom: classrooms, school: schools })
        .from(classrooms)
        .innerJoin(schools, eq(classrooms.schoolId, schools.id))
        .where(eq(classrooms.teacherId, claims.sub));
      const hydrateLearners = (tx: any) => tx.select().from(learners).where(inArray(learners.id, liveIds));
      const learnerRows: (typeof learners.$inferSelect)[] = liveIds.length
        ? isUuid(claims.tenantId)
          ? await withTenantContext(db, claims.tenantId, hydrateLearners, {
              userId: isUuid(claims.sub) ? claims.sub : undefined,
            })
          : await withoutTenantContext(db, `platform-scoped caller (${claims.role})`, hydrateLearners)
        : [];
      const links = learnerRows.map((learner: any) => ({ learner }));
      return {
        contexts: [
          ...ownClassrooms
            .filter((r: any) => !claims.tenantId || String(r.school.tenantId) === String(claims.tenantId))
            .map((r: any) => ({
              kind: "classroom",
              id: r.classroom.id,
              name: r.classroom.name,
              subject: r.classroom.subject ?? null,
              setting: "school",
            })),
          ...links
            .map((r: any) => ({
              kind: "learner",
              id: r.learner.id,
              name: r.learner.name,
              subject: null,
              // Direct teaching relationship — homeschool/out-of-school mode.
              setting: "direct",
            })),
        ],
      };
    },
  );

  app.post(
    "/api/teacher/weekly-plans",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherCreateWeeklyPlan",
        summary: "Create a weekly plan for an authorized context (typed objectives or an uploaded document)",
        body: {
          type: "object",
          required: ["contextType", "contextId", "subject"],
          additionalProperties: false,
          properties: {
            contextType: { type: "string", enum: ["LEARNER", "CLASSROOM"] },
            contextId: { type: "string" },
            subject: { type: "string", minLength: 1, maxLength: 64 },
            weekOf: { type: "string" },
            timezone: { type: "string", maxLength: 64 },
            documentId: { type: "string" },
            curriculumVersionId: { type: "string" },
            objectives: { type: "array", maxItems: 40 },
            resourceLinks: { type: "array", maxItems: 20 },
          },
        },
        response: { 200: LOOSE, 201: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const body = request.body as {
        contextType: "LEARNER" | "CLASSROOM";
        contextId: string;
        subject: string;
        weekOf?: string;
        timezone?: string;
        documentId?: string;
        curriculumVersionId?: string;
        objectives?: unknown[];
        resourceLinks?: unknown[];
      };
      if (!isUuid(body.contextId)) return reply.code(400).send({ error: "Invalid context id" });
      if (!(await authorizeContext(claims, body.contextType, body.contextId))) {
        return reply.code(404).send({ error: "Context not found" });
      }
      // B07: real calendar dates only — an impossible month used to throw
      // RangeError out of the handler and Feb 30 normalized into March.
      if (body.weekOf && !isValidCalendarDate(body.weekOf)) {
        return reply.code(400).send({ error: "weekOf must be a real calendar date (YYYY-MM-DD)" });
      }
      if (body.timezone && !isSupportedTimezone(body.timezone)) {
        return reply.code(400).send({ error: "timezone must be a supported IANA timezone" });
      }

      let linkedVersionId: string | null = null;
      if (body.curriculumVersionId) {
        if (!isUuid(body.curriculumVersionId)) return reply.code(400).send({ error: "Invalid version id" });
        const [version] = await db
          .select()
          .from(curriculumVersions)
          .where(eq(curriculumVersions.id, body.curriculumVersionId))
          .limit(1);
        if (
          !version ||
          version.status !== "PUBLISHED" ||
          (version.tenantId != null && String(version.tenantId) !== String(claims.tenantId ?? ""))
        ) {
          return reply.code(404).send({ error: "Curriculum version not found" });
        }
        // B07: the linked syllabus must actually cover this plan's subject —
        // a Reading plan cannot ride a Math syllabus version.
        if (
          version.subject &&
          String(version.subject).toLowerCase() !== String(body.subject).toLowerCase()
        ) {
          return reply.code(422).send({
            error: "curriculum_version_subject_mismatch",
            planSubject: body.subject,
            versionSubject: version.subject,
          });
        }
        linkedVersionId = version.id;
      }

      // Objectives: typed text wins; else the document's already-extracted
      // text. Nothing is invented — missing pieces become NEEDS_CORRECTION.
      let objectives = normalizeObjectives(body.objectives);
      let doc: any = null;
      if (body.documentId) {
        if (!isUuid(body.documentId)) return reply.code(400).send({ error: "Invalid document id" });
        [doc] = await db
          .select()
          .from(curriculumDocuments)
          .where(eq(curriculumDocuments.id, body.documentId))
          .limit(1);
        if (!doc || doc.uploadedBy !== claims.sub) return reply.code(404).send({ error: "Document not found" });
        if (doc.malwareScanStatus === "infected") {
          return reply.code(422).send({ error: "Infected documents are never used." });
        }
        if (!objectives) objectives = objectivesFromExtractedText(doc.extractedText);
      }

      // B06: an unfinished extraction is NOT a correction the teacher owes.
      // The plan waits in PROCESSING and the parser-completion bridge
      // converges it when the document's durable extraction lands; only a
      // terminally failed extraction (or a document with no credible
      // objective lines) asks the teacher for objectives.
      const extractionPending = Boolean(
        doc &&
          !objectives &&
          !doc.extractedText &&
          doc.extractionStatus !== "failed" &&
          doc.parseStatus !== "failed",
      );

      if (objectives) {
        const outside = await syllabusRefsOutsideVersion(db, objectives, linkedVersionId);
        if (outside.length > 0) {
          return reply.code(422).send({ error: "syllabus_objective_not_in_version", objectiveIds: outside });
        }
      }

      const missing: string[] = [];
      if (!body.weekOf) missing.push("weekOf");
      if (!objectives && !extractionPending) missing.push("objectives");
      const window = body.weekOf ? weekWindow(body.weekOf, body.timezone ?? "UTC") : null;

      const fingerprint = weeklyPlanFingerprint({
        docSha256: doc?.sha256 ?? null,
        objectives,
        weekStart: window?.weekStart ?? null,
        subject: body.subject,
      });

      // Idempotent: the same validated content for the same scope+week is
      // ONE plan, not a duplicate.
      const [existing] = await db
        .select()
        .from(weeklyPlans)
        .where(
          and(
            eq(weeklyPlans.scopeType, body.contextType),
            eq(weeklyPlans.scopeId, body.contextId),
            eq(weeklyPlans.subject, body.subject),
            eq(weeklyPlans.sourceFingerprint, fingerprint),
            inArray(weeklyPlans.state, [...LIVE_STATES]),
          ),
        )
        .limit(1);
      if (existing) return reply.code(200).send({ plan: serialize(existing), deduped: true });

      // Overlap with a live plan → CONFLICT with an explicit pick, never
      // latest-timestamp-wins.
      let conflictWith: any = null;
      if (window) {
        const live = await db
          .select()
          .from(weeklyPlans)
          .where(
            and(
              eq(weeklyPlans.scopeType, body.contextType),
              eq(weeklyPlans.scopeId, body.contextId),
              eq(weeklyPlans.subject, body.subject),
              inArray(weeklyPlans.state, ["READY", "PROCESSING", "NEEDS_CORRECTION"]),
            ),
          );
        conflictWith =
          live.find(
            (p: any) =>
              p.weekStart && p.weekEnd && !(p.weekEnd < window.weekStart || p.weekStart > window.weekEnd),
          ) ?? null;
      }

      // BX06: each objective is mapped to the skill it teaches (standard
      // code → graph skill, else a self-hosted model proposal, else
      // unmapped) so the plan can actually choose the lesson.
      let mappedObjectives: unknown[] = objectives ?? [];
      let mappingState: string = "not_needed";
      if (objectives) {
        const mapped = await mapWeeklyPlanObjectivesSafe(db, {
          tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
          subject: body.subject,
          grade: await gradeForScope(db, body.contextType, body.contextId),
          objectives,
        });
        mappedObjectives = mapped.objectives;
        mappingState = mapped.model.state;
      }

      const now = new Date();
      const state = conflictWith
        ? "CONFLICT"
        : extractionPending
          ? "PROCESSING"
          : missing.length > 0
            ? "NEEDS_CORRECTION"
            : "READY";
      const [plan] = await db
        .insert(weeklyPlans)
        .values({
          tenantId: claims.tenantId,
          createdBy: claims.sub,
          scopeType: body.contextType,
          scopeId: body.contextId,
          subject: body.subject,
          curriculumVersionId: linkedVersionId,
          documentId: doc?.id ?? null,
          sourceFingerprint: fingerprint,
          timezone: body.timezone ?? "UTC",
          weekStart: window?.weekStart ?? null,
          weekEnd: window?.weekEnd ?? null,
          objectives: mappedObjectives,
          resourceLinks: Array.isArray(body.resourceLinks) ? body.resourceLinks : [],
          state,
          needsCorrection: missing.length > 0 ? { missing } : {},
          conflictWithId: conflictWith?.id ?? null,
          statusEvents: [{ at: now.toISOString(), to: state, actorId: claims.sub, reason: "created" }],
          updatedAt: now,
        })
        .returning();
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_CREATED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: body.contextType === "LEARNER" ? body.contextId : "",
        resourceId: String(plan.id),
        details: { state, subject: body.subject, weekStart: window?.weekStart ?? null },
        actor: { userId: claims.sub, role: claims.role },
      });
      return reply.code(201).send({ plan: serialize(plan), mapping: { state: mappingState } });
    },
  );

  app.get(
    "/api/teacher/weekly-plans",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherListWeeklyPlans",
        summary: "List weekly plans for an authorized context",
        querystring: {
          type: "object",
          required: ["contextType", "contextId"],
          properties: {
            contextType: { type: "string", enum: ["LEARNER", "CLASSROOM"] },
            contextId: { type: "string" },
            subject: { type: "string" },
          },
        },
        response: { 200: LOOSE, 404: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const { contextType, contextId, subject } = request.query as {
        contextType: string;
        contextId: string;
        subject?: string;
      };
      if (!isUuid(contextId) || !(await authorizeContext(claims, contextType, contextId))) {
        return reply.code(404).send({ error: "Context not found" });
      }
      const rows = await db
        .select()
        .from(weeklyPlans)
        .where(
          and(
            eq(weeklyPlans.scopeType, contextType),
            eq(weeklyPlans.scopeId, contextId),
            ...(subject ? [eq(weeklyPlans.subject, subject)] : []),
          ),
        )
        .orderBy(desc(weeklyPlans.weekStart), desc(weeklyPlans.createdAt));
      return { plans: rows.map(serialize) };
    },
  );

  app.patch(
    "/api/teacher/weekly-plans/:planId",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherCorrectWeeklyPlan",
        summary: "Correct a plan (only the missing/named fields); bumps the revision in place",
        body: {
          type: "object",
          additionalProperties: false,
          properties: {
            weekOf: { type: "string" },
            timezone: { type: "string", maxLength: 64 },
            objectives: { type: "array", maxItems: 40 },
            resourceLinks: { type: "array", maxItems: 20 },
          },
        },
        response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const plan = await loadOwnPlan(claims, (request.params as any).planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      if (plan.state === "SUPERSEDED" || plan.state === "WITHDRAWN") {
        // Terminal: a late correction can never reactivate a withdrawn or
        // superseded revision.
        return reply.code(409).send({ error: "plan_terminal", state: plan.state });
      }
      const body = request.body as {
        weekOf?: string;
        timezone?: string;
        objectives?: unknown[];
        resourceLinks?: unknown[];
      };
      if (body.weekOf && !isValidCalendarDate(body.weekOf)) {
        return reply.code(400).send({ error: "weekOf must be a real calendar date (YYYY-MM-DD)" });
      }
      if (body.timezone && !isSupportedTimezone(body.timezone)) {
        return reply.code(400).send({ error: "timezone must be a supported IANA timezone" });
      }
      const objectives = body.objectives !== undefined ? normalizeObjectives(body.objectives) : undefined;
      if (body.objectives !== undefined && objectives === null) {
        return reply.code(400).send({ error: "objectives must contain at least one non-empty entry" });
      }
      const timezone = body.timezone ?? String(plan.timezone);
      const window = body.weekOf ? weekWindow(body.weekOf, timezone) : null;

      if (objectives) {
        const outside = await syllabusRefsOutsideVersion(db, objectives, plan.curriculumVersionId ?? null);
        if (outside.length > 0) {
          return reply.code(422).send({ error: "syllabus_objective_not_in_version", objectiveIds: outside });
        }
      }
      let nextObjectives = objectives ?? (plan.objectives as PlanObjective[]);
      // BX06: re-map when the objectives changed, or when a pre-BX06 plan's
      // objectives were never mapped.
      let mappingState: string = "not_needed";
      const unmappedLegacy =
        Array.isArray(nextObjectives) && nextObjectives.some((o: any) => typeof o?.mappingStatus !== "string");
      if (Array.isArray(nextObjectives) && nextObjectives.length > 0 && (objectives || unmappedLegacy)) {
        const mapped = await mapWeeklyPlanObjectivesSafe(db, {
          tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
          subject: String(plan.subject),
          grade: await gradeForScope(db, String(plan.scopeType), String(plan.scopeId)),
          objectives: (nextObjectives as InputPlanObjective[]).map((o, i) => ({
            orderIndex: typeof o.orderIndex === "number" ? o.orderIndex : i,
            text: String(o.text ?? ""),
            ...(o.sourceAnchor !== undefined ? { sourceAnchor: o.sourceAnchor } : {}),
            ...(o.syllabusUnitId ? { syllabusUnitId: o.syllabusUnitId } : {}),
            ...(o.syllabusObjectiveId ? { syllabusObjectiveId: o.syllabusObjectiveId } : {}),
          })),
        });
        nextObjectives = mapped.objectives;
        mappingState = mapped.model.state;
      }
      const nextWeekStart = window?.weekStart ?? plan.weekStart;
      const nextWeekEnd = window?.weekEnd ?? plan.weekEnd;
      const missing: string[] = [];
      if (!nextWeekStart) missing.push("weekOf");
      if (!Array.isArray(nextObjectives) || nextObjectives.length === 0) missing.push("objectives");

      // B07: rescheduling re-checks overlap — an edit must not move a plan
      // into a week another live plan already holds without the same
      // explicit CONFLICT resolution creation enforces.
      let conflictWith: any = null;
      if (window && missing.length === 0) {
        const live = await db
          .select()
          .from(weeklyPlans)
          .where(
            and(
              eq(weeklyPlans.scopeType, plan.scopeType),
              eq(weeklyPlans.scopeId, plan.scopeId),
              eq(weeklyPlans.subject, plan.subject),
              inArray(weeklyPlans.state, ["READY", "PROCESSING", "NEEDS_CORRECTION"]),
            ),
          );
        conflictWith =
          live.find(
            (p: any) =>
              p.id !== plan.id &&
              p.weekStart &&
              p.weekEnd &&
              !(p.weekEnd < window.weekStart || p.weekStart > window.weekEnd),
          ) ?? null;
      }
      const nextState = conflictWith
        ? "CONFLICT"
        : plan.state === "CONFLICT"
          ? "CONFLICT"
          : missing.length > 0
            ? "NEEDS_CORRECTION"
            : "READY";

      // B07: the fingerprint pins the exact content this revision validated
      // from — an edit that changes content must change it.
      const nextFingerprint = weeklyPlanFingerprint({
        docSha256: null,
        objectives: Array.isArray(nextObjectives) ? (nextObjectives as PlanObjective[]) : null,
        weekStart: nextWeekStart ?? null,
        subject: String(plan.subject),
      });

      const now = new Date();
      // B07: expected-revision + non-terminal predicate ON THE UPDATE — the
      // audited race (withdraw, then a delayed PATCH read before the
      // withdraw) reactivated a withdrawn plan and silently dropped the
      // withdrawal audit event. The DB decides, not an earlier read.
      const [updated] = await db
        .update(weeklyPlans)
        .set({
          weekStart: nextWeekStart,
          weekEnd: nextWeekEnd,
          timezone,
          objectives: nextObjectives,
          ...(body.resourceLinks !== undefined ? { resourceLinks: body.resourceLinks } : {}),
          state: nextState,
          needsCorrection: missing.length > 0 ? { missing } : {},
          ...(conflictWith ? { conflictWithId: conflictWith.id } : {}),
          sourceFingerprint: nextFingerprint,
          revision: Number(plan.revision) + 1,
          statusEvents: [
            ...(plan.statusEvents as unknown[]),
            {
              at: now.toISOString(),
              from: plan.state,
              to: nextState,
              actorId: claims.sub,
              reason: "correction",
              fields: Object.keys(body),
            },
          ],
          updatedAt: now,
        })
        .where(
          and(
            eq(weeklyPlans.id, plan.id),
            eq(weeklyPlans.revision, Number(plan.revision)),
            inArray(weeklyPlans.state, [...LIVE_STATES]),
          ),
        )
        .returning();
      if (!updated) {
        // The row changed under us. Re-read and answer honestly: terminal
        // stays terminal, anything else is a concurrent-edit retry.
        const [current] = await db
          .select()
          .from(weeklyPlans)
          .where(eq(weeklyPlans.id, plan.id))
          .limit(1);
        if (current && (current.state === "WITHDRAWN" || current.state === "SUPERSEDED")) {
          return reply.code(409).send({ error: "plan_terminal", state: current.state });
        }
        return reply.code(409).send({ error: "plan_concurrently_modified", retry: true });
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_CORRECTED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: plan.scopeType === "LEARNER" ? String(plan.scopeId) : "",
        resourceId: String(plan.id),
        details: { fields: Object.keys(body), revision: Number(plan.revision) + 1 },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { plan: serialize(updated), mapping: { state: mappingState } };
    },
  );

  app.post(
    "/api/teacher/weekly-plans/:planId/withdraw",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherWithdrawWeeklyPlan",
        summary: "Withdraw a plan (terminal)",
        response: { 200: LOOSE, 404: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const plan = await loadOwnPlan(claims, (request.params as any).planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      if (plan.state === "WITHDRAWN") return { plan: serialize(plan) };
      const now = new Date();
      // B07: terminal predicate in the UPDATE — withdrawing is idempotent
      // and can never resurrect or double-transition a row that changed
      // under us.
      const [updated] = await db
        .update(weeklyPlans)
        .set({
          state: "WITHDRAWN",
          statusEvents: [
            ...(plan.statusEvents as unknown[]),
            { at: now.toISOString(), from: plan.state, to: "WITHDRAWN", actorId: claims.sub },
          ],
          updatedAt: now,
        })
        .where(and(eq(weeklyPlans.id, plan.id), inArray(weeklyPlans.state, [...LIVE_STATES])))
        .returning();
      if (!updated) {
        const [current] = await db
          .select()
          .from(weeklyPlans)
          .where(eq(weeklyPlans.id, plan.id))
          .limit(1);
        // Already withdrawn (idempotent) or superseded meanwhile — report
        // the actual state, never a fabricated transition.
        return { plan: serialize(current ?? plan) };
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_WITHDRAWN",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: plan.scopeType === "LEARNER" ? String(plan.scopeId) : "",
        resourceId: String(plan.id),
        details: {},
        actor: { userId: claims.sub, role: claims.role },
      });
      return { plan: serialize(updated) };
    },
  );

  app.post(
    "/api/teacher/weekly-plans/:planId/resolve-conflict",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherResolveWeeklyPlanConflict",
        summary: "Explicitly pick which overlapping plan holds the week",
        body: {
          type: "object",
          required: ["keep"],
          additionalProperties: false,
          properties: { keep: { type: "string", enum: ["this", "existing"] } },
        },
        response: { 200: LOOSE, 404: LOOSE, 409: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const plan = await loadOwnPlan(claims, (request.params as any).planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      if (plan.state !== "CONFLICT" || !plan.conflictWithId) {
        return reply.code(409).send({ error: "plan_not_in_conflict", state: plan.state });
      }
      const [other] = await db
        .select()
        .from(weeklyPlans)
        .where(eq(weeklyPlans.id, plan.conflictWithId))
        .limit(1);
      const { keep } = request.body as { keep: "this" | "existing" };
      const now = new Date();
      const missing: string[] = [];
      if (!plan.weekStart) missing.push("weekOf");
      if (!Array.isArray(plan.objectives) || (plan.objectives as unknown[]).length === 0) {
        missing.push("objectives");
      }

      // B07: each transition is state-guarded in the UPDATE itself — two
      // concurrent resolutions cannot both win, and a row that moved to a
      // terminal state meanwhile is left alone.
      async function setState(row: any, to: string, reason: string): Promise<boolean> {
        const [changed] = await db
          .update(weeklyPlans)
          .set({
            state: to,
            ...(to === "NEEDS_CORRECTION" ? { needsCorrection: { missing } } : {}),
            conflictWithId: null,
            statusEvents: [
              ...(row.statusEvents as unknown[]),
              { at: now.toISOString(), from: row.state, to, actorId: claims!.sub, reason },
            ],
            updatedAt: now,
          })
          .where(and(eq(weeklyPlans.id, row.id), eq(weeklyPlans.state, row.state)))
          .returning({ id: weeklyPlans.id });
        return Boolean(changed);
      }

      if (keep === "this") {
        const won = await setState(
          plan,
          missing.length > 0 ? "NEEDS_CORRECTION" : "READY",
          "conflict_pick_winner",
        );
        if (!won) return reply.code(409).send({ error: "plan_concurrently_modified", retry: true });
        if (other && other.state !== "WITHDRAWN") await setState(other, "SUPERSEDED", "conflict_pick_loser");
      } else {
        const done = await setState(plan, "SUPERSEDED", "conflict_pick_loser");
        if (!done) return reply.code(409).send({ error: "plan_concurrently_modified", retry: true });
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_CONFLICT_RESOLVED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: plan.scopeType === "LEARNER" ? String(plan.scopeId) : "",
        resourceId: String(plan.id),
        details: { keep, otherId: plan.conflictWithId },
        actor: { userId: claims.sub, role: claims.role },
      });
      const [refreshed] = await db.select().from(weeklyPlans).where(eq(weeklyPlans.id, plan.id)).limit(1);
      return { plan: serialize(refreshed) };
    },
  );
}
