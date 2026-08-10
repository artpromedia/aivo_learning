/**
 * Projection of the product domain catalogue into frozen
 * `TutorCapabilityPack` contract objects. See index.ts for what the
 * adapter deliberately refuses to do.
 */

import {
  CONTRACT_VERSION,
  TUTOR_KEYS,
  TUTOR_SUBJECTS,
  type GradeBand,
  type ResponseMode,
  type SubjectId,
  type TutorCapability,
  type TutorCapabilityKind,
  type TutorCapabilityPack,
  type TutorKey,
  RESPONSE_MODES,
  type ReadinessState,
} from "@aivo/aivo-intelligence-contracts";
import {
  DOMAIN_EXPERIENCE_CAPABILITIES,
  type DomainExperienceCapability,
  type ProductGradeBand,
  type ProductReadinessState,
  type ProductResponseMode,
} from "@aivo/content-pack";

/** Bump when the projection rules (not the catalogue) change. */
export const PACK_VERSION = "1.0.0";

/* ------------------------- Vocabulary mapping -------------------------- */

/**
 * Product display readiness → contract machine readiness.
 *
 * Conservative by table: a product state that does not clearly mean "this
 * serves" maps to `pending-review`, `degraded` or `unavailable`, never to
 * `ready`. The MODEL_* states map to `degraded` under the charter's
 * production-floor rule (the deterministic path serves while a model earns
 * its way up the ladder); DETERMINISTIC_PRODUCTION_READY is the state that
 * says the floor itself is ready.
 */
export const CONTRACT_READINESS_BY_PRODUCT_STATE: Readonly<
  Record<ProductReadinessState, ReadinessState>
> = {
  NOT_IMPLEMENTED: "unavailable",
  ENGINEERING_IN_PROGRESS: "unavailable",
  ENGINEERING_COMPLETE: "pending-review",
  CONTENT_REVIEW_REQUIRED: "pending-review",
  CONTENT_CERTIFIED: "ready",
  DATA_INSUFFICIENT: "degraded",
  MODEL_OFFLINE_ONLY: "degraded",
  MODEL_SHADOW_READY: "degraded",
  MODEL_CANARY_READY: "degraded",
  DETERMINISTIC_PRODUCTION_READY: "ready",
  MODEL_PRODUCTION_READY: "ready",
  RESTRICTED: "unavailable",
  BLOCKED: "unavailable",
  RETIRED: "unavailable",
};

export function mapProductReadiness(state: ProductReadinessState): {
  state: ReadinessState;
  reasonCodes: string[];
} {
  const mapped = CONTRACT_READINESS_BY_PRODUCT_STATE[state];
  // The original product state always survives the projection, so nothing
  // downstream has to reverse-engineer which display state produced it.
  return { state: mapped, reasonCodes: [`product:${state}`] };
}

/**
 * Product response modes → contract response modes, exact-name matches
 * only. `mouse`, `screen-reader` and `partner-assisted` have no contract
 * twin and are deliberately dropped here (they remain first-class in the
 * product catalogue); nothing is folded into an approximate neighbor.
 */
export function mapProductResponseModes(
  modes: readonly ProductResponseMode[],
): ResponseMode[] {
  const contractModes = new Set<string>(RESPONSE_MODES);
  // The vocabularies overlap but neither contains the other ("gesture" is
  // contract-only, "mouse" is product-only), so the narrowing is by set
  // membership rather than a type predicate between the two unions.
  return modes.filter((m) => contractModes.has(m)) as ResponseMode[];
}

const GRADE_BAND_BY_PRODUCT: Readonly<Record<ProductGradeBand, GradeBand>> = {
  "K-2": "k-2",
  "3-5": "3-5",
  "6-8": "6-8",
  "9-12": "9-12",
};

export function mapProductGradeBand(band: ProductGradeBand): GradeBand {
  return GRADE_BAND_BY_PRODUCT[band];
}

/* --------------------------- Pack building ----------------------------- */

/**
 * The capability kinds the PRODUCT catalogue can honestly evidence.
 *
 * - lesson-delivery: the catalogue entry IS the lesson/activity system
 *   declaration, backed by the lesson shell and authored scenes in main.
 * - homework-support: `@aivo/content-pack` ships deterministic
 *   capture→classify→route homework routing for every canonical subject.
 * - explainer: the optional personalized explainer exists product-side and
 *   is charter-bound to stay outside scoring/mastery.
 *
 * assessment-probe, baseline-assessment, rubric-feedback and goal-tracking
 * are NOT emitted: their readiness belongs to core read models
 * (assessment banks, baseline engine, rubric state, goal state), and a
 * product-metadata projection asserting them would be fabricated evidence.
 */
const PRODUCT_EVIDENCED_KINDS: readonly TutorCapabilityKind[] = [
  "lesson-delivery",
  "homework-support",
  "explainer",
];

export interface PackBuildOptions {
  /** RFC3339 publication timestamp — injected so builds are deterministic. */
  publishedAt: string;
}

function capabilityFromCatalogue(
  entry: DomainExperienceCapability,
  kind: TutorCapabilityKind,
): TutorCapability {
  const readiness = mapProductReadiness(entry.readiness);
  return {
    capabilityId: `${entry.tutor}.${entry.subject}.${kind}`,
    kind,
    subjectId: entry.subject as SubjectId,
    gradeBands: entry.gradeBands.map(mapProductGradeBand),
    supportedResponseModes: mapProductResponseModes(entry.responseModes),
    // Interface locales only: instructional-locale certification is gated
    // at serve time by gateInstructionalLocale, and the readiness state
    // (pending-review until CONTENT_CERTIFIED) already says content is not
    // yet certified for ANY locale.
    locales: [...entry.interfaceLocales],
    readiness: {
      capabilityId: `${entry.tutor}.${entry.subject}.${kind}`,
      state: readiness.state,
      reasonCodes: readiness.reasonCodes,
      computedAt: "",
    },
  };
}

export function buildPackForTutor(
  tutorKey: TutorKey,
  options: PackBuildOptions,
): TutorCapabilityPack {
  const entries = DOMAIN_EXPERIENCE_CAPABILITIES.filter(
    (e) => e.tutor === tutorKey,
  );
  if (entries.length === 0) {
    throw new Error(
      `no product catalogue entry for tutor '${tutorKey}' — the catalogue and ` +
        "the canonical registry have diverged",
    );
  }
  const capabilities: TutorCapability[] = [];
  for (const entry of entries) {
    for (const kind of PRODUCT_EVIDENCED_KINDS) {
      const capability = capabilityFromCatalogue(entry, kind);
      capability.readiness.computedAt = options.publishedAt;
      capabilities.push(capability);
    }
  }
  return {
    tutorKey,
    subjects: [...TUTOR_SUBJECTS[tutorKey]],
    packVersion: PACK_VERSION,
    contractVersion: CONTRACT_VERSION,
    capabilities,
    publishedAt: options.publishedAt,
  };
}

/** One pack per canonical tutor, every canonical subject covered. */
export function buildTutorCapabilityPacks(
  options: PackBuildOptions,
): TutorCapabilityPack[] {
  return TUTOR_KEYS.map((tutorKey) => buildPackForTutor(tutorKey, options));
}
