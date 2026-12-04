/**
 * The one-time third-party-AI question on the mobile parent home (product
 * owner decision 2026-12-03). What is pinned:
 *   • it shows only for a learner whose ACTIVE guardian consent lacks
 *     `third_party_ai` and never carried it;
 *   • it repeats the AI-use disclosure, with an affirmative agree action and
 *     "Not now";
 *   • agree calls setAiProcessingConsent(learnerId, true, evidenceRef) with an
 *     evidenceRef naming the mobile surface and the disclosure text version;
 *   • "Not now" records nothing on the server, is remembered on the device
 *     (the SecureStore-backed store in the app), and the question does not
 *     come back for that learner on this device.
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { api } from "@mobile/shared";
import { createMemoryStore } from "@/lib/offline/storage";

let mockLearnerRead: unknown;
jest.mock("@mobile/useData", () => ({
  useData: () => mockLearnerRead,
}));
jest.mock("@mobile/shared", () => ({
  api: {
    listLearnersForParent: jest.fn(),
    getThirdPartyAiDecisionStatus: jest.fn(),
    setAiProcessingConsent: jest.fn(),
  },
}));
jest.mock("@mobile/AppContext", () => ({
  useSessionUserId: () => "adult-1",
}));
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: jest.requireActual("@/lib/offline/storage").createMemoryStore(),
}));

import {
  ThirdPartyAiConsentPrompt,
  THIRD_PARTY_AI_PROMPT_SURFACE,
  keyValuePromptStorage,
} from "@mobile/components/consent/ThirdPartyAiConsentPrompt";

const decision = jest.mocked(api.getThirdPartyAiDecisionStatus);
const setAi = jest.mocked(api.setAiProcessingConsent);
const EVIDENCE = "mobile/parent-home#third-party-ai-prompt;policy-text=enrollment-ai-disclosure/2026-12-04";
const KEY = (learnerId: string) => `aivo.thirdPartyAiPrompt.v1.adult-1.${learnerId}`;
const NEEDS = { active: true, thirdPartyAi: false, guardianActive: true, thirdPartyAiEverGranted: false };
const facts = (learnerId: string, over: Partial<typeof NEEDS> = {}) =>
  ({ status: "success", data: { learnerId, ...NEEDS, ...over } }) as const;
const roster = (...names: Array<[string, string]>) => ({
  status: "success",
  data: names.map(([id, firstName]) => ({ id, firstName, lastName: "Lovelace" })),
  reload: jest.fn(),
});

let store = createMemoryStore();
beforeEach(() => {
  jest.clearAllMocks();
  store = createMemoryStore();
  mockLearnerRead = roster(["ada", "Ada"]);
  setAi.mockResolvedValue({ status: "success", data: { updated: true } });
});

function mount() {
  return render(<ThirdPartyAiConsentPrompt storage={keyValuePromptStorage(store)} />);
}

test("names the mobile parent-home surface in the evidenceRef", () => {
  expect(THIRD_PARTY_AI_PROMPT_SURFACE).toBe("mobile/parent-home#third-party-ai-prompt");
});

test("shows for a learner whose active guardian consent lacks third_party_ai, with the AI-use disclosure", async () => {
  decision.mockResolvedValue(facts("ada"));
  mount();
  expect(await screen.findByTestId("third-party-ai-prompt")).toBeTruthy();
  expect(screen.getByText("Third-party AI for Ada's lessons")).toBeTruthy();
  expect(screen.getByText("The consent you gave for Ada does not include third-party AI. Please read how AI is used, then choose.")).toBeTruthy();
  expect(screen.getByText("How AI is used")).toBeTruthy();
  expect(screen.getByText("AI models create your child's lessons and the baseline assessment your child takes. They also work with the assessments you provide.")).toBeTruthy();
  expect(screen.getByText("Until Aivo's own models are qualified, a third-party AI provider runs these models. It receives the information about your child that is needed to create these lessons and assessments. Our list of subprocessors names this provider.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "I agree to third-party AI" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Not now" })).toBeTruthy();
  expect(decision).toHaveBeenCalledWith("ada");
  expect(setAi).not.toHaveBeenCalled();
});

test.each([
  ["the consent already includes third_party_ai", { thirdPartyAi: true, thirdPartyAiEverGranted: true }],
  ["there is no active guardian consent", { active: false, guardianActive: false }],
  ["the parent agreed before and later turned it off", { thirdPartyAiEverGranted: true }],
])("does not show when %s", async (_label, over) => {
  decision.mockResolvedValue(facts("ada", over));
  mount();
  await waitFor(() => expect(decision).toHaveBeenCalledWith("ada"));
  await act(async () => {});
  expect(screen.queryByTestId("third-party-ai-prompt")).toBeNull();
});

test("fails closed: a consent read that fails never shows the question", async () => {
  decision.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
  mount();
  await waitFor(() => expect(decision).toHaveBeenCalledWith("ada"));
  await act(async () => {});
  expect(screen.queryByTestId("third-party-ai-prompt")).toBeNull();
});

test("agree records it through setAiProcessingConsent(learnerId, true, evidenceRef) and closes", async () => {
  decision.mockResolvedValue(facts("ada"));
  mount();
  fireEvent.press(await screen.findByTestId("third-party-ai-prompt-agree"));
  await waitFor(() => expect(screen.queryByTestId("third-party-ai-prompt")).toBeNull());
  expect(setAi).toHaveBeenCalledTimes(1);
  expect(setAi).toHaveBeenCalledWith("ada", true, EVIDENCE);
  // Agreeing is a server record, not a device note.
  expect(await store.getItem(KEY("ada"))).toBeNull();
});

test("a failed agree says so and keeps the question open", async () => {
  decision.mockResolvedValue(facts("ada"));
  setAi.mockResolvedValue({ status: "error", error: { code: "NETWORK", message: "offline" } });
  mount();
  fireEvent.press(await screen.findByTestId("third-party-ai-prompt-agree"));
  expect(await screen.findByText("Your choice wasn't saved. Please try again.")).toBeTruthy();
  expect(screen.getByTestId("third-party-ai-prompt")).toBeTruthy();
  expect(await store.getItem(KEY("ada"))).toBeNull();
});

test('"Not now" records nothing on the server and the question does not come back on this device', async () => {
  decision.mockResolvedValue(facts("ada"));
  const first = mount();
  fireEvent.press(await screen.findByTestId("third-party-ai-prompt-not-now"));
  await waitFor(() => expect(screen.queryByTestId("third-party-ai-prompt")).toBeNull());
  expect(setAi).not.toHaveBeenCalled();
  expect(await store.getItem(KEY("ada"))).toBe("not-now");
  first.unmount();

  // Next sign-in on this device: the ledger still lacks third_party_ai, but
  // the question stays closed for this learner.
  decision.mockClear();
  mount();
  await act(async () => {});
  await act(async () => {});
  expect(screen.queryByTestId("third-party-ai-prompt")).toBeNull();
  expect(decision).not.toHaveBeenCalled();
  expect(setAi).not.toHaveBeenCalled();
});

test('"Not now" is per learner: a sibling who still needs it is asked next', async () => {
  mockLearnerRead = roster(["ada", "Ada"], ["bo", "Bo"]);
  decision.mockImplementation(async (learnerId: string) => facts(learnerId));
  mount();
  expect(await screen.findByText("Third-party AI for Ada's lessons")).toBeTruthy();
  fireEvent.press(screen.getByTestId("third-party-ai-prompt-not-now"));
  expect(await screen.findByText("Third-party AI for Bo's lessons")).toBeTruthy();
  expect(setAi).not.toHaveBeenCalled();
});
