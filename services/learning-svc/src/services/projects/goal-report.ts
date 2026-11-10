/**
 * Coordinated-unit goal report — one project, several objectives, an HONEST
 * per-goal distribution (cross-domain learning: integrated projects).
 *
 * Built only from what the E2 project owner already records:
 *   - the project's authorized objectives (`objectiveRefs`, each with the
 *     authority it came from: a teacher ASSIGNMENT — the primary goals, which
 *     a companion objective can never replace — or the project TEMPLATE);
 *   - per-criterion rubric reviews (`learner_project_rubric_reviews`), each
 *     already qualified by `qualifyArtifactEvidence` (independent / supported
 *     / not_eligible).
 *
 * One artifact can evidence several objectives, but each objective ONCE per
 * artifact: the newest review of each criterion counts (an older review of
 * the same criterion is replaced, never added), and an objective's criteria
 * on one artifact combine into ONE facet claim (@aivo/pedagogy
 * bindArtifactFacets) — met only if every assessed criterion is met, supported
 * if any part was. Not-eligible reviews are listed with their reasons and
 * never count. Completing the project never marks any goal met.
 *
 * Read-only. Mastery is never written here; the canonical owner receives
 * qualified evidence through its own intake.
 */
import { and, desc, eq } from "drizzle-orm";
import { learnerProjectArtifactRevisions, learnerProjectRubricReviews } from "@aivo/db";
import { bindArtifactFacets, unitGoalStatuses, type ArtifactFacetClaim, type UnitGoalStatus } from "@aivo/pedagogy";

export interface GoalReportObjective {
  ref: string;
  subjectKey: string | null;
  label: string;
  role: "assigned" | "project";
  status: UnitGoalStatus;
  /** One combined observation per artifact (its criteria listed). */
  evidence: Array<{
    artifactId: string;
    rating: string;
    independence: string;
    criteria: Array<{ criterionKey: string; level: string; evidenceClass: string; reviewer: string; revisionId: string }>;
    reviewedAt: string;
  }>;
  /** Reviews that were recorded but are not learning evidence, with why. */
  notEligible: Array<{ criterionKey: string; reasons: string[] }>;
  /** Older reviews of the same criterion on the same artifact (replaced, not added). */
  duplicates: number;
}

const RATING: Record<string, ArtifactFacetClaim["rating"]> = { secure: "met", extending: "met", developing: "partially_met", not_yet: "not_met" };

export async function buildGoalReport(db: any, project: { id: string; tenantId: string; learnerId: string; status: string; objectiveRefs: unknown }) {
  const objectives = ((project.objectiveRefs as Array<Record<string, any>>) ?? []).map((o) => ({
    ref: String(o.ref),
    subjectKey: (o.subjectKey as string | null) ?? null,
    label: String(o.label ?? o.ref),
    role: o.source === "assignment" ? ("assigned" as const) : ("project" as const),
  }));
  const rows: Array<Record<string, any>> = await db
    .select({ review: learnerProjectRubricReviews, artifactId: learnerProjectArtifactRevisions.artifactId })
    .from(learnerProjectRubricReviews)
    .innerJoin(learnerProjectArtifactRevisions, eq(learnerProjectArtifactRevisions.id, learnerProjectRubricReviews.revisionId))
    .where(and(eq(learnerProjectRubricReviews.projectId, project.id), eq(learnerProjectRubricReviews.tenantId, project.tenantId), eq(learnerProjectRubricReviews.learnerId, project.learnerId)))
    .orderBy(desc(learnerProjectRubricReviews.createdAt));

  // Newest review per (artifact, objective, criterion): a re-review replaces
  // an older one; an older review by another reviewer is a duplicate.
  const notEligible = new Map<string, Array<{ criterionKey: string; reasons: string[] }>>();
  const perCriterion = new Map<string, { review: Record<string, any>; artifactId: string }>();
  let superseded = new Map<string, number>();
  for (const { review: r, artifactId } of rows) {
    if (!r.objectiveRef) continue; // feedback-only criteria are never goal evidence
    if (r.evidenceClass === "not_eligible") {
      const list = notEligible.get(r.objectiveRef) ?? [];
      list.push({ criterionKey: r.criterionKey, reasons: (r.qualificationReasons as string[]) ?? [] });
      notEligible.set(r.objectiveRef, list);
      continue;
    }
    const key = `${artifactId}|${r.objectiveRef}|${r.rubricKey}:${r.criterionKey}`;
    if (perCriterion.has(key)) superseded.set(r.objectiveRef, (superseded.get(r.objectiveRef) ?? 0) + 1);
    else perCriterion.set(key, { review: r, artifactId });
  }
  // ONE observation per (artifact, objective): its criteria combined
  // conservatively — met only if every assessed criterion is met; supported
  // if any part was supported.
  const groups = new Map<string, Array<{ review: Record<string, any>; artifactId: string }>>();
  for (const v of perCriterion.values()) {
    const g = `${v.artifactId}|${v.review.objectiveRef}`;
    groups.set(g, [...(groups.get(g) ?? []), v]);
  }
  const claims: ArtifactFacetClaim[] = [];
  const parts = new Map<string, Array<Record<string, any>>>();
  for (const [g, list] of groups) {
    const ratings = list.map((v) => RATING[v.review.level] ?? "not_assessed");
    const rating: ArtifactFacetClaim["rating"] = ratings.every((x) => x === "met")
      ? "met"
      : ratings.some((x) => x === "met" || x === "partially_met")
        ? "partially_met"
        : "not_met";
    const first = list[0]!;
    const facetId = `objective:${first.review.objectiveRef}`;
    parts.set(`${first.artifactId}:${facetId}`, list.map((v) => v.review));
    claims.push({
      artifactId: first.artifactId,
      facetId,
      subject: first.review.subjectKey ?? "unknown",
      skillId: first.review.objectiveRef,
      construct: "objective",
      rubricVersion: list.map((v) => `${v.review.rubricKey}@${v.review.rubricVersion}`).sort().join(","),
      scorer: { kind: "rubric_human", id: list.map((v) => `${v.review.reviewerRelationship}:${v.review.reviewerUserId}`).sort().join(",") },
      rating,
      independence: list.every((v) => v.review.evidenceClass === "independent") ? "independent" : "supported",
      responseMethod: "artifact",
      at: list.map((v) => (v.review.createdAt instanceof Date ? v.review.createdAt : new Date(v.review.createdAt)).toISOString()).sort().at(-1)!,
    });
    void g;
  }
  const bound = bindArtifactFacets([], claims);
  const statuses = unitGoalStatuses(objectives.map((o) => ({ goalId: o.ref, skillId: o.ref, construct: "objective" })), bound.receipts);
  const goals: GoalReportObjective[] = objectives.map((o) => {
    const status = statuses.find((x) => x.goalId === o.ref)!.status;
    const receipts = bound.receipts.filter((x) => x.skillId === o.ref);
    return {
      ...o,
      status,
      evidence: receipts.map((x) => ({
        artifactId: x.artifactId,
        rating: x.rating,
        independence: x.independence,
        criteria: (parts.get(x.receiptKey) ?? []).map((r) => ({ criterionKey: r.criterionKey, level: r.level, evidenceClass: r.evidenceClass, reviewer: r.reviewerRelationship, revisionId: r.revisionId })),
        reviewedAt: x.at,
      })),
      notEligible: notEligible.get(o.ref) ?? [],
      duplicates: superseded.get(o.ref) ?? 0,
    };
  });
  const assigned = goals.filter((g) => g.role === "assigned");
  return {
    schema: "coordinated-unit-goal-report/v1",
    projectId: project.id,
    projectStatus: project.status,
    // Primary goals first: companion goals never stand in for an assigned one.
    goals: [...assigned, ...goals.filter((g) => g.role !== "assigned")],
    summary: {
      goals: goals.length,
      metIndependently: goals.filter((g) => g.status === "met_independently").length,
      metWithSupport: goals.filter((g) => g.status === "met_with_support").length,
      partiallyMet: goals.filter((g) => g.status === "partially_met").length,
      notYet: goals.filter((g) => g.status === "not_yet").length,
      notAssessed: goals.filter((g) => g.status === "not_assessed").length,
    },
    note: "Each goal shows only its own reviewed evidence. Finishing the project does not mean every goal is met, and one review is never counted for two goals.",
    masteryWritten: false,
  };
}
