import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * REGRESSION (P0 — AIVO-P0-05) + red-team AIVO P0 §E/§G: mobile onboarding
 * must not advance past a FAILED baseline finalization — and a failed
 * finalization is no longer one generic card. The Result's error is
 * CLASSIFIED (finalizeFailureFrom) and each class renders its own honest
 * recovery:
 *
 *   prerequisites      → contributor-recovery copy + "Check again"
 *   transaction (500)  → retry the SAME session
 *   unavailable        → retry later
 *   bankIntegrity      → support escalation, NO retry, never a silent restart
 *   sessionExpired/403/404 → instructions, no retry theater
 *
 * §G: a 200 finalize only advances when a canonical adaptive-profile
 * revision exists — carried as a positive adaptiveProfileVersion, else
 * verified by READ-BACK (listProfileRevisions) before brain review.
 *
 * onOutcome({ kind: "finalized" }) is the "advance onboarding" signal, so the assertions are
 * about whether it fires.
 */

const learnerId = "l-ada";

// jest.mock is hoisted above the module body; requireActual keeps the REAL
// classifier (finalizeFailureFrom) and typed-code constants in play — only
// the network calls are mocked.
// COPPA ordering: these runs belong to an already-consented learner.

// The generated-discovery shell around Baseline reads the app identity and
// asks the discovery service which pathway serves this learner; this suite
// exercises the legacy runner, so the client reports the legacy pathway.
jest.mock("@mobile/discovery/client", () => ({
  nativeDiscoveryClient: () => ({
    state: async () => ({ status: "legacy" }),
    start: async () => ({ status: "legacy" }),
  }),
}));
jest.mock("@mobile/AppContext", () => ({
  ...jest.requireActual("@mobile/AppContext"),
  useApp: () => ({
    role: "parent",
    currentUser: { userId: "adult-1", tenantId: "tenant-1" },
    setScreen: jest.fn(),
    navigate: jest.fn(),
  }),
}));

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  getConsentStatus: jest.fn().mockResolvedValue({ status: "success", data: { learnerId: "l", active: true, thirdPartyAi: false } }),
}));
jest.mock("@/lib/api/baseline-new", () => {
  const actual = jest.requireActual("@/lib/api/baseline-new");
  return {
    ...actual,
    startAdaptiveBaseline: jest.fn(),
    respondAdaptiveBaseline: jest.fn(),
    finalizeAdaptiveBaseline: jest.fn(),
  };
});
jest.mock("@/lib/api/profile-revisions", () => ({
  listProfileRevisions: jest.fn(),
}));

import { Baseline } from "@mobile/screens/Baseline";
import * as baselineApi from "@/lib/api/baseline-new";
import * as revisionsApi from "@/lib/api/profile-revisions";

const startMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;
const respondMock = baselineApi.respondAdaptiveBaseline as unknown as jest.Mock;
const finalizeMock = baselineApi.finalizeAdaptiveBaseline as unknown as jest.Mock;
const revisionsMock = revisionsApi.listProfileRevisions as unknown as jest.Mock;

const ITEM = {
  servedActivityId: "served-1",
  prompt: "Which one is bigger?",
  choices: [
    { id: "c1", label: "The elephant" },
    { id: "c2", label: "The mouse" },
  ],
  surface: "choice",
  modalities: ["touch"],
  lightReading: true,
};

/** A fully-committed finalize (the server's §G invariant response). */
const COMMITTED = {
  learnerId,
  thetaPlacement: 0.4,
  subjectThetas: null,
  itemsAdministered: 1,
  adaptiveProfileId: "lap-1",
  adaptiveProfileVersion: 3,
  finalizedAt: "2026-08-23T00:00:00.000Z",
  alreadyFinalized: false,
};

/** Serve exactly one item, then report the run finished so `finish` runs. */
function arrangeOneItemRun() {
  startMock.mockResolvedValue({
    status: "success",
    data: { sessionId: "sess-1", bank: { bankId: "b", bankVersion: "v1" }, item: ITEM, done: false },
  });
  respondMock.mockResolvedValue({
    status: "success",
    data: { item: null, done: true, itemsAnswered: 1, phase: "done" },
  });
  revisionsMock.mockResolvedValue({ status: "success", data: [] });
}

/** Drive the screen from the intro card through answering the single item. */
async function playThroughToFinalize() {
  fireEvent.press(await screen.findByText(/Start .*discovery/i));
  await waitFor(() => expect(screen.getByText(ITEM.prompt)).toBeTruthy());
  fireEvent.press(screen.getByText("The elephant"));
}

beforeEach(() => {
  jest.clearAllMocks();
  arrangeOneItemRun();
});

describe("mobile baseline finalization gate", () => {
  it("does NOT advance onboarding when finalize fails (typed: unavailable)", async () => {
    finalizeMock.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "nope", ref: "AIVO-BFF-503" },
    });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(finalizeMock).toHaveBeenCalledTimes(1));
    // THE regression: onComplete must never fire on a failed finalize —
    // and an unreachable service renders the UNAVAILABLE card, not a shrug.
    await waitFor(() => expect(screen.getByTestId("baseline-finalize-unavailable")).toBeTruthy());
    expect(screen.getByText("Reference: AIVO-BFF-503")).toBeTruthy();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("500 finalize_failed → retryable card; retry re-finalizes the SAME session", async () => {
    finalizeMock
      .mockResolvedValueOnce({
        status: "error",
        error: {
          code: "finalize_failed",
          message: "assessment request failed",
          ref: "AIVO-SVC-500",
          details: { error: "finalize_failed", retryable: true, ref: "AIVO-BL-DEADBEEF01" },
        },
      })
      .mockResolvedValueOnce({ status: "success", data: COMMITTED });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(screen.getByText(/couldn.t build the learning profile/i)).toBeTruthy());
    // The SERVER's sanitized support reference is displayed, not swallowed.
    expect(screen.getByText("Reference: AIVO-BL-DEADBEEF01")).toBeTruthy();
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Try again"));

    // Retry finalizes the SAME session id — the answers are already persisted
    // server-side, so recovery must not restart the whole discovery.
    await waitFor(() => expect(finalizeMock).toHaveBeenCalledTimes(2));
    expect(finalizeMock.mock.calls[1][1]).toBe("sess-1");
    // FX01: onboarding advances only from the "here is where you start" CTA.
    expect(onComplete).not.toHaveBeenCalled();
    fireEvent.press(await screen.findByTestId("baseline-result-continue"));
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    // The typed receipt binds the exact learner, session and committed revision.
    expect(onComplete.mock.calls[0][0]).toMatchObject({ kind: "finalized", learnerId, sessionId: "sess-1" });
    expect(onComplete.mock.calls[0][0].profileVersion).toBeGreaterThan(0);
  });

  it("409 prerequisites → contributor-recovery card with Check again", async () => {
    finalizeMock.mockResolvedValue({
      status: "error",
      error: {
        code: "baseline_prerequisites_incomplete",
        message: "assessment request failed",
        ref: "AIVO-SVC-409",
        details: {
          code: "baseline_prerequisites_incomplete",
          state: "pending_resolution",
          readiness: { canFinalize: false, blockers: [{ code: "parent_assessment_required" }] },
        },
      },
    });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(screen.getByTestId("baseline-finalize-prerequisites")).toBeTruthy());
    expect(screen.getByText("One required contribution still needs attention")).toBeTruthy();
    // Recovery re-checks the server-side gate against the SAME session.
    fireEvent.press(screen.getByText("Check again"));
    await waitFor(() => expect(finalizeMock).toHaveBeenCalledTimes(2));
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("409 bank_integrity_error → support escalation, NO retry, never a restart", async () => {
    finalizeMock.mockResolvedValue({
      status: "error",
      error: {
        code: "bank_integrity_error",
        message: "assessment request failed",
        ref: "AIVO-SVC-409",
        details: { error: "bank_integrity_error", ref: "AIVO-BL-CAFEBABE02" },
      },
    });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(screen.getByTestId("baseline-finalize-bankIntegrity")).toBeTruthy());
    expect(screen.getByText("Reference: AIVO-BL-CAFEBABE02")).toBeTruthy();
    // No retry theater and no silent restart: no button re-runs anything.
    expect(screen.queryByText("Try again")).toBeNull();
    expect(screen.queryByTestId("baseline-finalize-retry")).toBeNull();
    expect(startMock).toHaveBeenCalledTimes(1);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("401 → sign-in-again instructions, no retry", async () => {
    finalizeMock.mockResolvedValue({
      status: "error",
      error: { code: "SVC_401", message: "assessment request failed", ref: "AIVO-SVC-401" },
    });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(screen.getByTestId("baseline-finalize-sessionExpired")).toBeTruthy());
    expect(screen.getByText("Your session expired")).toBeTruthy();
    expect(screen.queryByTestId("baseline-finalize-retry")).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("offers no way forward from a finalize error (no 'continue for now')", async () => {
    finalizeMock.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "nope" } });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(screen.getByTestId("baseline-finalize-unavailable")).toBeTruthy());
    // The generic start-failure card offers "Continue for now" (nothing was
    // recorded, so that is honest). After a failed FINALIZE it must not, or the
    // parent walks into brain review on an unfinalized baseline.
    expect(screen.queryByText("Continue for now")).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("advances exactly once when finalize commits a positive profile version", async () => {
    finalizeMock.mockResolvedValue({ status: "success", data: COMMITTED });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    // FX01: onboarding advances only from the "here is where you start" CTA.

    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.press(await screen.findByTestId("baseline-result-continue"));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    // The response already proves the committed revision — no read-back needed.
    expect(revisionsMock).not.toHaveBeenCalled();
    expect(screen.queryByText(/couldn.t build the learning profile/i)).toBeNull();
  });

  it("§G: a 200 WITHOUT a profile version must verify by read-back — and refuse to advance when none exists", async () => {
    // An older deployed server: success payload with no adaptiveProfileVersion
    // (the adaptive_profile_skipped_unresolvable_grade hole).
    finalizeMock.mockResolvedValue({
      status: "success",
      data: { learnerId, thetaPlacement: 0.4, subjectThetas: null, itemsAdministered: 1 },
    });
    revisionsMock.mockResolvedValue({ status: "success", data: [] });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(revisionsMock).toHaveBeenCalledWith(learnerId));
    // No canonical profile revision → brain review must NOT open.
    await waitFor(() => expect(screen.getByText(/couldn.t build the learning profile/i)).toBeTruthy());
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("§G: read-back that finds the committed revision advances", async () => {
    finalizeMock.mockResolvedValue({
      status: "success",
      data: { learnerId, thetaPlacement: 0.4, subjectThetas: null, itemsAdministered: 1 },
    });
    revisionsMock.mockResolvedValue({
      status: "success",
      data: [{ id: "lap-1", profileVersion: 1, revisionReason: "baseline", reviewStatus: "approved", reviewedBy: null, reviewedAt: null, createdAt: null }],
    });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
    await playThroughToFinalize();

    // FX01: onboarding advances only from the "here is where you start" CTA.

    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.press(await screen.findByTestId("baseline-result-continue"));

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
  });
});
