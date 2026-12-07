/**
 * D01 §3 / C07 — verifier probes, round 2 (mobile, RENDERED): the paths the
 * shipped mobile suites do not pin.
 *
 *   1. A refused REVOKE (403 `CONSENT_DECISION_DENIED`) on a granted row is
 *      shown as the alert with the verbatim sentence + code + conditional
 *      hint; the row stays granted, the typed reason is kept, no re-read.
 *   2. The plan moves under a row read as `waiting`: grant → 409
 *      `CONSENT_BINDING_STALE` → alert, and the re-read flips the row to the
 *      server's stale chrome (struck base version + "Plan has moved to v9" +
 *      the stale notice with its refresh return); still pending.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false })),
  verifyMfa: jest.fn(async () => ({ ok: false })),
  pinLogin: jest.fn(async () => ({ ok: false })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false })),
  setActiveRole: jest.fn(),
  currentActiveRole: jest.fn(() => "parent"),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => ({
    userId: "parent-1",
    role: "parent",
    tenantId: "tenant-1",
    firstName: "Alma",
    availableRoles: ["parent"],
  })),
}));

jest.mock("@mobile/AppContext", () => {
  const actual = jest.requireActual("@mobile/AppContext");
  return { ...actual, useSessionUserId: () => "parent-1" };
});

const mockMemStore = new Map<string, string>();
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: jest.fn(async (k: string) => mockMemStore.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      mockMemStore.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      mockMemStore.delete(k);
    }),
  },
}));

const success = (data: unknown) => Promise.resolve({ status: "success", data });
const failure = (code: string, message: string, ref: string) => Promise.resolve({ status: "error", error: { code, message, ref } });

const mockListConsents = jest.fn(() => success([]));
const mockDecideConsent = jest.fn();
const mockRevokeConsent = jest.fn();

jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getCanonicalLearnerOverview: jest.fn(),
  getCanonicalFamilyOverview: jest.fn(),
  listConsents: (id: string) => mockListConsents(id),
  decideConsent: (id: string, decision: string) => mockDecideConsent(id, decision),
  revokeConsent: (id: string, reason: string) => mockRevokeConsent(id, reason),
  createAgentSession: jest.fn(),
  createAgentTurn: jest.fn(),
}));

import { AppProvider } from "@mobile/AppContext";
import { ParentIepReviewCanonical } from "@mobile/screens/ParentIepReviewCanonical";

const DENIED_MESSAGE =
  "You can't decide this consent. Decision authority for this learner's consents belongs to someone else right now. If you believe this is not correct, contact the school team who manages this plan.";
const STALE_MESSAGE =
  "The plan has been updated since this consent was requested, so this request no longer describes the current record. It can't be granted as-is; the school team needs to request consent again against the current plan.";

const OVERVIEW = {
  version: { id: "v-7", versionNumber: 7, effectiveStart: "2026-01-05", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
};
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above.";
const WAITING = { planId: "p-1", versionId: "v-7", versionNumber: 7, activeVersionId: "v-7", activeVersionNumber: 7, state: "waiting" as const };
const STALE = { planId: "p-1", versionId: "v-7", versionNumber: 7, activeVersionId: "v-9", activeVersionNumber: 9, state: "stale" as const };

const consent = (over: Record<string, unknown>) => ({
  id: "c-1",
  learnerId: "l-1",
  planId: "p-1",
  versionId: "v-7",
  kind: "amendment",
  state: "pending",
  consentText: AMENDMENT_TEXT,
  requestedAt: "2026-07-01T00:00:00Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
  linkedRecommendationId: null,
  boundChange: null,
  binding: WAITING,
  ...over,
});

const mount = () =>
  render(
    <AppProvider>
      <ParentIepReviewCanonical learnerId="l-1" overview={OVERVIEW as never} reload={jest.fn()} />
    </AppProvider>,
  );

beforeEach(() => {
  mockMemStore.clear();
  mockListConsents.mockReset().mockImplementation(() => success([]));
  mockDecideConsent.mockReset();
  mockRevokeConsent.mockReset();
});

describe("D01 IEP probe v2 (mobile) — refused revoke", () => {
  it("403 on revoke: alert with sentence + code + hint; still granted; typed reason kept; no re-read", async () => {
    mockListConsents.mockImplementation(() => success([consent({ id: "c-g", state: "granted", decidedAt: "2026-07-02T00:00:00Z" })]));
    mockRevokeConsent.mockImplementation(() => failure("CONSENT_DECISION_DENIED", DENIED_MESSAGE, "AIVO-IEP-CANONICAL-403"));
    mount();
    await waitFor(() => expect(screen.getByText("✓ Granted")).toBeTruthy());
    fireEvent.press(screen.getByLabelText(/Revoke/));
    const input = await screen.findByLabelText(/reason/i);
    fireEvent.changeText(input, "We moved districts");
    fireEvent.press(screen.getByLabelText("Confirm revoke"));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(mockRevokeConsent).toHaveBeenCalledWith("c-g", "We moved districts");
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(DENIED_MESSAGE)).toBeTruthy();
    expect(within(alert).getByText("CONSENT_DECISION_DENIED")).toBeTruthy();
    expect(within(alert).getByText(/If decision rights have transferred to your student/)).toBeTruthy();
    // The code is set in a monospace face.
    const code = within(alert).getByText("CONSENT_DECISION_DENIED");
    expect(String(StyleSheet.flatten(code.props.style).fontFamily ?? "")).toMatch(/Menlo|monospace/);
    // Still granted, nothing revoked, the draft reason survives, no re-read for a 403.
    expect(screen.getByText("✓ Granted")).toBeTruthy();
    expect(screen.queryByText(/Revoked/)).toBeNull();
    expect(screen.getByLabelText(/reason/i).props.value).toBe("We moved districts");
    expect(mockListConsents).toHaveBeenCalledTimes(1);
  });
});

describe("D01 IEP probe v2 (mobile) — the plan moves under a waiting row", () => {
  it("grant refused CONSENT_BINDING_STALE → alert, and the re-read flips the row to the server's stale chrome; still pending", async () => {
    mockListConsents
      .mockImplementationOnce(() => success([consent({})]))
      .mockImplementation(() => success([consent({ binding: STALE })]));
    mockDecideConsent.mockImplementation(() => failure("CONSENT_BINDING_STALE", STALE_MESSAGE, "AIVO-IEP-CANONICAL-409"));
    mount();
    await waitFor(() => expect(screen.getByText("◑ Awaiting your decision")).toBeTruthy());
    expect(screen.queryByText(/Plan has moved/)).toBeNull();
    fireEvent.press(screen.getByLabelText(/Grant consent/));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(within(screen.getByRole("alert")).getByText(STALE_MESSAGE)).toBeTruthy();
    expect(within(screen.getByRole("alert")).getByText("CONSENT_BINDING_STALE")).toBeTruthy();
    await waitFor(() => expect(mockListConsents).toHaveBeenCalledTimes(2));
    // The server's new verdict is what the row shows now.
    await waitFor(() => expect(screen.getByText("◷ Plan has moved to v9")).toBeTruthy());
    const struck = screen.getByText("Base version 7");
    expect(StyleSheet.flatten(struck.props.style).textDecorationLine).toBe("line-through");
    expect(screen.getByTestId("consent-stale-notice")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh this record" })).toBeTruthy();
    expect(screen.queryByText("◑ Awaiting your decision")).toBeNull();
    // Never a silent apply.
    expect(screen.getByText("◑ Pending")).toBeTruthy();
    expect(screen.queryByText("✓ Granted")).toBeNull();
    expect(screen.getByLabelText(/Grant consent/)).toBeTruthy();
    expect(screen.getByLabelText(/Decline/)).toBeTruthy();
    expect(screen.getByText(AMENDMENT_TEXT)).toBeTruthy();
  });
});
