/**
 * teaching-program/v1 — realize a teaching-program template for ONE learner
 * at prepare (B7 / I7).
 *
 * Ownership mirrors representation.v1 (lesson-representations.ts):
 * learning-svc owns the lesson; tutor-svc owns the interest constraints. The
 * theme decision comes from the SAME `resolveInterestContext` engine the
 * planner uses (stored stop/pause, avoid signals, sensory cautions, fatigue),
 * restricted to the interest slugs this program has QUALIFIED realizations
 * for. This service never re-reads interest or sensory stores itself and a
 * request body can never choose the theme (no test-only theme query exists).
 *
 * Failure is honest and never blocks teaching: an unreachable or refusing
 * constraint engine yields the qualified neutral realization with reason
 * `no_interest` and `decisionStatus: "unavailable"` on the receipt — the
 * neutral core is complete instruction, not a degraded quiz.
 *
 * The receipt persisted with the serve (quality_gate_result) holds safe
 * identities only: program/realization ids and versions, the served context,
 * the closed reason code and the compile cache key. No learner interest
 * list, profile revision or signal provenance is written to it.
 */
import { learnerRegisterForBirthDate } from "./learner-audience.js";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import {
  TEACHING_VARIANT_INTEREST_SLUGS,
  initialTeachingVariant,
  qualifiedInterestSlugs,
  realizeTeachingTemplate,
  registerForGrade,
  teachingVariantForInterest,
  teachingVariantForRealizationContext,
  type InterestDecision,
  type LessonTemplate,
  type RealizationReason,
  type TeachingVariantSelection,
} from "@aivo/lesson-shell";

export interface TeachingInterestRequest {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  gradeBand: string | null;
  /** The only slugs the engine may pick from: this program's qualified vocabulary. */
  candidateSlugs: string[];
}

export type TeachingInterestResolver = (input: TeachingInterestRequest) => Promise<InterestDecision | null>;

const DECISION_TIMEOUT_MS = 1500;

/** Default egress: tutor-svc's internal constraint engine. */
async function httpResolver(input: TeachingInterestRequest): Promise<InterestDecision | null> {
  const base = (process.env.TUTOR_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
  const token =
    internalSenderSecret("INTERNAL_SERVICE_TOKEN");
  if (!base || !token) return null;
  try {
    const res = await fetch(`${base}/api/internal/tutor/lesson-personalization`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": token,
        "x-internal-service": "learning-svc",
        accept: "application/json",
      },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(DECISION_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || body.ok !== true) return null;
    const slug = typeof body.slug === "string" && input.candidateSlugs.includes(body.slug) ? body.slug : null;
    return {
      slug,
      source: slug ? "profile" : "none",
      optedOut: body.optedOut === true,
      needsQuiet: body.needsQuiet === true,
      profileRevision: typeof body.profileRevision === "string" ? body.profileRevision : null,
    };
  } catch {
    return null;
  }
}

let resolver: TeachingInterestResolver = httpResolver;

/** Test hook: inject the constraint-engine egress (null restores HTTP). */
export function setTeachingInterestResolverForTests(next: TeachingInterestResolver | null): void {
  resolver = next ?? httpResolver;
}

export interface TeachingRealizationReceipt {
  programId: string;
  programVersion: number;
  contextId: string;
  realizationVersion: number;
  register: string;
  quiet: boolean;
  reason: RealizationReason;
  decisionStatus: "resolved" | "unavailable";
  cacheKey: string;
}

export interface RealizedForLearner {
  template: LessonTemplate;
  receipt: TeachingRealizationReceipt;
}

/**
 * Realize `template` for the learner, or return null when it is not a
 * teaching-program template. Never throws on a constraint-engine failure.
 */
export async function realizeTeachingForLearner(input: {
  template: LessonTemplate;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  /** Trusted roster value. Never forwarded to the interest service or the receipt. */
  dateOfBirth?: Date | string | null;
  /** The interest service still expects the enrolled grade as eligibility context. */
  enrolledGrade: string | null;
  log?: { warn: (obj: unknown, msg?: string) => void };
}): Promise<RealizedForLearner | null> {
  const teaching = input.template.teaching;
  if (!teaching) return null;
  const candidateSlugs = qualifiedInterestSlugs(teaching.programId, teaching.programVersion);
  let decision: InterestDecision | null = null;
  if (candidateSlugs.length > 0) {
    try {
      decision = await resolver({
        tenantId: input.tenantId,
        learnerId: input.learnerId,
        tutorSlug: input.tutorSlug,
        gradeBand: input.enrolledGrade,
        candidateSlugs,
      });
    } catch {
      decision = null;
    }
  }
  // Legacy rosters without a birth date retain the kit's enrollment-based
  // fallback. Placement, activity grade and access settings are never inputs.
  const register = learnerRegisterForBirthDate(input.dateOfBirth) ?? registerForGrade(input.enrolledGrade);
  const result = realizeTeachingTemplate(input.template, {
    decision: decision ?? { slug: null, source: "none" },
    register,
  });
  if (!result) return null;
  if (!decision && candidateSlugs.length > 0) {
    input.log?.warn(
      { event: "lesson_shell.teaching_interest_unavailable", programId: teaching.programId },
      "interest constraint engine unavailable; serving the qualified neutral realization",
    );
  }
  const teachingMeta = result.template.lesson.teaching!;
  return {
    template: result.template,
    receipt: {
      programId: teaching.programId,
      programVersion: teaching.programVersion,
      contextId: teachingMeta.realization.contextId,
      realizationVersion: teachingMeta.realization.version,
      register,
      quiet: teachingMeta.realization.quiet,
      reason: result.choice.reason,
      decisionStatus: decision ? "resolved" : "unavailable",
      cacheKey: result.cacheKey,
    },
  };
}

// ---------------------------------------------------------------------------
// teaching-runtime/v1 (frontend request 1): the picture a teaching segment
// starts in. Same ownership as above: tutor-svc's constraint engine chooses
// among a fixed slug vocabulary; this service only maps the answer.
// ---------------------------------------------------------------------------

/** Tutors whose lessons carry picture-variant teaching segments today. */
export const TEACHING_PICTURE_TUTORS: ReadonlySet<string> = new Set(["nova"]);

/**
 * The initial picture for this prepare, or null when the lesson offers no
 * picture choice. A server-realized teaching program reports the context it
 * actually served; otherwise the engine picks among the picture vocabulary.
 * An unavailable engine or an opt-out is `plain` (never a guess).
 */
export async function initialTeachingVariantFor(input: {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  enrolledGrade: string | null;
  realization: TeachingRealizationReceipt | null;
}): Promise<TeachingVariantSelection | null> {
  if (input.realization) {
    const variantId = teachingVariantForRealizationContext(input.realization.contextId);
    return { variantId, source: input.realization.reason === "interest_match" && variantId !== "plain" ? "profile_interest" : "plain", chosenAt: null };
  }
  if (!TEACHING_PICTURE_TUTORS.has(input.tutorSlug)) return null;
  let decision: InterestDecision | null = null;
  try {
    decision = await resolver({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      tutorSlug: input.tutorSlug,
      gradeBand: input.enrolledGrade,
      candidateSlugs: [...TEACHING_VARIANT_INTEREST_SLUGS],
    });
  } catch {
    decision = null;
  }
  if (!decision || decision.optedOut) return initialTeachingVariant("plain");
  return initialTeachingVariant(teachingVariantForInterest(decision.slug));
}

/**
 * Resolve a permitted learner interest theme for the Homework Teaching Studio's
 * parallel worked example ONLY (never mutates the homework question itself).
 * Honors stored opt-out, avoid signals, and sensory/quiet constraints via the
 * same governed constraint-engine egress.
 */
export async function resolveHomeworkInterestTheme(input: {
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  enrolledGrade: string | null;
  approvedTheme?: string | null;
}): Promise<string | null> {
  try {
    // A released theme is only a candidate. The constraint service still applies opt-out, avoids and sensory settings.
    const theme = input.approvedTheme?.trim().toLowerCase();
    const safeThemes = ["trains","railways","lego","building","blocks","space","animals","music","art","sports","gardening","nature","robots","cooking","science","games"];
    const decision = await resolver({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      tutorSlug: input.tutorSlug,
      gradeBand: input.enrolledGrade,
      candidateSlugs: theme && safeThemes.includes(theme) ? [theme] : [...TEACHING_VARIANT_INTEREST_SLUGS],
    });
    if (!decision || decision.optedOut || decision.needsQuiet || !decision.slug) {
      return null;
    }
    return decision.slug.replace(/_/g, " ");
  } catch {
    return null;
  }
}
