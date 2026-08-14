/**
 * FICTIONAL example state_required overlay pack — conformance testing only.
 *
 * ============================================================================
 * THIS PACK CONTAINS NO REAL STATE'S LEGAL CONTENT. Jurisdiction "US-ZZ" does
 * not exist. Every rule below is an invented example chosen ONLY to exercise
 * the overlay resolver (`domain/compliance/overlay.ts`) and the conformance
 * suite that proves the tighten-only constraint holds end-to-end (golden IEP
 * findings, resolve-time rejection of a loosening overlay, timeline recompute
 * under an overlay). It must NEVER be presented to a user as guidance on any
 * actual state's IEP law, and it must NEVER be seedable in production — see
 * `lib/compliance-pack-seed.ts` `ensureExampleStateOverlaySeeded`, which
 * refuses outright unless `process.env.NODE_ENV !== "production"`.
 * ============================================================================
 *
 * Ships `state: "draft"` with `legalReview: null` exactly like
 * `FEDERAL_BASELINE_PACK` — it is data, not an approved rule set, and the
 * same legal-review gate (`routes/compliance-packs.ts`) would have to move
 * it to `approved` before any pack-evaluation route could rely on it, which
 * this fictional pack is intentionally never meant to reach.
 *
 * What it demonstrates:
 *   1. `FB-TL-EVAL-60` (60-day initial-evaluation deadline) tightened to 45
 *      days — a legal SHORTEN under the overlay resolver.
 *   2. A net-new `state_required` transition-age default of 14 (younger than
 *      the federal default of 16) — transition-planning obligations start
 *      earlier under this fictional state, which is a tightening move per
 *      `overlay.ts`'s documented ordering.
 *   3. One state-form schema stub, proving the forms channel of a pack
 *      payload flows through the overlay merge untouched (additive-only,
 *      no tighten semantics apply to a form's existence).
 */
import type { CompliancePackLayerInput } from "../overlay.js";

export const EXAMPLE_STATE_OVERLAY_PACK = {
  jurisdiction: "US-ZZ",
  layer: "state_required" as const,
  name: "Example State (fictional — conformance testing only)",
  version: "1.0.0",
  state: "draft" as const,
  sourceAuthority: "FICTIONAL — invented for overlay-machinery conformance testing; cites no real statute or regulation.",

  /** Tightened federal timeline rule: same ruleId, fewer days (45 < 60). */
  timelineRules: [
    {
      ruleId: "FB-TL-EVAL-60",
      layer: "state_required" as const,
      description:
        "FICTIONAL US-ZZ overlay: initial evaluation completed within 45 days of consent (tightened from the federal 60-day default).",
      startEvent: "consent_received" as const,
      dueEvent: "evaluation_completed" as const,
      days: 45,
      calendar: "calendar" as const,
      severity: "blocking" as const,
    },
  ],

  /** Earlier transition age than the federal default (16) — a tightening move. */
  transitionAgeDefault: 14,

  /** One state-form schema stub — additive, proves the forms channel merges. */
  formSchemas: [
    {
      formId: "US-ZZ-TRANSITION-14-NOTICE",
      title: "FICTIONAL US-ZZ Transition Planning Notice (age 14)",
      boundFields: ["transitionPlan.postsecondaryGoals", "transitionPlan.transitionServices"],
    },
  ],

  /** Legal review gate: empty until a named human approves this pack — never true for this fictional pack. */
  legalReview: null as null | {
    approverName: string;
    approverRole: string;
    approvedAt: string;
    sourceDocuments: string[];
    effectiveStart: string;
    effectiveEnd?: string;
    limitations: string;
  },
} as const;

/** This pack's contribution to `resolveComplianceOverlay`'s layer list. */
export function exampleStateOverlayLayerInput(): CompliancePackLayerInput {
  return {
    layer: EXAMPLE_STATE_OVERLAY_PACK.layer,
    jurisdiction: EXAMPLE_STATE_OVERLAY_PACK.jurisdiction,
    timelineRules: EXAMPLE_STATE_OVERLAY_PACK.timelineRules,
    transitionAgeDefault: EXAMPLE_STATE_OVERLAY_PACK.transitionAgeDefault,
    formSchemas: EXAMPLE_STATE_OVERLAY_PACK.formSchemas,
  };
}

export type ExampleStateOverlayPack = typeof EXAMPLE_STATE_OVERLAY_PACK;
