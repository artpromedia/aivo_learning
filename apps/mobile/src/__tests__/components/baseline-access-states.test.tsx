import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * B14 — the mobile baseline access check renders each SERVER-typed state and
 * never pretends:
 *   available            selectable (required → "set up by your grown-ups");
 *   requires_permission  speech asks the device for the microphone; a denial
 *                        is an explicit state and speech stays unselected
 *                        (no silent fall back to typing labelled "speech");
 *   pending_review       disabled with the adult-confirmation reason;
 *   unavailable          disabled with the reason; a retry re-asks the server
 *                        when it said the state can change;
 *   stale_version        a write echoing an old version reloads the live
 *                        choice and says so; the version advances after a save;
 *   mode_not_available   a start refusal returns to the check with the reason;
 *   construct_restricted an item the server marked is not read aloud silently.
 */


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
jest.mock("@mobile/speak", () => ({
  ...jest.requireActual("@mobile/speak"),
  speak: jest.fn(),
  stopSpeaking: jest.fn(),
}));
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

import { Baseline } from "@mobile/screens/Baseline";
import * as baselineApi from "@/lib/api/baseline-new";
import * as accessApi from "@/lib/api/baseline-access-modes";
import * as mic from "@mobile/lib/microphonePermission";
import * as speech from "@mobile/speak";

const startMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;
const modesMock = accessApi.getBaselineAccessModes as unknown as jest.Mock;
const saveMock = accessApi.saveBaselineAccessPreferences as unknown as jest.Mock;
const requestMicMock = mic.requestMicrophonePermission as unknown as jest.Mock;
const respondMock = baselineApi.respondAdaptiveBaseline as unknown as jest.Mock;
const speakMock = speech.speak as unknown as jest.Mock;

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
});

async function renderIntro() {
  render(<Baseline learnerId="l-ada" name="Ada" onComplete={jest.fn()} />);
  await waitFor(() => expect(modesMock).toHaveBeenCalledWith("l-ada"));
  await screen.findByTestId("baseline-access-touch");
}

describe("mobile baseline access check — typed states", () => {
  it("renders every state: available, requires_permission, pending_review, unavailable (retryable), construct note", async () => {
    await renderIntro();
    expect(screen.getByTestId("baseline-access-touch").props.accessibilityState.disabled).toBe(false);
    expect(screen.getByTestId("baseline-access-keyboard").props.accessibilityState.disabled).toBe(false);
    // speech: enabled (it asks for the microphone) and labelled as needing it
    const speech = screen.getByTestId("baseline-access-speech");
    expect(speech.props.accessibilityState.disabled).toBe(false);
    expect(screen.getByText("Needs the microphone")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-speech-permission")).toBeTruthy();
    // partner: pending an adult's confirmation → disabled with the reason
    const partner = screen.getByTestId("baseline-access-partner-pending_review");
    expect(partner.props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText("A grown-up needs to confirm this")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-pending-note")).toBeTruthy();
    // aac: unavailable, retryable → disabled, retry offered
    expect(screen.getByTestId("baseline-access-aac-unavailable").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText("This way isn't working right now. You can try again in a moment.")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-retry")).toBeTruthy();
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
    await renderIntro();
    modesMock.mockResolvedValueOnce({
      status: "success",
      data: modesResult({ modes: MODES.map((m) => (m.mode === "aac" ? available("aac", { required: true, source: "approved_revision" }) : m)), preferencesVersion: 2 }),
    });
    fireEvent.press(screen.getByTestId("baseline-access-retry"));
    await screen.findByTestId("baseline-access-aac");
    expect(modesMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Your grown-ups set this up for you")).toBeTruthy();
    fireEvent.press(screen.getByTestId("baseline-access-aac"));
    await waitFor(() => expect(saveMock).toHaveBeenCalledWith("l-ada", expect.objectContaining({ responseMode: "aac", expectedVersion: 2 })));
  });

  it("speech: a granted microphone selects speech and attests the grant on save and start", async () => {
    requestMicMock.mockResolvedValue("granted");
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-access-speech"));
    await waitFor(() => expect(requestMicMock).toHaveBeenCalled());
    await waitFor(() => expect(saveMock).toHaveBeenCalledWith("l-ada", expect.objectContaining({ responseMode: "speech", microphonePermission: "granted", expectedVersion: 0 })));
    expect(screen.getByText("Microphone ready")).toBeTruthy();
    expect(screen.queryByTestId("baseline-access-speech-denied")).toBeNull();
    fireEvent.press(screen.getByTestId("baseline-start"));
    await waitFor(() => expect(startMock).toHaveBeenCalled());
    expect(startMock.mock.calls[0][1].accessPreferences).toEqual(expect.objectContaining({ responseMode: "speech", microphonePermission: "granted" }));
  });

  it("speech: a denied microphone is an explicit state — speech stays unselected and start never claims it", async () => {
    requestMicMock.mockResolvedValue("denied");
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-access-speech"));
    expect(await screen.findByTestId("baseline-access-speech-denied")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-speech").props.accessibilityState.checked).toBe(false);
    expect(saveMock).not.toHaveBeenCalledWith("l-ada", expect.objectContaining({ responseMode: "speech" }));
    fireEvent.press(screen.getByTestId("baseline-start"));
    await waitFor(() => expect(startMock).toHaveBeenCalled());
    expect(startMock.mock.calls[0][1].accessPreferences.responseMode).toBeUndefined();
    expect(startMock.mock.calls[0][1].accessPreferences.microphonePermission).toBeUndefined();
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
    modesMock.mockResolvedValueOnce({ status: "success", data: modesResult({ preferencesVersion: 7, preferences: { responseMode: "keyboard", readAloud: "off", updatedAt: null } }) });
    fireEvent.press(screen.getByTestId("baseline-read-aloud-off"));
    expect(await screen.findByTestId("baseline-access-notice")).toBeTruthy();
    expect(screen.getByText(/changed on another device/)).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("baseline-access-keyboard").props.accessibilityState.checked).toBe(true));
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

  it("when the state check itself fails, touch/keyboard stay usable, the others are not claimed, and a retry is offered", async () => {
    modesMock.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down", ref: "r" } });
    render(<Baseline learnerId="l-ada" name="Ada" onComplete={jest.fn()} />);
    expect(await screen.findByTestId("baseline-access-unavailable")).toBeTruthy();
    expect(screen.getByTestId("baseline-access-touch").props.accessibilityState.disabled).toBe(false);
    expect(screen.getByTestId("baseline-access-speech-unavailable").props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId("baseline-access-partner-unavailable").props.accessibilityState.disabled).toBe(true);
    fireEvent.press(screen.getByTestId("baseline-access-retry"));
    await screen.findByTestId("baseline-access-partner-pending_review");
    expect(modesMock).toHaveBeenCalledTimes(2);
  });

  it("an item the server marked construct_restricted shows the read-aloud suppression note", async () => {
    startMock.mockResolvedValue({ status: "success", data: { ...RUN.data, item: { ...ITEM, area: "letter_sounds", readAloudSuppressed: "construct_restricted", readAloudConstruct: "letter_sounds" } } });
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-start"));
    expect(await screen.findByText(ITEM.prompt)).toBeTruthy();
    expect(screen.getByTestId("baseline-read-aloud-suppressed")).toBeTruthy();
  });

  it("each choice is a button that answers at once; its speaker reads the label and never answers", async () => {
    respondMock.mockReturnValue(new Promise(() => {}));
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-start"));
    expect(await screen.findByText(ITEM.prompt)).toBeTruthy();

    const choice = screen.getByTestId("baseline-choice-c1");
    // No selected-but-unconfirmed state exists on mobile, so no radio role.
    expect(choice.props.accessibilityRole).toBe("button");
    expect(choice.props.accessibilityLabel).toBe("The elephant");

    fireEvent.press(screen.getByTestId("baseline-choice-speak-c1"));
    expect(speakMock).toHaveBeenLastCalledWith("The elephant");
    expect(respondMock).not.toHaveBeenCalled();

    fireEvent.press(choice);
    await waitFor(() => expect(respondMock).toHaveBeenCalledTimes(1));
    expect(respondMock.mock.calls[0][3]).toBe("c1");
  });

  it("a decoding item offers no speaker beside its choices", async () => {
    startMock.mockResolvedValue({ status: "success", data: { ...RUN.data, item: { ...ITEM, area: "letter_sounds", readAloudSuppressed: "construct_restricted", readAloudConstruct: "letter_sounds" } } });
    await renderIntro();
    fireEvent.press(screen.getByTestId("baseline-start"));
    expect(await screen.findByText(ITEM.prompt)).toBeTruthy();
    expect(screen.getByTestId("baseline-choice-c1")).toBeTruthy();
    expect(screen.queryByTestId("baseline-choice-speak-c1")).toBeNull();
    expect(screen.queryByTestId("baseline-choice-speak-c2")).toBeNull();
  });
});
