/**
 * The governing profile's contribution to access planning — ONE derivation
 * shared by lesson prepare and the access-plan preview (D-C).
 *
 * The preview (`GET /api/learning/learners/:learnerId/access-plan`) used to
 * resolve the plan from brain accommodations alone, while prepare also fed
 * the approved revision's accessProfile / cognitiveProfile, its REQUIRED
 * accommodations, and floored the result with the required supports. A
 * learner whose approved revision capped choices or required read-aloud saw
 * a preview that was not the plan their lessons were served under. Both
 * routes now take these inputs from here.
 *
 * Callers resolve the typed lookup themselves (lookupGoverningProfile) and
 * must refuse to plan on `temporarily_unavailable` (fail closed: never a plan
 * missing its required accommodations) and `authority_withdrawn` (no new
 * adaptive processing); this module only accepts the two plannable outcomes.
 */
import { desc, eq } from "drizzle-orm";
import { learnerAccessibilityPrefs, sensoryProfiles, type GoverningProfileLookup } from "@aivo/db";
import type { StoredSensoryProfile } from "@aivo/accessibility-contract";
import type { AccessProfile, CognitiveLearningProfile, ContractSupports, DomainPlacement } from "@aivo/pedagogy";
import { resolveSessionSupports } from "./support-delivery.js";

export type PlannableProfileLookup = Extract<GoverningProfileLookup, { status: "approved" | "none_on_file" }>;

export interface GovernedPlanningInputs {
  /** The approved governing revision (null = none on file). */
  approvedRevision: Extract<GoverningProfileLookup, { status: "approved" }>["revision"] | null;
  /** Required (never-fade) accommodation tokens on the approved revision. */
  requiredAccommodations: string[];
  /** Spread into PlanAdaptiveLessonInput: exactly what the planner reads from the profile. */
  plannerInputs: {
    /** Brain ∪ required: an approved requirement is never lost because the brain copy lacks it. */
    activeAccommodations: string[];
    accessProfile: Partial<AccessProfile> | null;
    cognitiveProfile: Partial<CognitiveLearningProfile> | null;
    academicPlacements: Record<string, DomainPlacement | undefined> | null;
    profileRevision: { id: string; profileVersion: number } | null;
  };
  /** The session support plan before any task is chosen; its REQUIRED supports floor the access plan (P06). */
  earlySupports: ContractSupports;
}

/**
 * The learner's stored accessibility preferences (learner-selected supports
 * + the described-narration variant). Best-effort: unreadable means no
 * learner selections, never a lost REQUIRED support.
 */
export async function readLearnerAccessibilityPrefs(
  db: any,
  learnerId: string,
  log: { warn: (obj: unknown, msg: string) => void },
): Promise<unknown> {
  try {
    const [prefsRow] = await db
      .select({ prefs: learnerAccessibilityPrefs.prefs })
      .from(learnerAccessibilityPrefs)
      .where(eq(learnerAccessibilityPrefs.learnerId, learnerId));
    return prefsRow?.prefs ?? null;
  } catch (err) {
    log.warn({ event: "lesson_shell.accessibility_prefs_unreadable", err }, "accessibility prefs unreadable; no learner-selected supports this serve");
    return null;
  }
}

/**
 * The learner's latest stored sensory profile (sensory_profiles: per-channel
 * sensitivity and UI mode), for the low-stimulation render setting (CC2,
 * audit CS3). Best-effort: unreadable means no setting from it, never a
 * failed lesson.
 */
export async function readLearnerSensoryProfile(
  db: any,
  learnerId: string,
  log: { warn: (obj: unknown, msg: string) => void },
): Promise<StoredSensoryProfile | null> {
  try {
    const [row] = await db
      .select({ visual: sensoryProfiles.visual, auditory: sensoryProfiles.auditory, mode: sensoryProfiles.mode })
      .from(sensoryProfiles)
      .where(eq(sensoryProfiles.learnerId, learnerId))
      .orderBy(desc(sensoryProfiles.updatedAt))
      .limit(1);
    return row ?? null;
  } catch (err) {
    log.warn({ event: "lesson_shell.sensory_profile_unreadable", err }, "sensory profile unreadable; no low-stimulation setting from it this serve");
    return null;
  }
}

export function governedPlanningInputs(args: {
  lookup: PlannableProfileLookup;
  tutorSlug: string;
  /** The brain's own active accommodations (the governing revision adds its required ones). */
  brainAccommodations: readonly string[];
  prefs: unknown;
}): GovernedPlanningInputs {
  const approvedRevision = args.lookup.status === "approved" ? args.lookup.revision : null;
  const requiredAccommodations = args.lookup.status === "approved" ? args.lookup.requiredAccommodations : [];
  return {
    approvedRevision,
    requiredAccommodations,
    plannerInputs: {
      activeAccommodations: [...new Set([...args.brainAccommodations, ...requiredAccommodations])],
      accessProfile: (approvedRevision?.accessProfile ?? null) as Partial<AccessProfile> | null,
      cognitiveProfile: (approvedRevision?.cognitiveProfile ?? null) as Partial<CognitiveLearningProfile> | null,
      academicPlacements: (approvedRevision?.academicPlacements ?? null) as Record<string, DomainPlacement | undefined> | null,
      profileRevision: approvedRevision
        ? { id: approvedRevision.id, profileVersion: approvedRevision.profileVersion }
        : null,
    },
    earlySupports: resolveSessionSupports({
      lookup: args.lookup,
      tutorSlug: args.tutorSlug,
      skillCode: null,
      activeAccommodations: args.brainAccommodations,
      accessPlan: null,
      prefs: args.prefs,
    }).supports,
  };
}
