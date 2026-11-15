/**
 * Parent effective curriculum sources (contract §4, SG09 backend half).
 *
 * GET /api/family/learners/:learnerId/curriculum/effective-sources?weekOf=YYYY-MM-DD
 *
 * One server-resolved source per subject for the requested week, so no
 * client picks "the first active plan" itself. No second authority lives
 * here:
 *   - the class / school / district / learner published source is whatever
 *     the brain-svc curriculum resolver answers for (learner, subject, date)
 *     — the same call every lesson makes, including its enrollment,
 *     affiliation and authority arbitration (inherited class sources);
 *   - the weekly-plan overlay is read from the canonical `weekly_plans`
 *     rows and ordered exactly as delivery orders it (see
 *     lib/effective-sources.ts).
 * This route only looks rows up and names the outcome.
 *
 * Truth rules:
 *   - a subject the resolver could not answer for is `kind: "unknown"` /
 *     `reason: "resolver_unavailable"` with `degraded: true` — never "none";
 *   - future-dated assignments and plans appear only in `comingNext`;
 *   - `readOnly` is true for every viewer who is not the learner's parent
 *     (caregiver grant, platform admin). It is a display capability only —
 *     each mutation route re-checks authority itself.
 *
 * Access is the parent Curriculum Hub's: the learner's parent, a caregiver
 * holding a live curriculum-hub grant, or a platform admin.
 */
import { FastifyInstance } from "fastify";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  curriculumAssignments,
  curriculumDocuments,
  curriculumVersionUnits,
  curriculumVersions,
  learners,
  todayIsoUtc,
  weeklyPlans,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyLearnerAccess, verifyParentOwnership } from "../auth.js";
import { CURRICULUM_HUB_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { resolveTeacherLink } from "../lib/policy.js";
import { fetchCurriculumContext, resolverAnswered } from "../lib/curriculum-context-client.js";
import {
  composeEffectiveSource,
  isIsoCalendarDate,
  referenceDateFor,
  weekWindowOf,
  type EffectivePlanInput,
  type EffectiveSource,
  type FutureAssignmentInput,
  type ResolvedClassSource,
} from "../lib/effective-sources.js";
import { familyRouteLog } from "../lib/route-log.js";

const LOOSE = { type: "object", additionalProperties: true } as const;

export const getLearnerEffectiveSourcesSchema = {
  tags: ["Curriculum"],
  operationId: "getLearnerCurriculumEffectiveSources",
  summary: "GET /api/family/learners/:learnerId/curriculum/effective-sources",
  params: {
    type: "object",
    required: ["learnerId"],
    additionalProperties: true,
    properties: { learnerId: { type: "string" } },
  },
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: { weekOf: { type: "string" } },
  },
  response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE },
} as const;

const LIVE_PLAN_STATES = ["READY", "CONFLICT", "NEEDS_CORRECTION", "PROCESSING"];
const key = (subject: unknown) => String(subject ?? "").trim().toLowerCase();

/**
 * The resolver's source kinds that are an assignment made to this learner's
 * class / school / district — the same set the Curriculum Hub calls
 * "connected". A public jurisdiction version or a standards framework is not
 * a class source and is reported as "none" here.
 */
const ASSIGNMENT_BACKED_SOURCES = new Set(["teacher_uploaded_plan", "school_curriculum", "district_curriculum"]);

/** The resolver's published pick for the date, in contract terms. */
export function resolvedClassSource(
  context: any,
  assignmentsById: Map<string, any>,
  versionTitles: Map<string, string>,
  classroomNames: Map<string, string>,
): ResolvedClassSource | null {
  if (!ASSIGNMENT_BACKED_SOURCES.has(String(context?.curriculumSource ?? ""))) return null;
  const assignment = context?.provenance?.assignmentId
    ? (assignmentsById.get(String(context.provenance.assignmentId)) ?? null)
    : null;
  const classroomName =
    assignment && assignment.scopeType === "CLASSROOM"
      ? (classroomNames.get(String(assignment.scopeId)) ?? null)
      : null;
  if (context?.sourceStatus === "published" && context?.curriculumVersionId) {
    const versionId = String(context.curriculumVersionId);
    const details = Array.isArray(context.objectiveDetails) ? context.objectiveDetails : [];
    return {
      versionId,
      title: (typeof context.course?.name === "string" && context.course.name) || versionTitles.get(versionId) || null,
      classroomName,
      unit:
        typeof context.activeUnit === "string" && context.activeUnit
          ? { id: context.activeUnitId ? String(context.activeUnitId) : null, title: context.activeUnit }
          : null,
      objectives: details
        .filter((o: any) => o && o.id && typeof o.text === "string" && o.text)
        .map((o: any) => ({ id: String(o.id), text: String(o.text) })),
    };
  }
  // Break day: the live assignment still governs (the resolver names it in
  // provenance) while a preview pins no version — still the class source,
  // with no unit/objectives claimed for the break itself.
  if (context?.breakTarget && assignment?.curriculumVersionId) {
    const versionId = String(assignment.curriculumVersionId);
    return { versionId, title: versionTitles.get(versionId) ?? null, classroomName, unit: null, objectives: [] };
  }
  return null;
}

export async function registerCurriculumEffectiveSourcesRoutes(
  app: FastifyInstance,
  opts: { baseSubjects?: readonly string[] } = {},
) {
  const db = (app as any).db;
  const baseSubjects = opts.baseSubjects ?? ["math", "reading", "science", "social_studies"];

  app.get(
    "/api/family/learners/:learnerId/curriculum/effective-sources",
    { schema: getLearnerEffectiveSourcesSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.params as { learnerId: string };
      if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learner id" });
      const { weekOf } = (request.query ?? {}) as { weekOf?: string };
      if (weekOf !== undefined && !isIsoCalendarDate(weekOf)) {
        return reply.code(400).send({ error: "weekOf must be a real calendar date (YYYY-MM-DD)" });
      }

      // Same access decision as the Curriculum Hub (see curriculum-hub.ts).
      const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!owns && claims.role !== "PLATFORM_ADMIN") {
        const readDecision =
          claims.role === "CAREGIVER"
            ? await verifyLearnerAccess(db, claims, learnerId, CURRICULUM_HUB_READ)
            : ({ allow: false, reason: "no_relationship" } as const);
        if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);
      }
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
      if (!learner) return reply.code(404).send({ error: "Learner not found" });

      const today = todayIsoUtc();
      const week = weekWindowOf(weekOf ?? today);
      const on = referenceDateFor(week, today);
      // The current week resolves on the resolver's OWN "today" (the learner's
      // calendar timezone) — exactly the question delivery asks.
      const explicitOn = on === today ? null : on;

      // ---- Canonical rows (a failed read is "unknown", never "empty") ------
      let rowsReadable = true;
      let classroomNames = new Map<string, string>();
      let assignments: any[] = [];
      let plans: any[] = [];
      const versionTitles = new Map<string, string>();
      const documentNames = new Map<string, string>();
      const unitTitles = new Map<string, string>();
      const authorLive = new Map<string, boolean>();
      try {
        const enrolled = await db
          .select({ id: classrooms.id, name: classrooms.name })
          .from(classroomEnrollments)
          .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
          .where(and(eq(classroomEnrollments.learnerId, learnerId), isNull(classroomEnrollments.removedAt)));
        classroomNames = new Map(enrolled.map((c: any) => [String(c.id), String(c.name)]));
        const classroomIds = [...classroomNames.keys()];

        // Scopes whose assignments can reach this learner. School/district
        // rows apply only under a confirmed affiliation (the resolver's rule).
        const scopeIds = [learnerId, ...classroomIds];
        if (learner.affiliationStatus === "confirmed") {
          if (learner.schoolId) scopeIds.push(String(learner.schoolId));
          if (learner.districtId) scopeIds.push(String(learner.districtId));
        }
        const scopeTypeOf = (id: string) =>
          id === learnerId
            ? "LEARNER"
            : classroomNames.has(id)
              ? "CLASSROOM"
              : id === String(learner.schoolId ?? "")
                ? "SCHOOL"
                : "DISTRICT";
        assignments = (
          await db
            .select()
            .from(curriculumAssignments)
            .where(
              and(
                inArray(curriculumAssignments.scopeId, scopeIds),
                inArray(curriculumAssignments.status, ["active", "scheduled", "ended"]),
              ),
            )
        ).filter(
          (a: any) =>
            a.scopeType === scopeTypeOf(String(a.scopeId)) &&
            (a.tenantId == null || String(a.tenantId) === String(learner.tenantId)),
        );

        const direct = await db
          .select()
          .from(weeklyPlans)
          .where(
            and(
              eq(weeklyPlans.scopeType, "LEARNER"),
              eq(weeklyPlans.scopeId, learnerId),
              inArray(weeklyPlans.state, LIVE_PLAN_STATES),
            ),
          );
        const viaClass =
          classroomIds.length > 0
            ? await db
                .select()
                .from(weeklyPlans)
                .where(
                  and(
                    eq(weeklyPlans.scopeType, "CLASSROOM"),
                    inArray(weeklyPlans.scopeId, classroomIds),
                    inArray(weeklyPlans.state, LIVE_PLAN_STATES),
                  ),
                )
            : [];
        plans = [...direct, ...viaClass].filter((p: any) => String(p.tenantId) === String(learner.tenantId));

        const versionIds = [
          ...new Set(
            [
              ...assignments.map((a: any) => a.curriculumVersionId),
              ...plans.map((p: any) => p.curriculumVersionId),
            ]
              .filter(Boolean)
              .map(String),
          ),
        ];
        if (versionIds.length > 0) {
          const rows = await db
            .select({ id: curriculumVersions.id, title: curriculumVersions.title })
            .from(curriculumVersions)
            .where(inArray(curriculumVersions.id, versionIds));
          for (const v of rows) versionTitles.set(String(v.id), String(v.title));
        }
        const documentIds = [...new Set(plans.map((p: any) => p.documentId).filter(Boolean).map(String))];
        if (documentIds.length > 0) {
          const rows = await db
            .select({ id: curriculumDocuments.id, name: curriculumDocuments.originalFileName })
            .from(curriculumDocuments)
            .where(inArray(curriculumDocuments.id, documentIds));
          for (const d of rows) documentNames.set(String(d.id), String(d.name));
        }
        const unitIds = [
          ...new Set(
            plans
              .flatMap((p: any) => (Array.isArray(p.objectives) ? p.objectives : []))
              .map((o: any) => o?.syllabusUnitId)
              .filter((id: unknown): id is string => typeof id === "string" && isUuid(id)),
          ),
        ] as string[];
        if (unitIds.length > 0) {
          const rows = await db
            .select({ id: curriculumVersionUnits.id, title: curriculumVersionUnits.title })
            .from(curriculumVersionUnits)
            .where(inArray(curriculumVersionUnits.id, unitIds));
          for (const u of rows) unitTitles.set(String(u.id), String(u.title));
        }
        // A LEARNER-scope plan serves only while its author still teaches the
        // learner — the decision delivery re-checks (fail closed).
        for (const p of direct) {
          const author = p.createdBy ? String(p.createdBy) : "";
          if (!author || authorLive.has(author)) continue;
          let live = false;
          try {
            live = (await resolveTeacherLink(db, { sub: author, tenantId: String(p.tenantId) }, learnerId)).allow === true;
          } catch {
            live = false;
          }
          authorLive.set(author, live);
        }
      } catch (err) {
        familyRouteLog.logger.warn({ err: String(err), learnerId }, "effective-sources: canonical rows unreadable");
        rowsReadable = false;
      }

      const subjects = new Set<string>(baseSubjects.map(key));
      for (const a of assignments) subjects.add(key(a.subject));
      for (const p of plans) subjects.add(key(p.subject));
      subjects.delete("");

      const assignmentsById = new Map(assignments.map((a: any) => [String(a.id), a]));
      const planInput = (p: any): EffectivePlanInput => {
        const firstUnitId = (Array.isArray(p.objectives) ? p.objectives : [])
          .map((o: any) => o?.syllabusUnitId)
          .find((id: unknown) => typeof id === "string" && unitTitles.has(id as string)) as string | undefined;
        return {
          id: String(p.id),
          scopeType: p.scopeType === "LEARNER" ? "LEARNER" : "CLASSROOM",
          state: String(p.state),
          weekStart: p.weekStart ? String(p.weekStart) : null,
          weekEnd: p.weekEnd ? String(p.weekEnd) : null,
          revision: Number(p.revision ?? 1),
          curriculumVersionId: p.curriculumVersionId ? String(p.curriculumVersionId) : null,
          objectives: p.objectives,
          authorLive: p.scopeType === "LEARNER" ? authorLive.get(String(p.createdBy ?? "")) === true : true,
          title:
            (p.curriculumVersionId && versionTitles.get(String(p.curriculumVersionId))) ||
            (p.documentId && documentNames.get(String(p.documentId))) ||
            null,
          classroomName: p.scopeType === "CLASSROOM" ? (classroomNames.get(String(p.scopeId)) ?? null) : null,
          unit: firstUnitId ? { id: firstUnitId, title: unitTitles.get(firstUnitId)! } : null,
        };
      };

      const sources: EffectiveSource[] = await Promise.all(
        [...subjects].map(async (subject) => {
          const context = await fetchCurriculumContext(learnerId, subject, explicitOn);
          const answered = rowsReadable && resolverAnswered(context);
          const reported = context?.provenance?.effectiveDate;
          const subjectOn =
            explicitOn ?? (isIsoCalendarDate(reported) && reported >= week.weekStart && reported <= week.weekEnd ? reported : on);
          const mine = assignments.filter((a: any) => key(a.subject) === subject);
          const futureAssignments: FutureAssignmentInput[] = mine
            .filter(
              (a: any) =>
                (a.status === "scheduled" || a.status === "active") && String(a.effectiveFrom) > subjectOn,
            )
            .map((a: any) => ({
              versionId: String(a.curriculumVersionId),
              title: versionTitles.get(String(a.curriculumVersionId)) ?? null,
              effectiveFrom: String(a.effectiveFrom),
            }));
          return composeEffectiveSource({
            subject,
            on: subjectOn,
            resolverAnswered: answered,
            resolved: answered ? resolvedClassSource(context, assignmentsById, versionTitles, classroomNames) : null,
            plans: plans.filter((p: any) => key(p.subject) === subject).map(planInput),
            futureAssignments,
            hasExpiredSource: mine.some(
              (a: any) => a.status === "ended" || (a.effectiveTo != null && String(a.effectiveTo) < subjectOn),
            ),
          });
        }),
      );
      sources.sort((a, b) => a.subject.localeCompare(b.subject));
      const degradedSubjects = sources.filter((s) => s.kind === "unknown").map((s) => s.subject);

      return {
        learnerId,
        weekStart: week.weekStart,
        weekEnd: week.weekEnd,
        degraded: !rowsReadable || degradedSubjects.length > 0,
        readOnly: !owns,
        sources,
        // Additive: the date the sources were resolved for, and which
        // subjects the resolver could not answer for.
        resolvedFor: on,
        degradedSubjects,
      };
    },
  );
}
