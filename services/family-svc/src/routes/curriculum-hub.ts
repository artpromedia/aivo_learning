/**
 * Parent Curriculum Hub composite read (GEN-ED Curriculum Alignment,
 * ADR 0013; design board 1c).
 *
 * One endpoint the hub renders from: per-subject resolved context (brain-svc
 * shared resolver — the SAME truth every lesson uses), the request
 * lifecycle, upcoming scheduled assignments, and affiliation identity. The
 * 10-state truth model is computed HERE from persisted conditions so no
 * client ever invents a "connected" claim:
 *
 *   CLASSROOM_CONNECTED  active published teacher/classroom assignment
 *   DISTRICT_CONNECTED   active published school/district assignment
 *   STANDARDS_ALIGNED    jurisdiction standards only (pacing NOT connected)
 *   TEACHER_REQUESTED    open request sent/delivered/accepted
 *   TEACHER_WORKING      request in progress
 *   NEEDS_REVIEW         parsed draft awaiting review
 *   SCHEDULED            published assignment with a future window
 *   STALE_OR_EXPIRED     the only assignment's window has closed
 *   NO_MATCH             no district confirmed and no framework resolvable
 *   FALLBACK             grade-level fallback while nothing better exists
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  curriculumAssignments,
  curriculumRequests,
  curriculumVersions,
  learnerAffiliationHistory,
  learners,
} from "@aivo/db";
import { authenticateRequest, isUuid, verifyParentOwnership } from "../auth.js";
import { getLearnerCurriculumHubSchema } from "./schemas.js";

const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL || "http://localhost:8010";
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "aivo-internal-dev-token";

/** Subjects the hub always shows (canonical short keys). */
const HUB_SUBJECTS = ["math", "reading", "science", "social_studies"] as const;

const OPEN_REQUEST_STATUSES = ["SENT", "DELIVERED", "ACCEPTED"] as const;

async function fetchContext(learnerId: string, subject: string): Promise<any | null> {
  try {
    const res = await fetch(
      `${BRAIN_SVC_URL}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?subject=${encodeURIComponent(subject)}`,
      {
        headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function deriveState(args: {
  context: any | null;
  request: any | null;
  scheduled: boolean;
  expiredOnly: boolean;
}): string {
  const { context, request, scheduled, expiredOnly } = args;
  if (request) {
    if (request.status === "IN_PROGRESS") return "TEACHER_WORKING";
    if (request.status === "NEEDS_REVIEW") return "NEEDS_REVIEW";
    if ((OPEN_REQUEST_STATUSES as readonly string[]).includes(request.status)) {
      // A pending request only labels the row while nothing published
      // resolves — a live connection always outranks a request-in-flight.
      if (context?.sourceStatus !== "published") return "TEACHER_REQUESTED";
    }
  }
  if (context?.sourceStatus === "published") {
    const src = context.curriculumSource;
    if (src === "teacher_uploaded_plan") return "CLASSROOM_CONNECTED";
    if (src === "school_curriculum" || src === "district_curriculum") return "DISTRICT_CONNECTED";
  }
  if (scheduled) return "SCHEDULED";
  if (expiredOnly) return "STALE_OR_EXPIRED";
  if (context?.curriculumSource === "teacher_uploaded_plan") {
    // Legacy weekly focus (pre-assignment cutover) still reads as the
    // classroom plan — the sourceStatus makes the backing visible.
    return "CLASSROOM_CONNECTED";
  }
  if (context?.curriculumSource === "jurisdictional_curriculum" && context?.framework) {
    return "STANDARDS_ALIGNED";
  }
  if (context?.curriculumSource === "homeschool_framework") return "STANDARDS_ALIGNED";
  if (!context || context.fallbackUsed || context.curriculumSource === "grade_level_fallback") {
    return context?.framework ? "FALLBACK" : "NO_MATCH";
  }
  return "FALLBACK";
}

export async function registerCurriculumHubRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get("/api/family/learners/:learnerId/curriculum", { schema: getLearnerCurriculumHubSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learner id" });
    const owns = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!owns && !["PLATFORM_ADMIN", "CAREGIVER"].includes(claims.role)) {
      return reply.code(403).send({ error: "Not authorized" });
    }

    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
    if (!learner) return reply.code(404).send({ error: "Learner not found" });

    const requests = await db
      .select()
      .from(curriculumRequests)
      .where(eq(curriculumRequests.learnerId, learnerId))
      .orderBy(desc(curriculumRequests.createdAt));

    const assignments = await db
      .select()
      .from(curriculumAssignments)
      .where(
        and(
          eq(curriculumAssignments.scopeId, learnerId),
          inArray(curriculumAssignments.status, ["active", "scheduled", "ended"]),
        ),
      );

    const subjects = new Set<string>(HUB_SUBJECTS);
    for (const r of requests) subjects.add(String(r.subject));
    for (const a of assignments) subjects.add(String(a.subject));

    const today = new Date().toISOString().slice(0, 10);
    const rows = [];
    for (const subject of subjects) {
      const context = await fetchContext(learnerId, subject);
      const openRequest =
        requests.find(
          (r: any) =>
            r.subject === subject &&
            ["SENT", "DELIVERED", "ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW"].includes(r.status),
        ) ?? null;
      const subjectAssignments = assignments.filter((a: any) => a.subject === subject);
      const scheduled = subjectAssignments.some(
        (a: any) => a.status === "scheduled" || (a.status === "active" && String(a.effectiveFrom) > today),
      );
      const active = subjectAssignments.some(
        (a: any) =>
          a.status === "active" &&
          String(a.effectiveFrom) <= today &&
          (!a.effectiveTo || String(a.effectiveTo) >= today),
      );
      const expiredOnly =
        !active &&
        !scheduled &&
        subjectAssignments.some((a: any) => a.effectiveTo && String(a.effectiveTo) < today);

      const upcoming = subjectAssignments
        .filter((a: any) => a.status === "scheduled" || String(a.effectiveFrom) > today)
        .map((a: any) => ({ id: a.id, versionId: a.curriculumVersionId, effectiveFrom: a.effectiveFrom }));

      rows.push({
        subject,
        state: deriveState({ context, request: openRequest, scheduled, expiredOnly }),
        source: context
          ? {
              type: context.curriculumSource,
              id: context.curriculumSourceId,
              versionId: context.curriculumVersionId ?? null,
              status: context.sourceStatus ?? null,
              authority: context.sourceAuthority ?? null,
            }
          : null,
        nowLearning: context
          ? {
              unit: context.activeUnit ?? null,
              unitId: context.activeUnitId ?? null,
              objectives: (context.objectiveDetails ?? []).map((o: any) => ({
                id: o.id,
                text: o.text,
                standardCodes: o.standardCodes ?? [],
              })),
              standards: context.standards ?? [],
              course: context.course ?? null,
            }
          : null,
        framework: context?.framework ?? null,
        deliveryMode: context?.deliveryMode ?? null,
        degradationReason: context?.degradationReason ?? null,
        fallbackUsed: context?.fallbackUsed ?? null,
        request: openRequest
          ? {
              id: openRequest.id,
              status: openRequest.status,
              teacherEmail: openRequest.teacherEmail,
              expiresAt: openRequest.expiresAt,
            }
          : null,
        upcoming,
        resolverUnavailable: context === null,
      });
    }

    // Version history for the learner's assignments (published lineage).
    const versionIds = [
      ...new Set(assignments.map((a: any) => String(a.curriculumVersionId))),
    ] as string[];
    const history =
      versionIds.length > 0
        ? await db
            .select({
              id: curriculumVersions.id,
              title: curriculumVersions.title,
              subject: curriculumVersions.subject,
              status: curriculumVersions.status,
              versionNumber: curriculumVersions.versionNumber,
              publishedAt: curriculumVersions.publishedAt,
              supersedesVersionId: curriculumVersions.supersedesVersionId,
              changeSummary: curriculumVersions.changeSummary,
            })
            .from(curriculumVersions)
            .where(inArray(curriculumVersions.id, versionIds))
        : [];

    const affiliationHistory = await db
      .select()
      .from(learnerAffiliationHistory)
      .where(eq(learnerAffiliationHistory.learnerId, learnerId))
      .orderBy(desc(learnerAffiliationHistory.createdAt))
      .limit(20);

    return {
      learnerId,
      affiliation: {
        schoolingMode: learner.schoolingMode ?? null,
        districtId: learner.districtId ?? null,
        districtName: learner.districtName ?? null,
        schoolId: learner.schoolId ?? null,
        externalSchool: learner.externalSchool ?? null,
        academicYear: learner.academicYear ?? null,
        status: learner.affiliationStatus ?? null,
        confirmed: learner.affiliationStatus === "confirmed",
        parentConfirmedAt: learner.parentConfirmedAt ?? null,
      },
      subjects: rows,
      versions: history,
      affiliationHistory: affiliationHistory.map((h: any) => ({
        id: h.id,
        changeType: h.changeType,
        at: h.createdAt,
        previous: h.previous,
        next: h.next,
      })),
      readOnly: claims.role === "CAREGIVER",
    };
  });
}
