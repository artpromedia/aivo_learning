/**
 * D01 §3 / C07 — fix round 2 (verify-1 F1, F4, F5): the mobile family screen
 * RENDERED (not source-grepped) into the WAITING (bound amendment) state.
 *
 *   - F1: the exact change (title + each patch's from → to, prior value
 *     struck through, literal arrow) renders ABOVE the verbatim consent text,
 *     from the consent row's own `boundChange.patches` via the shared
 *     `patchChangeRows` — the same rows the web card prints.
 *   - F5: a decision response is merged over the row on screen
 *     (`mergeConsentRow`: a `binding` the response omits keeps the verdict the
 *     row was read with) and the list is re-read after a success.
 *   - F4: two presses before the response make ONE request (in-flight ref).
 *   - A linked row whose change the server did not serialize states that
 *     plainly; the consent text still governs.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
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
const mockListConsents = jest.fn(() => success([]));
const mockDecideConsent = jest.fn();
const mockRevokeConsent = jest.fn();

jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getCanonicalLearnerOverview: jest.fn(),
  getCanonicalFamilyOverview: jest.fn(),
  listConsents: (id: string) => mockListConsents(id),
  decideConsent: (...a: unknown[]) => mockDecideConsent(...a),
  revokeConsent: (...a: unknown[]) => mockRevokeConsent(...a),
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
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above.";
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
  patches: [
    {
      kind: "update_goal_target",
      goalId: "90000000-0000-4000-8000-000000000001",
      from: { targetStatement: "15 min" },
      to: { targetStatement: "20 min" },
    },
  ],
  evidenceCount: 3,
  createdAt: "2026-09-10T12:00:00.000Z",
};
const WAITING = { planId: "p-1", versionId: "v-7", versionNumber: 7, activeVersionId: "v-7", activeVersionNumber: 7, state: "waiting" as const };

const row = (over: Record<string, unknown> = {}) => ({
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
  linkedRecommendationId: REC_ID,
  boundChange: BOUND_CHANGE,
  binding: WAITING,
  ...over,
});

function renderScreen() {
  return render(
    <AppProvider>
      <ParentIepReviewCanonical learnerId="l-1" overview={OVERVIEW as never} reload={jest.fn()} />
    </AppProvider>,
  );
}

/** Position of the FIRST occurrence of `text` in the rendered tree, for above/below ordering. */
function positionOf(tree: unknown, text: string): number {
  return JSON.stringify(tree).indexOf(text);
}

beforeEach(() => {
  mockMemStore.clear();
  mockListConsents.mockReset().mockImplementation(() => success([row()]));
  mockDecideConsent.mockReset();
  mockRevokeConsent.mockReset();
});

describe("D01 IEP fix 2 (mobile) — waiting (bound amendment): the exact change above the verbatim text", () => {
  it("renders the bound change's title and from → to (prior value struck through, literal arrow) ABOVE the consent text", async () => {
    const r = renderScreen();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    expect(screen.getByText(AMENDMENT_TEXT)).toBeTruthy();
    // The exact change the guardian is deciding — from the row's own boundChange.
    expect(screen.getByText("Proposed change")).toBeTruthy();
    expect(screen.getByText("Reading fluency goal — minutes per session")).toBeTruthy();
    const changeRow = screen.getByTestId("consent-change-row");
    expect(changeRow).toHaveTextContent("Target statement: 15 min → 20 min");
    // The full sentence is what a screen reader hears for the row.
    expect(changeRow.props.accessibilityLabel).toBe("Target statement: 15 min → 20 min");
    // The prior value is struck through — text + line-through, not colour alone.
    const from = screen.getByTestId("consent-change-from");
    expect(from).toHaveTextContent("15 min");
    expect(StyleSheet.flatten(from.props.style).textDecorationLine).toBe("line-through");
    // Rationale / impact / evidence count from the same wire object; the footer names the source.
    expect(screen.getByText("Three consecutive probes met the current target.")).toBeTruthy();
    expect(screen.getByText("Five more minutes of fluency practice per session.")).toBeTruthy();
    expect(screen.getByText("3 cited sources")).toBeTruthy();
    expect(screen.getByText(/Shown from the school's own record of this change/)).toBeTruthy();
    // ABOVE the verbatim text, and the verbatim text is byte-identical.
    const tree = r.toJSON();
    expect(positionOf(tree, "Reading fluency goal — minutes per session")).toBeGreaterThan(-1);
    expect(positionOf(tree, "Reading fluency goal — minutes per session")).toBeLessThan(positionOf(tree, AMENDMENT_TEXT));
    expect(positionOf(tree, "15 min")).toBeLessThan(positionOf(tree, AMENDMENT_TEXT));
    expect(screen.getByTestId("consent-text")).toHaveTextContent(AMENDMENT_TEXT);
    // Nothing is decided by rendering: both equal buttons, no recorded decision.
    expect(screen.getByRole("button", { name: /Grant consent/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Decline/ })).toBeTruthy();
    expect(screen.queryByText("✓ Granted")).toBeNull();
  });

  it("an add_* patch is reported as a new value (nothing to strike through)", async () => {
    mockListConsents.mockImplementation(() =>
      success([
        row({
          boundChange: {
            ...BOUND_CHANGE,
            patches: [
              {
                kind: "add_accommodation",
                accommodation: {
                  name: "Preferential seating",
                  description: "Seat near the front of the room.",
                  context: ["instruction"],
                  settings: ["general education classroom"],
                  evidence: [],
                },
              },
            ],
          },
        }),
      ]),
    );
    renderScreen();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    expect(screen.getByText(/Accommodation: New: Preferential seating/)).toBeTruthy();
    expect(screen.queryByTestId("consent-change-from")).toBeNull();
  });

  it("a linked row whose change the server did not serialize says so plainly; the consent text still governs", async () => {
    mockListConsents.mockImplementation(() => success([row({ boundChange: null })]));
    renderScreen();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    expect(screen.queryByTestId("consent-bound-change")).toBeNull();
    expect(screen.getByTestId("consent-change-not-readable")).toBeTruthy();
    expect(screen.getByText(/isn't something this page can open/)).toBeTruthy();
    expect(screen.getByText(AMENDMENT_TEXT)).toBeTruthy();
    // No foreign or guessed change text.
    expect(screen.queryByText(/15 min/)).toBeNull();
  });

  it("an unlinked (plan-level) consent renders no change block at all", async () => {
    mockListConsents.mockImplementation(() => success([row({ linkedRecommendationId: null, boundChange: null })]));
    renderScreen();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    expect(screen.queryByTestId("consent-bound-change")).toBeNull();
    expect(screen.queryByTestId("consent-change-not-readable")).toBeNull();
    expect(screen.queryByText("Proposed change")).toBeNull();
  });
});

describe("D01 IEP fix 2 (mobile) — a decision is merged over the row and the list is re-read", () => {
  it("a response from a service older than `binding` keeps the verdict the row was read with; the list is re-read once", async () => {
    // The response row carries no `binding` field at all (undefined), as an
    // older iep-svc would answer; the READ verdict (waiting, base version 7)
    // must survive until the re-read replaces the row.
    const older = row({ state: "granted", decidedAt: "2026-07-02T00:00:00Z" });
    delete (older as { binding?: unknown }).binding;
    delete (older as { boundChange?: unknown }).boundChange;
    mockDecideConsent.mockImplementation(() => success(older));
    // The re-read is issued but never answers here, so what the row shows
    // after the decision is the MERGE of the response over the read row.
    mockListConsents.mockImplementationOnce(() => success([row()])).mockImplementation(() => new Promise(() => {}));
    renderScreen();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    expect(mockListConsents).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByRole("button", { name: /Grant consent/ }));
    await waitFor(() => expect(screen.getByText("✓ Granted")).toBeTruthy());
    expect(mockDecideConsent).toHaveBeenCalledWith("c-1", "granted");
    // Merged, not replaced: the base version pill and the exact change are still there.
    expect(screen.getByText("Base version 7")).toBeTruthy();
    expect(screen.getByText("Reading fluency goal — minutes per session")).toBeTruthy();
    // Pending-only pill is gone: the state came from the response row.
    expect(screen.queryByText(/Awaiting your decision/)).toBeNull();
    // The chain is re-read after the success (mirrors the web `settle()`).
    await waitFor(() => expect(mockListConsents).toHaveBeenCalledTimes(2));
  });

  it("a server-sent `binding: null` on the response is honoured as-is (a verdict, not an omission)", async () => {
    mockDecideConsent.mockImplementation(() =>
      success(row({ state: "declined", decidedAt: "2026-07-02T00:00:00Z", binding: null, boundChange: null })),
    );
    // The re-read answers the same as the decision did.
    mockListConsents
      .mockImplementationOnce(() => success([row()]))
      .mockImplementation(() => success([row({ state: "declined", decidedAt: "2026-07-02T00:00:00Z", binding: null, boundChange: null })]));
    renderScreen();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: /Decline/ }));
    await waitFor(() => expect(screen.getByText("✕ Declined")).toBeTruthy());
    expect(screen.queryByText("Base version 7")).toBeNull();
    await waitFor(() => expect(mockListConsents).toHaveBeenCalledTimes(2));
  });
});

describe("D01 IEP fix 2 (mobile) — one request in flight at a time", () => {
  it("two presses before the response make ONE decideConsent call", async () => {
    let settle!: (value: unknown) => void;
    mockDecideConsent.mockImplementation(() => new Promise((resolve) => (settle = resolve)));
    renderScreen();
    await waitFor(() => expect(screen.getByText("Base version 7")).toBeTruthy());
    const grant = screen.getByRole("button", { name: /Grant consent/ });
    act(() => {
      // Press twice within the same tick — before `busy` can re-render the
      // buttons disabled; the ref lock alone must hold.
      fireEvent.press(grant);
      fireEvent.press(grant);
      fireEvent.press(screen.getByRole("button", { name: /Decline/ }));
    });
    expect(mockDecideConsent).toHaveBeenCalledTimes(1);
    await act(async () => {
      settle({ status: "error", error: { code: "already_decided", message: "already decided", ref: "AIVO-IEP-CANONICAL-409" } });
    });
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByText("already_decided")).toBeTruthy();
    // The lock is released after the response: the row can be acted on again.
    mockDecideConsent.mockImplementation(() => Promise.resolve({ status: "error", error: { code: "already_decided", message: "x" } }));
    fireEvent.press(screen.getByRole("button", { name: /Decline/ }));
    await waitFor(() => expect(mockDecideConsent).toHaveBeenCalledTimes(2));
  });
});
