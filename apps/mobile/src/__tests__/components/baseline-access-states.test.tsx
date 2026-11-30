import * as React from "react";
import { Platform } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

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

jest.mock("@/lib/api/baseline-new", () => {
  const actual = jest.requireActual("@/lib/api/baseline-new");
  return { ...actual, startAdaptiveBaseline: jest.fn(), respondAdaptiveBaseline: jest.fn() };
});
jest.mock("@/lib/api/baseline-access-modes", () => {
  const actual = jest.requireActual("@/lib/api/baseline-access-modes");
  return { ...actual, getBaselineAccessModes: jest.fn(), saveBaselineAccessPreferences: jest.fn() };
});
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  getConsentStatus: jest.fn().mockResolvedValue({ status: "success", data: { learnerId: "l-ada", active: true, thirdPartyAi: false } }),
  grantConsent: jest.fn(),
}));
jest.mock("@mobile/lib/microphonePermission", () => ({
  getMicrophonePermission: jest.fn(),
  requestMicrophonePermission: jest.fn(),
}));
jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

import { Baseline } from "@mobile/screens/Baseline";
import * as baselineApi from "@/lib/api/baseline-new";
import * as accessApi from "@/lib/api/baseline-access-modes";
import * as mic from "@mobile/lib/microphonePermission";
import { speak, stopSpeaking } from "@mobile/speak";

const startMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;
const respondMock = baselineApi.respondAdaptiveBaseline as unknown as jest.Mock;
const modesMock = accessApi.getBaselineAccessModes as unknown as jest.Mock;
const saveMock = accessApi.saveBaselineAccessPreferences as unknown as jest.Mock;
const requestMicMock = mic.requestMicrophonePermission as unknown as jest.Mock;

type Mode = accessApi.AccessModeStatus;
const available = (mode: Mode["mode"], extra: Partial<Mode> = {}): Mode => ({ mode, state: "available", reason: null, source: "device_default", retryable: false, required: false, ...extra });

const MODES: Mode[] = [
  available("touch"),
  available("keyboard"),
  { mode: "speech", state: "requires_permission", reason: "microphone_permission", source: "speech_eval_capability", retryable: false, required: false, permission: "microphone", recovery: { action: "grant_microphone_permission" } },
  { mode: "partner", state: "pending_review", reason: "adult_confirmation_required", source: "adult_review", retryable: false, required: false, recovery: { action: "adult_confirm_access_profile", revisionId: null } },
  { mode: "aac", state: "unavailable", reason: "speech_service_unreachable", source: "speech_eval_capability", retryable: true, required: false, recovery: { action: "retry" } },
  available("readAloud", { required: true, source: "iep_official" }),
];

const modesResult = (overrides: Partial<accessApi.BaselineAccessModesResult> = {}): accessApi.BaselineAccessModesResult => ({
  contract: "baseline-access-states/1",
  learnerId: "l-ada",
  modes: MODES,
  constructRestrictions: { source: "bank", restrictions: [{ construct: "letter_sounds", refuses: ["readAloud"], reason: "construct_measures_decoding", itemCount: 3 }] },
  preferences: null,
  preferencesVersion: 0,
  speech: { language: "en-US", reachable: true, configured: true, mode: "live" },
  evaluatedAt: "2026-11-08T00:00:00.000Z",
  ...overrides,
});

const ITEM = {
  servedActivityId: "served-1",
  servedItemId: "served-item-1",
  prompt: "Which one is bigger?",
  choices: [{ id: "c1", label: "The elephant" }, { id: "c2", label: "The mouse" }],
  surface: "choice",
  modalities: ["touch"],
  lightReading: true,
};
const RUN = { status: "success", data: { sessionId: "s-1", bank: { bankId: "b", bankVersion: "v1" }, item: ITEM, done: false } };

beforeEach(() => {
  jest.clearAllMocks();
  modesMock.mockResolvedValue({ status: "success", data: modesResult() });
  saveMock.mockImplementation(async (_learnerId: string, input: { expectedVersion: number }) => ({
    status: "success",
    data: { contract: "baseline-access-states/1", learnerId: "l-ada", preferences: { responseMode: "touch", readAloud: "onRequest", updatedAt: null }, preferencesVersion: input.expectedVersion + 1, previousVersion: input.expectedVersion },
  }));
  startMock.mockResolvedValue(RUN);
  respondMock.mockResolvedValue({
    status: "success",
    data: { item: { ...ITEM, servedItemId: "served-item-2" }, done: false, itemsAnswered: 1 },
  });
});

afterEach(() => jest.restoreAllMocks());

async function renderIntro() {
  render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
  await screen.findByTestId("baseline-access-touch");
  await waitFor(() => expect(screen.queryByTestId("baseline-access-loading")).toBeNull());
}

async function startItem(readAloud?: "always" | "off") {
  await renderIntro();
  if (readAloud) fireEvent.press(screen.getByTestId(`baseline-read-aloud-${readAloud}`));
  fireEvent.press(screen.getByTestId("baseline-start"));
  await screen.findByText(ITEM.prompt);
}

describe("mobile baseline access check — typed states", () => {
  it("shows supported server states and explains locally unavailable modes", async () => {
    await renderIntro();
    expect(screen.getByTestId("baseline-access-touch").props.accessibilityState.disabled).toBe(false);
    expect(screen.getByTestId("baseline-access-keyboard-unavailable").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("baseline-access-speech-unavailable").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(/Tap your choice, or have a helper tap/)).toBeTruthy();
    const partner = screen.getByTestId("baseline-access-partner-pending_review");
    expect(partner.props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText("A grown-up needs to confirm this")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-pending-note")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-aac-unavailable").props.accessibilityState.disabled).toBe(true);
    expect(screen.queryByTestId("baseline-access-retry")).toBeNull();
    // read-aloud restricted constructs exist → the honest note (read-aloud defaults to onRequest)
    expect(screen.getByTestId("baseline-access-construct-note")).toBeTruthy();
    fireEvent.press(screen.getByTestId("baseline-read-aloud-off"));
    await waitFor(() => expect(screen.queryByTestId("baseline-access-construct-note")).toBeNull());
  });

  it("a disabled mode cannot be selected and is never sent to start", async () => {
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-access-partner-pending_review"));
    fireEvent.press(screen.getByTestId("baseline-access-aac-unavailable"));
    fireEvent.press(screen.getByTestId("baseline-start"));
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));
    const sent = startMock.mock.calls[0][1].accessPreferences;
    expect(sent.responseMode).toBeUndefined();
    expect(saveMock).not.toHaveBeenCalledWith("l-ada", expect.objectContaining({ responseMode: "partner" }));
  });

  it("retry re-asks the server and renders the new states", async () => {
    modesMock.mockResolvedValueOnce({
      status: "success",
      data: modesResult({ modes: MODES.map((m) => (m.mode === "partner" ? { ...m, state: "unavailable", retryable: true } : m)) }),
    });
    await renderIntro();
    modesMock.mockResolvedValueOnce({
      status: "success",
      data: modesResult({ modes: MODES.map((m) => (m.mode === "partner" ? available("partner", { required: true, source: "approved_revision" }) : m)), preferencesVersion: 2 }),
    });
    fireEvent.press(screen.getByTestId("baseline-access-retry"));
    await screen.findByTestId("baseline-access-partner");
    expect(modesMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Your grown-ups set this up for you")).toBeTruthy();
    fireEvent.press(screen.getByTestId("baseline-access-partner"));
    await waitFor(() => expect(saveMock).toHaveBeenCalledWith("l-ada", expect.objectContaining({ responseMode: "partner", expectedVersion: 2 })));
  });

  it.each(["ios", "android"] as const)("starts on %s without asking for a microphone or restoring a saved speech mode", async (platform) => {
    jest.replaceProperty(Platform, "OS", platform);
    requestMicMock.mockResolvedValue("denied");
    modesMock.mockResolvedValue({
      status: "success",
      data: modesResult({
        // Even a server that reports speech fully available cannot enable capture here.
        modes: platform === "ios" ? MODES.map((m) => m.mode === "speech" ? available("speech") : m) : MODES,
        preferences: { responseMode: "speech", readAloud: "onRequest", updatedAt: null },
      }),
    });
    await renderIntro();
    const speech = screen.getByTestId("baseline-access-speech-unavailable");
    expect(speech.props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    fireEvent.press(speech);
    fireEvent.press(screen.getByTestId("baseline-start"));
    expect(await screen.findByText(ITEM.prompt)).toBeTruthy();
    expect(requestMicMock).not.toHaveBeenCalled();
    expect(saveMock).not.toHaveBeenCalled();
    expect(startMock.mock.calls[0][1].accessPreferences).toEqual({ readAloud: "onRequest" });
  });

  it("preserves keyboard activation for the web build", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-access-keyboard"));
    fireEvent.press(screen.getByTestId("baseline-start"));
    await screen.findByText(ITEM.prompt);
    expect(startMock.mock.calls[0][1].accessPreferences.responseMode).toBe("keyboard");
  });

  it("writes echo the version read, advance it after a save, and a stale version reloads the live choice with a notice", async () => {
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-access-touch"));
    await waitFor(() => expect(saveMock).toHaveBeenCalledWith("l-ada", expect.objectContaining({ responseMode: "touch", expectedVersion: 0 })));
    // Second write carries the advanced version (1), not the one first read (0).
    fireEvent.press(screen.getByTestId("baseline-read-aloud-always"));
    await waitFor(() => expect(saveMock).toHaveBeenLastCalledWith("l-ada", expect.objectContaining({ readAloud: "always", expectedVersion: 1 })));
    // Someone else wrote meanwhile: the server says stale with the live version.
    saveMock.mockResolvedValueOnce({ status: "error", error: { code: "stale_version", message: "stale", ref: "x", details: { currentVersion: 7, retryable: true } } });
    modesMock.mockResolvedValueOnce({ status: "success", data: modesResult({ preferencesVersion: 7, preferences: { responseMode: "aac", readAloud: "off", updatedAt: null }, modes: MODES.map((m) => m.mode === "aac" ? available("aac", { required: true }) : m) }) });
    fireEvent.press(screen.getByTestId("baseline-read-aloud-off"));
    expect(await screen.findByTestId("baseline-access-notice")).toBeTruthy();
    expect(screen.getByText(/changed on another device/)).toBeTruthy();
    expect(screen.getByTestId("baseline-access-touch").props.accessibilityState.checked).toBe(false);
    expect(screen.getByTestId("baseline-access-aac-unavailable").props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    // The next write echoes the reloaded version.
    fireEvent.press(screen.getByTestId("baseline-read-aloud-onRequest"));
    await waitFor(() => expect(saveMock).toHaveBeenLastCalledWith("l-ada", expect.objectContaining({ readAloud: "onRequest", expectedVersion: 7 })));
  });

  it("a start refused with mode_not_available returns to the access check with the typed reason, not a generic error", async () => {
    await renderIntro();
    startMock.mockResolvedValueOnce({ status: "error", error: { code: "mode_not_available", message: "x", ref: "r", details: { state: "pending_review", reason: "adult_confirmation_required" } } });
    fireEvent.press(screen.getByTestId("baseline-start"));
    expect(await screen.findByTestId("baseline-access-start-notice")).toBeTruthy();
    expect(screen.queryByTestId("baseline-unavailable")).toBeNull();
    expect(screen.getByTestId("baseline-start")).toBeTruthy();
  });

  it("keeps tapping available when the state check fails and offers a retry", async () => {
    modesMock.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down", ref: "r" } });
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    expect(await screen.findByTestId("baseline-access-unavailable")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-touch").props.accessibilityState.disabled).toBe(false);
    expect(screen.getByTestId("baseline-access-speech-unavailable").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("baseline-access-partner-unavailable").props.accessibilityState.disabled).toBe(true);
    fireEvent.press(screen.getByTestId("baseline-access-retry"));
    await screen.findByTestId("baseline-access-partner-pending_review");
    expect(modesMock).toHaveBeenCalledTimes(2);
  });

});

describe.each(["ios", "android"] as const)("%s baseline narration", (platform) => {
  beforeEach(() => {
    jest.replaceProperty(Platform, "OS", platform);
  });

  it("reads individual choices without selecting or submitting an answer", async () => {
    await startItem();
    expect(speak).not.toHaveBeenCalled();
    fireEvent.press(screen.getByRole("button", { name: "Hear the answer The mouse" }));
    expect(speak).toHaveBeenLastCalledWith("The mouse");
    fireEvent.press(screen.getByTestId("baseline-read-aloud"));
    expect(speak).toHaveBeenLastCalledWith(ITEM.prompt);
    expect(respondMock).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole("button", { name: "The elephant" }));
    await waitFor(() => expect(respondMock).toHaveBeenCalledTimes(1));
    expect(respondMock.mock.calls[0].slice(0, 4)).toEqual(["l-ada", "s-1", "served-1", "c1"]);
    expect(stopSpeaking).toHaveBeenCalled();
  });

  it.each([
    { area: "letter_sounds" },
    { area: "counting", readAloudSuppressed: "construct_restricted", readAloudConstruct: "letter_sounds" },
  ])("blocks prompt and choice narration for the restricted serving %j", async (restriction) => {
    startMock.mockResolvedValue({ status: "success", data: { ...RUN.data, item: { ...ITEM, ...restriction } } });
    await startItem("always");
    expect(screen.getByTestId("baseline-read-aloud-suppressed")).toBeTruthy();
    expect(screen.queryByTestId("baseline-read-aloud")).toBeNull();
    expect(screen.queryByTestId("baseline-read-choice-c1")).toBeNull();
    expect(speak).not.toHaveBeenCalled();
  });

  it("keeps reduced audio quiet until the learner requests narration", async () => {
    startMock.mockResolvedValue({ status: "success", data: { ...RUN.data, accessContext: { sensory: { reducedAudio: true } } } });
    await startItem("always");
    expect(screen.getByTestId("baseline-reduced-audio")).toBeTruthy();
    expect(speak).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("baseline-read-choice-c1"));
    expect(speak).toHaveBeenCalledWith("The elephant");
  });

  it("automatically narrates the prompt for always when audio is unrestricted", async () => {
    await startItem("always");
    expect(speak).toHaveBeenCalledWith(ITEM.prompt);
  });

  it("hides narration controls when read-aloud is off", async () => {
    await startItem("off");
    expect(screen.queryByTestId("baseline-read-aloud")).toBeNull();
    expect(screen.queryByTestId("baseline-read-choice-c1")).toBeNull();
    expect(speak).not.toHaveBeenCalled();
  });
});
