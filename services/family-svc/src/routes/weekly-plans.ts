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
 * POST /api/teacher/weekly-plans/:id/resolve-conflict
 *
 * Syllabus → classroom alignment (contract §5, SG07, SG09):
 *  - every objective carries a stable `id` (it follows the objective's
 *    wording across revisions, never its position);
 *  - PATCH / withdraw / retry / resolve-conflict take the revision the caller
 *    was looking at (`expectedRevision`) and answer 409
 *    `{ code: "revision_conflict", currentRevision, plan }` when it is stale —
 *    the compare happens in the UPDATE, not in an earlier read;
 *  - POST /:id/retry re-runs extraction (optionally on a replacement
 *    document). An unreadable file — including one whose only extracted
 *    "text" is its own filename — gives `objectives: []` and
 *    `needsCorrection.reason = "extraction_failed"`;
 *  - resolve-conflict names BOTH plans and the revision of each; nothing is
 *    picked by recency;
 *  - GET /:id reads one plan; reads carry `readOnly` and each plan `inUse`
 *    (the plan the resolver is serving right now).
 *
 * Guardians (O16, owner accepted the recommended default on 2026-11-15): the
 * list, PATCH, withdraw, retry and resolve-conflict — the routes the parent
 * Curriculum hub's weekly-plan controls call — also serve a PARENT caller
 * for a LEARNER context the caller holds as owner or through a live guardian
 * seat. Creation, GET /:id and learning-contexts stay teacher-only.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  assignWeeklyObjectiveIds,
  classrooms,
  compareWeeklyPlanPrecedence,
  curriculumDocuments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  learners,
  schools,
  weeklyPlans,
  weeklyPlanServableOn,
  withTenantContext,
  withoutTenantContext,
} from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
import { listTeacherLearnerIds, resolveGuardianSeat, resolveTeacherLink } from "../lib/policy.js";
import { verifyParentOwnership } from "../auth.js";
import { sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { gradeForScope, mapWeeklyPlanObjectivesSafe } from "../lib/objective-mapping.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

const LIVE_STATES = ["PROCESSING", "NEEDS_CORRECTION", "READY", "CONFLICT"] as const;
const MAX_OBJECTIVES = 20;
const MAX_OBJECTIVE_CHARS = 300;

import {
  documentSourceText,
  isAdministrativeLine,
  needsCorrectionFor,
  objectivesFromExtractedText,
  weeklyPlanFingerprint,
  type DocumentSourceText,
  type PlanObjective,
} from "../lib/weekly-plan-parse-bridge.js";
import { readCurriculumDocument } from "../lib/curriculum-storage.js";
import { extractSyllabusText } from "../lib/syllabus-alignment.js";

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

type InputPlanObjective = PlanObjective & {
  /** The stable id the client echoes back for an objective it is keeping. */
  id?: string;
  syllabusUnitId?: string;
  syllabusObjectiveId?: string;
};

/** States a retry may still fill; READY content is corrected with PATCH. */
const RETRYABLE_STATES = ["PROCESSING", "NEEDS_CORRECTION", "CONFLICT"] as const;

/**
 * `expectedRevision` is the revision the caller was looking at. PATCH and
 * withdraw predate it, so a caller that omits it is still served (the write
 * is compared against the revision this request read, and audited as
 * unbound) unless CURRICULUM_REQUIRE_REVISION=1 — the same switch the
 * publish route uses — in which case the request is refused with 428.
 */
function revisionRequired(): boolean {
  return process.env.CURRICULUM_REQUIRE_REVISION === "1";
}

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
      // The id is only ever a CLAIM: it is honoured when it names an
      // objective of this plan's previous revision with the same wording.
      const id = isUuid((o as any)?.id) ? String((o as any).id) : undefined;
      return {
        orderIndex: i,
        text: text.trim().slice(0, MAX_OBJECTIVE_CHARS),
        ...(id ? { id } : {}),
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

  /**
   * O16 (owner accepted the recommended default on 2026-11-15): the routes
   * the parent Curriculum hub's weekly-plan controls call — the list, PATCH
   * correction, retry, withdraw and resolve-conflict — also admit a PARENT
   * caller. Admission here is the role only; the guardian-seat check itself
   * is `authorizeContext` (and so `loadOwnPlan`), which every one of those
   * routes runs before it reads or writes a plan. Plan creation, the single
   * plan read and the learning-contexts list stay teacher-only
   * (`requireTeacher`).
   */
  const requireWeeklyPlanControlCaller = async (request: any, reply: any) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return null;
    if (claims.role !== "TEACHER" && claims.role !== "PARENT") {
      reply.code(403).send({ error: "Teacher or guardian role required" });
      return null;
    }
    return claims;
  };

  /**
   * O16: a guardian's authority over a LEARNER context — the learner's owner
   * (learners.parent_id) or a live guardian seat (an ACCEPTED/ACTIVE
   * learner_parents row or guardian grant; a revoked, removed, expired or
   * suspended seat denies). Only LEARNER scope: a guardian never holds a
   * classroom. Fail closed on a lookup error.
   */
  async function guardianHoldsLearner(claims: { sub: string; tenantId?: string }, learnerId: string): Promise<boolean> {
    if (!isUuid(learnerId) || !isUuid(claims.sub) || !isUuid(claims.tenantId ?? "")) return false;
    try {
      const [learner] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learner || String(learner.tenantId) !== String(claims.tenantId)) return false;
      if (await verifyParentOwnership(db, String(claims.tenantId), claims.sub, learnerId)) return true;
      return (await resolveGuardianSeat(db, { sub: claims.sub, tenantId: String(claims.tenantId) }, learnerId)).allow;
    } catch {
      return false;
    }
  }

  /** The caller's REAL authority over a context, checked at request time. */
  async function authorizeContext(
    claims: { sub: string; tenantId?: string; role?: string },
    scopeType: string,
    scopeId: string,
  ): Promise<boolean> {
    if (claims.role === "PARENT") {
      return scopeType === "LEARNER" && (await guardianHoldsLearner(claims, scopeId));
    }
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

  async function loadOwnPlan(claims: { sub: string; tenantId?: string; role?: string }, planId: string) {
    if (!isUuid(planId)) return null;
    const [plan] = await db.select().from(weeklyPlans).where(eq(weeklyPlans.id, planId)).limit(1);
    if (!plan) return null;
    if (claims.tenantId && String(plan.tenantId) !== String(claims.tenantId)) return null;
    const authorized = await authorizeContext(claims, String(plan.scopeType), String(plan.scopeId));
    return authorized ? plan : null;
  }

  /**
   * Which of these plans the learning resolver is serving right now. Same
   * rule as learning-svc `fetchActiveWeeklyPlan`: READY, inside its own week
   * (in the plan's timezone), with objectives; a LEARNER plan only while its
   * author still teaches that learner; then the shared precedence. One plan
   * per subject at most — never "the newest row".
   */
  async function plansInUse(scopeType: string, scopeId: string): Promise<Set<string>> {
    const rows = await db
      .select()
      .from(weeklyPlans)
      .where(
        and(eq(weeklyPlans.scopeType, scopeType), eq(weeklyPlans.scopeId, scopeId), eq(weeklyPlans.state, "READY")),
      );
    const authorLive = new Map<string, boolean>();
    const bySubject = new Map<string, any[]>();
    for (const row of rows) {
      if (!weeklyPlanServableOn(row, todayInTimezone(String(row.timezone ?? "UTC")))) continue;
      if (scopeType === "LEARNER") {
        const author = String(row.createdBy ?? "");
        if (!authorLive.has(author)) {
          let live = false;
          try {
            live =
              isUuid(author) && isUuid(String(row.tenantId ?? ""))
                ? (await resolveTeacherLink(db, { sub: author, tenantId: String(row.tenantId) }, scopeId)).allow
                : false;
          } catch {
            live = false;
          }
          authorLive.set(author, live);
        }
        if (!authorLive.get(author)) continue;
      }
      const key = String(row.subject).toLowerCase();
      bySubject.set(key, [...(bySubject.get(key) ?? []), row]);
    }
    const inUse = new Set<string>();
    for (const group of bySubject.values()) {
      group.sort((a, b) =>
        compareWeeklyPlanPrecedence(
          { scopeType: a.scopeType, weekStart: a.weekStart, revision: Number(a.revision) },
          { scopeType: b.scopeType, weekStart: b.weekStart, revision: Number(b.revision) },
        ),
      );
      inUse.add(String(group[0].id));
    }
    return inUse;
  }

  /** One plan on the wire, with `inUse` resolved for its own context. */
  async function present(plan: any) {
    const inUse = await plansInUse(String(plan.scopeType), String(plan.scopeId));
    return { ...serialize(plan), inUse: inUse.has(String(plan.id)) };
  }

  /** 409 body for a write made against a revision that is no longer current. */
  async function revisionConflict(current: any) {
    return {
      error: "revision_conflict",
      code: "revision_conflict",
      planId: current.id,
      currentRevision: Number(current.revision),
      plan: await present(current),
    };
  }

  /**
   * Extraction for a weekly plan, from the stored file. Reuses the stored
   * text when it is real body text; otherwise re-reads the file and runs the
   * canonical extractor, honouring its `source` (a filename-only result is
   * unreadable). The document row itself is the ingestion pipeline's and is
   * not rewritten here.
   */
  async function extractForPlan(doc: any): Promise<DocumentSourceText> {
    const stored = documentSourceText(doc);
    if (stored.state === "readable") return stored;
    let body: Buffer | null = null;
    try {
      body = await readCurriculumDocument(String(doc.storageKey ?? ""));
    } catch {
      body = null;
    }
    if (!body) return { state: "unreadable", text: null };
    try {
      // No filename is passed: the extractor would prepend it to the body,
      // and a filename is never source text.
      const extracted = (await extractSyllabusText(body, String(doc.mimeType ?? ""), "")) as {
        text?: string;
        source?: string;
        /** Body-only text and its origin, where the extractor reports them. */
        bodyText?: string;
        origin?: string;
      } | null;
      const text = (typeof extracted?.bodyText === "string" ? extracted.bodyText : (extracted?.text ?? "")).trim();
      const fresh = documentSourceText(
        { extractedText: text, extractionStatus: text ? "extracted" : "failed" },
        { extractionSource: extracted?.origin ?? extracted?.source ?? "none" },
      );
      return fresh.state === "readable" ? fresh : { state: "unreadable", text: null };
    } catch {
      return { state: "unreadable", text: null };
    }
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
      let docSource: DocumentSourceText | null = null;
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
        docSource = documentSourceText(doc);
        // Only real body text is a source. A filename is never one.
        if (!objectives && docSource.state === "readable") objectives = objectivesFromExtractedText(docSource.text);
      }

      // B06: an unfinished extraction is NOT a correction the teacher owes.
      // The plan waits in PROCESSING and the parser-completion bridge
      // converges it when the document's durable extraction lands; only a
      // terminally failed extraction (or a document with no credible
      // objective lines) asks the teacher for objectives.
      const extractionPending = Boolean(doc && !objectives && docSource?.state === "pending");
      const extractionFailed = Boolean(doc && !objectives && docSource?.state === "unreadable");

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
      if (existing) return reply.code(200).send({ plan: await present(existing), deduped: true });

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
        // Revision 1: every objective gets its stable id here.
        mappedObjectives = assignWeeklyObjectiveIds(mapped.objectives, null, 1);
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
          needsCorrection: needsCorrectionFor(missing, { extractionFailed }),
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
      return reply.code(201).send({ plan: await present(plan), mapping: { state: mappingState } });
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
      const claims = await requireWeeklyPlanControlCaller(request, reply);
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
      const inUse = await plansInUse(contextType, contextId);
      return {
        plans: rows.map((row: any) => ({ ...serialize(row), inUse: inUse.has(String(row.id)) })),
        // Reading this context requires the same live authority as writing
        // it (authorizeContext above), so an authorized reader may mutate.
        readOnly: false,
      };
    },
  );

  app.get(
    "/api/teacher/weekly-plans/:planId",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherGetWeeklyPlan",
        summary: "Read one weekly plan of an authorized context",
        response: { 200: LOOSE, 404: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireTeacher(request, reply);
      if (!claims) return;
      const plan = await loadOwnPlan(claims, (request.params as any).planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      return { plan: await present(plan), readOnly: false };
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
            expectedRevision: { type: "integer", minimum: 1 },
            weekOf: { type: "string" },
            timezone: { type: "string", maxLength: 64 },
            objectives: { type: "array", maxItems: 40 },
            resourceLinks: { type: "array", maxItems: 20 },
          },
        },
        response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE, 428: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireWeeklyPlanControlCaller(request, reply);
      if (!claims) return;
      const plan = await loadOwnPlan(claims, (request.params as any).planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      if (plan.state === "SUPERSEDED" || plan.state === "WITHDRAWN") {
        // Terminal: a late correction can never reactivate a withdrawn or
        // superseded revision.
        return reply.code(409).send({ error: "plan_terminal", state: plan.state });
      }
      const body = request.body as {
        expectedRevision?: number;
        weekOf?: string;
        timezone?: string;
        objectives?: unknown[];
        resourceLinks?: unknown[];
      };
      if (body.expectedRevision === undefined && revisionRequired()) {
        return reply.code(428).send({ error: "revision_required", code: "revision_required" });
      }
      // Stale: the caller edited a revision that is no longer the plan.
      // Checked here for an early honest answer AND in the UPDATE below.
      if (body.expectedRevision !== undefined && Number(body.expectedRevision) !== Number(plan.revision)) {
        return reply.code(409).send(await revisionConflict(plan));
      }
      const baseRevision = Number(plan.revision);
      const nextRevision = baseRevision + 1;
      const changedFields = Object.keys(body).filter((k) => k !== "expectedRevision");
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
        // The mapper returns one row per input row, in order: re-attach the
        // id each row claimed so identity is decided on wording, below.
        const claimed = nextObjectives as InputPlanObjective[];
        nextObjectives = mapped.objectives.map((m, i) => ({
          ...m,
          ...(claimed[i]?.id ? { id: claimed[i]!.id } : {}),
        }));
        mappingState = mapped.model.state;
      }
      // SG07: stable identity. An unchanged objective keeps its id wherever
      // it moved; new or reworded content gets a new id, so completion
      // earned for the old wording is never inherited through a position.
      if (Array.isArray(nextObjectives)) {
        nextObjectives = assignWeeklyObjectiveIds(
          nextObjectives as InputPlanObjective[],
          plan.objectives as unknown[],
          nextRevision,
        );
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
          needsCorrection: needsCorrectionFor(missing, {
            // Still unreadable: the teacher has not supplied objectives yet.
            extractionFailed: (plan.needsCorrection as any)?.reason === "extraction_failed",
          }),
          ...(conflictWith ? { conflictWithId: conflictWith.id } : {}),
          sourceFingerprint: nextFingerprint,
          revision: nextRevision,
          statusEvents: [
            ...(plan.statusEvents as unknown[]),
            {
              at: now.toISOString(),
              from: plan.state,
              to: nextState,
              actorId: claims.sub,
              reason: "correction",
              fields: changedFields,
              revisionBound: body.expectedRevision !== undefined,
            },
          ],
          updatedAt: now,
        })
        .where(
          and(
            eq(weeklyPlans.id, plan.id),
            eq(weeklyPlans.revision, baseRevision),
            inArray(weeklyPlans.state, [...LIVE_STATES]),
          ),
        )
        .returning();
      if (!updated) {
        // The row changed under us. Re-read and answer honestly: terminal
        // stays terminal, anything else is a stale revision — the caller
        // gets the current plan and decides, nothing is merged silently.
        const [current] = await db
          .select()
          .from(weeklyPlans)
          .where(eq(weeklyPlans.id, plan.id))
          .limit(1);
        if (current && (current.state === "WITHDRAWN" || current.state === "SUPERSEDED")) {
          return reply.code(409).send({ error: "plan_terminal", state: current.state });
        }
        if (!current) return reply.code(404).send({ error: "Plan not found" });
        return reply.code(409).send({ ...(await revisionConflict(current)), error: "plan_concurrently_modified", retry: true });
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_CORRECTED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: plan.scopeType === "LEARNER" ? String(plan.scopeId) : "",
        resourceId: String(plan.id),
        details: {
          fields: changedFields,
          revision: nextRevision,
          revisionBound: body.expectedRevision !== undefined,
        },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { plan: await present(updated), mapping: { state: mappingState } };
    },
  );

  app.post(
    "/api/teacher/weekly-plans/:planId/withdraw",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherWithdrawWeeklyPlan",
        summary: "Withdraw a plan (terminal)",
        body: {
          type: ["object", "null"],
          additionalProperties: false,
          properties: { expectedRevision: { type: "integer", minimum: 1 } },
        },
        response: { 200: LOOSE, 404: LOOSE, 409: LOOSE, 428: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireWeeklyPlanControlCaller(request, reply);
      if (!claims) return;
      const plan = await loadOwnPlan(claims, (request.params as any).planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      // Withdrawing an already-withdrawn plan is the same intent repeated.
      if (plan.state === "WITHDRAWN") return { plan: await present(plan) };
      const expectedRevision = (request.body as { expectedRevision?: number } | null)?.expectedRevision;
      if (expectedRevision === undefined && revisionRequired()) {
        return reply.code(428).send({ error: "revision_required", code: "revision_required" });
      }
      // Stale: the plan the caller decided to withdraw is not this revision
      // any more (a correction landed) — they must look again first.
      if (expectedRevision !== undefined && Number(expectedRevision) !== Number(plan.revision)) {
        return reply.code(409).send(await revisionConflict(plan));
      }
      const baseRevision = Number(plan.revision);
      const now = new Date();
      // B07: terminal predicate in the UPDATE — withdrawing is idempotent
      // and can never resurrect or double-transition a row that changed
      // under us. A caller that named a revision is held to it in the same
      // statement; a legacy caller that named none keeps "withdraw wins".
      const [updated] = await db
        .update(weeklyPlans)
        .set({
          state: "WITHDRAWN",
          revision: sql`${weeklyPlans.revision} + 1`,
          statusEvents: [
            ...(plan.statusEvents as unknown[]),
            {
              at: now.toISOString(),
              from: plan.state,
              to: "WITHDRAWN",
              actorId: claims.sub,
              revisionBound: expectedRevision !== undefined,
            },
          ],
          updatedAt: now,
        })
        .where(
          and(
            eq(weeklyPlans.id, plan.id),
            inArray(weeklyPlans.state, [...LIVE_STATES]),
            ...(expectedRevision !== undefined ? [eq(weeklyPlans.revision, baseRevision)] : []),
          ),
        )
        .returning();
      if (!updated) {
        const [current] = await db
          .select()
          .from(weeklyPlans)
          .where(eq(weeklyPlans.id, plan.id))
          .limit(1);
        if (!current) return reply.code(404).send({ error: "Plan not found" });
        // Still live: the revision moved between our read and the write.
        if ((LIVE_STATES as readonly string[]).includes(String(current.state))) {
          return reply.code(409).send(await revisionConflict(current));
        }
        // Already withdrawn (idempotent) or superseded meanwhile — report
        // the actual state, never a fabricated transition.
        return { plan: await present(current) };
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_WITHDRAWN",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: plan.scopeType === "LEARNER" ? String(plan.scopeId) : "",
        resourceId: String(plan.id),
        details: { revision: Number(updated.revision), revisionBound: expectedRevision !== undefined },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { plan: await present(updated) };
    },
  );

  app.post(
    "/api/teacher/weekly-plans/:planId/retry",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherRetryWeeklyPlan",
        summary: "Re-run extraction for a plan, optionally on a replacement document",
        body: {
          type: "object",
          required: ["expectedRevision"],
          additionalProperties: false,
          properties: {
            expectedRevision: { type: "integer", minimum: 1 },
            documentId: { type: "string" },
          },
        },
        response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE, 422: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireWeeklyPlanControlCaller(request, reply);
      if (!claims) return;
      const plan = await loadOwnPlan(claims, (request.params as any).planId);
      if (!plan) return reply.code(404).send({ error: "Plan not found" });
      if (plan.state === "SUPERSEDED" || plan.state === "WITHDRAWN") {
        // Terminal: a retry can never bring a withdrawn or superseded plan back.
        return reply.code(409).send({ error: "plan_terminal", state: plan.state });
      }
      const body = request.body as { expectedRevision: number; documentId?: string };
      if (Number(body.expectedRevision) !== Number(plan.revision)) {
        return reply.code(409).send(await revisionConflict(plan));
      }
      if (!(RETRYABLE_STATES as readonly string[]).includes(String(plan.state))) {
        // A READY plan has validated objectives; those are corrected with
        // PATCH, never replaced by a re-extraction.
        return reply.code(409).send({ error: "plan_not_retryable", state: plan.state });
      }
      const replacing = body.documentId !== undefined && body.documentId !== plan.documentId;
      const documentId = body.documentId ?? plan.documentId;
      if (!documentId) return reply.code(422).send({ error: "plan_has_no_document" });
      if (!isUuid(documentId)) return reply.code(400).send({ error: "Invalid document id" });
      const [doc] = await db
        .select()
        .from(curriculumDocuments)
        .where(eq(curriculumDocuments.id, documentId))
        .limit(1);
      // A replacement must be the caller's own upload in the plan's tenant;
      // the plan's existing document was authorized when it was attached.
      if (
        !doc ||
        (replacing && doc.uploadedBy !== claims.sub) ||
        (doc.tenantId != null && String(doc.tenantId) !== String(plan.tenantId ?? ""))
      ) {
        return reply.code(404).send({ error: "Document not found" });
      }
      if (doc.malwareScanStatus === "infected") {
        return reply.code(422).send({ error: "Infected documents are never used." });
      }

      const baseRevision = Number(plan.revision);
      const nextRevision = baseRevision + 1;
      const source = await extractForPlan(doc);
      const extracted = source.state === "readable" ? objectivesFromExtractedText(source.text) : null;
      const existing = Array.isArray(plan.objectives) ? (plan.objectives as any[]) : [];
      // What the teacher typed is theirs and survives a failed retry; lines
      // that came from the PREVIOUS file (they carry its line anchor) do not
      // outlive a switch to a different file.
      const kept = replacing ? existing.filter((o) => !o?.sourceAnchor) : existing;

      let nextObjectives: unknown[] = kept;
      let mappingState: string = "not_needed";
      if (extracted) {
        const mapped = await mapWeeklyPlanObjectivesSafe(db, {
          tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
          subject: String(plan.subject),
          grade: await gradeForScope(db, String(plan.scopeType), String(plan.scopeId)),
          objectives: extracted,
        });
        nextObjectives = mapped.objectives;
        mappingState = mapped.model.state;
      }
      // Lines the new extraction reproduces word for word keep their id;
      // everything else is new content with a new id (SG07).
      nextObjectives = assignWeeklyObjectiveIds(nextObjectives as InputPlanObjective[], existing, nextRevision);

      const missing: string[] = [];
      if (!plan.weekStart) missing.push("weekOf");
      if (nextObjectives.length === 0) missing.push("objectives");
      const extractionFailed = source.state !== "readable";
      const nextState =
        plan.state === "CONFLICT" ? "CONFLICT" : missing.length > 0 ? "NEEDS_CORRECTION" : "READY";
      const now = new Date();
      const [updated] = await db
        .update(weeklyPlans)
        .set({
          documentId: doc.id,
          objectives: nextObjectives,
          state: nextState,
          needsCorrection: needsCorrectionFor(missing, { extractionFailed }),
          sourceFingerprint: weeklyPlanFingerprint({
            docSha256: doc.sha256 ?? null,
            objectives: nextObjectives.length > 0 ? (nextObjectives as PlanObjective[]) : null,
            weekStart: plan.weekStart ?? null,
            subject: String(plan.subject),
          }),
          revision: nextRevision,
          statusEvents: [
            ...(plan.statusEvents as unknown[]),
            {
              at: now.toISOString(),
              from: plan.state,
              to: nextState,
              actorId: claims.sub,
              reason: extractionFailed ? "retry_extraction_failed" : extracted ? "retry_extracted" : "retry_no_objectives",
              documentId: doc.id,
              ...(replacing ? { replacedDocumentId: plan.documentId ?? null } : {}),
            },
          ],
          updatedAt: now,
        })
        .where(
          and(
            eq(weeklyPlans.id, plan.id),
            eq(weeklyPlans.revision, baseRevision),
            inArray(weeklyPlans.state, [...RETRYABLE_STATES]),
          ),
        )
        .returning();
      if (!updated) {
        const [current] = await db.select().from(weeklyPlans).where(eq(weeklyPlans.id, plan.id)).limit(1);
        if (!current) return reply.code(404).send({ error: "Plan not found" });
        if (current.state === "WITHDRAWN" || current.state === "SUPERSEDED") {
          return reply.code(409).send({ error: "plan_terminal", state: current.state });
        }
        return reply.code(409).send(await revisionConflict(current));
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_RETRIED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: plan.scopeType === "LEARNER" ? String(plan.scopeId) : "",
        resourceId: String(plan.id),
        details: {
          revision: nextRevision,
          documentId: doc.id,
          replacedDocumentId: replacing ? (plan.documentId ?? null) : null,
          extraction: source.state,
          objectives: nextObjectives.length,
        },
        actor: { userId: claims.sub, role: claims.role },
      });
      return { plan: await present(updated), mapping: { state: mappingState } };
    },
  );

  app.post(
    "/api/teacher/weekly-plans/:planId/resolve-conflict",
    {
      schema: {
        tags: ["WeeklyPlans"],
        operationId: "teacherResolveWeeklyPlanConflict",
        summary: "Explicitly pick which of two overlapping plans holds the week",
        body: {
          type: "object",
          required: ["keepPlanId", "otherPlanId", "expectedRevisions"],
          additionalProperties: false,
          properties: {
            keepPlanId: { type: "string" },
            otherPlanId: { type: "string" },
            expectedRevisions: {
              type: "object",
              additionalProperties: { type: "integer", minimum: 1 },
            },
          },
        },
        response: { 200: LOOSE, 400: LOOSE, 404: LOOSE, 409: LOOSE },
      },
    },
    async (request, reply) => {
      const claims = await requireWeeklyPlanControlCaller(request, reply);
      if (!claims) return;
      const planId = String((request.params as any).planId);
      const body = request.body as {
        keepPlanId: string;
        otherPlanId: string;
        expectedRevisions: Record<string, number>;
      };
      // The caller names BOTH plans and the revision of each it compared.
      // Nothing is derived from recency, and nothing is looked up for them.
      if (
        !isUuid(body.keepPlanId) ||
        !isUuid(body.otherPlanId) ||
        body.keepPlanId === body.otherPlanId ||
        (planId !== body.keepPlanId && planId !== body.otherPlanId)
      ) {
        return reply.code(400).send({ error: "keepPlanId and otherPlanId must be the two plans in conflict" });
      }
      for (const id of [body.keepPlanId, body.otherPlanId]) {
        if (!Number.isInteger(body.expectedRevisions?.[id])) {
          return reply.code(400).send({ error: "expectedRevisions must name both plans", planId: id });
        }
      }
      // Authority over each plan's context, checked at request time.
      const keepSeen = await loadOwnPlan(claims, body.keepPlanId);
      const otherSeen = await loadOwnPlan(claims, body.otherPlanId);
      if (!keepSeen || !otherSeen) return reply.code(404).send({ error: "Plan not found" });

      type Outcome =
        | { kind: "ok" }
        | { kind: "not_in_conflict"; state: string }
        | { kind: "terminal"; planId: string; state: string }
        | { kind: "stale"; planId: string };
      const now = new Date();
      // Both rows are locked, re-read and compared inside ONE transaction:
      // either both transitions happen against the revisions the caller
      // named, or neither does.
      const outcome: Outcome = await db.transaction(async (tx: any) => {
        const locked = await tx
          .select()
          .from(weeklyPlans)
          .where(inArray(weeklyPlans.id, [body.keepPlanId, body.otherPlanId]))
          .orderBy(weeklyPlans.id)
          .for("update");
        const keep = locked.find((r: any) => r.id === body.keepPlanId);
        const other = locked.find((r: any) => r.id === body.otherPlanId);
        if (!keep || !other) return { kind: "not_in_conflict", state: "missing" };
        for (const row of [keep, other]) {
          if (Number(row.revision) !== Number(body.expectedRevisions[row.id])) {
            return { kind: "stale", planId: String(row.id) };
          }
        }
        // The pair must really be the recorded conflict, in one direction or
        // the other, within one context and subject.
        const pending = [keep, other].filter(
          (row: any) =>
            row.state === "CONFLICT" && row.conflictWithId === (row.id === keep.id ? other.id : keep.id),
        );
        if (
          pending.length === 0 ||
          keep.scopeType !== other.scopeType ||
          keep.scopeId !== other.scopeId
        ) {
          const subject = locked.find((r: any) => r.id === planId) ?? keep;
          return { kind: "not_in_conflict", state: String(subject.state) };
        }
        // A withdrawn or superseded plan cannot be the one that holds the week.
        if (keep.state === "WITHDRAWN" || keep.state === "SUPERSEDED") {
          return { kind: "terminal", planId: String(keep.id), state: String(keep.state) };
        }

        const move = async (row: any, to: string, reason: string, needs?: Record<string, unknown>) => {
          await tx
            .update(weeklyPlans)
            .set({
              state: to,
              ...(needs !== undefined ? { needsCorrection: needs } : {}),
              conflictWithId: null,
              revision: Number(row.revision) + 1,
              statusEvents: [
                ...(row.statusEvents as unknown[]),
                {
                  at: now.toISOString(),
                  from: row.state,
                  to,
                  actorId: claims.sub,
                  reason,
                  keptPlanId: keep.id,
                  otherPlanId: other.id,
                },
              ],
              updatedAt: now,
            })
            .where(and(eq(weeklyPlans.id, row.id), eq(weeklyPlans.revision, Number(row.revision))));
        };

        if (keep.state === "CONFLICT") {
          const missing: string[] = [];
          if (!keep.weekStart) missing.push("weekOf");
          if (!Array.isArray(keep.objectives) || (keep.objectives as unknown[]).length === 0) {
            missing.push("objectives");
          }
          // This pick settles THIS pair only. If a third live plan also
          // holds the week, the kept plan stays in conflict — now with that
          // plan — instead of two plans silently sharing the week and the
          // resolver choosing between them by recency.
          const rivals = keep.weekStart
            ? await tx
                .select()
                .from(weeklyPlans)
                .where(
                  and(
                    eq(weeklyPlans.scopeType, keep.scopeType),
                    eq(weeklyPlans.scopeId, keep.scopeId),
                    eq(weeklyPlans.subject, keep.subject),
                    inArray(weeklyPlans.state, ["READY", "PROCESSING", "NEEDS_CORRECTION"]),
                  ),
                )
            : [];
          const rival = rivals.find(
            (p: any) =>
              p.id !== keep.id &&
              p.id !== other.id &&
              p.weekStart &&
              p.weekEnd &&
              !(p.weekEnd < keep.weekStart || p.weekStart > keep.weekEnd),
          );
          if (rival) {
            await tx
              .update(weeklyPlans)
              .set({
                conflictWithId: rival.id,
                revision: Number(keep.revision) + 1,
                statusEvents: [
                  ...(keep.statusEvents as unknown[]),
                  {
                    at: now.toISOString(),
                    from: keep.state,
                    to: "CONFLICT",
                    actorId: claims.sub,
                    reason: "conflict_pick_winner_still_overlaps",
                    keptPlanId: keep.id,
                    otherPlanId: other.id,
                    conflictWithId: rival.id,
                  },
                ],
                updatedAt: now,
              })
              .where(and(eq(weeklyPlans.id, keep.id), eq(weeklyPlans.revision, Number(keep.revision))));
          } else {
            await move(
              keep,
              missing.length > 0 ? "NEEDS_CORRECTION" : "READY",
              "conflict_pick_winner",
              needsCorrectionFor(missing, {
                extractionFailed: (keep.needsCorrection as any)?.reason === "extraction_failed",
              }),
            );
          }
        }
        // The plan that was not kept leaves service; one already terminal
        // stays exactly as it is.
        if (other.state !== "WITHDRAWN" && other.state !== "SUPERSEDED") {
          await move(other, "SUPERSEDED", "conflict_pick_loser");
        }
        return { kind: "ok" };
      });

      if (outcome.kind === "stale") {
        const [current] = await db.select().from(weeklyPlans).where(eq(weeklyPlans.id, outcome.planId)).limit(1);
        return reply.code(409).send(await revisionConflict(current));
      }
      if (outcome.kind === "not_in_conflict") {
        return reply.code(409).send({ error: "plan_not_in_conflict", state: outcome.state });
      }
      if (outcome.kind === "terminal") {
        return reply.code(409).send({ error: "plan_terminal", planId: outcome.planId, state: outcome.state });
      }
      await emitFamilyAudit({
        db,
        request,
        eventType: "WEEKLY_PLAN_CONFLICT_RESOLVED",
        tenantId: String(claims.tenantId ?? ""),
        learnerId: keepSeen.scopeType === "LEARNER" ? String(keepSeen.scopeId) : "",
        resourceId: String(planId),
        details: {
          keepPlanId: body.keepPlanId,
          otherPlanId: body.otherPlanId,
          expectedRevisions: {
            [body.keepPlanId]: body.expectedRevisions[body.keepPlanId],
            [body.otherPlanId]: body.expectedRevisions[body.otherPlanId],
          },
        },
        actor: { userId: claims.sub, role: claims.role },
      });
      const refreshed = await db
        .select()
        .from(weeklyPlans)
        .where(inArray(weeklyPlans.id, [body.keepPlanId, body.otherPlanId]));
      const byId = new Map<string, any>(refreshed.map((r: any) => [String(r.id), r]));
      return {
        plan: await present(byId.get(planId)),
        keptPlan: await present(byId.get(body.keepPlanId)),
        otherPlan: await present(byId.get(body.otherPlanId)),
      };
    },
  );
}
