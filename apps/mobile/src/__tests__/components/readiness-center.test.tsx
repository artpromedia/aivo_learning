import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * Baseline Readiness Center screen states (board 1d; ADR 0014).
 *
 * The screen is a PROJECTION of the canonical readiness — these tests pin
 * that each server state renders its honest banner/rows, that the waive rule
 * is enforced in the UI exactly as the shared model dictates (never for
 * district policy), and that mutations only change the screen after the
 * SERVER hands back fresh canonical readiness (no optimistic success).
 */

const learnerId = "l-ada";

function entry(over: Partial<Record<string, unknown>> = {}) {
  return {
    requirementId: "req-1",
    evidenceType: "teacher_assessment",
    scope: "member_specific",
    relationshipId: "rel-1",
    member: { id: "u-1", displayName: "Ms Rivera", role: "teacher" },
    relationshipStatus: "accepted",
    assessmentStatus: "invited",
    syncStatus: "none",
    completionStatus: "pending",
    dueAt: null,
    waiverAllowed: true,
    source: "parent",
    blockingReason: null,
    ...over,
  };
}

function readinessFixture(over: Partial<Record<string, unknown>> = {}) {
  return {
    learnerId,
    requirementSetId: "set-1",
    requirementSetVersion: 2,
    policyHash: "h",
    canStart: false,
    canFinalize: false,
    status: "waiting_for_required_inputs",
    required: [entry()],
    optional: [],
    blockers: [],
    nextActions: [],
    evaluatedAt: "2026-07-30T12:00:00.000Z",
    readinessVersion: "baseline-readiness-2.0",
    ...over,
  };
}

jest.mock("@/lib/api", () => ({
  getLearner: jest.fn(),
  getBaselineReadiness: jest.fn(),
  remindBaselineContributor: jest.fn(),
  waiveBaselineRequirement: jest.fn(),
  reinstateBaselineRequirement: jest.fn(),
  getBaselineReadinessHistory: jest.fn(),
}));

const mockNavigate = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { kind: "learner", id: "l-ada", title: "Ada Lovelace" },
    activeLearnerId: "l-ada",
    role: "parent",
    screen: "readiness",
    scenario: "populated",
    setScreen: jest.fn(),
    navigate: mockNavigate,
    goBack: jest.fn(() => true),
    canGoBack: true,
  }),
  useLearnerApiId: () => "l-ada",
  useSessionUserId: () => "parent-1",
}));

import { BaselineReadiness } from "@mobile/screens/BaselineReadiness";
import * as api from "@/lib/api";

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
const getLearnerMock = api.getLearner as unknown as jest.Mock;
const getReadinessMock = api.getBaselineReadiness as unknown as jest.Mock;
const waiveMock = api.waiveBaselineRequirement as unknown as jest.Mock;
const reinstateMock = api.reinstateBaselineRequirement as unknown as jest.Mock;
const remindMock = api.remindBaselineContributor as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  getLearnerMock.mockImplementation(() => ok({ id: learnerId, firstName: "Ada", lastName: "Lovelace" }));
});

describe("Baseline Readiness Center states", () => {
  it("ready: banner offers the start CTA and it routes into onboarding", async () => {
    getReadinessMock.mockImplementation(() =>
      ok(readinessFixture({ status: "ready", canStart: true, required: [entry({ completionStatus: "completed", assessmentStatus: "completed", syncStatus: "canonical_complete" })] })),
    );
    render(<BaselineReadiness />);
    await waitFor(() => expect(screen.getByText("Ready")).toBeTruthy());
    fireEvent.press(screen.getByText("Start the baseline"));
    expect(mockNavigate).toHaveBeenCalledWith("onboarding", {
      detail: { kind: "learner", id: learnerId, title: "Ada Lovelace" },
    });
  });

  it("waiting: counts unmet required inputs and offers remind + waive on the family row", async () => {
    getReadinessMock.mockImplementation(() => ok(readinessFixture()));
    render(<BaselineReadiness />);
    await waitFor(() => expect(screen.getByText("Waiting for 1 required input")).toBeTruthy());
    expect(screen.getByText("Ms Rivera")).toBeTruthy();
    expect(screen.getByText("Remind")).toBeTruthy();
    expect(screen.getByText("Waive")).toBeTruthy();
    // No start CTA while the server says canStart=false.
    expect(screen.queryByText("Start the baseline")).toBeNull();
  });

  it("guardian-consent blocker opens onboarding with the consent intent", async () => {
    getReadinessMock.mockImplementation(() =>
      ok(readinessFixture({ blockers: [{ code: "required_guardian_consent" }] })),
    );
    render(<BaselineReadiness />);
    fireEvent.press(await screen.findByTestId("readiness-guardian-consent-cta"));
    expect(mockNavigate).toHaveBeenCalledWith("onboarding", {
      detail: { kind: "learner", id: learnerId, title: "Ada Lovelace", startAt: "consent" },
    });
  });

  it("blocked_by_policy: an unmet district row shows the policy banner and NEVER a waive action", async () => {
    getReadinessMock.mockImplementation(() =>
      ok(readinessFixture({ required: [entry({ source: "district", waiverAllowed: true })] })),
    );
    render(<BaselineReadiness />);
    await waitFor(() => expect(screen.getByText("Blocked by district policy")).toBeTruthy());
    expect(screen.queryByText("Waive")).toBeNull();
  });

  it("waive is server-confirmed: the row flips only from the returned canonical readiness", async () => {
    getReadinessMock.mockImplementation(() => ok(readinessFixture()));
    waiveMock.mockResolvedValue({
      status: "success",
      data: {
        readiness: readinessFixture({
          required: [entry({ completionStatus: "waived", assessmentStatus: "waived" })],
        }),
      },
    });
    render(<BaselineReadiness />);
    await waitFor(() => expect(screen.getByText("Waive")).toBeTruthy());
    fireEvent.press(screen.getByText("Waive"));
    await waitFor(() => expect(screen.getByText("Waive this requirement?")).toBeTruthy());
    fireEvent.press(screen.getByText("Waive requirement"));
    await waitFor(() => expect(waiveMock).toHaveBeenCalledTimes(1));
    expect(waiveMock.mock.calls[0][0]).toBe(learnerId);
    expect(waiveMock.mock.calls[0][1]).toBe("req-1");
    expect(typeof waiveMock.mock.calls[0][2]).toBe("string");
    // The refreshed CANONICAL readiness drives the new row state.
    await waitFor(() => expect(screen.getByText("Require again")).toBeTruthy());
    expect(screen.queryByText("Waive")).toBeNull();
  });

  it("a failed waive keeps the sheet open with the error — nothing flips", async () => {
    getReadinessMock.mockImplementation(() => ok(readinessFixture()));
    waiveMock.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "waiver_not_allowed" } });
    render(<BaselineReadiness />);
    await waitFor(() => expect(screen.getByText("Waive")).toBeTruthy());
    fireEvent.press(screen.getByText("Waive"));
    await waitFor(() => expect(screen.getByText("Waive this requirement?")).toBeTruthy());
    fireEvent.press(screen.getByText("Waive requirement"));
    await waitFor(() => expect(waiveMock).toHaveBeenCalledTimes(1));
    // Sheet stays; the row never shows the waived state.
    expect(screen.getByText("Waive this requirement?")).toBeTruthy();
    expect(screen.queryByText("Require again")).toBeNull();
  });

  it("reinstate on a waived family row applies the server's refreshed readiness", async () => {
    getReadinessMock.mockImplementation(() =>
      ok(readinessFixture({ required: [entry({ completionStatus: "waived", assessmentStatus: "waived" })] })),
    );
    reinstateMock.mockResolvedValue({ status: "success", data: { readiness: readinessFixture() } });
    render(<BaselineReadiness />);
    await waitFor(() => expect(screen.getByText("Require again")).toBeTruthy());
    fireEvent.press(screen.getByText("Require again"));
    await waitFor(() => expect(reinstateMock).toHaveBeenCalledWith(learnerId, "req-1"));
    await waitFor(() => expect(screen.getByText("Waive")).toBeTruthy());
  });

  it("remind confirms against the server before the row claims 'Reminded'", async () => {
    getReadinessMock.mockImplementation(() => ok(readinessFixture()));
    remindMock.mockResolvedValue({ status: "success", data: { invitation: { ok: true }, requirement: { ok: true }, partial: false } });
    render(<BaselineReadiness />);
    await waitFor(() => expect(screen.getByText("Remind")).toBeTruthy());
    fireEvent.press(screen.getByText("Remind"));
    await waitFor(() => expect(remindMock).toHaveBeenCalledWith(learnerId, "req-1"));
    await waitFor(() => expect(screen.getByText("Reminded")).toBeTruthy());
  });
});
