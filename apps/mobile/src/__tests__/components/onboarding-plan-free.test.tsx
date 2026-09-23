/**
 * P05 — the onboarding plan station's explicit Free choice, rendered against
 * the REAL shared api client (`@/lib/api` activateFreePlan + the BFF
 * transport) with only `fetch` stubbed at the wire.
 *
 * Scheduled mobile E2E run 35815707186 (Android shard 3, job 107041748555):
 * both onboarding-school flows stopped at step-062 with "Continue with Free"
 * still on screen above "Something changed while you were working. Reload and
 * try again." billing-svc had answered 409 (tenant-level "active
 * subscription"); the transport reported a bare SVC_409 and PlanStep's
 * SUBSCRIPTION_ACTIVE branch never ran. The earlier unit coverage mocked
 * `api.activateFreePlan` itself, so it could not see that mismatch — this
 * suite deliberately keeps the real client in the loop.
 *
 * Pinned:
 *   - the request names the learner (per-learner coverage) and Free is $0 /
 *     no card from the server's own answer;
 *   - a verdict naming THIS learner renders the plan-active continuation;
 *   - the nightly bare/tenant-level 409 never renders the generic conflict
 *     copy: the explicit $0 choice stays, with a server re-check;
 *   - a tenant-level verdict re-reads THIS learner's plan, and only live
 *     coverage completes the step; a lapsed paid plan never reads as active.
 */
import * as React from "react";
import { Platform } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

Platform.OS = "android";

jest.mock("@mobile/lib/distribution", () => ({
  getAndroidDistribution: () => "direct",
  isExternalCheckoutEnabled: () => false,
}));
jest.mock("@mobile/lib/googlePlayBilling", () => ({
  playBillingSupported: () => false,
  getSubscriptionOffers: async () => ({ ok: false, error: "unsupported" }),
  launchPurchase: async () => ({ ok: false, error: "unsupported" }),
  queryPurchases: async () => ({ ok: false, error: "unsupported" }),
  defaultOfferFor: () => null,
}));
jest.mock("@mobile/lib/iap", () => ({
  iapSupported: () => false,
  getProducts: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
  requestPurchase: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
  restorePurchases: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
  finishTransaction: async () => ({ ok: false, error: "unsupported", code: "IAP_UNSUPPORTED" }),
}));
jest.mock("@mobile/AppContext", () => ({
  useSessionTenantId: () => "tenant-1",
  useApp: () => ({ scenario: "populated", role: "parent", setScreen: jest.fn() }),
}));

const LEARNER = "11111111-1111-4111-8111-111111111111";

const FREE_PLAN_READ = {
  learnerId: LEARNER, planId: "free", planVersion: "v", displayName: "AIVO Free", priceLabel: "$0",
  sponsorshipType: "free", status: "active", source: "none", cancelAtPeriodEnd: false,
  currentPeriodEnd: null, selectedSubjects: [], selectableSubjectLimit: 0,
};
let mockLearnerPlan: Record<string, unknown> = FREE_PLAN_READ;
const mockGetLearnerPlan = jest.fn(async () => ({ status: "success", data: mockLearnerPlan }));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      // The REAL activateFreePlan (and transport) — only reads are faked.
      ...actual.api,
      listPlans: () =>
        ok([
          { id: "free", name: "AIVO Free", priceLabel: "$0", amountCents: 0, trialDays: 0, weeklyInstructionMinutes: 60, features: ["English Language Arts and Mathematics"] },
          { id: "pro", name: "AIVO Pro", priceLabel: "$39.99/learner/month", amountCents: 3999, trialDays: 14, features: ["Unlimited English Language Arts and Mathematics"] },
          { id: "premium", name: "AIVO Premium", priceLabel: "$59.99/learner/month", amountCents: 5999, trialDays: 14, features: ["Unlimited access to all supported subjects"] },
        ]),
      getLearnerPlan: () => mockGetLearnerPlan(),
    },
  };
});

import { PlanStep } from "@mobile/components/onboarding/PlanStep";

/** The billing-svc wire answer for POST /api/billing/free/activate. */
let mockActivate: { status: number; body: unknown } = { status: 200, body: {} };
const fetchMock = jest.fn(async (url: string, _init?: RequestInit) => {
  if (String(url).includes("/api/billing/free/activate")) {
    return { ok: mockActivate.status < 300, status: mockActivate.status, json: async () => mockActivate.body } as Response;
  }
  throw new Error(`unexpected fetch ${url}`);
});

const CONFLICT_COPY = /Something changed while you were working/;

async function chooseFree(onDone = jest.fn()) {
  render(<PlanStep learnerId={LEARNER} onDone={onDone} />);
  fireEvent.press(await screen.findByTestId("onboarding-plan-free"));
  fireEvent.press(await screen.findByTestId("onboarding-plan-free-continue"));
  return onDone;
}

function sentBody(): Record<string, unknown> {
  const call = fetchMock.mock.calls.find(([u]) => String(u).includes("/api/billing/free/activate"));
  expect(call).toBeTruthy();
  return JSON.parse(String((call![1] as RequestInit).body));
}

beforeEach(() => {
  (globalThis as { fetch?: unknown }).fetch = fetchMock;
  fetchMock.mockClear();
  mockGetLearnerPlan.mockClear();
  mockLearnerPlan = FREE_PLAN_READ;
});

describe("PlanStep — explicit Free choice through the real client", () => {
  it("activates Free for THIS learner at $0 with no card, then continues with freeChosen", async () => {
    mockActivate = {
      status: 200,
      body: { status: "activated", tenantId: "tenant-1", learnerId: LEARNER, plan: "free", amountCents: 0, requiresPaymentMethod: false, includedTutors: ["sage", "nova"], weeklyInstructionMinutes: 60, learnerLimit: null },
    };
    const onDone = await chooseFree();
    const cta = await screen.findByTestId("onboarding-plan-continue-assessment");
    expect(sentBody()).toEqual({ tenantId: "tenant-1", learnerId: LEARNER });
    expect(screen.getByText(/all set on AIVO Free/)).toBeTruthy();
    fireEvent.press(cta);
    expect(onDone).toHaveBeenCalledWith({ freeChosen: true });
  });

  it("a verdict decided for THIS learner renders the server-confirmed plan-active continuation", async () => {
    mockActivate = {
      status: 409,
      body: { error: "Learner is already covered by an active paid plan", code: "SUBSCRIPTION_ACTIVE", plan: "pro", status: "active", source: "assignment", learnerId: LEARNER },
    };
    const onDone = await chooseFree();
    const cta = await screen.findByTestId("onboarding-plan-continue-assessment");
    expect(screen.getByText(/Your AIVO Pro plan is active/)).toBeTruthy();
    expect(screen.queryByText(CONFLICT_COPY)).toBeNull();
    fireEvent.press(cta);
    // Covered, not Free: nothing was downgraded.
    expect(onDone).toHaveBeenCalledWith({ freeChosen: false });
  });

  it("the nightly bare 409 no longer dead-ends on the generic conflict copy — $0 stays, with a server re-check", async () => {
    // Exactly what billing-svc sent in run 35815707186 (no code, no learner).
    mockActivate = {
      status: 409,
      body: { error: "Tenant has an active subscription; cancel it to downgrade to Free", plan: "pro", status: "active" },
    };
    await chooseFree();
    await waitFor(() => expect(screen.getByTestId("onboarding-plan-error")).toBeTruthy());
    expect(screen.queryByText(CONFLICT_COPY)).toBeNull();
    // A tenant-level verdict says nothing about THIS child, so it is never
    // rendered as "your plan is active"; the learner's plan is re-read instead.
    expect(screen.queryByTestId("onboarding-plan-continue-assessment")).toBeNull();
    expect(screen.getByText(/couldn.t save your Free selection/)).toBeTruthy();
    expect(mockGetLearnerPlan.mock.calls.length).toBeGreaterThanOrEqual(2);
    // The explicit $0 choice is still one tap away, and a re-check is offered.
    expect(screen.getByTestId("onboarding-plan-free-continue")).toBeTruthy();
    expect(screen.getByTestId("onboarding-plan-recheck")).toBeTruthy();
    // A device run's hierarchy dump now names the transport outcome.
    expect(screen.getByTestId("onboarding-plan-error-ref").props.children).toBe("Support reference: AIVO-SVC-409");
  });

  it("a tenant-level verdict completes the step only when THIS learner's re-read plan is live paid coverage", async () => {
    mockActivate = {
      status: 409,
      body: { error: "Tenant has an active subscription; cancel it to downgrade to Free", code: "SUBSCRIPTION_ACTIVE", plan: "premium", status: "trialing", source: "tenant" },
    };
    render(<PlanStep learnerId={LEARNER} onDone={jest.fn()} />);
    fireEvent.press(await screen.findByTestId("onboarding-plan-free"));
    // The server now shows THIS learner on a live Premium trial.
    mockLearnerPlan = { ...FREE_PLAN_READ, planId: "premium", displayName: "AIVO Premium", status: "trialing", source: "assignment", sponsorshipType: "consumer" };
    fireEvent.press(await screen.findByTestId("onboarding-plan-free-continue"));
    await screen.findByTestId("onboarding-plan-continue-assessment");
    expect(screen.getByText(/Your AIVO Premium plan is active/)).toBeTruthy();
  });

  it("the re-check reads the server again and never invents coverage", async () => {
    mockActivate = { status: 500, body: { error: "boom" } };
    await chooseFree();
    const recheck = await screen.findByTestId("onboarding-plan-recheck");
    const before = mockGetLearnerPlan.mock.calls.length;
    fireEvent.press(recheck);
    await waitFor(() => expect(mockGetLearnerPlan.mock.calls.length).toBeGreaterThan(before));
    // Still Free on the server: the choice is still there, no "plan active".
    expect(screen.getByTestId("onboarding-plan-free-continue")).toBeTruthy();
    expect(screen.queryByTestId("onboarding-plan-continue-assessment")).toBeNull();
  });

  it("a LAPSED paid plan on resume is not rendered as active — the parent still chooses", async () => {
    mockLearnerPlan = { ...FREE_PLAN_READ, planId: "pro", displayName: "AIVO Pro", status: "canceled", source: "tenant", sponsorshipType: "consumer" };
    render(<PlanStep learnerId={LEARNER} onDone={jest.fn()} />);
    expect(await screen.findByTestId("onboarding-plan-free")).toBeTruthy();
    await waitFor(() => expect(mockGetLearnerPlan).toHaveBeenCalled());
    expect(screen.queryByText(/plan is active/)).toBeNull();
    expect(screen.queryByTestId("onboarding-plan-continue-assessment")).toBeNull();
  });
});
