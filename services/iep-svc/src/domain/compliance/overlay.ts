/**
 * State/district compliance-pack overlay resolver (pure domain core).
 *
 * A jurisdiction's effective rule set is the LAYERED merge of
 * federal_baseline + (optional) state_required + (optional) district_policy
 * packs (`COMPLIANCE_RULE_LAYERS`, contracts vocabulary.ts). This module is
 * the ONLY place that performs that merge — no route or seed script may
 * hand-splice rule arrays from two packs together.
 *
 * TIGHTEN-ONLY CONSTRAINT (the single invariant this file exists to
 * enforce): a higher layer may
 *   1. ADD a rule with a ruleId the lower layers don't carry, or
 *   2. SHORTEN a timeline rule's `days` (same ruleId, lower `days`), or
 *   3. LOWER the transition-age default (an earlier age is MORE protective —
 *      transition-planning obligations start sooner).
 * A higher layer may NEVER lengthen a timeline deadline, raise the
 * transition-age default, or redefine a required-section / required-role /
 * consent rule that a lower layer already defines (those categories have no
 * generic "tighter" ordering, so any redefinition attempt is rejected
 * outright — only net-new ruleIds are accepted there). There is no deletion
 * directive anywhere in this module, so a lower layer's rule can never be
 * REMOVED by an overlay either — removal is structurally impossible, not
 * merely disallowed by convention.
 *
 * Every violation is collected (not just the first) and resolution FAILS
 * CLOSED: `resolveComplianceOverlay` throws `OverlayTightenOnlyViolation`
 * listing every conflicting ruleId + reason rather than silently accepting
 * a partial merge. This is a LOAD-TIME check — callers resolve the overlay
 * once (pack activation / read-model assembly) and treat a throw as "this
 * jurisdiction's packs are not deployable as configured", never a per-request
 * runtime fallback.
 */
import type { ConsentRule, RequiredRoleRule, RequiredSectionRule } from "./packs/federal-baseline.js";
import type { TimelineRule } from "./timeline.js";

export type CompliancePackLayer = "federal_baseline" | "state_required" | "district_policy";

/** The fixed precedence overlays apply in — federal is always the base. */
const LAYER_ORDER: readonly CompliancePackLayer[] = ["federal_baseline", "state_required", "district_policy"];

/** A jurisdiction-specific fillable form definition stub (additive only — no tighten concept applies to a form's existence). */
export interface StateFormSchemaStub {
  formId: string;
  title: string;
  /** Field ids this form binds to canonical typed content (documentation only in this wave — no runtime field-binding engine). */
  boundFields: readonly string[];
}

/** One layer's contribution to the merge — every array is optional (a layer may ship only some rule categories). */
export interface CompliancePackLayerInput {
  layer: CompliancePackLayer;
  jurisdiction: string;
  requiredSections?: readonly RequiredSectionRule[];
  requiredRoles?: readonly RequiredRoleRule[];
  consentRules?: readonly ConsentRule[];
  timelineRules?: readonly TimelineRule[];
  transitionAgeDefault?: number;
  formSchemas?: readonly StateFormSchemaStub[];
}

export interface ResolvedCompliancePack {
  requiredSections: RequiredSectionRule[];
  requiredRoles: RequiredRoleRule[];
  consentRules: ConsentRule[];
  timelineRules: TimelineRule[];
  transitionAgeDefault: number;
  formSchemas: StateFormSchemaStub[];
  /** The layers actually applied, in application order — audit trail for "which packs produced this result". */
  appliedLayers: { layer: CompliancePackLayer; jurisdiction: string }[];
}

export interface OverlayConflict {
  ruleId: string;
  layer: CompliancePackLayer;
  reason: string;
}

/** Thrown by `resolveComplianceOverlay` when any layer attempts to loosen, redefine, or lengthen a lower layer's rule. */
export class OverlayTightenOnlyViolation extends Error {
  readonly violations: OverlayConflict[];
  constructor(violations: OverlayConflict[]) {
    super(
      `compliance overlay rejected — ${violations.length} rule(s) violate the tighten-only constraint: ` +
        violations.map((v) => `${v.ruleId} (${v.layer}: ${v.reason})`).join("; "),
    );
    this.name = "OverlayTightenOnlyViolation";
    this.violations = violations;
  }
}

/**
 * Merge layered compliance-pack rule sets under the tighten-only constraint.
 * Pure function: no I/O, no clock reads. Layers are re-sorted into fixed
 * precedence internally, so callers may pass them in any order.
 */
export function resolveComplianceOverlay(layers: CompliancePackLayerInput[]): ResolvedCompliancePack {
  const sorted = [...layers].sort((a, b) => LAYER_ORDER.indexOf(a.layer) - LAYER_ORDER.indexOf(b.layer));

  const sections = new Map<string, RequiredSectionRule>();
  const roles = new Map<string, RequiredRoleRule>();
  const consents = new Map<string, ConsentRule>();
  const timeline = new Map<string, TimelineRule>();
  const formSchemas: StateFormSchemaStub[] = [];
  const appliedLayers: ResolvedCompliancePack["appliedLayers"] = [];
  const violations: OverlayConflict[] = [];
  let transitionAgeDefault: number | undefined;

  // Add-only categories: a redefinition of an existing ruleId has no defined
  // "tighter" ordering, so it is ALWAYS rejected — only a net-new ruleId may
  // be contributed by a higher layer.
  function mergeAddOnly<T extends { ruleId: string }>(
    target: Map<string, T>,
    rules: readonly T[] | undefined,
    layer: CompliancePackLayer,
    kind: string,
  ): void {
    for (const rule of rules ?? []) {
      if (target.has(rule.ruleId)) {
        violations.push({
          ruleId: rule.ruleId,
          layer,
          reason: `layer "${layer}" attempted to redefine an existing ${kind} rule — ${kind} rules may only be ADDED by an overlay, never redefined`,
        });
        continue;
      }
      target.set(rule.ruleId, rule);
    }
  }

  for (const pack of sorted) {
    appliedLayers.push({ layer: pack.layer, jurisdiction: pack.jurisdiction });

    mergeAddOnly(sections, pack.requiredSections, pack.layer, "required-section");
    mergeAddOnly(roles, pack.requiredRoles, pack.layer, "required-role");
    mergeAddOnly(consents, pack.consentRules, pack.layer, "consent");

    for (const rule of pack.timelineRules ?? []) {
      const base = timeline.get(rule.ruleId);
      if (!base) {
        timeline.set(rule.ruleId, rule); // net-new rule — always allowed
        continue;
      }
      if (rule.days > base.days) {
        violations.push({
          ruleId: rule.ruleId,
          layer: pack.layer,
          reason: `layer "${pack.layer}" set ${rule.days} days, lengthening the lower layer's ${base.days}-day deadline — an overlay may only SHORTEN a timeline rule's days`,
        });
        continue;
      }
      timeline.set(rule.ruleId, rule); // tighter (or equal) — accepted override
    }

    if (pack.transitionAgeDefault !== undefined) {
      if (transitionAgeDefault !== undefined && pack.transitionAgeDefault > transitionAgeDefault) {
        violations.push({
          ruleId: `${pack.jurisdiction}-transition-age-default`,
          layer: pack.layer,
          reason: `layer "${pack.layer}" raised the transition-age default from ${transitionAgeDefault} to ${pack.transitionAgeDefault} — a LATER transition age loosens when transition-planning obligations begin`,
        });
      } else {
        transitionAgeDefault = pack.transitionAgeDefault;
      }
    }

    formSchemas.push(...(pack.formSchemas ?? []));
  }

  if (violations.length > 0) {
    throw new OverlayTightenOnlyViolation(violations);
  }
  if (transitionAgeDefault === undefined) {
    throw new Error("resolveComplianceOverlay: no layer supplied a transitionAgeDefault — the federal_baseline layer must always be present");
  }

  return {
    requiredSections: [...sections.values()],
    requiredRoles: [...roles.values()],
    consentRules: [...consents.values()],
    timelineRules: [...timeline.values()],
    transitionAgeDefault,
    formSchemas,
    appliedLayers,
  };
}
