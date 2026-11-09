/**
 * Active-compliance-pack resolution for READ paths (timeline evaluation,
 * school queues' overdue-deadline count, the caseload/staff read models).
 *
 * "The active compliance pack" for a tenant is whatever `sped_compliance_packs`
 * rows currently carry `state: "active"`, layered federal_baseline ->
 * state_required -> district_policy through `domain/compliance/overlay.ts`'s
 * tighten-only resolver. Packs ship `state: "draft"` and reach `active` only
 * through the legal-review + scheduling flow (`routes/compliance-packs.ts`),
 * so in practice most tenants have ZERO active packs today — this module
 * falls back to `FEDERAL_BASELINE_PACK.timelineRules` in that case, which is
 * exactly what `routes/read-models.ts`'s pre-existing staff-caseload
 * projection already did before this module existed (this centralizes that
 * behavior rather than changing it).
 *
 * A tenant whose active packs themselves violate the tighten-only
 * constraint is a CONFIGURATION defect, not a request-time failure: this
 * module catches `OverlayTightenOnlyViolation` at the read boundary, logs
 * it, and falls back to the federal baseline alone so a single misconfigured
 * pack can never 500 a read-model route. The overlay resolver itself still
 * throws hard at the point packs are approved/activated — the two failure
 * modes serve different audiences (an admin approving a pack vs. a teacher
 * loading their caseload).
 */
import { and, eq } from "drizzle-orm";
import { spedCompliancePacks, type Database } from "@aivo/db";
import { FEDERAL_BASELINE_PACK } from "../domain/compliance/packs/federal-baseline.js";
import {
  OverlayTightenOnlyViolation,
  resolveComplianceOverlay,
  type CompliancePackLayer,
  type CompliancePackLayerInput,
  type ResolvedCompliancePack,
} from "../domain/compliance/overlay.js";

interface MinimalLogger {
  warn: (obj: Record<string, unknown>, msg?: string) => void;
}

const NOOP_LOGGER: MinimalLogger = { warn: () => {} };

const FEDERAL_LAYER_INPUT: CompliancePackLayerInput = {
  layer: "federal_baseline",
  jurisdiction: FEDERAL_BASELINE_PACK.jurisdiction,
  requiredSections: FEDERAL_BASELINE_PACK.requiredSections,
  requiredRoles: FEDERAL_BASELINE_PACK.requiredRoles,
  consentRules: FEDERAL_BASELINE_PACK.consentRules,
  timelineRules: FEDERAL_BASELINE_PACK.timelineRules,
  transitionAgeDefault: FEDERAL_BASELINE_PACK.transitionAgeDefault,
};

const FEDERAL_ONLY_RESOLVED: ResolvedCompliancePack = resolveComplianceOverlay([FEDERAL_LAYER_INPUT]);

/** Loosely-typed shape of a `sped_compliance_packs.rules` jsonb payload. */
interface StoredPackRules {
  requiredSections?: CompliancePackLayerInput["requiredSections"];
  requiredRoles?: CompliancePackLayerInput["requiredRoles"];
  consentRules?: CompliancePackLayerInput["consentRules"];
  timelineRules?: CompliancePackLayerInput["timelineRules"];
  transitionAgeDefault?: number;
}

/**
 * Resolve `tenantId`'s active compliance-pack rule set. Falls back to the
 * federal baseline alone (never throws) when no packs are active or the
 * active set fails the tighten-only check.
 */
export async function resolveActiveCompliance(
  db: Database,
  tenantId: string,
  opts: { log?: MinimalLogger } = {},
): Promise<ResolvedCompliancePack> {
  const log = opts.log ?? NOOP_LOGGER;
  const activePacks = await db
    .select()
    .from(spedCompliancePacks)
    .where(and(eq(spedCompliancePacks.tenantId, tenantId), eq(spedCompliancePacks.state, "active")));

  if (activePacks.length === 0) return FEDERAL_ONLY_RESOLVED;

  // Federal baseline is ALWAYS the base layer even if the tenant has not
  // activated its own federal-baseline pack row — the overlay resolver
  // requires it as the anchor every state_required/district_policy layer
  // tightens against.
  const layers: CompliancePackLayerInput[] = [FEDERAL_LAYER_INPUT];
  for (const pack of activePacks) {
    if (pack.layer === "federal_baseline") continue; // already anchored above
    const layer = pack.layer as CompliancePackLayer;
    if (layer !== "state_required" && layer !== "district_policy") continue;
    const rules = (pack.rules ?? {}) as StoredPackRules;
    layers.push({
      layer,
      jurisdiction: pack.jurisdiction,
      requiredSections: rules.requiredSections,
      requiredRoles: rules.requiredRoles,
      consentRules: rules.consentRules,
      timelineRules: rules.timelineRules,
      transitionAgeDefault: rules.transitionAgeDefault,
    });
  }

  try {
    return resolveComplianceOverlay(layers);
  } catch (err) {
    if (err instanceof OverlayTightenOnlyViolation) {
      log.warn(
        { tenantId, violations: err.violations },
        "[active-compliance] tenant's active packs fail the tighten-only overlay check — falling back to federal baseline alone",
      );
      return FEDERAL_ONLY_RESOLVED;
    }
    throw err;
  }
}

/** Convenience accessor — the timeline-rules slice is what most read models need. */
export async function resolveActiveTimelineRules(
  db: Database,
  tenantId: string,
  opts: { log?: MinimalLogger } = {},
): Promise<ResolvedCompliancePack["timelineRules"]> {
  const resolved = await resolveActiveCompliance(db, tenantId, opts);
  return resolved.timelineRules;
}
