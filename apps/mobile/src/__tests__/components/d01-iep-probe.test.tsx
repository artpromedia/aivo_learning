/**
 * D01 §3 / C07 — verifier probes: the mobile `ParentIepReviewCanonical`
 * consent rows RENDERED (not source-grepped) into the binding states and the
 * refused decision, from the same `ConsentWire` shapes iep-svc answers.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";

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
    setItem: jest.fn(async (k: string, v: string) => { mockMemStore.set(k, v); }),
    removeItem: jest.fn(async (k: string) => { mockMemStore.delete(k); }),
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
  version: { id: "v-9", versionNumber: 9, effectiveStart: "2026-01-05", effectiveEnd: null },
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

describe("D01 IEP probe (mobile) — rendered binding states", () => {
  it("waiting: 'Base version 7' + 'Awaiting your decision' from binding only, above the verbatim text", async () => {
    mockListConsents.mockImplementation(() => success([consent({})]));
    mount();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    expect(screen.getByText("◑ Awaiting your decision")).toBeTruthy();
    expect(screen.getByText(AMENDMENT_TEXT)).toBeTruthy();
    expect(screen.queryByText(/Plan has moved/)).toBeNull();
    expect(screen.queryByText(/isn't readable here/)).toBeNull();
  });

  it("stale: struck base + 'Plan has moved to v9' + explanation + a refresh return that re-reads while a typed revoke reason survives", async () => {
    mockListConsents.mockImplementation(() =>
      success([consent({ id: "c-g", state: "granted", decidedAt: "2026-07-02T00:00:00Z", binding: STALE })]),
    );
    mount();
    await waitFor(() => expect(screen.getByText("◷ Plan has moved to v9")).toBeTruthy());
    expect(screen.getByText("Base version 7")).toBeTruthy();
    expect(screen.getByText(/This change was written against an earlier version/)).toBeTruthy();
    expect(screen.getByText(/review it against the current record/)).toBeTruthy();
    expect(screen.queryByText("◑ Awaiting your decision")).toBeNull();
    // The explanation is one polite live-region element; the return button is
    // still its own focusable control (not swallowed by an accessible parent).
    expect(screen.getByTestId("consent-stale-notice").props.accessibilityLiveRegion).toBe("polite");
    expect(screen.getByRole("button", { name: "Refresh this record" })).toBeTruthy();

    fireEvent.press(screen.getByLabelText(/Revoke/));
    const input = await screen.findByLabelText(/reason/i);
    fireEvent.changeText(input, "Talk to the team first");
    expect(mockListConsents).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByLabelText("Refresh this record"));
    await waitFor(() => expect(mockListConsents).toHaveBeenCalledTimes(2));
    // Row stayed mounted: the draft reason is still there, nothing was revoked.
    expect(screen.getByLabelText(/reason/i).props.value).toBe("Talk to the team first");
    expect(mockRevokeConsent).not.toHaveBeenCalled();
    expect(screen.getByText("◷ Plan has moved to v9")).toBeTruthy();
  });

  it("unreadable: binding null on a row naming a foreign reference → 'The change isn't readable here'; no number, no foreign id in the tree", async () => {
    mockListConsents.mockImplementation(() =>
      success([consent({ planId: "pfor3ign-0000-4000-8000-000000000009", versionId: "vfor3ign-0000-4000-8000-000000000009", binding: null })]),
    );
    mount();
    await waitFor(() => expect(screen.getByText("The change isn't readable here")).toBeTruthy());
    // An unresolved plan / version is `reference: "invalid"` — the server refuses a grant AND a
    // decline (409 CONSENT_REFERENCE_INVALID) until the team corrects it, so the notice says so
    // instead of promising a decision (fix round 3, verify-2 F3).
    expect(screen.getByTestId("consent-unreadable-invalid")).toBeTruthy();
    expect(screen.getByText(/can't be decided until the school team corrects it/)).toBeTruthy();
    expect(screen.queryByText(/You can still read and decide/)).toBeNull();
    expect(screen.queryByText(/Base version/)).toBeNull();
    expect(screen.queryByText(/Plan version|moved to v/)).toBeNull();
    // The only numbered version on screen is the plan banner's own active
    // version (from `overview`), never a number for the unreadable row.
    expect(screen.getAllByText(/[Vv]ersion \d/)).toHaveLength(1);
    expect(screen.queryByText(/pfor3ign|vfor3ign/)).toBeNull();
    expect(screen.getByText(AMENDMENT_TEXT)).toBeTruthy();
    // The buttons stay — the server is the authority, and its refusal renders on a press.
    expect(screen.getByLabelText(/Grant consent/)).toBeTruthy();
  });

  it("unreadable (server `none`): a plan-less, version-less row that only names a change stays decidable, and the notice says so", async () => {
    mockListConsents.mockImplementation(() =>
      success([consent({ planId: null, versionId: null, linkedRecommendationId: "3f2a1c9e-0000-4000-8000-000000000001", boundChange: null, binding: null })]),
    );
    mount();
    await waitFor(() => expect(screen.getByText("The change isn't readable here")).toBeTruthy());
    expect(screen.getByTestId("consent-unreadable-none")).toBeTruthy();
    expect(screen.getByText(/You can still read and decide the consent text below/)).toBeTruthy();
    expect(screen.queryByText(/until the school team corrects it/)).toBeNull();
    expect(screen.queryByText(/3f2a1c9e/)).toBeNull();
    expect(screen.getByText(AMENDMENT_TEXT)).toBeTruthy();
    expect(screen.getByLabelText(/Grant consent/)).toBeTruthy();
  });

  it("decision denied: 403 CONSENT_DECISION_DENIED → alert with the verbatim sentence, the code, the conditional hint; still pending; no re-read", async () => {
    mockListConsents.mockImplementation(() => success([consent({})]));
    mockDecideConsent.mockImplementation(() => failure("CONSENT_DECISION_DENIED", DENIED_MESSAGE, "AIVO-IEP-CANONICAL-403"));
    mount();
    const decline = await screen.findByLabelText(/Decline:/);
    fireEvent.press(decline);
    await waitFor(() => expect(screen.getByText(DENIED_MESSAGE)).toBeTruthy());
    expect(screen.getByText("CONSENT_DECISION_DENIED")).toBeTruthy();
    expect(screen.getByText(/If decision rights have transferred to your student/)).toBeTruthy();
    // The panel is an accessibility ELEMENT with the `alert` role (D01-iep
    // fix-1, verify-0 F2): `getByRole` finds it, as VoiceOver / TalkBack do.
    const alert = screen.getByRole("alert");
    expect(alert.props.accessibilityLiveRegion).toBe("assertive");
    expect(within(alert).getByText(DENIED_MESSAGE)).toBeTruthy();
    expect(within(alert).getByText("CONSENT_DECISION_DENIED")).toBeTruthy();
    expect(within(alert).getByText(/If decision rights have transferred to your student/)).toBeTruthy();
    expect(screen.getByText("◑ Pending")).toBeTruthy();
    expect(screen.queryByText("✕ Declined")).toBeNull();
    expect(mockListConsents).toHaveBeenCalledTimes(1);
  });

  it("stale grant refused: 409 CONSENT_BINDING_STALE → alert + code, chain re-read, never granted", async () => {
    mockListConsents.mockImplementation(() => success([consent({ binding: STALE })]));
    mockDecideConsent.mockImplementation(() => failure("CONSENT_BINDING_STALE", STALE_MESSAGE, "AIVO-IEP-CANONICAL-409"));
    mount();
    const grant = await screen.findByLabelText(/Grant consent/);
    fireEvent.press(grant);
    await waitFor(() => expect(screen.getByText(STALE_MESSAGE)).toBeTruthy());
    expect(screen.getByText("CONSENT_BINDING_STALE")).toBeTruthy();
    expect(screen.queryByText(/If decision rights have transferred/)).toBeNull();
    await waitFor(() => expect(mockListConsents).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("✓ Granted")).toBeNull();
    expect(screen.getByText("◑ Pending")).toBeTruthy();
  });
});
