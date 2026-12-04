import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * COPPA ordering (M06) on the production mobile wizard: the guardian consents
 * BEFORE the child's baseline responses are collected, as the web runner
 * does. A server COPPA_CONSENT_REQUIRED refusal opens the consent step —
 * never a "Try again" that can never succeed.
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
  return { ...actual, startAdaptiveBaseline: jest.fn() };
});
jest.mock("@/lib/api", () => ({
  ...jest.requireActual("@/lib/api"),
  getConsentStatus: jest.fn(),
  grantConsent: jest.fn(),
}));
// B14: the access check renders SERVER-typed mode states. These cases are
// about consent ordering and what start carries, so every mode is reported
// available (partner adult-confirmed) and the preference write succeeds.
jest.mock("@/lib/api/baseline-access-modes", () => {
  const actual = jest.requireActual("@/lib/api/baseline-access-modes");
  return { ...actual, getBaselineAccessModes: jest.fn(), saveBaselineAccessPreferences: jest.fn() };
});

import { Baseline } from "@mobile/screens/Baseline";
import * as baselineApi from "@/lib/api/baseline-new";
import * as api from "@/lib/api";
import * as accessApi from "@/lib/api/baseline-access-modes";

const startMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;
const consentStatusMock = api.getConsentStatus as unknown as jest.Mock;
const grantMock = api.grantConsent as unknown as jest.Mock;
const modesMock = accessApi.getBaselineAccessModes as unknown as jest.Mock;
const saveModesMock = accessApi.saveBaselineAccessPreferences as unknown as jest.Mock;
const available = (mode: string, extra: Record<string, unknown> = {}) => ({ mode, state: "available", reason: null, source: "device_default", retryable: false, required: false, ...extra });
const ALL_AVAILABLE = {
  status: "success",
  data: {
    contract: "baseline-access-states/1",
    learnerId: "l-ada",
    modes: [available("touch"), available("keyboard"), available("speech"), available("partner", { required: true, source: "primary_parent" }), available("aac", { required: true, source: "primary_parent" }), available("readAloud")],
    constructRestrictions: { source: "policy", restrictions: [] },
    preferences: null,
    preferencesVersion: 0,
    speech: null,
    evaluatedAt: "2026-11-08T00:00:00.000Z",
  },
};

const ITEM = {
  servedActivityId: "served-1",
  prompt: "Which one is bigger?",
  choices: [{ id: "c1", label: "The elephant" }, { id: "c2", label: "The mouse" }],
  surface: "choice",
  modalities: ["touch"],
  lightReading: true,
};
const RUN = { status: "success", data: { sessionId: "s-1", bank: { bankId: "b", bankVersion: "v1" }, item: ITEM, done: false } };
const status = (active: boolean) => ({ status: "success", data: { learnerId: "l-ada", active, thirdPartyAi: false } });

beforeEach(() => {
  jest.clearAllMocks();
  startMock.mockResolvedValue(RUN);
  grantMock.mockResolvedValue({ status: "success", data: { granted: true } });
  modesMock.mockResolvedValue(ALL_AVAILABLE);
  saveModesMock.mockResolvedValue({ status: "success", data: { contract: "baseline-access-states/1", learnerId: "l-ada", preferences: null, preferencesVersion: 1, previousVersion: 0 } });
});

describe("mobile baseline consent ordering", () => {
  it("asks for guardian consent before starting when none is on file", async () => {
    consentStatusMock.mockResolvedValue(status(false));
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await waitFor(() => expect(consentStatusMock).toHaveBeenCalledWith("l-ada"));

    fireEvent.press(screen.getByTestId("baseline-start"));
    expect(await screen.findByTestId("baseline-consent-grant")).toBeTruthy();
    expect(startMock).not.toHaveBeenCalled();
    // The ONE enrollment consent states the AI use above the agreement, and
    // the agreement still starts unchecked (owner decision 2026-12-03).
    expect(screen.getByTestId("baseline-consent-ai-disclosure")).toBeTruthy();
    expect(screen.getByText("Until Aivo's own models are qualified, a third-party AI provider runs these models. It receives the information about your child that is needed to create these lessons and assessments. Our list of subprocessors names this provider.")).toBeTruthy();
    expect(screen.getByTestId("baseline-consent-attest").props.accessibilityState.checked).toBe(false);

    fireEvent.press(screen.getByTestId("baseline-consent-attest"));
    fireEvent.press(screen.getByTestId("baseline-consent-grant"));

    await waitFor(() => expect(grantMock).toHaveBeenCalledWith("l-ada", undefined, "in_app_attestation", {
      scope: "ai_tutoring,data_processing,third_party_ai",
      evidenceRef: "mobile/onboarding/baseline#guardian-consent;policy-text=enrollment-ai-disclosure/2026-12-04",
    }));
    expect(grantMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));
    expect(grantMock.mock.invocationCallOrder[0]).toBeLessThan(startMock.mock.invocationCallOrder[0]!);
    expect(await screen.findByText(ITEM.prompt)).toBeTruthy();
  });

  it("can open directly at guardian consent", async () => {
    consentStatusMock.mockResolvedValue(status(false));
    render(
      <Baseline
        learnerId="l-ada"
        name="Ada"
        onOutcome={jest.fn()}
        initialPhase="guardianConsent"
      />,
    );
    expect(await screen.findByTestId("baseline-consent-attest")).toBeTruthy();
    expect(startMock).not.toHaveBeenCalled();
  });

  it("starts straight away when consent is already on file", async () => {
    consentStatusMock.mockResolvedValue(status(true));
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await waitFor(() => expect(consentStatusMock).toHaveBeenCalled());
    await waitFor(() => {
      fireEvent.press(screen.getByTestId("baseline-start"));
      expect(startMock).toHaveBeenCalled();
    });
    expect(grantMock).not.toHaveBeenCalled();
  });

  it("turns a server COPPA_CONSENT_REQUIRED refusal into the consent step, not Try again", async () => {
    consentStatusMock.mockResolvedValue(status(true));
    startMock.mockResolvedValueOnce({
      status: "error",
      error: { code: "COPPA_CONSENT_REQUIRED", message: "consent required" },
    });
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await waitFor(() => expect(consentStatusMock).toHaveBeenCalled());
    await waitFor(() => {
      fireEvent.press(screen.getByTestId("baseline-start"));
      expect(startMock).toHaveBeenCalled();
    });

    expect(await screen.findByTestId("baseline-consent-grant")).toBeTruthy();
    expect(screen.queryByTestId("baseline-unavailable")).toBeNull();
  });

  it("lets the parent leave without consenting, with nothing collected", async () => {
    consentStatusMock.mockResolvedValue(status(false));
    const onComplete = jest.fn();
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={onComplete} />);
    await waitFor(() => expect(consentStatusMock).toHaveBeenCalled());
    fireEvent.press(screen.getByTestId("baseline-start"));
    fireEvent.press(await screen.findByTestId("baseline-consent-not-now"));
    expect(onComplete).toHaveBeenCalledWith({ kind: "consentDeclined", learnerId: "l-ada" });
    expect(startMock).not.toHaveBeenCalled();
    expect(grantMock).not.toHaveBeenCalled();
  });
});

describe("mobile baseline access check (FD-1, web parity)", () => {
  it("sends the learner's chosen response mode and read-aloud setting on start", async () => {
    consentStatusMock.mockResolvedValue(status(true));
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await waitFor(() => expect(consentStatusMock).toHaveBeenCalled());
    // The chips render once the server has typed each mode's state.
    fireEvent.press(await screen.findByTestId("baseline-access-partner"));
    fireEvent.press(screen.getByTestId("baseline-read-aloud-always"));
    await waitFor(() => {
      fireEvent.press(screen.getByTestId("baseline-start"));
      expect(startMock).toHaveBeenCalled();
    });
    expect(startMock).toHaveBeenCalledWith("l-ada", {
      accessPreferences: { responseMode: "partner", readAloud: "always" },
    });
  });

  it("never invents a response mode the learner didn't choose", async () => {
    consentStatusMock.mockResolvedValue(status(true));
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await waitFor(() => expect(consentStatusMock).toHaveBeenCalled());
    await waitFor(() => {
      fireEvent.press(screen.getByTestId("baseline-start"));
      expect(startMock).toHaveBeenCalled();
    });
    expect(startMock).toHaveBeenCalledWith("l-ada", { accessPreferences: { readAloud: "onRequest" } });
  });
});
