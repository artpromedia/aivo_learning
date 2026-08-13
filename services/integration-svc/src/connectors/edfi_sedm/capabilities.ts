/**
 * Ed-Fi SEDM 6.1 adapter — truthful per-surface capability status.
 *
 * Mirrors `instructional/capabilities.ts`'s honesty ladder (a capability is
 * only ever ACTIVE when every real precondition holds), collapsed to the two
 * dimensions that actually apply to this EXPORT-only, HTTP-sourced adapter:
 *   1. the `edfiSedm61` feature flag is on for the caller;
 *   2. iep-svc actually exposes a canonical READ route this adapter can call
 *      for the surface — see `source-client.ts`.
 *
 * All five surfaces now map onto real iep-svc routes:
 *   - `STUDENT_IEP`             → `GET /api/iep/plans/:planId`
 *   - `STUDENT_IEP_GOALS`       → `GET /api/iep/versions/:versionId/goals`
 *     (also carried on `GET /api/iep/versions/:versionId` content.goals)
 *   - `SERVICE_PRESCRIPTIONS`   → `GET /api/iep/versions/:versionId` content.servicePrescriptions
 *   - `IDEA_EVENTS`             → `GET /api/iep/learners/:learnerId/idea-events`
 *     (`listIepLearnerIdeaEvents`)
 *   - `SERVICE_DELIVERY`        → `GET /api/iep/learners/:learnerId/service-deliveries`
 *     (`listIepLearnerServiceDeliveries`)
 * `IDEA_EVENTS` and `SERVICE_DELIVERY` used to have no canonical read route
 * on iep-svc (verified by reading services/iep-svc/src/routes/*.ts on the
 * branch this adapter first shipped on — the underlying rows were used
 * internally but never exposed as a learner-scoped GET) and reported
 * NOT_AVAILABLE_SOURCE. Both routes exist now (`services/iep-svc/src/routes/
 * idea-events.ts`, `service-deliveries.ts`), verified the same way, so both
 * surfaces join the same ACTIVE/DISABLED_BY_POLICY ladder every other
 * surface here uses — `NOT_AVAILABLE_SOURCE` stays in the status union for
 * a future surface that genuinely has no route yet, exactly like
 * `InstructionalCapability`'s NOT_SUPPORTED never getting a "fix it" CTA it
 * can't back up.
 */
import { EDFI_SEDM_SURFACES, type EdFiSedmSurface } from "./types.js";
import { isFeatureEnabled } from "../../lib/feature-gate.js";

export type EdFiSedmCapabilityStatus = "ACTIVE" | "NOT_AVAILABLE_SOURCE" | "DISABLED_BY_POLICY";

export interface EdFiSedmCapabilityState {
  surface: EdFiSedmSurface;
  status: EdFiSedmCapabilityStatus;
  reason?: string;
}

/** Surfaces with a real iep-svc canonical read route this adapter calls — all five, today. */
const SOURCED_SURFACES: ReadonlySet<EdFiSedmSurface> = new Set([
  "STUDENT_IEP",
  "STUDENT_IEP_GOALS",
  "SERVICE_PRESCRIPTIONS",
  "IDEA_EVENTS",
  "SERVICE_DELIVERY",
]);

export function resolveEdFiSedmCapabilities(
  flagOn: boolean = isFeatureEnabled("edfiSedm61"),
): EdFiSedmCapabilityState[] {
  return EDFI_SEDM_SURFACES.map((surface): EdFiSedmCapabilityState => {
    if (!flagOn) {
      return { surface, status: "DISABLED_BY_POLICY", reason: "feature_flag_off" };
    }
    if (!SOURCED_SURFACES.has(surface)) {
      return {
        surface,
        status: "NOT_AVAILABLE_SOURCE",
        reason: "no_iep_svc_canonical_read_route",
      };
    }
    return { surface, status: "ACTIVE" };
  });
}

export function isEdFiSedmSurfaceActive(
  states: EdFiSedmCapabilityState[],
  surface: EdFiSedmSurface,
): boolean {
  return states.some((s) => s.surface === surface && s.status === "ACTIVE");
}
