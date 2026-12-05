import { callInternalService } from "@aivo/security";
import {
  curriculumAssignments,
  curriculumRequests,
  learners,
} from "@aivo/db";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  CURRICULUM_SOURCE_FALLBACK_METRIC,
  type CurriculumSourceFallbackSignalMetadata,
} from "@aivo/aivo-intelligence-contracts";
import { fetchCurriculumContext } from "./curriculum-context-client.js";
import { hasParentHomeCurriculumSchoolEnrollment } from "./parent-home-curriculum-eligibility.js";
import { deriveState, HUB_SUBJECTS, resolveLmsStatus } from "../routes/curriculum-hub.js";

type FallbackKind = CurriculumSourceFallbackSignalMetadata["fallbackKind"];

export interface CurriculumSourceFallbackSignal {
  source: "curriculum";
  metric: typeof CURRICULUM_SOURCE_FALLBACK_METRIC;
  value: FallbackKind;
  summary: string;
  occurredAt: string;
  metadata: CurriculumSourceFallbackSignalMetadata;
}

export function previousCompletedWeekOf(now = new Date()): string {
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) - 7);
  return monday.toISOString().slice(0, 10);
}

export function curriculumFallbackForHubState(
  state: string,
  context: any,
): { fallbackKind: FallbackKind; unmappedObjectiveCount: number | null } | null {
  if (!context || state === "ALIGNMENT_UNVERIFIED" || context.honesty?.state === "ALIGNMENT_UNVERIFIED") {
    return null;
  }
  if (state === "LABEL_ONLY" && context.honesty?.state === "label_only") {
    return { fallbackKind: "label_only", unmappedObjectiveCount: null };
  }
  if (state === "STANDARDS_STAND_IN" && context.honesty?.state === "stand_in") {
    return { fallbackKind: "stand_in", unmappedObjectiveCount: null };
  }

  if (context.curriculumSource === "teacher_uploaded_plan") {
    const details = Array.isArray(context.objectiveDetails) ? context.objectiveDetails : [];
    const unmappedObjectiveCount = details.filter(
      (objective: any) => objective.mappingStatus !== "confirmed",
    ).length;
    if (unmappedObjectiveCount > 0) {
      return { fallbackKind: "unmapped_objectives", unmappedObjectiveCount };
    }
  }
  const explicitFallback =
    context.fallbackUsed === true ||
    context.curriculumSource === "grade_level_fallback" ||
    context.honesty?.state === "fallback";
  if ((state === "FALLBACK" || state === "NO_MATCH") && explicitFallback) {
    return { fallbackKind: "grade_level_fallback", unmappedObjectiveCount: null };
  }
  return null;
}

function isoWeekEnd(weekOf: string): string {
  const end = new Date(`${weekOf}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 6);
  return end.toISOString().slice(0, 10);
}

function isCommittedOrOpenRequest(status: string): boolean {
  return ["SENT", "DELIVERED", "ACCEPTED", "IN_PROGRESS", "NEEDS_REVIEW"].includes(status);
}

/**
 * Weekly safety net for the curriculum setup cards. Context and hub state
 * are resolved through the same resolver/state function as the family hub.
 */
export async function sweepCurriculumSourceFallbackSignals(
  db: any,
  options: {
    now?: Date;
    learnerIds?: string[];
    contextFor?: (learnerId: string, subject: string) => Promise<any | null>;
    send?: (input: {
      tenantId: string;
      learnerId: string;
      idempotencyKey: string;
      signals: CurriculumSourceFallbackSignal[];
    }) => Promise<boolean>;
    log?: { warn: (fields: unknown, message: string) => void };
  } = {},
): Promise<{ learners: number; signals: number; delivered: number; failed: number }> {
  const now = options.now ?? new Date();
  const weekOf = previousCompletedWeekOf(now);
  const occurredAt = `${isoWeekEnd(weekOf)}T23:59:59.000Z`;
  const learnerQuery = db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      schoolId: learners.schoolId,
      schoolingMode: learners.schoolingMode,
    })
    .from(learners);
  const learnerRows = (await (options.learnerIds?.length
    ? learnerQuery.where(inArray(learners.id, options.learnerIds))
    : learnerQuery)) as Array<{
    id: string;
    tenantId: string;
    schoolId: string | null;
    schoolingMode: string | null;
  }>;

  let signalCount = 0;
  let delivered = 0;
  let failed = 0;
  for (const learner of learnerRows) {
    try {
      const schoolEnrolled = await hasParentHomeCurriculumSchoolEnrollment(
        db,
        { ...learner, id: String(learner.id), tenantId: String(learner.tenantId) },
        String(learner.tenantId),
      );
      const requests = await db
        .select()
        .from(curriculumRequests)
        .where(eq(curriculumRequests.learnerId, learner.id))
        .orderBy(desc(curriculumRequests.createdAt));
      const assignments = await db
        .select()
        .from(curriculumAssignments)
        .where(
          and(
            eq(curriculumAssignments.scopeType, "LEARNER"),
            eq(curriculumAssignments.scopeId, learner.id),
            inArray(curriculumAssignments.status, ["active", "scheduled", "ended"]),
          ),
        );
      const subjects = new Set<string>(HUB_SUBJECTS);
      for (const request of requests) subjects.add(String(request.subject));
      for (const assignment of assignments) subjects.add(String(assignment.subject));

      const lms = await resolveLmsStatus(db, String(learner.tenantId), String(learner.id)).catch(() => null);
      const lmsSubjects = new Set<string>();
      if (lms) {
        try {
          const subjectRows = await db.execute(sql`
            SELECT DISTINCT lower(coalesce(a.subject, '')) AS subject
            FROM external_learner_assignments ela
            JOIN external_classwork_items i ON i.id = ela.classwork_item_id
            LEFT JOIN external_content_alignments a ON a.classwork_item_id = i.id
            WHERE ela.learner_id = ${learner.id}
              AND ela.deleted_at IS NULL
              AND i.deleted_at IS NULL
              AND a.review_status IN ('APPROVED', 'EDITED', 'SUPPLEMENTAL')
          `);
          const rows = Array.isArray(subjectRows) ? subjectRows : (subjectRows as any).rows ?? [];
          for (const row of rows) if (row.subject) lmsSubjects.add(String(row.subject));
        } catch {
          // A missing integration table cannot create an LMS-connected claim.
        }
      }

      const signals: CurriculumSourceFallbackSignal[] = [];
      for (const subject of subjects) {
        let context: any | null = null;
        try {
          context = await (options.contextFor ?? fetchCurriculumContext)(String(learner.id), subject);
        } catch {
          continue;
        }
        const openRequest = requests.find(
          (request: any) => request.subject === subject && isCommittedOrOpenRequest(request.status),
        ) ?? null;
        const subjectAssignments = assignments.filter((assignment: any) => assignment.subject === subject);
        const today = now.toISOString().slice(0, 10);
        const scheduled = subjectAssignments.some(
          (assignment: any) =>
            assignment.status === "scheduled" ||
            (assignment.status === "active" && String(assignment.effectiveFrom) > today),
        );
        const active = subjectAssignments.some(
          (assignment: any) =>
            assignment.status === "active" &&
            String(assignment.effectiveFrom) <= today &&
            (!assignment.effectiveTo || String(assignment.effectiveTo) >= today),
        );
        const expiredOnly =
          !active &&
          !scheduled &&
          subjectAssignments.some((assignment: any) => assignment.effectiveTo && String(assignment.effectiveTo) < today);
        const state = deriveState({
          context,
          request: openRequest,
          scheduled,
          expiredOnly,
          lms,
          lmsHasSubjectWork: lmsSubjects.has(subject),
        });
        const fallback = curriculumFallbackForHubState(state, context);
        if (!fallback) continue;
        signals.push({
          source: "curriculum",
          metric: CURRICULUM_SOURCE_FALLBACK_METRIC,
          value: fallback.fallbackKind,
          summary: `A confirmed curriculum source for ${subject} is needed.`,
          occurredAt,
          metadata: {
            subjectKey: subject,
            fallbackKind: fallback.fallbackKind,
            unmappedObjectiveCount: fallback.unmappedObjectiveCount,
            schoolEnrolled,
          },
        });
      }

      if (signals.length === 0) continue;
      signalCount += signals.length;
      const send =
        options.send ??
        (async (input: {
          tenantId: string;
          learnerId: string;
          idempotencyKey: string;
          signals: CurriculumSourceFallbackSignal[];
        }) => {
          const baseUrl = process.env.RECOMMENDATION_SVC_URL?.replace(/\/+$/, "");
          if (!baseUrl) return false;
          const result = await callInternalService({
            serviceName: "family-svc",
            audience: "recommendation-svc",
            tenantId: String(learner.tenantId),
            idempotencyKey: input.idempotencyKey,
            method: "POST",
            url: `${baseUrl}/api/recommendations/candidates`,
            retries: 1,
            timeoutMs: 4000,
            body: {
              learnerId: input.learnerId,
              tenantId: input.tenantId,
              signals: input.signals,
            },
          });
          return result.ok;
        });
      for (const signal of signals) {
        const idempotencyKey = `curriculum_source_fallback:${learner.id}:${signal.metadata.subjectKey}:${signal.metadata.fallbackKind}:${weekOf}`;
        const ok = await send({
          tenantId: String(learner.tenantId),
          learnerId: String(learner.id),
          idempotencyKey,
          signals: [signal],
        });
        if (ok) delivered += 1;
        else failed += 1;
      }
    } catch (error) {
      failed += 1;
      options.log?.warn({ learnerId: learner.id, err: error }, "curriculum source fallback sweep failed for learner");
    }
  }
  return { learners: learnerRows.length, signals: signalCount, delivered, failed };
}
