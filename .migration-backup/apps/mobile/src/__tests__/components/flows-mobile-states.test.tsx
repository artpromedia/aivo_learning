import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/**
 * flows-mobile redesign: loading + unavailable/retry states for the adult
 * questionnaire form. Retry must re-run the
 * real fetch; nothing renders as "ready" or "saved" until the server answers.
 */

const mockAssessmentReload = jest.fn();
let mockAssessmentState: Record<string, unknown> = { status: "loading" };

jest.mock("@mobile/shared", () => ({
  api: {
    getOrCreateParentAssessment: jest.fn(),
    patchAssessmentSection: jest.fn(),
    submitAssessment: jest.fn(),
  },
  useResult: () => ({ ...mockAssessmentState, reload: mockAssessmentReload }),
}));

jest.mock("@mobile/lib/offline", () => ({
  assessmentSubmitOutbox: { enqueue: jest.fn(async () => ({})), pending: jest.fn(async () => null) },
  flushAssessmentSubmits: jest.fn(async () => {}),
}));

import { AssessmentForm } from "@mobile/components/AssessmentForm";


function renderForm() {
  render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 0, left: 0 }}>
      <AssessmentForm learnerId="l-mira" learnerName="Mira" respondentRole="parent" continueLabel="Go to my dashboard" onComplete={jest.fn()} />
    </SafeAreaInsetsContext.Provider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("AssessmentForm states (flows-mobile)", () => {
  it("loading: renders an announced progress indicator and no questions or saved claim", () => {
    mockAssessmentState = { status: "loading" };
    renderForm();
    expect(screen.getByLabelText("Saving…")).toBeTruthy();
    expect(screen.queryByText(/saved/i)).toBeNull();
    expect(screen.queryByText("Continue")).toBeNull();
  });

  it("unavailable: explains the failure and retry re-runs the real load", () => {
    mockAssessmentState = { status: "error", error: { code: "SERVICE_UNREACHABLE" } };
    renderForm();
    expect(screen.getByText("We couldn’t load the assessment.")).toBeTruthy();
    fireEvent.press(screen.getByText("Try again"));
    expect(mockAssessmentReload).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/shared with the AIVO team/i)).toBeNull();
  });
});
