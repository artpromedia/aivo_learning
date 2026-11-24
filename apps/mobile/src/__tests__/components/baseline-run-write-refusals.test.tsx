import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * A run write the server refuses for a reason that is a STATE, not an error.
 *
 * The runner sent only a /start consent refusal to the consent step. Once a
 * run was under way, every refusal on an answer fell through to the generic
 * "something went wrong" card: a guardian who withdrew consent mid-run saw a
 * broken service, and a learner was offered "Try again" for something only a
 * grown-up can change. A learner session was also shown the guardian's
 * consent form on /start.
 *
 * Pinned:
 *   - consent refused on an answer: an adult gets the consent step, a learner
 *     session gets the neutral waiting screen with no reason;
 *   - consent refused on /start in a learner session: the waiting screen,
 *     never the consent form;
 *   - consent refused at finalize: the consent step, not a finalize failure;
 *   - `baseline_awaiting_finalization` on an answer: finalize THAT session;
 *   - `baseline_session_state_conflict` on an answer: re-read the run through
 *     /start and carry on from what it serves;
 *   - every answer carries one operation id per serving, reused on a retry.
 *
 * The real classifier and relabelling run; only the network calls are mocked.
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
  listProfileRevisions: jest.fn().mockResolvedValue({ status: "success", data: [] }),
}));

import { Baseline } from "@mobile/screens/Baseline";
import * as baselineApi from "@/lib/api/baseline-new";

const startMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;
const respondMock = baselineApi.respondAdaptiveBaseline as unknown as jest.Mock;
const finalizeMock = baselineApi.finalizeAdaptiveBaseline as unknown as jest.Mock;
const { relabelRunWriteError } = jest.requireActual("@/lib/api/baseline-new") as typeof baselineApi;

const ITEM = {
  servedActivityId: "served-1",
  servedItemId: "instance-1",
  prompt: "Which one is bigger?",
  choices: [
    { id: "c1", label: "The elephant" },
    { id: "c2", label: "The mouse" },
  ],
  surface: "choice",
  modalities: ["touch"],
  lightReading: true,
};
const NEXT_ITEM = { ...ITEM, servedActivityId: "served-2", servedItemId: "instance-2", prompt: "Which one is smaller?" };
const RUN = { status: "success", data: { sessionId: "sess-1", bank: { bankId: "b", bankVersion: "v1" }, item: ITEM, done: false } };

/** A refusal exactly as the transport hands it over: generic code, the server's body in `details`. */
const refused = (details: Record<string, unknown>) =>
  relabelRunWriteError({ status: "error", error: { code: "SVC_409", message: "refused", details } } as never);
/** The service's own refusal after a withdrawal mid-run. */
const SERVICE_CONSENT = refused({
  error: "guardian_consent_required",
  code: "guardian_consent_required",
  action: "record_consent",
  retryable: false,
  state: "parked",
  sessionId: "sess-1",
  responsesPreserved: true,
});
/** The BFF's gate answers first when its own ledger has no consent. */
const BFF_CONSENT = refused({ status: "error", error: { code: "COPPA_CONSENT_REQUIRED", action: "record_consent", retryable: false } });

async function reachTheItem() {
  fireEvent.press(await screen.findByText(/Start .*discovery/i));
  await waitFor(() => expect(screen.getByText(ITEM.prompt)).toBeTruthy());
}

beforeEach(() => {
  jest.clearAllMocks();
  startMock.mockResolvedValue(RUN);
});

describe("native Discovery runner: refusals that are states", () => {
  it.each([
    ["the service's guardian_consent_required", SERVICE_CONSENT],
    ["the BFF's COPPA_CONSENT_REQUIRED", BFF_CONSENT],
  ])("an adult whose answer is refused with %s gets the consent step, not the error card", async (_label, refusal) => {
    respondMock.mockResolvedValue(refusal);
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await reachTheItem();
    fireEvent.press(screen.getByText("The elephant"));

    expect(await screen.findByTestId("baseline-consent-grant")).toBeTruthy();
    expect(screen.queryByTestId("baseline-unavailable")).toBeNull();
    expect(finalizeMock).not.toHaveBeenCalled();
  });

  it("a learner session whose answer is refused for consent gets the neutral waiting screen and no reason", async () => {
    respondMock.mockResolvedValue(SERVICE_CONSENT);
    render(<Baseline learnerId="l-ada" name="Ada" audience="learner" onOutcome={jest.fn()} />);
    await reachTheItem();
    fireEvent.press(screen.getByText("The elephant"));

    expect(await screen.findByTestId("baseline-prerequisite-waiting")).toBeTruthy();
    // The consent form is not the learner's to see or to answer.
    expect(screen.queryByTestId("baseline-consent-grant")).toBeNull();
    expect(screen.queryByTestId("baseline-unavailable")).toBeNull();
  });

  it("a learner session refused for consent on start gets the waiting screen, never the consent form", async () => {
    startMock.mockResolvedValue(BFF_CONSENT);
    render(<Baseline learnerId="l-ada" name="Ada" audience="learner" onOutcome={jest.fn()} />);
    fireEvent.press(await screen.findByText(/Start .*discovery/i));

    expect(await screen.findByTestId("baseline-prerequisite-waiting")).toBeTruthy();
    expect(screen.queryByTestId("baseline-consent-grant")).toBeNull();
  });

  it("consent refused at finalize is the consent step, not a finalize failure", async () => {
    respondMock.mockResolvedValue({ status: "success", data: { item: null, done: true, itemsAnswered: 1, phase: "done", awaitingFinalization: true } });
    finalizeMock.mockResolvedValue(SERVICE_CONSENT);
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await reachTheItem();
    fireEvent.press(screen.getByText("The elephant"));

    expect(await screen.findByTestId("baseline-consent-grant")).toBeTruthy();
    expect(finalizeMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("baseline-finalize-unavailable")).toBeNull();
  });

  it("an answer refused because every answer is already saved finalizes that session", async () => {
    respondMock.mockResolvedValue(
      refused({ error: "Session already completed", code: "baseline_awaiting_finalization", action: "finalize", retryable: false, sessionId: "sess-1" }),
    );
    finalizeMock.mockResolvedValue({
      status: "success",
      data: { learnerId: "l-ada", thetaPlacement: 0, subjectThetas: null, itemsAdministered: 1, adaptiveProfileId: "lap-1", adaptiveProfileVersion: 2, sessionId: "sess-1", revisionMatchesSession: true },
    });
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await reachTheItem();
    fireEvent.press(screen.getByText("The elephant"));

    await waitFor(() => expect(finalizeMock).toHaveBeenCalledTimes(1));
    expect(finalizeMock.mock.calls[0][1]).toBe("sess-1");
    // The run was not restarted to get there.
    expect(startMock).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId("baseline-result-continue")).toBeTruthy();
  });

  it("an answer refused because another write changed the run re-reads the run and carries on from it", async () => {
    respondMock.mockResolvedValue(
      refused({ error: "baseline_session_state_conflict", code: "baseline_session_state_conflict", retryable: true, action: "resume" }),
    );
    startMock
      .mockResolvedValueOnce(RUN)
      .mockResolvedValueOnce({ status: "success", data: { ...RUN.data, item: NEXT_ITEM, resumed: true, itemsAnswered: 1 } });
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await reachTheItem();
    fireEvent.press(screen.getByText("The elephant"));

    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText(NEXT_ITEM.prompt)).toBeTruthy();
    expect(screen.queryByTestId("baseline-unavailable")).toBeNull();
  });

  it("each answer carries one operation id for its serving, and a new serving gets a new one", async () => {
    respondMock.mockResolvedValueOnce({ status: "success", data: { item: NEXT_ITEM, done: false, itemsAnswered: 1, phase: "independent" } });
    respondMock.mockResolvedValue({ status: "success", data: { item: null, done: true, itemsAnswered: 2, phase: "done" } });
    finalizeMock.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "nope" } });
    render(<Baseline learnerId="l-ada" name="Ada" onOutcome={jest.fn()} />);
    await reachTheItem();
    fireEvent.press(screen.getByText("The elephant"));
    await waitFor(() => expect(screen.getByText(NEXT_ITEM.prompt)).toBeTruthy());
    fireEvent.press(screen.getByText("The mouse"));
    await waitFor(() => expect(respondMock).toHaveBeenCalledTimes(2));

    const first = respondMock.mock.calls[0];
    const second = respondMock.mock.calls[1];
    // (learnerId, sessionId, servedActivityId, response, ms, supported, servedItemId, options)
    expect(first[6]).toBe("instance-1");
    expect(first[7].operationId).toMatch(/^[A-Za-z0-9._:-]{8,64}$/);
    expect(second[6]).toBe("instance-2");
    expect(second[7].operationId).toMatch(/^[A-Za-z0-9._:-]{8,64}$/);
    expect(second[7].operationId).not.toBe(first[7].operationId);
  });
});
