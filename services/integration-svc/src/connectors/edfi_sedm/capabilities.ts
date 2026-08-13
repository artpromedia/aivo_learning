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
 * `STUDENT_IEP`, `STUDENT_IEP_GOALS`, and `SERVICE_PRESCRIPTIONS` map onto
 * real iep-svc routes (`GET /api/iep/plans/:planId`,
 * `GET /api/iep/versions/:versionId` [content.goals /
 * content.servicePrescriptions], `GET /api/iep/versions/:versionId/goals`).
 * `IDEA_EVENTS` and `SERVICE_DELIVERY` have NO canonical read route on
 * iep-svc today (verified by reading services/iep-svc/src/routes/*.ts on
 * this branch — sped_idea_events and sped_service_deliveries rows are used
 * internally but never exposed as a learner-scoped GET) — this adapter does
 * NOT invent one; it reports NOT_AVAILABLE_SOURCE and returns zero documents
 * for those two surfaces, exactly like `InstructionalCapability`'s
 * NOT_SUPPORTED never getting a "fix it" CTA it can't back up.
 */
import { EDFI_SEDM_SURFACES, type EdFiSedmSurface } from "./types.js";
import { isFeatureEnabled } from "../../lib/feature-gate.js";

export type EdFiSedmCapabilityStatus = "ACTIVE" | "NOT_AVAILABLE_SOURCE" | "DISABLED_BY_POLICY";

export interface EdFiSedmCapabilityState {
  surface: EdFiSedmSurface;
  status: EdFiSedmCapabilityStatus;
  reason?: string;
}

/** Surfaces with a real iep-svc canonical read route this adapter calls. */
const SOURCED_SURFACES: ReadonlySet<EdFiSedmSurface> = new Set([
  "STUDENT_IEP",
  "STUDENT_IEP_GOALS",
  "SERVICE_PRESCRIPTIONS",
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
