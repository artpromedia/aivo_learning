/**
 * D01 §3 / C07 — fix round 3 regressions (mobile, RENDERED through the real
 * `ParentIepReviewCanonical` screen; verify-2 F1 and F3).
 *
 *   1. F1: the consent-state pill's WORD comes from the shared catalog key
 *      `familyIep.decide.consent.control.state.*` — under the Spanish
 *      catalog a pending row reads "◑ Pendiente" and a granted row
 *      "✓ Otorgado", never the English `CONSENT_STATE_META.label`.
 *   2. F3: a `binding: null` row that names a plan / version the server left
 *      unresolved (`reference: "invalid"`, refused for BOTH outcomes with
 *      409 CONSENT_REFERENCE_INVALID) says the team must correct it first,
 *      and the post-press refusal agrees; a plan-less, version-less linked
 *      row (server `none`) keeps the decidable sentence.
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
import { LocaleProvider } from "@mobile/i18n";
import { ParentIepReviewCanonical } from "@mobile/screens/ParentIepReviewCanonical";
import esMessages from "@messages/es.json";

const REFERENCE_INVALID_MESSAGE =
  "This consent references a plan or version that is not this learner's current record. The school team must correct the request before it can be decided.";

const OVERVIEW = {
  version: { id: "v-7", versionNumber: 7, effectiveStart: "2026-01-05", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
};
const AMENDMENT_TEXT = "I consent to amend the reading fluency goal as described above.";
const WAITING = { planId: "p-1", versionId: "v-7", versionNumber: 7, activeVersionId: "v-7", activeVersionNumber: 7, state: "waiting" as const };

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

const mount = (locale?: string) =>
  render(
    <AppProvider>
      {locale ? (
        <LocaleProvider initialLocale={locale}>
          <ParentIepReviewCanonical learnerId="l-1" overview={OVERVIEW as never} reload={jest.fn()} />
        </LocaleProvider>
      ) : (
        <ParentIepReviewCanonical learnerId="l-1" overview={OVERVIEW as never} reload={jest.fn()} />
      )}
    </AppProvider>,
  );

beforeEach(() => {
  mockMemStore.clear();
  mockListConsents.mockReset().mockImplementation(() => success([]));
  mockDecideConsent.mockReset();
  mockRevokeConsent.mockReset();
});

describe("D01 IEP fix 3 (mobile) — F1: the consent-state pill's word is translated", () => {
  it("under the Spanish catalog, pending and granted rows read the catalog's words, never the English token label", async () => {
    const es = esMessages.familyIep.decide.consent.control.state;
    expect(es.pending).not.toBe("Pending");
    mockListConsents.mockImplementation(() => success([consent({}), consent({ id: "c-g", state: "granted", decidedAt: "2026-07-02T00:00:00Z" })]));
    mount("es");
    await waitFor(() => expect(screen.getByText(`◑ ${es.pending}`)).toBeTruthy());
    expect(screen.getByText(`✓ ${es.granted}`)).toBeTruthy();
    expect(screen.queryByText("◑ Pending")).toBeNull();
    expect(screen.queryByText("✓ Granted")).toBeNull();
    // The binding pills next to it are from the same catalog.
    expect(screen.getByText(`◑ ${esMessages.familyIep.decide.consent.binding.waitingPill}`)).toBeTruthy();
  });

  it("in English every state the catalog knows still reads glyph + word", async () => {
    mockListConsents.mockImplementation(() =>
      success([
        consent({}),
        consent({ id: "c-g", state: "granted", decidedAt: "2026-07-02T00:00:00Z" }),
        consent({ id: "c-d", state: "declined", decidedAt: "2026-07-02T00:00:00Z", binding: null, planId: null, versionId: null }),
        consent({ id: "c-r", state: "revoked", decidedAt: "2026-07-02T00:00:00Z", revokedAt: "2026-07-03T00:00:00Z", binding: null, planId: null, versionId: null }),
        consent({ id: "c-e", state: "expired", binding: null, planId: null, versionId: null }),
      ]),
    );
    mount();
    await waitFor(() => expect(screen.getByText("◑ Pending")).toBeTruthy());
    expect(screen.getByText("✓ Granted")).toBeTruthy();
    expect(screen.getByText("✕ Declined")).toBeTruthy();
    expect(screen.getByText("↺ Revoked")).toBeTruthy();
    expect(screen.getByText("◷ Expired")).toBeTruthy();
  });

  it("a state the catalog does not know renders as an UNKNOWN state — never its raw wire value, never a guessed known state", async () => {
    mockListConsents.mockImplementation(() => success([consent({ id: "c-x", state: "superseded", binding: null, planId: null, versionId: null })]));
    mount();
    await waitFor(() => expect(screen.getByText("◌ Status not recognized")).toBeTruthy());
    expect(screen.queryByText(/superseded/)).toBeNull();
    expect(screen.queryByText("◑ Pending")).toBeNull();
  });
});

describe("D01 IEP fix 3 (mobile) — F3: the unreadable copy follows the server's classification", () => {
  it("an unresolved plan / version (reference invalid) says the team must correct it first, and the press is refused verbatim", async () => {
    mockListConsents.mockImplementation(() =>
      success([consent({ planId: "pfor3ign-0000-4000-8000-000000000009", versionId: "vfor3ign-0000-4000-8000-000000000009", binding: null })]),
    );
    mockDecideConsent.mockImplementation(() => failure("CONSENT_REFERENCE_INVALID", REFERENCE_INVALID_MESSAGE, "AIVO-IEP-CANONICAL-409"));
    mount();
    await waitFor(() => expect(screen.getByTestId("consent-unreadable-invalid")).toBeTruthy());
    expect(screen.getByText(/can't be decided until the school team corrects it/)).toBeTruthy();
    expect(screen.queryByText(/You can still read and decide/)).toBeNull();
    expect(screen.queryByText(/pfor3ign|vfor3ign/)).toBeNull();
    // The buttons stay; the server's refusal renders as the alert, the row stays pending, and the list is re-read.
    fireEvent.press(screen.getByLabelText(/Decline:/));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByText(REFERENCE_INVALID_MESSAGE)).toBeTruthy();
    expect(screen.getByText("CONSENT_REFERENCE_INVALID")).toBeTruthy();
    expect(screen.getByText("◑ Pending")).toBeTruthy();
    await waitFor(() => expect(mockListConsents).toHaveBeenCalledTimes(2));
  });

  it("a plan-less, version-less linked row (reference none) keeps the decidable sentence and makes no correction claim", async () => {
    mockListConsents.mockImplementation(() =>
      success([consent({ planId: null, versionId: null, linkedRecommendationId: "3f2a1c9e-0000-4000-8000-000000000001", boundChange: null, binding: null })]),
    );
    mount();
    await waitFor(() => expect(screen.getByTestId("consent-unreadable-none")).toBeTruthy());
    expect(screen.getByText(/You can still read and decide the consent text below/)).toBeTruthy();
    expect(screen.queryByText(/until the school team corrects it/)).toBeNull();
    expect(screen.queryByText(/3f2a1c9e/)).toBeNull();
    expect(screen.getByText(AMENDMENT_TEXT)).toBeTruthy();
    expect(screen.getByLabelText(/Grant consent/)).toBeTruthy();
    expect(screen.getByLabelText(/Decline:/)).toBeTruthy();
  });
});
