/**
 * D01 §3 / C07 — fix round 4 regressions (mobile, RENDERED through the real
 * `ParentIepReviewCanonical` screen; verify-3 F1 and F2).
 *
 *   1. F1 (child boundary): after learner A's consents were read, the SAME
 *      mounted screen is re-rendered for learner B. While B's list is in
 *      flight no consent row of A — its verbatim text, its exact change, its
 *      decision buttons — renders under B, and no decision can go out for
 *      A's row; once B's list answers only B's rows render; A's list
 *      answering late is discarded. The list is tagged with the learner it
 *      was read FOR inside the fetcher (shared `tagConsentsWithLearner`),
 *      the same rule as both web pages.
 *   2. F2: a row ALREADY granted whose stored plan / version the server left
 *      unresolved (`binding: null` + foreign ids) is not told it "can't be
 *      decided until the school team corrects it" — its decision stands as
 *      recorded and the written revoke stays; a PENDING row with the same
 *      reference keeps the correction sentence.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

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

const mockListConsents = jest.fn((_id: string) => success([]));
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

const OVERVIEW = {
  version: { id: "v-7", versionNumber: 7, effectiveStart: "2026-01-05", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
};
const TEXT_A = "I consent to amend the reading fluency goal for the FIRST child as described above.";
const TEXT_B = "I consent to the re-evaluation of the SECOND child as described above.";
const WAITING = { planId: "p-1", versionId: "v-7", versionNumber: 7, activeVersionId: "v-7", activeVersionNumber: 7, state: "waiting" as const };
const REC_ID = "3f2a1c9e-7b41-4d2e-9a10-6c5b8e4d2a77";
const BOUND_CHANGE = {
  recommendationId: REC_ID,
  title: "Reading fluency goal — minutes per session",
  rationale: "Three consecutive probes met the current target.",
  origin: "team_member",
  state: "in_review",
  materiality: "material",
  impact: "Five more minutes of fluency practice per session.",
  baseVersionId: "v-7",
  baseVersionNumber: 7,
  patches: [{ kind: "update_goal_target", goalId: "90000000-0000-4000-8000-000000000001", from: { targetStatement: "15 min" }, to: { targetStatement: "20 min" } }],
  evidenceCount: 3,
  createdAt: "2026-09-10T12:00:00.000Z",
};
const DECIDED_BODY =
  "We can't show what this consent was linked to on this page — it isn't part of this learner's current record. Your decision stands as recorded; a granted consent can still be withdrawn in writing.";

const consent = (over: Record<string, unknown>) => ({
  id: "c-A",
  learnerId: "l-1",
  planId: "p-1",
  versionId: "v-7",
  kind: "amendment",
  state: "pending",
  consentText: TEXT_A,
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
const rowB = () =>
  consent({ id: "c-B", learnerId: "l-2", kind: "reevaluation", consentText: TEXT_B, planId: "p-2", versionId: "v-2", binding: { ...WAITING, planId: "p-2", versionId: "v-2", versionNumber: 2, activeVersionId: "v-2", activeVersionNumber: 2 } });

const tree = (learnerId: string) => (
  <AppProvider>
    <ParentIepReviewCanonical learnerId={learnerId} overview={OVERVIEW as never} reload={jest.fn()} />
  </AppProvider>
);

type Deferred = { promise: Promise<unknown>; resolve: (v: unknown) => void };
const deferred = (): Deferred => {
  let resolve!: (v: unknown) => void;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

beforeEach(() => {
  mockMemStore.clear();
  mockListConsents.mockReset().mockImplementation(() => success([]));
  mockDecideConsent.mockReset();
  mockRevokeConsent.mockReset();
});

describe("D01 IEP fix 4 (mobile) — F1: a learner switch never shows the previous child's consent rows under the new child", () => {
  it("while learner B's list is in flight, learner A's row, text, change and decision buttons are gone and no decision goes out", async () => {
    mockListConsents.mockImplementation((id: string) =>
      id === "l-1" ? success([consent({ linkedRecommendationId: REC_ID, boundChange: BOUND_CHANGE })]) : new Promise(() => {}),
    );
    const r = render(tree("l-1"));
    await waitFor(() => expect(screen.getByText(TEXT_A)).toBeTruthy());
    expect(screen.getByTestId("consent-bound-change")).toBeTruthy();

    r.rerender(tree("l-2"));
    await waitFor(() => expect(mockListConsents).toHaveBeenLastCalledWith("l-2"));
    expect(screen.queryByText(TEXT_A)).toBeNull();
    expect(screen.queryByTestId("consent-bound-change")).toBeNull();
    expect(screen.queryByText("15 min")).toBeNull();
    expect(screen.queryByLabelText(/Grant consent/)).toBeNull();
    expect(screen.queryByLabelText(/Decline:/)).toBeNull();
    expect(mockDecideConsent).not.toHaveBeenCalled();
  });

  it("once B's list answers only B's rows render, and a decision goes to B's consent id", async () => {
    const b = deferred();
    mockListConsents.mockImplementation((id: string) => (id === "l-1" ? success([consent({})]) : (b.promise as Promise<never>)));
    const r = render(tree("l-1"));
    await waitFor(() => expect(screen.getByText(TEXT_A)).toBeTruthy());

    r.rerender(tree("l-2"));
    await waitFor(() => expect(screen.queryByText(TEXT_A)).toBeNull());
    b.resolve({ status: "success", data: [rowB()] });
    await waitFor(() => expect(screen.getByText(TEXT_B)).toBeTruthy());
    expect(screen.queryByText(TEXT_A)).toBeNull();

    const granted = { ...rowB(), state: "granted", decidedAt: "2026-07-02T00:00:00Z" };
    mockDecideConsent.mockImplementation(() => success(granted));
    mockListConsents.mockImplementation(() => success([granted]));
    fireEvent.press(screen.getByLabelText(/Grant consent/));
    await waitFor(() => expect(mockDecideConsent).toHaveBeenCalledWith("c-B", "granted"));
    expect(mockDecideConsent).toHaveBeenCalledTimes(1);
  });

  it("learner A's list answering AFTER the switch to B is discarded — A's row never appears under B", async () => {
    const a = deferred();
    mockListConsents.mockImplementation((id: string) => (id === "l-1" ? (a.promise as Promise<never>) : success([rowB()])));
    const r = render(tree("l-1"));
    await waitFor(() => expect(mockListConsents).toHaveBeenCalledWith("l-1"));
    expect(screen.queryByText(TEXT_A)).toBeNull();

    r.rerender(tree("l-2"));
    await waitFor(() => expect(screen.getByText(TEXT_B)).toBeTruthy());
    a.resolve({ status: "success", data: [consent({})] });
    // Give the discarded answer every chance to land.
    await new Promise((res) => setTimeout(res, 20));
    expect(screen.queryByText(TEXT_A)).toBeNull();
    expect(screen.getByText(TEXT_B)).toBeTruthy();
  });
});

describe("D01 IEP fix 4 (mobile) — F2: an already-granted row with an unresolved reference is not told it 'can't be decided'", () => {
  it("a GRANTED row with binding null + foreign plan / version reads the state-neutral body and keeps its written revoke", async () => {
    const granted = consent({
      id: "c-granted-invalid",
      state: "granted",
      decidedAt: "2026-07-02T00:00:00Z",
      planId: "pfor3ign-0000-4000-8000-000000000009",
      versionId: "vfor3ign-0000-4000-8000-000000000009",
      binding: null,
    });
    mockListConsents.mockImplementation(() => success([granted]));
    render(tree("l-1"));
    await waitFor(() => expect(screen.getByTestId("consent-unreadable-invalid")).toBeTruthy());
    expect(screen.getByTestId("consent-unreadable-decided")).toBeTruthy();
    expect(screen.getByText(DECIDED_BODY)).toBeTruthy();
    expect(screen.queryByText(/can't be decided until the school team corrects it/)).toBeNull();
    expect(screen.queryByText(/You can still read and decide/)).toBeNull();
    expect(screen.queryByText(/pfor3ign|vfor3ign/)).toBeNull();
    expect(screen.getByText("✓ Granted")).toBeTruthy();
    // No decision buttons; the written revoke stays and goes out unblocked.
    expect(screen.queryByLabelText(/Grant consent/)).toBeNull();
    fireEvent.press(screen.getByLabelText(/Revoke/));
    const revoked = { ...granted, state: "revoked", revokedAt: "2026-07-03T00:00:00Z", revocationReason: "We changed our minds." };
    mockRevokeConsent.mockImplementation(() => success(revoked));
    mockListConsents.mockImplementation(() => success([revoked]));
    fireEvent.changeText(screen.getByLabelText(/reason/i), "We changed our minds.");
    fireEvent.press(screen.getByLabelText("Confirm revoke"));
    await waitFor(() => expect(mockRevokeConsent).toHaveBeenCalledWith("c-granted-invalid", "We changed our minds."));
    expect(mockDecideConsent).not.toHaveBeenCalled();
  });

  it("a PENDING row with the same unresolved reference still says the team must correct it first", async () => {
    mockListConsents.mockImplementation(() =>
      success([consent({ planId: "pfor3ign-0000-4000-8000-000000000009", versionId: "vfor3ign-0000-4000-8000-000000000009", binding: null })]),
    );
    render(tree("l-1"));
    await waitFor(() => expect(screen.getByTestId("consent-unreadable-pending")).toBeTruthy());
    expect(screen.getByText(/can't be decided until the school team corrects it/)).toBeTruthy();
    expect(screen.queryByText(DECIDED_BODY)).toBeNull();
    expect(screen.getByLabelText(/Grant consent/)).toBeTruthy();
  });
});
