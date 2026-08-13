/**
 * Overlay-machinery conformance suite.
 *
 * Proves, against the FICTIONAL `EXAMPLE_STATE_OVERLAY_PACK` (US-ZZ —
 * conformance testing only, see packs/example-state-overlay.ts for the "no
 * real state's legal content" notice), that:
 *   1. a golden IEP's timeline is CLEAN under the federal baseline alone but
 *      GAINS an overdue finding once the state overlay's tightened deadline
 *      applies to the exact same event log;
 *   2. the SAME recompute produces the state overlay's earlier due date;
 *   3. a loosening overlay (a 90-day evaluation window, longer than the
 *      federal 60-day default) is REJECTED at resolve time, listing every
 *      conflicting ruleId — never silently accepted or silently dropped.
 */
import { describe, expect, it } from "vitest";
import type { IdeaEvent } from "@aivo/iep-contracts";
import { evaluateTimeline } from "./timeline.js";
import { FEDERAL_BASELINE_PACK } from "./packs/federal-baseline.js";
import { EXAMPLE_STATE_OVERLAY_PACK, exampleStateOverlayLayerInput } from "./packs/example-state-overlay.js";
import { OverlayTightenOnlyViolation, resolveComplianceOverlay, type CompliancePackLayerInput } from "./overlay.js";

function event(id: string, eventType: IdeaEvent["eventType"], occurredAt: string): IdeaEvent {
  return {
    id,
    tenantId: "t1",
    districtId: "d1",
    schoolId: "s1",
    learnerId: "golden-learner",
    eventType,
    occurredAt,
    dataClassification: "iep_legal_record",
    retentionClass: "legal_record_retention",
    createdAt: occurredAt,
    createdBy: "u1",
    source: "human_entry",
  };
}

const federalLayer: CompliancePackLayerInput = {
  layer: "federal_baseline",
  jurisdiction: FEDERAL_BASELINE_PACK.jurisdiction,
  requiredSections: FEDERAL_BASELINE_PACK.requiredSections,
  requiredRoles: FEDERAL_BASELINE_PACK.requiredRoles,
  consentRules: FEDERAL_BASELINE_PACK.consentRules,
  timelineRules: FEDERAL_BASELINE_PACK.timelineRules,
  transitionAgeDefault: FEDERAL_BASELINE_PACK.transitionAgeDefault,
};

// Golden IEP's event log: consent received 50 days before "asOf", evaluation
// never completed. 50 days is inside the federal 60-day window (open, not
// overdue) but outside the state overlay's tightened 45-day window.
const CONSENT_AT = "2026-06-01T00:00:00Z";
const AS_OF = "2026-07-21T00:00:00Z"; // 50 days after CONSENT_AT
const goldenEvents: IdeaEvent[] = [event("e1", "consent_received", CONSENT_AT)];

describe("overlay conformance: fictional US-ZZ state pack", () => {
  it("is unmistakably fictional and unapproved", () => {
    expect(EXAMPLE_STATE_OVERLAY_PACK.jurisdiction).toBe("US-ZZ");
    expect(EXAMPLE_STATE_OVERLAY_PACK.name).toMatch(/fictional/i);
    expect(EXAMPLE_STATE_OVERLAY_PACK.state).toBe("draft");
    expect(EXAMPLE_STATE_OVERLAY_PACK.legalReview).toBeNull();
  });

  it("golden IEP: federal baseline alone reports the evaluation deadline OPEN, not overdue", () => {
    const timeline = evaluateTimeline(FEDERAL_BASELINE_PACK.timelineRules as never, goldenEvents, AS_OF);
    const evalDeadline = timeline.open.find((d) => d.ruleId === "FB-TL-EVAL-60");
    expect(evalDeadline).toBeDefined();
    expect(evalDeadline!.overdue).toBe(false);
    expect(evalDeadline!.dueDate).toBe("2026-07-31"); // 60 days after CONSENT_AT
  });

  it("golden IEP GAINS an overdue finding once the state overlay's tightened deadline applies", () => {
    const resolved = resolveComplianceOverlay([federalLayer, exampleStateOverlayLayerInput()]);
    const timeline = evaluateTimeline(resolved.timelineRules, goldenEvents, AS_OF);
    const evalDeadline = timeline.open.find((d) => d.ruleId === "FB-TL-EVAL-60");
    expect(evalDeadline).toBeDefined();
    // 2. The SAME recompute carries the overlay's earlier due date.
    expect(evalDeadline!.dueDate).toBe("2026-07-16"); // 45 days after CONSENT_AT
    // 1. ...and that earlier date is now in the past relative to AS_OF — a
    // finding the federal-baseline-only evaluation above did not have.
    expect(evalDeadline!.overdue).toBe(true);
  });

  it("resolves the fictional pack's other tightening moves (transition age, form stub) alongside the timeline shorten", () => {
    const resolved = resolveComplianceOverlay([federalLayer, exampleStateOverlayLayerInput()]);
    expect(resolved.transitionAgeDefault).toBe(14);
    expect(resolved.formSchemas.map((f) => f.formId)).toContain("US-ZZ-TRANSITION-14-NOTICE");
    expect(resolved.appliedLayers).toEqual([
      { layer: "federal_baseline", jurisdiction: "US" },
      { layer: "state_required", jurisdiction: "US-ZZ" },
    ]);
    // Every federal required-section/role/consent rule survives the merge —
    // the overlay only ADDED, it touched nothing federal already defined.
    expect(resolved.requiredSections.length).toBe(FEDERAL_BASELINE_PACK.requiredSections.length);
    expect(resolved.requiredRoles.length).toBe(FEDERAL_BASELINE_PACK.requiredRoles.length);
  });

  it("REJECTS a loosening overlay (90-day evaluation window) at resolve time", () => {
    const loosening: CompliancePackLayerInput = {
      layer: "state_required",
      jurisdiction: "US-ZZ-LOOSE",
      timelineRules: [
        {
          ruleId: "FB-TL-EVAL-60",
          layer: "state_required",
          description: "Invalid test fixture: a 90-day window, longer than the federal 60-day default.",
          startEvent: "consent_received",
          dueEvent: "evaluation_completed",
          days: 90,
          calendar: "calendar",
          severity: "blocking",
        },
      ],
      transitionAgeDefault: FEDERAL_BASELINE_PACK.transitionAgeDefault,
    };
    expect(() => resolveComplianceOverlay([federalLayer, loosening])).toThrow(OverlayTightenOnlyViolation);
    try {
      resolveComplianceOverlay([federalLayer, loosening]);
      expect.unreachable("resolveComplianceOverlay should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(OverlayTightenOnlyViolation);
      const violation = err as OverlayTightenOnlyViolation;
      expect(violation.violations).toHaveLength(1);
      expect(violation.violations[0]!.ruleId).toBe("FB-TL-EVAL-60");
      expect(violation.violations[0]!.layer).toBe("state_required");
    }
  });

  it("REJECTS every conflicting ruleId, not just the first — including a redefined (non-timeline) rule and a raised transition age", () => {
    const loosening: CompliancePackLayerInput = {
      layer: "state_required",
      jurisdiction: "US-ZZ-LOOSE-MULTI",
      timelineRules: [
        { ...FEDERAL_BASELINE_PACK.timelineRules[0]!, layer: "state_required", days: FEDERAL_BASELINE_PACK.timelineRules[0]!.days + 5 },
      ],
      requiredSections: [{ ...FEDERAL_BASELINE_PACK.requiredSections[0]!, layer: "state_required" as never, severity: "advisory" }],
      transitionAgeDefault: FEDERAL_BASELINE_PACK.transitionAgeDefault + 1,
    };
    try {
      resolveComplianceOverlay([federalLayer, loosening]);
      expect.unreachable("resolveComplianceOverlay should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(OverlayTightenOnlyViolation);
      const ruleIds = (err as OverlayTightenOnlyViolation).violations.map((v) => v.ruleId).sort();
      expect(ruleIds).toEqual(
        [FEDERAL_BASELINE_PACK.timelineRules[0]!.ruleId, FEDERAL_BASELINE_PACK.requiredSections[0]!.ruleId, "US-ZZ-LOOSE-MULTI-transition-age-default"].sort(),
      );
    }
  });
});
