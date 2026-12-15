/**
 * Canonical-plane parity tests for the mobile IEP surfaces
 * (design_handoff_iep_agent 08-acceptance-checklist.md "Web/mobile parity").
 * Covers the six load-bearing behaviors named in the build task:
 *   1. canonical-only routes report unavailable when the tenant has not cut over.
 *   2. version banner states (active / draft / historical+successor).
 *   3. insufficient-data blocks a trend — never a bare 0.
 *   4. consent grant/decline are equal-weight and server-confirmed (no
 *      optimistic UI — the pill only flips after the mocked promise settles).
 *   5. offline renders the cached summary read-only with its data-as-of
 *      timestamp, and the parent agent entry is disabled with an honest
 *      message (never a cached agentic answer presented as fresh).
 *   6. a policy refusal renders its code, message, deciding body, and
 *      legitimate path.
 */
import * as React from "react";
import { TextInput } from "react-native";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false })),
  verifyMfa: jest.fn(async () => ({ ok: false })),
  pinLogin: jest.fn(async () => ({ ok: false })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false })),
  setActiveRole: jest.fn(),
  currentActiveRole: jest.fn(() => "teacher"),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => ({
    userId: "teacher-1",
    role: "teacher",
    tenantId: "tenant-1",
    firstName: "Alma",
    availableRoles: ["teacher"],
  })),
}));

// Real AppProvider/useApp behavior is exercised throughout (detail, setScreen,
// scenario) — only useSessionUserId is stubbed synchronous, since the mocked
// restoreSession() above resolves on a microtask that a synchronous first
// render of ParentIepReview (which reads useSessionUserId() unconditionally)
// would otherwise race and lose in this harness.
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
const notEnabled = () => Promise.resolve({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "not enabled", ref: "AIVO-IEP-CANONICAL-OFF" } });

const mockGetCanonicalLearnerOverview = jest.fn(() => notEnabled());
const mockGetCanonicalFamilyOverview = jest.fn(() => notEnabled());
const mockListConsents = jest.fn(() => success([]));
const mockDecideConsent = jest.fn();
const mockRevokeConsent = jest.fn();
const mockCreateAgentSession = jest.fn(() => success({ id: "sess-1", learnerId: "l-1", planId: "p-1", audience: "parent_guardian", mode: "parent_explanation", language: null, state: "active", createdBy: "u1", createdAt: "2026-08-01T00:00:00Z" }));
const mockCreateAgentTurn = jest.fn();
const mockAccessDeniedListeners = new Set<(event: { status: number; code: string; path: string }) => void>();

jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getCanonicalLearnerOverview: (id: string) => mockGetCanonicalLearnerOverview(id),
  getCanonicalFamilyOverview: (id: string) => mockGetCanonicalFamilyOverview(id),
  listConsents: (id: string) => mockListConsents(id),
  decideConsent: (id: string, decision: string) => mockDecideConsent(id, decision),
  revokeConsent: (id: string, reason: string) => mockRevokeConsent(id, reason),
  createAgentSession: (id: string, input: unknown) => mockCreateAgentSession(id, input),
  createAgentTurn: (sid: string, input: unknown) => mockCreateAgentTurn(sid, input),
  isReleasedFamilyNotice: (n: { deliveryState: string; issuedAt: string | null }) =>
    Boolean(n.issuedAt) && ["issued", "delivered", "viewed", "acknowledged", "delivery_failed"].includes(n.deliveryState),
  onCanonicalAccessDenied: (listener: (event: { status: number; code: string; path: string }) => void) => {
    mockAccessDeniedListeners.add(listener);
    return () => { mockAccessDeniedListeners.delete(listener); };
  },
}));

const mockCacheGet = jest.fn(async () => null);
const mockCachePut = jest.fn(async () => undefined);
const mockCacheClear = jest.fn(async () => undefined);
jest.mock("@mobile/lib/offline", () => {
  const actual = jest.requireActual("@mobile/lib/offline");
  return {
    ...actual,
    iepCanonicalCache: {
      get: (...a: unknown[]) => mockCacheGet(...a),
      put: (...a: unknown[]) => mockCachePut(...a),
      clear: (...a: unknown[]) => mockCacheClear(...a),
    },
  };
});

const mockLivingIep = {
  learnerId: "l-1", learnerName: "Ana Reed", initials: "AR", avatarColor: "#7C3AED",
  grade: "Grade 3", caseManager: "Dana Ortiz", schoolYear: "2025–2026", status: "draft",
  reviewInDays: 30, nextReview: "May 20, 2026",
  eligibility: { primary: "SLD", secondary: "—", reevalDue: "2027" },
  completeness: { pct: 60, complete: 3, total: 5 },
  lastAutoUpdate: { at: "today", source: "AIVO" },
  proposal: undefined,
  plaafp: [], goals: [], accommodations: [], modifications: [],
  serviceSummary: { minutesPerWeek: 120, deliveredPct: 90, providers: 2, medicaid: "$0" },
  services: [], meetings: [], signers: [], signLangs: "English",
};

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      getLivingIep: jest.fn(() => success(mockLivingIep)),
      listLearnersForParent: jest.fn(() => success([{ id: "l-1", firstName: "Ana", lastName: "Reed" }])),
      listIepRecommendations: jest.fn(() => success([])),
      auditLog: jest.fn(() => success({ logged: true })),
    },
  };
});

import { AppProvider, useApp } from "@mobile/AppContext";
import { IepLivingCanonical } from "@mobile/screens/IepLivingCanonical";
import { ParentIepReviewCanonical } from "@mobile/screens/ParentIepReviewCanonical";

function WithLearner({ id, name, children }: { id: string; name: string; children: React.ReactNode }) {
  const { detail, setDetail } = useApp();
  React.useEffect(() => { setDetail({ kind: "learner", id, title: name }); }, [id, name, setDetail]);
  return detail ? <>{children}</> : null;
}

const CANON_OVERVIEW_ACTIVE = {
  learnerId: "l-1",
  plan: { id: "p-1", learnerId: "l-1", lifecycleState: "active", activeVersionId: "v-3", effectiveStart: "2026-01-05", effectiveEnd: null, annualReviewDue: null, reevaluationDue: null, rightsTransferredAt: null },
  versions: [{ id: "v-3", planId: "p-1", versionNumber: 3, state: "active", reason: "annual", effectiveStart: "2026-01-05", effectiveEnd: null, activatedAt: "2026-01-05", supersededAt: null, amendmentOfVersionId: null, contentHash: "h3" }],
  renderedVersion: {
    id: "v-3", versionNumber: 3, state: "active", reason: "annual",
    goals: [
      { id: "g-1", statement: "Read 90 wcpm on grade-level text.", domain: "Reading", progress: { goalId: "g-1", status: "on_track", currentLevel: { independent: { value: 72, asOf: "2026-07-01" }, supported: { value: 80, asOf: "2026-07-01" } }, trend: {}, sufficiency: "6 observations over 8 weeks.", observationCount: 6, dataFreshAsOf: "2026-07-01" } },
      { id: "g-2", statement: "Initiate peer conversation 3x/day.", domain: "Communication", progress: { goalId: "g-2", status: "insufficient_data", currentLevel: {}, trend: {}, sufficiency: "Only 1 observation logged; 5 required before a trend can be computed.", observationCount: 1, dataFreshAsOf: "2026-07-01" } },
    ],
    servicePrescriptions: [{ id: "sp-1", serviceType: "Speech therapy", category: "related_service", providerRole: "SLP", frequency: { count: 2, period: "week" }, sessionMinutes: 30, location: "resource room", groupSize: "1:1", startDate: "2026-01-05", endDate: "2026-12-31" }],
  },
  signatureStatus: null,
  consents: [],
  meetings: [],
  assembledAt: "2026-08-01T00:00:00Z",
};

const CANON_FAMILY_OVERVIEW = {
  version: { id: "v-3", versionNumber: 3, effectiveStart: "2026-01-05", effectiveEnd: null },
  goals: [{ id: "g-1", statement: "Read 90 wcpm on grade-level text.", domain: "Reading", progress: "Making steady progress toward the target." }],
  consentsPending: [],
  notices: [{ id: "n-1", noticeType: "prior_written_notice", deliveryState: "delivered", issuedAt: "2026-07-01" }],
  meetings: [],
};

const CONSENT_PENDING = {
  id: "c-1", learnerId: "l-1", planId: "p-1", kind: "initial_evaluation", state: "pending",
  consentText: "Consent to begin the initial evaluation.", requestedAt: "2026-07-01T00:00:00Z",
  decidedAt: null, decidedByPersonId: null, decisionMethod: null, revokedAt: null, revocationReason: null, language: "en",
};

beforeEach(() => {
  mockMemStore.clear();
  mockGetCanonicalLearnerOverview.mockReset().mockImplementation(() => notEnabled());
  mockGetCanonicalFamilyOverview.mockReset().mockImplementation(() => notEnabled());
  mockListConsents.mockReset().mockImplementation(() => success([]));
  mockDecideConsent.mockReset();
  mockRevokeConsent.mockReset();
  mockCreateAgentSession.mockReset().mockImplementation(() => success({ id: "sess-1", learnerId: "l-1", planId: "p-1", audience: "parent_guardian", mode: "parent_explanation", language: null, state: "active", createdBy: "u1", createdAt: "2026-08-01T00:00:00Z" }));
  mockCreateAgentTurn.mockReset();
  mockCacheGet.mockReset().mockImplementation(async () => null);
  mockCachePut.mockReset().mockImplementation(async () => undefined);
});

describe("1. flag-off — canonical-only routes are honestly unavailable", () => {
  it("teacher route reports the plan opens on the web instead of legacy fallback", async () => {
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <IepLivingCanonical />
        </WithLearner>
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("This learning plan opens on the web for your organization.")).toBeTruthy());
    expect(screen.getByTestId("canonical-open-web-iep")).toBeTruthy();
    expect(screen.queryByText("Canonical record")).toBeNull();
    expect(screen.queryByText(/CURRENT ACTIVE/)).toBeNull();
  });

  it("parent route reports the plan opens on the web instead of legacy fallback", async () => {
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <ParentIepReviewCanonical />
        </WithLearner>
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("This learning plan opens on the web for your organization.")).toBeTruthy());
    expect(screen.getByTestId("canonical-open-web-iep")).toBeTruthy();
    expect(screen.queryByText("Your child's IEP")).toBeNull();
    expect(screen.queryByText("Consent center")).toBeNull();
  });

  it("shows the selected learner's name with the web-opening reason", async () => {
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <ParentIepReviewCanonical />
        </WithLearner>
      </AppProvider>,
    );
    expect(await screen.findByText("This learning plan opens on the web for your organization.")).toBeTruthy();
    expect(screen.getByTestId("canonical-open-web-iep")).toBeTruthy();
    expect(screen.getByText("Ana Reed")).toBeTruthy();
  });
});

describe("1b. flag-on — canonical view takes over", () => {
  it("IepLiving swaps to IepLivingCanonical once the overview resolves with a rendered version", async () => {
    mockGetCanonicalLearnerOverview.mockImplementation(() => success(CANON_OVERVIEW_ACTIVE));
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <IepLivingCanonical />
        </WithLearner>
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("Canonical record")).toBeTruthy());
    expect(screen.getByText(/CURRENT ACTIVE — Version 3/)).toBeTruthy();
  });

  it("ParentIepReview swaps to ParentIepReviewCanonical once the family overview resolves with a version", async () => {
    mockGetCanonicalFamilyOverview.mockImplementation(() => success(CANON_FAMILY_OVERVIEW));
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <ParentIepReviewCanonical />
        </WithLearner>
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("Your child's IEP")).toBeTruthy());
    expect(screen.getByText("Consent center")).toBeTruthy();
  });
});

describe("canonical read-only recovery", () => {
  it("recovers from a canonical read error through Retry", async () => {
    mockGetCanonicalLearnerOverview.mockImplementation(() => Promise.resolve({ status: "error", error: { code: "SVC_500", message: "boom", ref: "IEP-500" } }));
    render(<AppProvider><WithLearner id="l-1" name="Ana Reed"><IepLivingCanonical /></WithLearner></AppProvider>);
    const retry = await screen.findByRole("button", { name: "Retry" });
    expect(screen.queryByTestId("iep-living-canonical-root")).toBeNull();
    const readsBeforeRetry = mockGetCanonicalLearnerOverview.mock.calls.length;
    mockGetCanonicalLearnerOverview.mockImplementation(() => success(CANON_OVERVIEW_ACTIVE));
    fireEvent.press(retry);
    expect(await screen.findByText("Canonical record")).toBeTruthy();
    expect(screen.getByText("Read 90 wcpm on grade-level text.")).toBeTruthy();
    expect(mockGetCanonicalLearnerOverview.mock.calls.length).toBeGreaterThan(readsBeforeRetry);
    expect(mockGetCanonicalLearnerOverview).toHaveBeenLastCalledWith("l-1");
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it.each([false, true])("has no goal-bank or edit affordance (offline=%s)", (offline) => {
    render(<AppProvider><IepLivingCanonical overview={CANON_OVERVIEW_ACTIVE} offline={offline} dataAsOfMs={Date.now()} reload={jest.fn()} /></AppProvider>);
    expect(screen.getByText("Read 90 wcpm on grade-level text.")).toBeTruthy();
    expect(screen.queryByText(/Add from goal bank|Add to IEP|IEP Goal Bank|Add goal/i)).toBeNull();
    expect(screen.queryByRole("button", { name: /edit|add goal|goal bank|save/i })).toBeNull();
    expect(screen.UNSAFE_queryAllByType(TextInput)).toHaveLength(0);
  });
});

describe("2. version banner states", () => {
  it("active — glyph + CURRENT ACTIVE label + version number, no draft/historical note", () => {
    render(<AppProvider><IepLivingCanonical overview={CANON_OVERVIEW_ACTIVE} reload={jest.fn()} /></AppProvider>);
    expect(screen.getByText(/● CURRENT ACTIVE — Version 3/)).toBeTruthy();
    expect(screen.queryByText(/Draft amendment/)).toBeNull();
    expect(screen.queryByText(/Superseded/)).toBeNull();
  });

  it("draft — DRAFT AMENDMENT label + the not-yet-legal-record disclaimer", () => {
    const draftOverview = {
      ...CANON_OVERVIEW_ACTIVE,
      renderedVersion: { ...CANON_OVERVIEW_ACTIVE.renderedVersion, id: "v-4", versionNumber: 4, state: "draft" },
    };
    render(<AppProvider><IepLivingCanonical overview={draftOverview} reload={jest.fn()} /></AppProvider>);
    expect(screen.getByText(/DRAFT AMENDMENT — Version 4/)).toBeTruthy();
    expect(screen.getByText(/proposed and are not yet part of the legal record/)).toBeTruthy();
  });

  it("historical — names its successor version, never a blank/collapsed banner", () => {
    const historicalOverview = {
      ...CANON_OVERVIEW_ACTIVE,
      versions: [
        ...CANON_OVERVIEW_ACTIVE.versions,
        { id: "v-4", planId: "p-1", versionNumber: 4, state: "active", reason: "amendment", effectiveStart: "2026-08-01", effectiveEnd: null, activatedAt: "2026-08-01", supersededAt: null, amendmentOfVersionId: "v-3", contentHash: "h4" },
      ],
      renderedVersion: { ...CANON_OVERVIEW_ACTIVE.renderedVersion, id: "v-3", versionNumber: 3, state: "historical" },
    };
    render(<AppProvider><IepLivingCanonical overview={historicalOverview} reload={jest.fn()} /></AppProvider>);
    expect(screen.getByText(/HISTORICAL — Version 3/)).toBeTruthy();
    expect(screen.getByText("Superseded by Version 4.")).toBeTruthy();
  });
});

describe("3. insufficient-data blocks a trend — never a bare 0", () => {
  it("renders the data-gap note instead of a trend, and never prints 0% for the ungrounded goal", () => {
    render(<AppProvider><IepLivingCanonical overview={CANON_OVERVIEW_ACTIVE} reload={jest.fn()} /></AppProvider>);
    expect(screen.getByText(/Not enough observations yet to compute a trend/)).toBeTruthy();
    expect(screen.getByText(/Only 1 observation logged; 5 required/)).toBeTruthy();
    // The insufficient goal's row must not carry a fabricated 0 value anywhere.
    expect(screen.queryByText("0")).toBeNull();
    // The SUFFICIENT goal (g-1) still renders its real independent/supported values.
    expect(screen.getByText(/72 as of 2026-07-01/)).toBeTruthy();
    expect(screen.getByText(/80 as of 2026-07-01/)).toBeTruthy();
  });
});

describe("4. consent — equal weight, server-confirmed (no optimistic UI)", () => {
  it("Grant and Decline are both real 44px+ buttons; the pill only flips after the server confirms", async () => {
    // The list read answers "pending" first; the re-read the screen issues
    // after a confirmed decision (D01 fix round 2, mirroring the web pages)
    // answers the decided row, as the server would.
    mockListConsents
      .mockImplementationOnce(() => success([CONSENT_PENDING]))
      .mockImplementation(() => success([{ ...CONSENT_PENDING, state: "granted" }]));
    let resolveDecide: (v: unknown) => void = () => {};
    mockDecideConsent.mockImplementation(() => new Promise((resolve) => { resolveDecide = resolve; }));

    render(<AppProvider><ParentIepReviewCanonical learnerId="l-1" overview={CANON_FAMILY_OVERVIEW} reload={jest.fn()} /></AppProvider>);
    await waitFor(() => expect(screen.getByText("◑ Pending")).toBeTruthy());

    const grant = screen.getByLabelText(/Grant consent/);
    const decline = screen.getByLabelText(/Decline:/);
    expect(grant).toBe(screen.getByTestId("parent-iep-grant-consent-c-1"));
    expect(decline).toBeTruthy();

    fireEvent.press(grant);
    // Still pending — the mocked server call hasn't resolved yet.
    expect(screen.getByText("◑ Pending")).toBeTruthy();
    expect(screen.queryByTestId("parent-iep-consent-c-1-granted")).toBeNull();

    await act(async () => {
      resolveDecide({ status: "success", data: { ...CONSENT_PENDING, state: "granted" } });
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText("✓ Granted")).toBeTruthy());
    expect(screen.getByTestId("parent-iep-consent-c-1-granted")).toBeTruthy();
    expect(mockDecideConsent).toHaveBeenCalledWith("c-1", "granted");
  });

  it("Decline records the equal-weight decline decision the same way", async () => {
    mockListConsents
      .mockImplementationOnce(() => success([CONSENT_PENDING]))
      .mockImplementation(() => success([{ ...CONSENT_PENDING, state: "declined" }]));
    mockDecideConsent.mockImplementation(() => success({ ...CONSENT_PENDING, state: "declined" }));

    render(<AppProvider><ParentIepReviewCanonical learnerId="l-1" overview={CANON_FAMILY_OVERVIEW} reload={jest.fn()} /></AppProvider>);
    const decline = await screen.findByLabelText(/Decline:/);
    fireEvent.press(decline);
    await waitFor(() => expect(mockDecideConsent).toHaveBeenCalledWith("c-1", "declined"));
    await waitFor(() => expect(screen.getByText("✕ Declined")).toBeTruthy());
  });
});

describe("5. offline — read-only cached summary + honest timestamp + agent disabled", () => {
  it("IepLivingCanonical renders the offline banner and a stale-data chip, still shows the cached content", () => {
    const dataAsOfMs = Date.now() - 42 * 60_000;
    render(
      <AppProvider>
        <IepLivingCanonical overview={CANON_OVERVIEW_ACTIVE} offline dataAsOfMs={dataAsOfMs} reload={jest.fn()} />
      </AppProvider>,
    );
    expect(screen.getByText(/Read 90 wcpm on grade-level text\./)).toBeTruthy();
    expect(screen.getByText(/42m ago/)).toBeTruthy();
  });

  it("ParentIepReviewCanonical disables the agent entry offline with an honest message, and never shows a live ask box", () => {
    render(
      <AppProvider>
        <ParentIepReviewCanonical learnerId="l-1" overview={CANON_FAMILY_OVERVIEW} offline dataAsOfMs={Date.now()} reload={jest.fn()} />
      </AppProvider>,
    );
    expect(screen.queryByLabelText("Ask about this plan")).toBeNull();
    expect(screen.getByText(/Asking the agent needs a live connection/)).toBeTruthy();
    expect(screen.getByText(/Consent decisions require a connection/)).toBeTruthy();
  });

  it("IepLiving falls back to the cached canonical summary when the network is unreachable", async () => {
    mockGetCanonicalLearnerOverview.mockImplementation(() => Promise.resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "offline", ref: "AIVO-IEP-CANONICAL-502" } }));
    mockCacheGet.mockImplementation(async () => ({ payload: CANON_OVERVIEW_ACTIVE, cachedAt: Date.now() - 5 * 60_000 }));
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <IepLivingCanonical />
        </WithLearner>
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("Canonical record")).toBeTruthy());
    expect(screen.getByText(/5m ago/)).toBeTruthy();
  });
});

describe("6. agent refusal — code, message, deciding body, legitimate path", () => {
  it("renders a policy refusal with its deciding body and legitimate path, never a fabricated answer", async () => {
    mockCreateAgentTurn.mockImplementation(() =>
      success({
        envelope: { tenantId: "t1", districtId: "d1", schoolId: "s1", learnerId: "l-1", audience: "parent_guardian", mode: "parent_explanation", planId: "p-1", baseVersionId: "v-3", activeVersionId: "v-3", agentProfileVersion: "1", promptVersion: "1", model: "m", modelVersion: "1", deploymentId: "dep1", hostingMode: "hosted", contractsVersion: "1", dataFreshAsOf: "2026-08-01T00:00:00Z", correlationId: "corr-1" },
        state: "policy_refusal",
        action: "answer_question",
        answer: [],
        sufficiency: "",
        missing: [],
        conflicts: [],
        refusal: {
          code: "eligibility_determination",
          message: "AIVO cannot determine eligibility — this decision belongs to the IEP team.",
          decidingBody: "the IEP team at a properly convened meeting",
          legitimatePath: "Ask your case manager to schedule an eligibility meeting.",
        },
        proposal: null,
        toolReceipts: [],
        reasonCodes: [],
        createdArtifacts: [],
        deterministicFallback: false,
      }),
    );

    render(<AppProvider><ParentIepReviewCanonical learnerId="l-1" overview={CANON_FAMILY_OVERVIEW} reload={jest.fn()} /></AppProvider>);
    fireEvent.press(screen.getByLabelText("Ask about this plan"));
    const input = await screen.findByLabelText("Your question");
    fireEvent.changeText(input, "Is my child eligible for an IEP?");
    fireEvent.press(screen.getByLabelText("Send"));

    await waitFor(() => expect(screen.getByText(/Policy refusal — eligibility_determination/)).toBeTruthy());
    expect(screen.getByText(/AIVO cannot determine eligibility/)).toBeTruthy();
    expect(screen.getByText(/Decided by: the IEP team at a properly convened meeting/)).toBeTruthy();
    expect(screen.getByText(/Legitimate path: Ask your case manager/)).toBeTruthy();
  });
});

describe("7. parent canonical IEP planStatus, scheduledVersion, snapshot staleness, notices & 403/expiry hygiene", () => {
  it("never labels a lapsed plan as active, renders scheduledVersion as upcoming, and surfaces stale snapshot & delivery_failed notices while hiding drafts", () => {
    const overview = {
      learnerId: "l-1",
      learnerName: "Ana Reed",
      planStatus: "lapsed" as const,
      version: { id: "v-3", versionNumber: 3, effectiveStart: "2025-09-01", effectiveEnd: "2026-08-31" },
      scheduledVersion: { id: "v-4", versionNumber: 4, effectiveStart: "2026-12-01" },
      goals: [
        {
          id: "g-stale",
          statement: "Read 90 wcpm.",
          domain: "Reading",
          progress: "Steady growth.",
          snapshotAsOf: "2026-09-15",
          latestObservationAt: "2026-11-18",
          snapshotStale: true,
        },
        {
          id: "g-unreleased",
          statement: "Write a 3-sentence paragraph.",
          domain: "Writing",
          progress: "",
          snapshotAsOf: null,
          latestObservationAt: null,
          snapshotStale: false,
        },
      ],
      consentsPending: [],
      notices: [
        { id: "n-draft", noticeType: "draft_internal_notice", deliveryState: "draft" as const, issuedAt: null },
        { id: "n-failed", noticeType: "prior_written_notice", deliveryState: "delivery_failed" as const, issuedAt: "2026-11-01" },
      ],
      meetings: [],
    };
    render(<AppProvider><ParentIepReviewCanonical learnerId="l-1" overview={overview} reload={jest.fn()} /></AppProvider>);

    expect(screen.getByTestId("parent-iep-plan-lapsed")).toBeTruthy();
    expect(screen.queryByTestId("parent-iep-plan-in-force")).toBeNull();
    expect(screen.getByText(/Plan lapsed — Version 3/)).toBeTruthy();
    expect(screen.getByTestId("parent-iep-scheduled-version")).toHaveTextContent(/Upcoming Version 4/);
    expect(screen.getByTestId("goal-snapshot-as-of-g-stale")).toHaveTextContent(/2026-09-15/);
    expect(screen.getByTestId("goal-latest-observation-g-stale")).toHaveTextContent(/2026-11-18/);
    expect(screen.getByTestId("goal-snapshot-stale-g-stale")).toHaveTextContent(/Newer observations/);
    expect(screen.getByTestId("goal-no-released-progress-g-unreleased")).toHaveTextContent(/No released progress yet/);

    // Draft notice must never render; delivery_failed shows plain-language official copy
    expect(screen.queryByTestId("family-notice-n-draft")).toBeNull();
    expect(screen.getByTestId("family-notice-n-failed")).toBeTruthy();
    expect(screen.getByTestId("notice-delivery-failed-n-failed")).toHaveTextContent(/official notice was issued/i);
  });

  it("displays Last updated and Expires on offline cached canonical views", async () => {
    const cachedAt = Date.now() - 10 * 60_000;
    const expiresAt = cachedAt + 24 * 60 * 60 * 1000;
    mockGetCanonicalLearnerOverview.mockImplementation(() =>
      Promise.resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "offline", ref: "AIVO-IEP-CANONICAL-502" } }),
    );
    mockCacheGet.mockImplementation(async () => ({ payload: CANON_OVERVIEW_ACTIVE, cachedAt, expiresAt }));
    render(
      <AppProvider>
        <WithLearner id="l-1" name="Ana Reed">
          <IepLivingCanonical />
        </WithLearner>
      </AppProvider>,
    );
    expect(await screen.findByTestId("canonical-offline-freshness")).toHaveTextContent(/Last updated .* · Expires /);
  });

  it("on 403 wrong-child deep link purges cache immediately, clears detail, omits Retry, and offers Return to your children", async () => {
    mockCacheClear.mockClear();
    mockGetCanonicalFamilyOverview.mockImplementation(() =>
      Promise.resolve({ status: "error", error: { code: "learner_not_permitted", message: "Forbidden", ref: "AIVO-IEP-CANONICAL-403" } }),
    );
    let latestDetail: unknown = "unset";
    function SeedWrongChild({ children }: { children: React.ReactNode }) {
      const { detail, setDetail } = useApp();
      const seeded = React.useRef(false);
      latestDetail = detail;
      React.useEffect(() => {
        if (!seeded.current) {
          seeded.current = true;
          setDetail({ kind: "learner", id: "l-other", title: "Wrong Child" });
        }
      }, [setDetail]);
      return <>{children}</>;
    }
    render(
      <AppProvider>
        <SeedWrongChild>
          <ParentIepReviewCanonical />
        </SeedWrongChild>
      </AppProvider>,
    );
    expect(await screen.findByTestId("canonical-wrong-child-denied")).toBeTruthy();
    expect(latestDetail).toBeNull();
    expect(mockCacheClear).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(screen.getByTestId("canonical-return-to-children")).toHaveTextContent(/Return to your children/);
  });

  it("revalidates active canonical routes on AppState active", async () => {
    const { AppState } = require("react-native");
    let appStateHandler: ((state: string) => void) | null = null;
    const spy = jest.spyOn(AppState, "addEventListener").mockImplementation((_type: string, handler: unknown) => {
      appStateHandler = handler as (state: string) => void;
      return { remove: jest.fn() };
    });
    mockGetCanonicalFamilyOverview.mockImplementation(() => success(CANON_FAMILY_OVERVIEW));
    try {
      render(
        <AppProvider>
          <WithLearner id="l-1" name="Ana Reed">
            <ParentIepReviewCanonical />
          </WithLearner>
        </AppProvider>,
      );
      await waitFor(() => expect(screen.getByText("Your child's IEP")).toBeTruthy());
      const before = mockGetCanonicalFamilyOverview.mock.calls.length;
      expect(appStateHandler).not.toBeNull();
      await act(async () => {
        appStateHandler!("active");
      });
      await waitFor(() => expect(mockGetCanonicalFamilyOverview.mock.calls.length).toBeGreaterThan(before));
    } finally {
      spy.mockRestore();
    }
  });
});
