/**
 * The tutor-svc loader for the ONE per-subject instructional context
 * (four-area Discovery P04, contract §2.5). It reads the learner's brain state,
 * the tenant-scoped governing profile revision and the enrolled grade, and hands
 * them to the pure @aivo/pedagogy resolver. Tutor chat, homework adaptation and
 * homework chat all call this so every channel teaches from the SAME revision.
 *
 * Degrades safely: an unavailable brain, no governing revision or a missing
 * grade never guesses — the resolver renders `not_assessed` / the aggregate or
 * enrolled band with honest provenance, never a fabricated grade.
 */
import { eq } from "drizzle-orm";
import { learners, selectGoverningRevision, type LearnerAdaptiveProfileRevision } from "@aivo/db";
import type { SubjectInstructionalContext } from "@aivo/aivo-intelligence-contracts";
import {
  resolveSubjectInstructionalContext,
  type GoverningProfileRevisionInput,
} from "@aivo/pedagogy";
import { fetchBrainContextDetailed, type BrainContextFetch } from "./brain.js";

export interface ResolveInstructionalContextArgs {
  /** The LEARNER's tenant (session.tenantId / a verified principal) — never a caller claim. */
  tenantId: string;
  learnerId: string;
  /** The subject exactly as the channel asked for it (any producer spelling). */
  subject: string;
  /** Injectable for tests; defaults to the brain-svc fetch. */
  brainFetch?: (learnerId: string) => Promise<BrainContextFetch>;
}

function toRevisionInput(
  row: LearnerAdaptiveProfileRevision | null,
): GoverningProfileRevisionInput | null {
  if (!row) return null;
  return {
    id: String(row.id),
    profileVersion: Number(row.profileVersion),
    enrolledGrade: row.enrolledGrade ?? null,
    targetCurriculumGrade: row.targetCurriculumGrade ?? null,
    curriculumFramework: row.curriculumFramework ?? null,
    academicPlacements: (row.academicPlacements as GoverningProfileRevisionInput["academicPlacements"]) ?? null,
    accessProfile: (row.accessProfile as GoverningProfileRevisionInput["accessProfile"]) ?? null,
    cognitiveProfile: (row.cognitiveProfile as GoverningProfileRevisionInput["cognitiveProfile"]) ?? null,
    synthesisProfile: (row.synthesisProfile as GoverningProfileRevisionInput["synthesisProfile"]) ?? null,
  };
}

export async function resolveInstructionalContextForLearner(
  db: any,
  args: ResolveInstructionalContextArgs,
): Promise<SubjectInstructionalContext> {
  const brainFetch = args.brainFetch ?? fetchBrainContextDetailed;
  const [fetch, revision, learnerRows] = await Promise.all([
    brainFetch(args.learnerId).catch(() => ({ state: "unavailable", context: {} }) as BrainContextFetch),
    selectGoverningRevision(db, { tenantId: args.tenantId, learnerId: args.learnerId }).catch(() => null),
    db
      .select({ gradeLevel: learners.gradeLevel })
      .from(learners)
      .where(eq(learners.id, args.learnerId))
      .limit(1)
      .catch(() => [] as Array<{ gradeLevel: string | null }>),
  ]);

  const context = (fetch?.context ?? {}) as Record<string, unknown>;
  const alignment = context.curriculum_alignment ?? null;
  const functioningLevel =
    (context.functioning_level_profile as { level?: string } | undefined)?.level ?? null;
  const activeAccommodations = Array.isArray(context.active_accommodations)
    ? (context.active_accommodations as string[])
    : undefined;

  return resolveSubjectInstructionalContext({
    requestedSubject: args.subject,
    learnerGradeLevel: learnerRows?.[0]?.gradeLevel ?? null,
    curriculumAlignment: alignment,
    governingRevision: toRevisionInput(revision as LearnerAdaptiveProfileRevision | null),
    functioningLevel,
    activeAccommodations,
  });
}
