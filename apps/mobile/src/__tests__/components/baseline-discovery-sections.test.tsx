import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * Four-area Discovery on mobile (maps/P01.md step 7): the Baseline screen shows
 * the learner-facing per-area progress strip (coverage STATES only, no grades),
 * offers a calm break at a section boundary, and "Finish later" durably PAUSES
 * the bundle server-side (never scored) before handing control back to
 * onboarding. Only the network calls are mocked; the real screen logic runs.
 */
const learnerId = "l-disc";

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
    pauseAdaptiveBaseline: jest.fn(),
  };
});
jest.mock("@/lib/api/profile-revisions", () => ({ listProfileRevisions: jest.fn() }));

import { Baseline } from "@mobile/screens/Baseline";
import * as baselineApi from "@/lib/api/baseline-new";

const startMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;
const respondMock = baselineApi.respondAdaptiveBaseline as unknown as jest.Mock;
const pauseMock = baselineApi.pauseAdaptiveBaseline as unknown as jest.Mock;

const ITEM = (section: string) => ({
  servedActivityId: `served-${section}`,
  prompt: "Pick one",
  choices: [
    { id: "c1", label: "First" },
    { id: "c2", label: "Second" },
  ],
  surface: "choice",
  modalities: ["touch"],
  lightReading: true,
  section,
});

const coverage = (status: string) => ({
  bundleId: "b1",
  coverageBlueprintVersion: "discovery-coverage/1",
  coverageBlueprintHash: "sha256:abc",
  status,
  resumable: true,
  breaksTaken: 0,
  basis: "persisted",
  areas: [
    { key: "math", state: "assessing", reason: "section_active", itemsIndependent: 1, itemsNeeded: 4 },
    {
      key: "ela",
      state: "not_started",
      reason: "section_pending",
      itemsIndependent: 0,
      itemsNeeded: 8,
      subdomains: [
        { key: "reading", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 4 },
        { key: "writing", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 4 },
      ],
    },
    { key: "speech", state: "unsupported", reason: "no_reviewed_speech_tasks", itemsIndependent: 0, itemsNeeded: 0 },
    { key: "sel", state: "not_started", reason: "section_pending", itemsIndependent: 0, itemsNeeded: 4 },
  ],
  evaluatedAt: "2026-09-25T00:00:00.000Z",
});

beforeEach(() => {
  startMock.mockReset();
  respondMock.mockReset();
  pauseMock.mockReset();
});

function renderBaseline(onComplete = jest.fn()) {
  render(<Baseline learnerId={learnerId} name="Ada" onOutcome={onComplete} />);
  return onComplete;
}

test("renders the four-area progress strip on start", async () => {
  startMock.mockResolvedValue({
    status: "success",
    data: { sessionId: "s1", bank: { bankId: "b", bankVersion: "v2.0.0" }, item: ITEM("math"), done: false, discovery: coverage("in_progress") },
  });
  renderBaseline();
  fireEvent.press(await screen.findByText(/Start .*discovery/i));
  // The four friendly area labels render (coverage states only, no grades).
  await waitFor(() => expect(screen.getByText("Numbers")).toBeTruthy());
  expect(screen.getByText("Words")).toBeTruthy();
  expect(screen.getByText("Talking")).toBeTruthy();
  expect(screen.getByText("Feelings")).toBeTruthy();
});

test("a section boundary offers a break; Finish later pauses the bundle and advances", async () => {
  startMock.mockResolvedValue({
    status: "success",
    data: { sessionId: "s1", bank: { bankId: "b", bankVersion: "v2.0.0" }, item: ITEM("math"), done: false, discovery: coverage("in_progress") },
  });
  respondMock.mockResolvedValue({
    status: "success",
    data: { item: ITEM("ela"), done: false, itemsAnswered: 4, phase: "independent", sectionCompleted: true, offerBreak: true, discovery: coverage("in_progress") },
  });
  pauseMock.mockResolvedValue({ status: "success", data: { sessionId: "s1", paused: true, breaksTaken: 1, discovery: coverage("paused") } });
  const onComplete = renderBaseline();
  fireEvent.press(await screen.findByText(/Start .*discovery/i));
  await waitFor(() => expect(screen.getByText("First")).toBeTruthy());
  fireEvent.press(screen.getByText("First"));
  // The break overlay appears at the section boundary.
  await waitFor(() => expect(screen.getByTestId("baseline-break")).toBeTruthy());
  fireEvent.press(screen.getByTestId("baseline-break-finish-later"));
  await waitFor(() => expect(pauseMock).toHaveBeenCalledWith(learnerId, "s1", "finish_later"));
  await waitFor(() =>
    expect(onComplete).toHaveBeenCalledWith({ kind: "savedForLater", learnerId, sessionId: "s1", pause: "server_paused" }),
  );
});

test("Keep going dismisses the break and shows the next item", async () => {
  startMock.mockResolvedValue({
    status: "success",
    data: { sessionId: "s1", bank: { bankId: "b", bankVersion: "v2.0.0" }, item: ITEM("math"), done: false, discovery: coverage("in_progress") },
  });
  respondMock.mockResolvedValue({
    status: "success",
    data: { item: ITEM("ela"), done: false, itemsAnswered: 4, phase: "independent", sectionCompleted: true, offerBreak: true, discovery: coverage("in_progress") },
  });
  renderBaseline();
  fireEvent.press(await screen.findByText(/Start .*discovery/i));
  await waitFor(() => expect(screen.getByText("First")).toBeTruthy());
  fireEvent.press(screen.getByText("First"));
  await waitFor(() => expect(screen.getByTestId("baseline-break")).toBeTruthy());
  fireEvent.press(screen.getByTestId("baseline-break-keep"));
  // Back to the item run (the break overlay is gone).
  await waitFor(() => expect(screen.queryByTestId("baseline-break")).toBeNull());
  expect(screen.getByText("First")).toBeTruthy();
});
