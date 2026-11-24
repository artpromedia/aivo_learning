import { act, fireEvent, waitFor } from "@testing-library/react-native";
jest.setTimeout(15000);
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

jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  getConsentStatus: jest.fn().mockResolvedValue({ status: "success", data: { learnerId: "l", active: true, thirdPartyAi: false } }),
}));
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const baselineApi = {
  startAdaptiveBaseline: jest.fn(),
  respondAdaptiveBaseline: jest.fn(),
  finalizeAdaptiveBaseline: jest.fn(),
  pauseAdaptiveBaseline: jest.fn(),
  finalizeFailureFrom: jest.fn(),
  // The runner's typed classification of a refused run write is pure: use
  // the real one, so a start failure is classified exactly as in the app.
  classifyRunWriteFailure: jest.requireActual("@/lib/api/baseline-new").classifyRunWriteFailure,
  ADULT_BASELINE_UNSUPPORTED: "ADULT_BASELINE_UNSUPPORTED",
  BASELINE_ACCESS_CONTEXT_UNAVAILABLE: "access_context_unavailable",
  BASELINE_BANK_INSUFFICIENT: "BASELINE_BANK_INSUFFICIENT",
  BASELINE_BANK_UNAVAILABLE: "BASELINE_BANK_UNAVAILABLE",
};
jest.doMock("@/lib/api/baseline-new", () => baselineApi);

const translations = {
  "mobile.pages.baseline.eyebrow": "Parent part complete",
  "mobile.pages.baseline.introTitle": "Now it's {name}'s turn",
  "mobile.pages.baseline.introSub": "The server chooses each activity. There is no pass or fail.",
  "mobile.pages.baseline.startCta": "Start {name}'s discovery",
  "mobile.pages.baseline.saveLater": "Save and come back later",
  "mobile.pages.baseline.waitingTitle": "Ready when you are",
  "mobile.pages.baseline.waitingBody": "A grown-up needs to finish a few setup details first.",
  "mobile.pages.baseline.waitingRefresh": "Check again",
  "mobile.pages.baseline.errorTitle": "We couldn't check yet",
  "mobile.pages.baseline.errorSub": "We couldn't confirm {name}'s progress.",
  "mobile.pages.baseline.tryAgain": "Try again",
  "mobile.pages.baseline.continueForNow": "Continue for now",
  "mobile.pages.baseline.unsupportedTitle": "This discovery isn't ready for {name}'s level",
  "mobile.pages.baseline.unsupportedSub": "The reviewed activity bank cannot measure this grade band yet.",
  "mobile.pages.baseline.answeredDone": "Answered {answered} items",
  "mobileAccessAndIep.accessSnapshotExpires": "Using your last authorized access settings · expires {expires}",
};

const firstItem = {
  servedActivityId: "activity-1",
  servedItemId: "item-1",
  prompt: "Which choice matches the picture?",
  choices: [
    { id: "choice-a", label: "A small bird" },
    { id: "choice-b", label: "A green tree" },
  ],
};
const nextItem = {
  servedActivityId: "activity-2",
  servedItemId: "item-2",
  prompt: "What should happen next?",
  choices: [{ id: "choice-c", label: "Turn the page" }],
};

beforeEach(() => {
  baselineApi.startAdaptiveBaseline.mockReset();
  baselineApi.respondAdaptiveBaseline.mockReset();
  baselineApi.finalizeAdaptiveBaseline.mockReset();
  baselineApi.pauseAdaptiveBaseline.mockReset();
});

function renderBaseline() {
  return renderMobileScreen("../../../screens/Baseline", "Baseline", {
    learnerId: "learner-1",
    name: "Mira",
  }, { translations });
}

test("Baseline shows the prerequisite waiting state and retries the server gate", async () => {
  baselineApi.startAdaptiveBaseline.mockResolvedValue({
    status: "error",
    error: { code: "SVC_409", details: { error: "baseline_prerequisites_incomplete" } },
  });
  const screen = renderBaseline();
  // Let the generated-discovery gate resolve to the legacy runner.
  await act(async () => {});
  expect(screen.getByText("Now it's Mira's turn")).toBeTruthy();
  expect(screen.getByTestId("baseline-start")).toBeTruthy();
  expectEmojiFree(screen.toJSON());

  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByTestId("baseline-prerequisite-waiting")).toBeTruthy());
  expect(screen.getByText("Ready when you are")).toBeTruthy();
  expect(screen.getByText("A grown-up needs to finish a few setup details first.")).toBeTruthy();
  expect(screen.queryByTestId("baseline-unavailable")).toBeNull();
  expect(screen.queryByLabelText("A small bird")).toBeNull();

  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-waiting-refresh"));
  });
  expect(baselineApi.startAdaptiveBaseline).toHaveBeenCalledTimes(2);
});

test("Baseline keeps transient errors separate from unsupported content", async () => {
  baselineApi.startAdaptiveBaseline.mockResolvedValueOnce({
    status: "error",
    error: { code: "NETWORK", message: "request failed" },
  });
  let screen = renderBaseline();
  await act(async () => {});
  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByTestId("baseline-unavailable")).toBeTruthy());
  expect(screen.getByText("Try again")).toBeTruthy();
  expect(screen.getByText("Continue for now")).toBeTruthy();
  screen.unmount();

  baselineApi.startAdaptiveBaseline.mockResolvedValueOnce({
    status: "error",
    error: { code: "BASELINE_BANK_INSUFFICIENT", message: "content is not ready" },
  });
  screen = renderBaseline();
  await act(async () => {});
  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByTestId("baseline-unsupported")).toBeTruthy());
  expect(screen.getByText("This discovery isn't ready for Mira's level")).toBeTruthy();
  expect(screen.queryByText("Try again")).toBeNull();
  expectEmojiFree(screen.toJSON());
  screen.unmount();

  // K12-7: no frozen, review-approved bank is imported at all (503
  // bank_unavailable). The same non-retryable family: the honest card, never
  // a retry that cannot succeed.
  baselineApi.startAdaptiveBaseline.mockResolvedValueOnce({
    status: "error",
    error: { code: "BASELINE_BANK_UNAVAILABLE", message: "no servable bank" },
  });
  screen = renderBaseline();
  await act(async () => {});
  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByTestId("baseline-unsupported")).toBeTruthy());
  expect(screen.queryByText("Try again")).toBeNull();
});

test("Baseline renders server-served choices and submits the selected choice", async () => {
  baselineApi.startAdaptiveBaseline.mockResolvedValue({
    status: "success",
    data: { sessionId: "session-1", item: firstItem, done: false },
  });
  baselineApi.respondAdaptiveBaseline.mockResolvedValue({
    status: "success",
    data: { itemsAnswered: 1, phase: "supported_retest", item: nextItem, done: false },
  });
  const screen = renderBaseline();
  // Let the generated-discovery gate resolve to the legacy runner.
  await act(async () => {});

  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByText("Which choice matches the picture?")).toBeTruthy());
  expect(screen.getByLabelText("A small bird")).toBeTruthy();
  expectEmojiFree(screen.toJSON());

  await act(async () => {
    fireEvent.press(screen.getByLabelText("A small bird"));
  });
  await waitFor(() => expect(screen.getByText("What should happen next?")).toBeTruthy());
  expect(baselineApi.respondAdaptiveBaseline).toHaveBeenCalledWith(
    "learner-1",
    "session-1",
    "activity-1",
    "choice-a",
    expect.any(Number),
    false,
    "item-1",
    // e0147b6eb: the response carries what the learner actually saw and used.
    expect.objectContaining({
      supportRendered: false,
      supportUsed: false,
      actualResponseMode: "touch",
      telemetry: expect.objectContaining({ selectedResponseMode: "touch", partnerAssisted: false }),
    }),
  );
  expect(screen.getByText("Answered 1 items")).toBeTruthy();
});

test("Baseline answer choices meet the 56px learner target and frame the item as a warm-up", async () => {
  baselineApi.startAdaptiveBaseline.mockResolvedValue({
    status: "success",
    data: { sessionId: "session-1", item: firstItem, done: false },
  });
  const screen = renderBaseline();
  // Let the generated-discovery gate resolve to the legacy runner.
  await act(async () => {});
  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByText("Which choice matches the picture?")).toBeTruthy());
  expect(screen.getByText("assentSub")).toBeTruthy();
  const choice = screen.getByLabelText("A small bird");
  const style = [choice.props.style].flat(Infinity).filter(Boolean) as Array<{ minHeight?: number }>;
  const minHeight = Math.max(...style.map((s) => s.minHeight ?? 0));
  expect(minHeight).toBeGreaterThanOrEqual(56);
  expect(screen.queryByText(/%/)).toBeNull();
  expectEmojiFree(screen.toJSON());
});

test("Baseline renders a dedicated recoverable retryable state on 503 access_context_unavailable", async () => {
  baselineApi.startAdaptiveBaseline
    .mockResolvedValueOnce({
      status: "error",
      error: { code: "access_context_unavailable", message: "access sources unavailable" },
    })
    .mockResolvedValueOnce({
      status: "success",
      data: { sessionId: "session-2", item: firstItem, done: false },
    });

  const screen = renderBaseline();
  // Let the generated-discovery gate resolve to the legacy runner.
  await act(async () => {});
  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByTestId("baseline-access-context-unavailable")).toBeTruthy());
  expect(screen.queryByTestId("baseline-unavailable")).toBeNull();
  expectEmojiFree(screen.toJSON());

  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-access-context-retry"));
  });
  await waitFor(() => expect(screen.getByText("Which choice matches the picture?")).toBeTruthy());
  expect(baselineApi.startAdaptiveBaseline).toHaveBeenCalledTimes(2);
});

test("Baseline surfaces last_authorized_snapshot with expiresAt and applies reducedMotion independently from reducedAudio", async () => {
  baselineApi.startAdaptiveBaseline.mockResolvedValue({
    status: "success",
    data: {
      sessionId: "session-3",
      item: firstItem,
      done: false,
      accessContext: {
        availability: {
          state: "last_authorized_snapshot",
          expiresAt: "2026-11-23T12:00:00.000Z",
        },
        sensory: {
          reducedMotion: true,
          reducedAudio: false,
        },
      },
    },
  });

  const screen = renderBaseline();
  // Let the generated-discovery gate resolve to the legacy runner.
  await act(async () => {});
  await act(async () => {
    fireEvent.press(screen.getByTestId("baseline-start"));
  });
  await waitFor(() => expect(screen.getByTestId("baseline-access-snapshot-banner")).toBeTruthy());
  expect(screen.getByTestId("baseline-access-snapshot-banner")).toHaveTextContent(/2026-11-23T12:00:00.000Z/);
  expect(screen.getByTestId("baseline-reduced-motion")).toBeTruthy();
  expect(screen.queryByTestId("baseline-reduced-audio")).toBeNull();
  expectEmojiFree(screen.toJSON());
});
