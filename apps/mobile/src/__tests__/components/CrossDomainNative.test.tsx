/**
 * Native cross-domain adult controls + goal report (web parity): the state
 * line says why support is on/off, declines go to the same routes, the
 * decision history keeps withdrawn rows, and the goal report shows one status
 * per goal with the "finishing isn't all-met" note.
 */
import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

const mockGetCrossDomain = jest.fn();
const mockDeclineCrossDomain = jest.fn();
const mockWithdrawCrossDomainDecline = jest.fn();
const mockGetProjectGoalReport = jest.fn();
jest.mock("@mobile/lib/learning-experience/cross-domain", () => ({
  getCrossDomain: (...a: unknown[]) => mockGetCrossDomain(...a),
  declineCrossDomain: (...a: unknown[]) => mockDeclineCrossDomain(...a),
  withdrawCrossDomainDecline: (...a: unknown[]) => mockWithdrawCrossDomainDecline(...a),
  getProjectGoalReport: (...a: unknown[]) => mockGetProjectGoalReport(...a),
}));

import { CrossDomainControlsNative, GoalReportNative } from "../../components/CrossDomainNative";

const view = (over: Record<string, unknown> = {}) => ({
  ok: true,
  data: {
    permitted: true,
    reason: "granted",
    controls: [],
    offerable: { relations: [{ id: "XD-ELA-SCI-002", kind: "reasoning_strategy", sourceSubject: "reading", targetSubject: "science", title: "Point to the proof in the data", supports: [] }], presentationSupports: ["read_aloud", "chunking"] },
    note: "",
    ...over,
  },
});

beforeEach(() => jest.clearAllMocks());

it("shows the state and reason, and declines one support through the controls route", async () => {
  mockGetCrossDomain.mockResolvedValueOnce(view()).mockResolvedValueOnce(
    view({ controls: [{ id: "c1", scope: "support", target: "read_aloud", reason: null, decidedBy: "guardian", createdAt: "2026-11-09T00:00:00Z", revokedAt: null }] }),
  );
  mockDeclineCrossDomain.mockResolvedValue({ ok: true, data: {} });
  const { getByTestId, findByTestId, queryByTestId } = render(<CrossDomainControlsNative learnerId="L1" learnerName="Ada" />);
  const state = await findByTestId("cross-domain-state");
  expect(String(state.props.children.join?.("") ?? state.props.children)).toMatch(/Ada/);
  await act(async () => {
    fireEvent.press(getByTestId("cross-domain-decline-read_aloud"));
  });
  expect(mockDeclineCrossDomain).toHaveBeenCalledWith("L1", { scope: "support", target: "read_aloud" });
  await waitFor(() => expect(getByTestId("cross-domain-withdraw-c1")).toBeTruthy());
  expect(queryByTestId("cross-domain-decline-read_aloud")).toBeNull();
  expect(getByTestId("cross-domain-decline-XD-ELA-SCI-002")).toBeTruthy();
});

it("a withdrawn decision stays in the history without an undo button", async () => {
  mockGetCrossDomain.mockResolvedValue(
    view({ permitted: false, reason: "no_consent_record", controls: [{ id: "c2", scope: "all", target: null, reason: null, decidedBy: "learner", createdAt: "2026-11-09T00:00:00Z", revokedAt: "2026-11-09T01:00:00Z" }] }),
  );
  const { findByTestId, queryByTestId, getByTestId } = render(<CrossDomainControlsNative learnerId="L1" learnerName="Ada" />);
  expect(await findByTestId("cross-domain-decision-c2")).toBeTruthy();
  expect(queryByTestId("cross-domain-withdraw-c2")).toBeNull();
  expect(getByTestId("cross-domain-turn-off")).toBeTruthy();
});

it("unavailable when the read fails — never a guessed state", async () => {
  mockGetCrossDomain.mockResolvedValue({ ok: false, kind: "unavailable", status: 503, error: null, body: null });
  const { findByTestId, queryByTestId } = render(<CrossDomainControlsNative learnerId="L1" learnerName="Ada" />);
  expect(await findByTestId("cross-domain-unavailable")).toBeTruthy();
  expect(queryByTestId("cross-domain-panel")).toBeNull();
});

it("goal report: one status per goal, assigned first, and the honest note", async () => {
  mockGetProjectGoalReport.mockResolvedValue({
    ok: true,
    data: {
      projectId: "P1",
      projectStatus: "completed",
      goals: [
        { ref: "g-sci", subjectKey: "science", label: "Claim and evidence", role: "assigned", status: "met_with_support", evidence: [], notEligible: [] },
        { ref: "g-art", subjectKey: "art", label: "Clear labels", role: "project", status: "not_assessed", evidence: [], notEligible: [{ criterionKey: "k", reasons: ["no_review"] }] },
      ],
      note: "",
      masteryWritten: false,
    },
  });
  const { findByTestId, getByTestId, getByText } = render(<GoalReportNative projectId="P1" />);
  expect(await findByTestId("goal-report")).toBeTruthy();
  expect(getByTestId("goal-g-sci").props.accessibilityLabel).toMatch(/Claim and evidence: Met with help/);
  expect(getByTestId("goal-g-art").props.accessibilityLabel).toMatch(/Not reviewed yet/);
  expect(getByText(/Finishing the project doesn't mean every goal is met/)).toBeTruthy();
});
