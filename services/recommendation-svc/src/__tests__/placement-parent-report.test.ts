/**
 * J4 / D2 — the parent report is compared with the baseline placement and a
 * disagreement is shown to the approver.
 */
import { describe, expect, it } from "vitest";
import { compareParentReportWithPlacement } from "../services/placement-parent-report.js";
import { buildPlacementV2ConsentCandidates } from "../services/progression-candidates.js";

const LEARNER = "22222222-2222-4222-8222-222222222222";

describe("parent report vs baseline placement", () => {
  it("maps comfort and placement onto the same grade-relative scale", () => {
    const rank = (comfort: string, band: string) =>
      compareParentReportWithPlacement("math", band, "7", { comfort: { math: comfort } });
    expect(rank("new", "4")).toMatchObject({ parentRank: 0, baselineRank: 0 });
    expect(rank("growing", "6")).toMatchObject({ parentRank: 1, baselineRank: 1 });
    expect(rank("ongrade", "7")).toMatchObject({ parentRank: 2, baselineRank: 2 });
    expect(rank("loves", "8")).toMatchObject({ parentRank: 3, baselineRank: 3 });
    expect(rank("unsure", "7")).toBeNull();
  });

  it("classifies agreement, a one-step difference and a disagreement", () => {
    const report = { comfort: { math: "on_grade", reading: "new" } };
    expect(compareParentReportWithPlacement("math", "7", "7", report)?.agreement).toBe("agrees");
    expect(compareParentReportWithPlacement("math", "6", "7", report)?.agreement).toBe("differs");
    expect(compareParentReportWithPlacement("math", "4", "7", report)?.agreement).toBe("disagrees");
    expect(compareParentReportWithPlacement("reading", "8", "7", report)?.agreement).toBe("disagrees");
    expect(compareParentReportWithPlacement("science", "7", "7", report)).toBeNull();
    expect(compareParentReportWithPlacement("math", "7", "7", null)).toBeNull();
  });

  it("puts the disagreement in the placement recommendation the approver reads", () => {
    const recs = buildPlacementV2ConsentCandidates({
      learnerId: LEARNER,
      tenantId: "t1",
      enrolledGrade: "7",
      subjectThetas: { math: -3, ela: 0 },
      isNewBaseline: true,
      parentReport: { assessmentId: "pa1", submitterRelationship: "parent", comfort: { math: "advanced", reading: "confident" } },
    });
    const math = recs.find((r) => (r.proposedValue as { subjectKey: string }).subjectKey === "math")!;
    expect(math.evidence.find((e) => e.metric === "parent_report_vs_baseline")?.metadata).toMatchObject({ parentRank: 3 });
    expect(math.proposedValue).toMatchObject({ parentReportAgreement: "disagrees" });
    expect(math.parentSummary).toMatch(/disagree/);
    const ev = math.evidence.find((e) => e.metric === "parent_report_vs_baseline")!;
    expect(ev).toMatchObject({ source: "parent_observation", value: "disagrees" });
    expect(ev.metadata).toMatchObject({ parentAssessmentId: "pa1", parentComfort: "advanced" });

    const noReport = buildPlacementV2ConsentCandidates({
      learnerId: LEARNER,
      enrolledGrade: "7",
      subjectThetas: { math: -3 },
      isNewBaseline: true,
    });
    expect(noReport[0]!.evidence.some((e) => e.metric === "parent_report_vs_baseline")).toBe(false);
    expect(noReport[0]!.parentSummary).not.toMatch(/disagree/);
  });
});
