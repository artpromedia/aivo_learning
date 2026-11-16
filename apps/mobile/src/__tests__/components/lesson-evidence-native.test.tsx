import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import type { SessionAdaptiveSummary } from "@/lib/api/adaptive-learning";
import { LessonEvidenceExplainerNative, SessionEvidenceExplainerNative } from "@mobile/components/LessonEvidenceExplainerNative";

const mockRead = jest.fn();
jest.mock("@/lib/api/adaptive-learning", () => ({ getSessionAdaptiveSummary: (...args: unknown[]) => mockRead(...args) }));
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ scenario: "populated" }) }));
function summary(overrides: Partial<SessionAdaptiveSummary> = {}): SessionAdaptiveSummary {
  return { sessionId: "s1", completedAt: "2026-11-16T12:00:00Z", contract: { objectiveText: "Energy transfer", targetGrade: "7", objectiveGradeBand: "5", targetStatus: "bridge_only", standardCodes: ["MS-PS3"], bridgeSkills: [{ id: "foundation", title: "Compare energy" }], requiredAccommodations: ["Read aloud"] }, bridge: { kind: "foundation", plannedSessions: { low: 2, high: 3 } }, conformance: { servedRole: "bridge", fullyVerified: false }, independent: [], supported: [], uncertain: [], policyVersion: "progression/1", nextChanges: [{ kind: "check", what: "Check again", why: "More observations needed" }], lastingVsDone: { transferChecks: { tracked: false, note: "No new-context check recorded" }, retentionChecks: { tracked: false, note: "No delayed check recorded" } }, ...overrides } as SessionAdaptiveSummary;
}
test("bridge explanation separates official target and prerequisite and leaves re-entry to the service", () => {
  render(<LessonEvidenceExplainerNative summary={summary()} />);
  expect(screen.getByText("Enrolment grade: 7")).toBeTruthy();
  expect(screen.getByText("Working skill grade band: 5")).toBeTruthy();
  expect(screen.getByText("Compare energy")).toBeTruthy();
  expect(screen.getByText("Bridge work does not count toward the Grade 7 goal.")).toBeTruthy();
  expect(screen.getByText(/Return happens when the service serves the target again/)).toBeTruthy();
  expect(screen.getAllByText("Pending — not tracked yet")).toHaveLength(2);
  expect(screen.getByText("No delayed check recorded")).toBeTruthy();
  expect(screen.getByText("Not yet verified")).toBeTruthy();
});
test("independent-only evidence keeps accommodations separate", () => {
  render(<LessonEvidenceExplainerNative summary={summary({ independent: [{ skillId: "energy", standardCode: "MS-PS3", attempted: 3, correct: 2, isBridge: false }] })} />);
  expect(screen.getByText(/2 correct out of 3 attempts/)).toBeTruthy();
  expect(screen.getByText("These accommodations did not lower independence.")).toBeTruthy();
  expect(screen.getByText("No supported attempts recorded")).toBeTruthy();
});
test.each([["7", "Grade 7"], ["K", "Kindergarten"], ["PRE_K", "Pre-K"]])("bridge target grade %s uses its learner-meta label", (targetGrade, label) => {
  const base = summary();
  render(<LessonEvidenceExplainerNative summary={summary({ contract: { ...base.contract!, targetGrade } })} />);
  expect(screen.getByText(`Bridge work does not count toward the ${label} goal.`)).toBeTruthy();
});
test("an access barrier names educator responsibility and excludes the attempt", () => {
  render(<LessonEvidenceExplainerNative summary={summary({ supported: [{ skillId: "energy", standardCode: null, attempted: 5, correct: 4, isBridge: false, reason: "access_barrier", hintsUsed: null, supportLevel: null, outcome: "access_barrier" }] })} />);
  expect(screen.getByTestId("adult-access-barrier-native")).toBeTruthy();
  expect(screen.getByText(/Responsible role: educator/)).toBeTruthy();
  expect(screen.queryByText(/4 correct out of 5/)).toBeNull();
});
test("null contract and optional fields stay explicit, not zero-filled", () => {
  render(<LessonEvidenceExplainerNative summary={{ sessionId: "s1", contract: null } as SessionAdaptiveSummary} />);
  expect(screen.getByText("No instruction contract recorded for this session")).toBeTruthy();
  expect(screen.getByText("Completed: Pending / unavailable")).toBeTruthy();
  expect(screen.getByText("Scoring policy: Pending / unavailable")).toBeTruthy();
  expect(screen.queryByText(/0 correct|0–0/)).toBeNull();
});
test("the review reader issues only the existing learner/session-scoped API read", async () => {
  mockRead.mockResolvedValue({ status: "success", data: summary() });
  render(<SessionEvidenceExplainerNative learnerId="l1" sessionId="s1" />);
  expect(await screen.findByTestId("lesson-evidence-explainer-native")).toBeTruthy();
  expect(mockRead).toHaveBeenCalledWith("l1", "s1");
});
test("a refused read never renders evidence", async () => {
  mockRead.mockResolvedValue({ status: "error", error: { code: "FORBIDDEN" } });
  render(<SessionEvidenceExplainerNative learnerId="l1" sessionId="s1" />);
  expect(await screen.findByText("Session evidence is unavailable.")).toBeTruthy();
  expect(screen.queryByTestId("lesson-evidence-explainer-native")).toBeNull();
});
