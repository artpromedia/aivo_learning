import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import type { FamilyAcademicPlacementV2, FamilyLearningProfileViewV2 } from "@/lib/api/family-learning-profile.v2";
import { elaSubdomainRows } from "@/lib/family/learning-profile-model.v2";
import { SubjectPlacementCard } from "@/components/parent/learning-profile/SubjectPlacementCard";
import { SubjectPlacementOverview } from "@/components/parent/learning-profile/SubjectPlacementOverview";
import { renderWithIntl } from "@/test-utils/intl";

const pl = (over: Record<string, unknown>): FamilyAcademicPlacementV2 =>
  ({ subjectKey: "math", targetGrade: 7, calibration: "band", bandLabel: "4-6", currentInstructionalLevel: "Grade 4–5 skills, keeping Grade 7 goals", ...over }) as unknown as FamilyAcademicPlacementV2;

const view = (placements: FamilyAcademicPlacementV2[], extra: Partial<FamilyLearningProfileViewV2> = {}): FamilyLearningProfileViewV2 =>
  ({ familyViewVersion: "family-learning-profile/2.0", learnerId: "l1", revisionId: "r3", profileVersion: 3, academicPlacements: placements, discovery: null, communicationProfile: null, selProfile: null, ...extra }) as unknown as FamilyLearningProfileViewV2;

describe("SubjectPlacementCard", () => {
  it("band math never prints the hidden exact value", () => {
    renderWithIntl(<SubjectPlacementCard areaKey="math" placement={pl({ exactGradeEquivalent: 3.7 })} coverage="provisional" />);
    expect(screen.getByTestId("math-independent")).toHaveTextContent("Grades 4-6 (range)");
    expect(screen.queryByText(/3\.7/)).toBeNull();
    expect(screen.getByText("Range · provisional band")).toBeInTheDocument();
  });

  it("point renders with uncertainty only under a calibration contract", () => {
    const p = pl({ calibration: "point", exactGradeEquivalent: 5.5, estimate: { uncertainty: 0.4, independentCount: 14, supportedCount: 3, evidenceCount: 17 }, calibrationArtifact: { artifactId: "cal-test", scope: "test_only" } });
    renderWithIntl(<SubjectPlacementCard areaKey="math" placement={p} coverage="sufficient" />);
    expect(screen.getByTestId("math-independent")).toHaveTextContent("5.5 (±0.4) on the Math scale");
    expect(screen.getByText("Point · calibrated scale (test-only contract)")).toBeInTheDocument();
  });

  it("a supported level never replaces the independent value", () => {
    const p = pl({ calibration: "point", exactGradeEquivalent: 5.5, currentSupportedLevel: 6.0, supportedEvidence: { condition: "directions read aloud" }, estimate: { uncertainty: 0.4, independentCount: 14, supportedCount: 3, evidenceCount: 17 }, calibrationArtifact: { artifactId: "cal-test", scope: "test_only" } });
    renderWithIntl(<SubjectPlacementCard areaKey="math" placement={p} coverage="sufficient" />);
    expect(screen.getByTestId("math-independent")).toHaveTextContent("5.5");
    expect(screen.getByTestId("math-supported")).toHaveTextContent("6.0");
    expect(screen.getByText("When directions read aloud")).toBeInTheDocument();
  });

  it("missing writing renders Not yet measured — never reading's value", () => {
    const v = view([pl({ subjectKey: "ela", bandLabel: "3-5" }), pl({ subjectKey: "reading", bandLabel: "3-5" })]);
    renderWithIntl(<SubjectPlacementCard areaKey="ela" placement={v.academicPlacements[0]} coverage="provisional" subdomains={elaSubdomainRows(v)} />);
    expect(screen.getByTestId("reading-level")).toHaveTextContent("Grades 3-5 (range)");
    expect(screen.getByTestId("writing-level")).toHaveTextContent("Not yet measured");
  });

  it("stale note appears only from the server flag", () => {
    const { rerender } = renderWithIntl(<SubjectPlacementCard areaKey="math" placement={pl({ evidence: { stale: false, assessedAtLabel: "14 Jul 2025" } })} coverage="sufficient" />);
    expect(screen.queryByRole("note")).toBeNull();
    rerender(<SubjectPlacementCard areaKey="math" placement={pl({ evidence: { stale: true, assessedAtLabel: "14 Jul 2025" } })} coverage="sufficient" />);
    expect(screen.getByRole("note")).toHaveTextContent(/older than Aivo's evidence window/);
    expect(screen.getByText("Stale evidence")).toBeInTheDocument();
  });
});

describe("SubjectPlacementOverview", () => {
  it("renders exactly four tiles in fixed order even when science is served", () => {
    const v = view([pl({ subjectKey: "science", bandLabel: "6-8" }), pl({ subjectKey: "math" }), pl({ subjectKey: "ela", bandLabel: "3-5" })]);
    renderWithIntl(<SubjectPlacementOverview view={v} learnerName="Maya" />);
    const tiles = within(screen.getByTestId("subject-placement-overview")).getAllByRole("article");
    expect(tiles.map((t) => t.getAttribute("data-area"))).toEqual(["math", "ela", "speech", "sel"]);
    expect(screen.queryByText(/6-8/)).toBeNull();
  });
});
