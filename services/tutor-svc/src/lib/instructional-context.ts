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
import {
  learners,
  lookupGoverningProfile,
  selectGoverningRevision,
  type GoverningProfileLookup,
  type LearnerAdaptiveProfileRevision,
} from "@aivo/db";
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

/**
 * The governed variant every LEARNER-FACING channel uses (Profile Visibility
 * & Recap pack §1): the same four outcomes the lesson shell answers, through
 * the same shared lookup (@aivo/db lookupGoverningProfile), so no entry
 * route can drift:
 *
 *   governed                — approved revision (its REQUIRED accommodations
 *                             reach the context alongside the brain's) or
 *                             truthfully none on file;
 *   authority_withdrawn     — consent withdrawn/expired or the guardian asked
 *                             for changes: no new instructional processing;
 *   temporarily_unavailable — the profile could not be read: a recoverable
 *                             refusal, never a context silently missing its
 *                             required accommodations.
 */
export type GovernedInstructionalContext =
  | {
      status: "governed";
      profileStatus: "approved" | "none_on_file";
      context: SubjectInstructionalContext;
      requiredAccommodations: string[];
    }
  | { status: "authority_withdrawn"; reason: string; revisionId: string | null }
  | { status: "temporarily_unavailable" };

export async function resolveGovernedInstructionalContext(
  db: any,
  args: ResolveInstructionalContextArgs & { lookup?: GoverningProfileLookup },
): Promise<GovernedInstructionalContext> {
  const lookup = args.lookup ?? (await lookupGoverningProfile(db, { tenantId: args.tenantId, learnerId: args.learnerId }));
  if (lookup.status === "authority_withdrawn") {
    return { status: "authority_withdrawn", reason: lookup.reason, revisionId: lookup.revisionId };
  }
  if (lookup.status === "temporarily_unavailable") return { status: "temporarily_unavailable" };
  const brainFetch = args.brainFetch ?? fetchBrainContextDetailed;
  const [fetch, learnerRows] = await Promise.all([
    brainFetch(args.learnerId).catch(() => ({ state: "unavailable", context: {} }) as BrainContextFetch),
    db
      .select({ gradeLevel: learners.gradeLevel })
      .from(learners)
      .where(eq(learners.id, args.learnerId))
      .limit(1)
      .catch(() => [] as Array<{ gradeLevel: string | null }>),
  ]);
  const context = (fetch?.context ?? {}) as Record<string, unknown>;
  const brainAccommodations = Array.isArray(context.active_accommodations)
    ? (context.active_accommodations as unknown[]).filter((a): a is string => typeof a === "string")
    : [];
  const required = lookup.status === "approved" ? lookup.requiredAccommodations : [];
  const instructional = resolveSubjectInstructionalContext({
    requestedSubject: args.subject,
    learnerGradeLevel: learnerRows?.[0]?.gradeLevel ?? null,
    curriculumAlignment: context.curriculum_alignment ?? null,
    governingRevision: toRevisionInput(lookup.status === "approved" ? lookup.revision : null),
    functioningLevel: (context.functioning_level_profile as { level?: string } | undefined)?.level ?? null,
    // Required accommodations on the governing revision always reach the
    // context, even when the brain copy lacks them (they never fade).
    activeAccommodations: [...new Set([...brainAccommodations, ...required])],
  });
  return { status: "governed", profileStatus: lookup.status, context: instructional, requiredAccommodations: required };
}

/** Typed refusal body for a governed channel that cannot proceed (work is never discarded). */
export function governedRefusal(g: Exclude<GovernedInstructionalContext, { status: "governed" }>): {
  status: 409 | 503;
  body: { error: string; code: string; retryable: boolean; workPreserved: true; reason?: string };
} {
  if (g.status === "authority_withdrawn") {
    return { status: 409, body: { error: "profile_authority_withdrawn", code: "profile_authority_withdrawn", retryable: false, workPreserved: true, reason: g.reason } };
  }
  return { status: 503, body: { error: "profile_temporarily_unavailable", code: "profile_temporarily_unavailable", retryable: true, workPreserved: true } };
}

/** The refusal a learner-facing channel answers BEFORE processing child data, or null to proceed. */
export function refusalForLookup(lookup: GoverningProfileLookup): ReturnType<typeof governedRefusal> | null {
  if (lookup.status === "authority_withdrawn") return governedRefusal({ status: "authority_withdrawn", reason: lookup.reason, revisionId: lookup.revisionId });
  if (lookup.status === "temporarily_unavailable") return governedRefusal({ status: "temporarily_unavailable" });
  return null;
}
