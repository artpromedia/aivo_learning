import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * ParentBrainProfile — the mobile Virtual Brain Control Center (AIVO-TR-004).
 *
 * These tests pin the screen's honesty rules end-to-end in the component:
 *   • the state line renders only REAL segments (revision from the corrections
 *     anchor, the recorded approval, the true under-review count);
 *   • a submitted correction renders ON its field as under review — the row's
 *     value stays the governed profile value, never the corrected one;
 *   • an OFFLINE submit queues durably and shows the device-pending badge —
 *     it never claims to be under review;
 *   • when the corrections read is not served, the write affordance is hidden
 *     entirely (read-only rows, no fabricated review queue).
 */

const learnerId = "l-ada";

jest.mock("@/lib/api", () => ({
  getLearner: jest.fn(),
  getBrainProfile: jest.fn(),
  getMasteryMap: jest.fn(),
  getBrainCloneReadiness: jest.fn(),
  getBrainCloneState: jest.fn(),
  listBrainProfileChanges: jest.fn(),
}));

jest.mock("@/lib/api/brain-corrections", () => ({
  // Pure list helpers stay REAL — only the wire calls are mocked.
  ...jest.requireActual("@/lib/api/brain-corrections"),
  getBrainProfileCorrections: jest.fn(),
  submitBrainProfileCorrection: jest.fn(),
}));

jest.mock("@/lib/api/profile-revisions", () => ({
  listProfileRevisions: jest.fn(),
}));

jest.mock("@/lib/api/adaptive-learning", () => ({
  getProgressToGradeLevel: jest.fn(),
}));

const mockEnqueue = jest.fn();
const mockPendingForLearner = jest.fn();
jest.mock("@mobile/lib/offline", () => ({
  brainCorrectionOutbox: {
    enqueue: (...args: unknown[]) => mockEnqueue(...args),
    pendingForLearner: (...args: unknown[]) => mockPendingForLearner(...args),
    deadLetters: jest.fn(async () => []),
    discardDeadLetter: jest.fn(async () => undefined),
  },
  flushBrainCorrections: jest.fn(() => Promise.resolve()),
  startOutboxAutoFlush: jest.fn(),
}));

const mockSetScreen = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { kind: "learner", id: "l-ada", title: "Ada Lovelace" },
    activeLearnerId: "l-ada",
    role: "parent",
    screen: "brain-profile",
    scenario: "populated",
    setScreen: mockSetScreen,
    navigate: jest.fn(),
    goBack: jest.fn(() => true),
    canGoBack: true,
  }),
  useLearnerApiId: () => "l-ada",
  useRouteIntent: () => null,
}));

import { ParentBrainProfile } from "@mobile/screens/ParentBrainProfile";
import * as api from "@/lib/api";
import { getBrainProfileCorrections, submitBrainProfileCorrection } from "@/lib/api/brain-corrections";
import { listProfileRevisions } from "@/lib/api/profile-revisions";
import { getProgressToGradeLevel } from "@/lib/api/adaptive-learning";

const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
const err = (code: string) =>
  Promise.resolve({ status: "error" as const, error: { code, message: code, ref: code } });

const profile = {
  learnerId,
  tutorPersona: "gentle coach",
  sensory: { pattern: "calm", sensitivities: ["noise"] },
  attention: { focusWindowMin: 12, breakStyle: "quiet", movementHelps: true },
  comfort: { reading: "building", math: "new" },
  modalities: ["visual"],
  supports: ["read aloud"],
  motivators: ["dinosaurs"],
  superpowers: ["pattern spotting"],
  supportAreas: ["transitions"],
  status: "approved",
};

const correctionsRead = {
  learnerId,
  profile: { brainProfileId: "bp-1", revision: 4, approvalStatus: "approved" },
  approval: { action: "approved", approvedByYou: true, approvedAt: "2026-07-12T00:00:00Z", profileRevision: 4 },
  corrections: [
    {
      id: "corr-1",
      learnerId,
      fieldPath: "attention.breakStyle",
      originalValue: "quiet",
      correctedValue: "movement breaks",
      note: "he paces to reset",
      status: "under_review",
      profileRevision: 4,
      submittedByYou: true,
      createdAt: "2026-08-01T00:00:00Z",
    },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  (api.getLearner as unknown as jest.Mock).mockImplementation(() => ok({ id: learnerId, firstName: "Ada", lastName: "Lovelace" }));
  (api.getBrainProfile as unknown as jest.Mock).mockImplementation(() => ok(profile));
  (api.getMasteryMap as unknown as jest.Mock).mockImplementation(() => ok({ learnerId, bySubject: [{ subject: "math", level: "building" }] }));
  (api.getBrainCloneReadiness as unknown as jest.Mock).mockImplementation(() =>
    ok({ status: "approved", eligible: true, blockers: [], sources: [{ type: "iep_document", status: "complete", label: "IEP" }] }),
  );
  (api.getBrainCloneState as unknown as jest.Mock).mockImplementation(() => ok({ learnerId, approvalStatus: "approved", version: 4, inReview: false }));
  (api.listBrainProfileChanges as unknown as jest.Mock).mockImplementation(() => ok([]));
  (getBrainProfileCorrections as unknown as jest.Mock).mockImplementation(() => ok(correctionsRead));
  (listProfileRevisions as unknown as jest.Mock).mockImplementation(() => ok([]));
  (getProgressToGradeLevel as unknown as jest.Mock).mockImplementation(() => ok(null));
  mockPendingForLearner.mockResolvedValue([]);
});

describe("Virtual Brain Control Center (ParentBrainProfile)", () => {
  it("renders the REAL state line and keeps a pending correction OFF the governed value", async () => {
    render(<ParentBrainProfile />);
    await waitFor(() => expect(screen.getByText(/revision 4/)).toBeTruthy());
    // Every segment is real: approved · revision · approved-by-you · 1 under review.
    const stateLine = screen.getByText(/revision 4/);
    expect(stateLine.props.children).toContain("Approved");
    expect(stateLine.props.children).toContain("approved by you");
    expect(stateLine.props.children).toContain("1 correction under review");
    // The governed row still shows the profile's value…
    expect(screen.getByText("quiet")).toBeTruthy();
    // …and the correction renders as an under-review request with its value,
    // sourced to the submitting parent — never replacing the row value. (It
    // appears on its field AND in the corrections list, hence getAllByText.)
    expect(screen.getAllByText("Your correction — under review").length).toBeGreaterThan(0);
    expect(screen.getAllByText("movement breaks").length).toBeGreaterThan(0);
    expect(screen.getAllByText("he paces to reset").length).toBeGreaterThan(0);
  });

  it("queues an OFFLINE submit durably and shows device-pending — never 'under review'", async () => {
    (getBrainProfileCorrections as unknown as jest.Mock).mockImplementation(() =>
      ok({ ...correctionsRead, corrections: [] }),
    );
    (submitBrainProfileCorrection as unknown as jest.Mock).mockImplementation(() => err("SERVICE_UNREACHABLE"));
    mockEnqueue.mockImplementation((input: Record<string, unknown>) => {
      // After the enqueue the outbox reports the entry as pending.
      mockPendingForLearner.mockResolvedValue([{ ...input, queuedAt: 1, attempts: 0 }]);
      return Promise.resolve(input);
    });
    render(<ParentBrainProfile />);
    await waitFor(() => expect(screen.getAllByText("Suggest a correction").length).toBeGreaterThan(0));

    fireEvent.press(screen.getAllByText("Suggest a correction")[0]);
    fireEvent.changeText(screen.getByPlaceholderText("The value you’d expect here"), "low light");
    fireEvent.press(screen.getByText("Send for review"));

    await waitFor(() => expect(mockEnqueue).toHaveBeenCalled());
    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({ learnerId, fieldPath: "sensory.pattern", correctedValue: "low light" }),
    );
    // Device-pending badge, offline banner — and no under-review claim.
    await waitFor(() => expect(screen.getAllByText("Will sync").length).toBeGreaterThan(0));
    expect(screen.queryByText("Your correction — under review")).toBeNull();
  });

  it("hides the write affordance entirely when the corrections read is not served", async () => {
    (getBrainProfileCorrections as unknown as jest.Mock).mockImplementation(() => err("SERVICE_UNCONFIGURED"));
    render(<ParentBrainProfile />);
    await waitFor(() => expect(screen.getByText("Learning profile")).toBeTruthy());
    expect(screen.queryByText("Suggest a correction")).toBeNull();
  });
});
