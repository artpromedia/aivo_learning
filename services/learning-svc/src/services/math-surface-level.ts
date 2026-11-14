/**
 * B12 — the learner's per-subject instructional level for the math surface.
 *
 * Reuses the ONE governed resolver every learner-facing channel uses
 * (`resolveSubjectInstructionalContext` from @aivo/pedagogy, the same call
 * tutor-svc's instructional-context loader and the lesson shell make) with
 * the learner's brain context, the tenant-scoped governing profile revision
 * and the enrolled grade. The band → source mapping mirrors tutor-svc's
 * `instructionalBandOf` so a learner measured at grade 3 is served the 3-5
 * task on every channel, whatever their enrolled grade.
 *
 * Degrades honestly: an unreadable governing profile is a typed
 * `temporarily_unavailable` (never a guessed band); withdrawn authority is
 * `authority_withdrawn`; an unreadable brain row degrades to the enrolled
 * grade and is LABELLED `governance: "degraded"`; no evidence at all is
 * `band: null, source: "not_assessed"` — the route refuses instead of
 * serving a default task.
 */
import { desc, eq } from "drizzle-orm";
import { brainStates, learners, lookupGoverningProfile, type GoverningProfileLookup } from "@aivo/db";
import type { SubjectInstructionalContext } from "@aivo/aivo-intelligence-contracts";
import { resolveSubjectInstructionalContext, type GoverningProfileRevisionInput } from "@aivo/pedagogy";

export type InstructionalBandSource =
  | "measured_subject_placement"
  | "provisional_subject_placement"
  | "legacy_subject_placement"
  | "subject_delivery_band"
  | "aggregate_delivery_band"
  | "enrolled_grade"
  | "not_assessed";

export interface SurfaceInstructionalLevel {
  subject: string;
  /** Operational grade band ("K", "3", "11"…) the learner is INSTRUCTED at; null when unresolved. */
  band: string | null;
  source: InstructionalBandSource;
  /** The learner's enrolled / target grade — drives presentation register, never the task. */
  presentationGrade: string | null;
  governance: "governed" | "degraded";
  measurementState: SubjectInstructionalContext["academic"]["state"] | "unknown";
  governedProfileRevisionId: string | null;
  fingerprint: string | null;
}

export type SurfaceLevelResolution =
  | { status: "resolved"; level: SurfaceInstructionalLevel }
  | { status: "authority_withdrawn"; reason: string; revisionId: string | null }
  | { status: "temporarily_unavailable" }
  | { status: "learner_not_found" };

/** Same band → source precedence as tutor-svc canonical-context.ts. */
export function instructionalBandOf(ctx: SubjectInstructionalContext): { band: string | null; source: InstructionalBandSource } {
  const a = ctx.academic;
  if (a.instructionalBand) {
    if (a.state === "measured") return { band: String(a.instructionalBand), source: "measured_subject_placement" };
    if (a.state === "provisional") return { band: String(a.instructionalBand), source: "provisional_subject_placement" };
    if (a.state === "legacy_uncalibrated") return { band: String(a.instructionalBand), source: "legacy_subject_placement" };
  }
  const op = ctx.operational;
  if (op.deliveryBand) {
    if (op.deliveryBandSource === "subject_placement" || op.deliveryBandSource === "ela_evidenced_minimum") {
      return { band: String(op.deliveryBand), source: "subject_delivery_band" };
    }
    if (op.deliveryBandSource === "aggregate_policy") return { band: String(op.deliveryBand), source: "aggregate_delivery_band" };
    if (op.deliveryBandSource === "enrolled_grade_policy") return { band: String(op.deliveryBand), source: "enrolled_grade" };
  }
  const enrolled = ctx.classObjective.targetCurriculumGrade ?? ctx.classObjective.enrolledGrade;
  if (enrolled) return { band: String(enrolled), source: "enrolled_grade" };
  return { band: null, source: "not_assessed" };
}

function toRevisionInput(lookup: GoverningProfileLookup): GoverningProfileRevisionInput | null {
  if (lookup.status !== "approved") return null;
  const row = lookup.revision as Record<string, unknown>;
  return {
    id: String(row.id),
    profileVersion: Number(row.profileVersion),
    enrolledGrade: (row.enrolledGrade as string | null) ?? null,
    targetCurriculumGrade: (row.targetCurriculumGrade as string | null) ?? null,
    curriculumFramework: (row.curriculumFramework as string | null) ?? null,
    academicPlacements: (row.academicPlacements as GoverningProfileRevisionInput["academicPlacements"]) ?? null,
    accessProfile: (row.accessProfile as GoverningProfileRevisionInput["accessProfile"]) ?? null,
    cognitiveProfile: (row.cognitiveProfile as GoverningProfileRevisionInput["cognitiveProfile"]) ?? null,
    synthesisProfile: (row.synthesisProfile as GoverningProfileRevisionInput["synthesisProfile"]) ?? null,
  };
}

export interface ResolveSurfaceLevelArgs {
  /** The LEARNER's tenant from the access decision — never a caller claim. */
  tenantId: string;
  learnerId: string;
  subject: string;
  /** Injectable for tests. */
  lookup?: (db: any, scope: { tenantId: string; learnerId: string }) => Promise<GoverningProfileLookup>;
}

export async function resolveSurfaceInstructionalLevel(db: any, args: ResolveSurfaceLevelArgs): Promise<SurfaceLevelResolution> {
  const [learnerRow] = await db
    .select({ gradeLevel: learners.gradeLevel })
    .from(learners)
    .where(eq(learners.id, args.learnerId))
    .limit(1)
    .catch(() => [] as Array<{ gradeLevel: string | null }>);
  if (!learnerRow) return { status: "learner_not_found" };

  const lookupFn = args.lookup ?? lookupGoverningProfile;
  const lookup = await lookupFn(db, { tenantId: args.tenantId, learnerId: args.learnerId });
  if (lookup.status === "authority_withdrawn") {
    return { status: "authority_withdrawn", reason: lookup.reason, revisionId: lookup.revisionId };
  }
  if (lookup.status === "temporarily_unavailable") return { status: "temporarily_unavailable" };

  // Learning brain: the durable row, read directly (absent ≠ svc-down). A
  // failed read degrades to the governing revision + enrolled grade and is
  // labelled so no caller mistakes it for a governed read.
  let governance: SurfaceInstructionalLevel["governance"] = "governed";
  let brain: { curriculumAlignment?: unknown; functioningLevelProfile?: unknown; activeAccommodations?: unknown } | undefined;
  try {
    const [row] = await db
      .select({
        curriculumAlignment: brainStates.curriculumAlignment,
        functioningLevelProfile: brainStates.functioningLevelProfile,
        activeAccommodations: brainStates.activeAccommodations,
      })
      .from(brainStates)
      .where(eq(brainStates.learnerId, args.learnerId))
      .orderBy(desc(brainStates.version))
      .limit(1);
    brain = row;
  } catch {
    governance = "degraded";
    brain = undefined;
  }

  const ctx = resolveSubjectInstructionalContext({
    requestedSubject: args.subject,
    learnerGradeLevel: learnerRow.gradeLevel ?? null,
    curriculumAlignment: brain?.curriculumAlignment ?? null,
    governingRevision: toRevisionInput(lookup),
    functioningLevel: (brain?.functioningLevelProfile as { level?: string } | undefined)?.level ?? null,
    activeAccommodations: Array.isArray(brain?.activeAccommodations)
      ? (brain!.activeAccommodations as unknown[]).filter((a): a is string => typeof a === "string")
      : undefined,
  });
  const { band, source } = instructionalBandOf(ctx);
  const presentationGrade =
    (ctx.classObjective.targetCurriculumGrade as string | null) ??
    (ctx.classObjective.enrolledGrade as string | null) ??
    learnerRow.gradeLevel ??
    null;
  return {
    status: "resolved",
    level: {
      subject: args.subject,
      band,
      source,
      presentationGrade: presentationGrade === null ? null : String(presentationGrade),
      governance,
      measurementState: ctx.academic?.state ?? "unknown",
      governedProfileRevisionId: ctx.governedProfileRevisionId ?? null,
      fingerprint: ctx.fingerprint ?? null,
    },
  };
}
