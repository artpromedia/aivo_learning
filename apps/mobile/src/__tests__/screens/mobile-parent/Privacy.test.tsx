import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { api } from "@mobile/shared";
import { parseConsentStatus } from "@/lib/api/consent-status";

let mockLearnerRead: unknown;
let mockSessionRead: unknown;
jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, deps: unknown[]) => deps.length ? mockLearnerRead : mockSessionRead,
}));
jest.mock("@mobile/shared", () => ({
  useResult: jest.requireActual("@/lib/api/useResult").useResult,
  api: {
    getConsentStatus: jest.fn(),
    listLearnersForParent: jest.fn(),
    listAccountSessions: jest.fn(),
    grantConsent: jest.fn(),
    revokeConsent: jest.fn(),
    exportLearnerData: jest.fn(),
    setAiProcessingConsent: jest.fn(),
    // Whole-learner topic consent isn't live yet: the shared client resolves
    // the typed not-live error, which the section renders as "stays off".
    getWholeLearnerConsents: async () => ({ status: "error", error: { code: "WHOLE_LEARNER_POLICY_NOT_LIVE" } }),
    isWholeLearnerPolicyNotLive: (r: { status: string; error?: { code?: string } }) =>
      r.status === "error" && r.error?.code === "WHOLE_LEARNER_POLICY_NOT_LIVE",
    setWholeLearnerConsent: jest.fn(),
  },
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ setScreen: jest.fn() }),
  useSessionUserId: () => "adult-1",
}));
// The third-party-AI switch is not tied to the activation-v2 rollout: every
// enrollment consent includes third-party AI (product owner decision
// 2026-12-03), so parents on legacy builds must be able to turn it off too.
// The flag is OFF here to prove the switch does not depend on it.
jest.mock("@mobile/features/activation-v2/flag", () => ({ activationV2Enabled: () => false }));

import { Privacy } from "@mobile/screens/Privacy";

const getStatus = jest.mocked(api.getConsentStatus);
const grant = jest.mocked(api.grantConsent);
const revoke = jest.mocked(api.revokeConsent);
const setAi = jest.mocked(api.setAiProcessingConsent);
const active = { learnerId: "learner-1", active: true, thirdPartyAi: false };
const inactive = { ...active, active: false };
beforeEach(() => {
  jest.clearAllMocks();
  getStatus.mockReset();
  getStatus.mockResolvedValue({ status: "success", data: active });
  grant.mockResolvedValue({ status: "success", data: { id: "consent-1", status: "granted" } });
  revoke.mockResolvedValue({ status: "success", data: { revoked: true } });
  setAi.mockResolvedValue({ status: "success", data: { updated: true } });
  mockLearnerRead = {
    status: "success",
    data: [{ id: "learner-1", firstName: "Ada", lastName: "Lovelace", gradeBand: "g35" }],
    reload: jest.fn(),
  };
  mockSessionRead = { status: "success", data: [], reload: jest.fn() };
});

test("Privacy only displays confirmed learner data and retries read errors", () => {
  const reload = jest.fn();
  mockLearnerRead = { status: "error", error: { code: "MOCK_5XX" }, reload };
  mockSessionRead = { status: "success", data: [], reload };
  render(<Privacy />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(reload).toHaveBeenCalled();
});

test("Privacy reads each learner and offers revoke only for active consent", async () => {
  render(<Privacy />);
  expect(await screen.findByText("Consent active")).toBeTruthy();
  expect(getStatus).toHaveBeenCalledWith("learner-1");
  expect(screen.getByRole("button", { name: "Revoke: Ada Lovelace" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Grant: Ada Lovelace" })).toBeNull();
  expect(screen.getByText("Third-party AI off")).toBeTruthy();
  expect(screen.getByTestId("privacy-ai-allow-learner-1")).toBeTruthy();
  expect(screen.queryByTestId("privacy-ai-revoke-learner-1")).toBeNull();
});

test("Privacy only shows not given and Grant after a successful inactive read", async () => {
  getStatus.mockResolvedValue({ status: "success", data: inactive });
  render(<Privacy />);
  expect(await screen.findByText("Consent not given")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Grant: Ada Lovelace" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Revoke: Ada Lovelace" })).toBeNull();
});

test("Privacy shows third-party AI on from the read, with the matching scope action", async () => {
  getStatus.mockResolvedValue({ status: "success", data: { ...active, thirdPartyAi: true } });
  render(<Privacy />);
  expect(await screen.findByText("Third-party AI on")).toBeTruthy();
  expect(screen.getByTestId("privacy-ai-revoke-learner-1")).toBeTruthy();
  expect(screen.queryByTestId("privacy-ai-allow-learner-1")).toBeNull();
});

test("Privacy hides consent actions while loading", async () => {
  let finish!: (value: Awaited<ReturnType<typeof api.getConsentStatus>>) => void;
  getStatus.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
  render(<Privacy />);
  expect(screen.getByText("Checking consent status…")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Grant: Ada Lovelace" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Revoke: Ada Lovelace" })).toBeNull();
  expect(screen.queryByText("Consent not given")).toBeNull();
  await act(async () => finish({ status: "success", data: active }));
  expect(await screen.findByText("Consent active")).toBeTruthy();
});

test("Privacy renders unavailable with only Retry for consent and recovers on retry", async () => {
  getStatus.mockResolvedValueOnce({ status: "error", error: { code: "UNAVAILABLE", message: "" } })
    .mockResolvedValueOnce({ status: "success", data: inactive });
  render(<Privacy />);
  expect(await screen.findByText("Consent status unavailable")).toBeTruthy();
  const controls = within(screen.getByTestId("privacy-consent-learner-1"));
  expect(controls.getAllByRole("button")).toHaveLength(1);
  expect(screen.queryByText("Consent not given")).toBeNull();
  expect(screen.queryByText("Third-party AI off")).toBeNull();
  fireEvent.press(controls.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("Consent not given")).toBeTruthy();
  expect(getStatus).toHaveBeenCalledTimes(2);
});

test.each([{ learnerId: "other", active: true, thirdPartyAi: true }, { learnerId: "learner-1", active: "false", thirdPartyAi: false }, {}])(
  "Privacy renders invalid shared consent payloads as unavailable: %j", async (wire) => {
    getStatus.mockImplementation(async (id) => {
      const data = parseConsentStatus(wire, id);
      return data ? { status: "success", data } : { status: "error", error: { code: "INVALID_CONSENT_STATUS", message: "" } };
    });
    render(<Privacy />);
    expect(await screen.findByText("Consent status unavailable")).toBeTruthy();
    expect(screen.queryByText("Consent not given")).toBeNull();
    expect(screen.queryByRole("button", { name: "Grant: Ada Lovelace" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Revoke: Ada Lovelace" })).toBeNull();
  },
);

test("Privacy grants with existing attestation evidence, then re-reads before showing active", async () => {
  getStatus.mockResolvedValueOnce({ status: "success", data: inactive }).mockResolvedValueOnce({ status: "success", data: active });
  render(<Privacy />);
  fireEvent.press(await screen.findByRole("button", { name: "Grant: Ada Lovelace" }));
  expect(await screen.findByText("Consent active")).toBeTruthy();
  expect(grant).toHaveBeenCalledWith("learner-1", "adult-1", "in_app_attestation", { evidenceRef: "mobile/privacy#grant" });
  expect(getStatus).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("button", { name: "Grant: Ada Lovelace" })).toBeNull();
});

test("Privacy re-reads after revoking instead of assuming not given", async () => {
  getStatus.mockResolvedValueOnce({ status: "success", data: active })
    .mockResolvedValueOnce({ status: "error", error: { code: "UNAVAILABLE", message: "" } });
  render(<Privacy />);
  fireEvent.press(await screen.findByRole("button", { name: "Revoke: Ada Lovelace" }));
  expect(await screen.findByText("Consent status unavailable")).toBeTruthy();
  expect(revoke).toHaveBeenCalledWith("learner-1");
  expect(getStatus).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("Consent not given")).toBeNull();
});

test("Privacy re-reads third-party AI after changing its scope", async () => {
  getStatus.mockResolvedValueOnce({ status: "success", data: active })
    .mockResolvedValueOnce({ status: "success", data: { ...active, thirdPartyAi: true } });
  render(<Privacy />);
  fireEvent.press(await screen.findByTestId("privacy-ai-allow-learner-1"));
  expect(await screen.findByText("Third-party AI on")).toBeTruthy();
  expect(setAi).toHaveBeenCalledWith("learner-1", true);
  expect(getStatus).toHaveBeenCalledTimes(2);
});

test("Privacy does not optimistically change a known state when a write fails", async () => {
  grant.mockResolvedValue({ status: "error", error: { code: "FORBIDDEN", message: "" } });
  getStatus.mockResolvedValue({ status: "success", data: inactive });
  render(<Privacy />);
  fireEvent.press(await screen.findByRole("button", { name: "Grant: Ada Lovelace" }));
  await waitFor(() => expect(grant).toHaveBeenCalledTimes(1));
  expect(screen.getByText("Consent not given")).toBeTruthy();
  expect(getStatus).toHaveBeenCalledTimes(1);
});

test("Privacy isolates each learner's consent read", async () => {
  mockLearnerRead = { status: "success", data: [
    { id: "learner-1", firstName: "Ada" }, { id: "learner-2", firstName: "Grace" },
  ], reload: jest.fn() };
  getStatus.mockImplementation(async (id) => id === "learner-1" ? { status: "success", data: active }
    : { status: "error", error: { code: "UNAVAILABLE", message: "" } });
  render(<Privacy />);
  expect(await screen.findByText("Consent active")).toBeTruthy();
  expect(await screen.findByText("Consent status unavailable")).toBeTruthy();
  expect(getStatus).toHaveBeenCalledWith("learner-2");
  expect(screen.getByRole("button", { name: "Revoke: Ada" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Grant: Grace" })).toBeNull();
});

test("Privacy renders learner consent actions after a successful roster read", async () => {
  mockLearnerRead = {
    status: "success",
    data: [{ id: "learner-1", firstName: "Ada", lastName: "Lovelace", gradeBand: "g35" }],
    reload: jest.fn(),
  };
  mockSessionRead = { status: "success", data: [], reload: jest.fn() };
  render(<Privacy />);
  expect(screen.getByText("Ada Lovelace")).toBeTruthy();
  // Consent actions come from the per-learner consent read, never the roster
  // alone: only the scope action matching the read third-party-AI state shows.
  expect(await screen.findByTestId("privacy-ai-allow-learner-1")).toBeTruthy();
  expect(screen.queryByTestId("privacy-ai-revoke-learner-1")).toBeNull();
  expect(screen.getByRole("button", { name: "Revoke: Ada Lovelace" })).toBeTruthy();
});

test("Privacy hides the sensitive-topic consent section until the policy routes ship", async () => {
  mockLearnerRead = {
    status: "success",
    data: [{ id: "learner-1", firstName: "Ada", lastName: "Lovelace", gradeBand: "g35" }],
    reload: jest.fn(),
  };
  mockSessionRead = { status: "success", data: [], reload: jest.fn() };
  render(<Privacy />);
  expect(await screen.findByText("Ada Lovelace")).toBeTruthy();
  expect(screen.queryByTestId("wl-consent-learner-1")).toBeNull();
  expect(screen.queryByText(/sensitive topics stay off/)).toBeNull();
  expect(screen.queryByRole("button", { name: /^Allow: / })).toBeNull();
});
