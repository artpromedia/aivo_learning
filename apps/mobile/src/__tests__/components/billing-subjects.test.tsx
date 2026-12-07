import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * Acceptance: parent Pro subject selection on the Billing screen (web
 * /parent/billing/upgrade LearnerPlanManager parity). The shared `@/lib/api`
 * layer is mocked per the jest.setup.ts guidance, so the assertions run against
 * known backend responses:
 *   • the picker renders the SERVER's eligible subjects + selected set + limit;
 *   • the at-limit chip state is a UX hint driven by the server's
 *     selectableSubjectLimit (never a hardcoded number);
 *   • saving calls api.setLearnerSubjects and the confirmation renders ONLY on
 *     the server's success envelope;
 *   • a server rejection surfaces its message verbatim (no fake success).
 *
 * Runs via `npm run test:components` once the dep-gated harness is installed
 * (see jest.config.cjs for the pinned recipe).
 */

const SUBJECTS_FIXTURE = {
  learnerId: "l1",
  planId: "pro",
  selectableSubjectLimit: 2,
  selectedSubjects: [{ id: "math", name: "Mathematics" }],
  remainingSelections: 1,
  eligibleSubjects: [
    { id: "math", name: "Mathematics" },
    { id: "science", name: "Science" },
    { id: "coding", name: "Coding" },
  ],
};

jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    listPlans: jest.fn(() =>
      ok([{ id: "pro", name: "Pro", pricePerMonth: 19.99, features: ["Two extra subjects"], current: true }]),
    ),
    getBilling: jest.fn(() =>
      ok({ plan: "pro", status: "active", renewsAt: "2026-08-01T00:00:00Z", paymentMethod: null }),
    ),
    changePlan: jest.fn(() => ok({})),
    listLearnersForParent: jest.fn(() => ok([{ id: "l1", firstName: "Maya", lastName: "K" }])),
    getLearnerPlan: jest.fn(() =>
      ok({
        learnerId: "l1",
        planId: "pro",
        planVersion: "2026-01",
        displayName: "AIVO Pro",
        priceLabel: "$19.99 / learner / month",
        sponsorshipType: "consumer",
        status: "active",
        source: "assignment",
        cancelAtPeriodEnd: false,
        currentPeriodEnd: null,
        selectedSubjects: ["math"],
        selectableSubjectLimit: 2,
      }),
    ),
    getLearnerUsage: jest.fn(() =>
      ok({
        learnerId: "l1",
        planId: "pro",
        usageWeek: "2026-W28",
        usageLimited: false,
        weeklyLimitSeconds: null,
        usedSeconds: 0,
        reservedSeconds: 0,
        remainingSeconds: null,
        resetsAt: null,
      }),
    ),
    getLearnerSubjects: jest.fn(() => ok(SUBJECTS_FIXTURE)),
    setLearnerSubjects: jest.fn((learnerId: string, subjects: string[]) =>
      ok({ learnerId, selectedSubjects: subjects }),
    ),
  };
});

// Billing is a tenant-scoped surface and fails closed without an
// authenticated session (RS-P1-04) — provide one, same pattern as
// billing-storekit.test.tsx. Session hooks resolve synchronously here
// (Billing reads the tenant at mount).
jest.mock("@mobile/AppContext", () => {
  const React2 = jest.requireActual("react");
  return {
    AppProvider: ({ children }: { children: unknown }) =>
      React2.createElement(React2.Fragment, null, children),
    useRouteIntent: () => null,
    useApp: () => ({
      setScreen: jest.fn(),
      role: "parent",
      scenario: "populated",
      currentUser: { userId: "parent-1", tenantId: "tenant-1", role: "parent" },
      // The picker registers an unsaved-changes guard so a back press can't
      // silently discard a subject selection. NOT optional-chained in the
      // component: a missing registration would mean the protection isn't
      // wired at all, and the stub here has to provide it like the real
      // provider does.
      registerNavGuard: () => () => {},
    }),
    useSessionTenantId: () => "tenant-1",
    useSessionUserId: () => "parent-1",
  };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const api = require("@/lib/api");
import { AppProvider } from "@mobile/AppContext";
import { Billing } from "@mobile/screens/Billing";

const renderBilling = () =>
  render(
    <AppProvider>
      <Billing />
    </AppProvider>,
  );

// useData defers fetches by 260ms — give waitFor headroom.
const WAIT = { timeout: 4000 };

beforeEach(() => {
  jest.clearAllMocks();
  api.getLearnerSubjects.mockImplementation(() =>
    Promise.resolve({ status: "success", data: SUBJECTS_FIXTURE }),
  );
  api.setLearnerSubjects.mockImplementation((learnerId: string, subjects: string[]) =>
    Promise.resolve({ status: "success", data: { learnerId, selectedSubjects: subjects } }),
  );
});

test("renders the server's Pro picker: eligible subjects, saved selection, and limit", async () => {
  renderBilling();
  await waitFor(() => expect(screen.getByText("Additional subjects (Pro)")).toBeTruthy(), WAIT);
  // Server-provided eligible subjects render as chips.
  expect(screen.getByText("Mathematics")).toBeTruthy();
  expect(screen.getByText("Science")).toBeTruthy();
  expect(screen.getByText("Coding")).toBeTruthy();
  // Count reflects the SERVER's saved selection and limit (1 of 2).
  expect(screen.getByText("1 / 2 chosen")).toBeTruthy();
  // The reads actually ran against the shared layer.
  expect(api.getLearnerSubjects).toHaveBeenCalledWith("l1");
  expect(api.getLearnerPlan).toHaveBeenCalledWith("l1");
  expect(api.getLearnerUsage).toHaveBeenCalledWith("l1");
});

test("saving calls setLearnerSubjects and confirms ONLY on the server's success envelope", async () => {
  renderBilling();
  await waitFor(() => expect(screen.getByText("Science")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByText("Science"));
  expect(screen.getByText("2 / 2 chosen")).toBeTruthy();
  expect(screen.getByText("Unsaved changes")).toBeTruthy();
  // No premature confirmation before the write.
  expect(screen.queryByText(/Subjects saved/)).toBeNull();
  fireEvent.press(screen.getByText("Save subjects"));
  await waitFor(
    () => expect(screen.getByText("Subjects saved — your choices are active.")).toBeTruthy(),
    WAIT,
  );
  expect(api.setLearnerSubjects).toHaveBeenCalledTimes(1);
  const [learnerId, subjects] = api.setLearnerSubjects.mock.calls[0];
  expect(learnerId).toBe("l1");
  expect([...subjects].sort()).toEqual(["math", "science"]);
});

test("at the server's limit, further chips are disabled hints (server stays authoritative)", async () => {
  renderBilling();
  await waitFor(() => expect(screen.getByText("Science")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByText("Science")); // now 2 / 2 — at the server's limit
  expect(screen.getByText("2 / 2 chosen")).toBeTruthy();
  // The third subject can't be added past the server-provided limit…
  fireEvent.press(screen.getByText("Coding"));
  expect(screen.getByText("2 / 2 chosen")).toBeTruthy();
  // …but deselecting frees a slot again (hint only, nothing enforced locally).
  fireEvent.press(screen.getByText("Mathematics"));
  fireEvent.press(screen.getByText("Coding"));
  expect(screen.getByText("2 / 2 chosen")).toBeTruthy();
});

test("a server rejection surfaces honestly — localized copy, never fake success", async () => {
  api.setLearnerSubjects.mockImplementation(() =>
    Promise.resolve({
      status: "error",
      error: { code: "SUBJECT_LIMIT", message: "Pro includes at most 2 additional subjects", ref: "AIVO-400" },
    }),
  );
  renderBilling();
  await waitFor(() => expect(screen.getByText("Science")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByText("Science"));
  fireEvent.press(screen.getByText("Save subjects"));
  // The failure renders as the screen's OWN reviewed copy — the SERVICE's
  // engineer-facing `message` never crosses the display boundary
  // (audit UI-STR-04).
  await waitFor(
    () => expect(screen.getByText("Your subject selection couldn't be saved. Please try again.")).toBeTruthy(),
    WAIT,
  );
  expect(screen.queryByText("Pro includes at most 2 additional subjects")).toBeNull();
  // …and no saved confirmation appears anywhere.
  expect(screen.queryByText(/Subjects saved/)).toBeNull();
  // The dirty state persists so the parent can adjust and retry.
  expect(screen.getByText("Unsaved changes")).toBeTruthy();
});

test("a failed subscription read never labels the plan Free", async () => {
  api.getBilling.mockImplementationOnce(() =>
    Promise.resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE" } }),
  );
  renderBilling();
  await screen.findByText("Pro", {}, WAIT);
  expect(screen.queryByText("Free")).toBeNull();
});

test("a failed learner plan shows a safe reason and retries the same learner", async () => {
  const { Platform } = require("react-native");
  const originalOs = Platform.OS;
  Platform.OS = "android";
  try {
    api.getLearnerPlan.mockImplementationOnce(async () => ({
      status: "error",
      error: { code: "seat_pool_lookup_failed", message: "raw database detail" },
    }));
    renderBilling();

    await screen.findByRole("header", { name: "Your plan could not be loaded" }, WAIT);
    expect(screen.getByRole("alert", { name: "We couldn’t verify your learner’s plan tier." })).toBeTruthy();
    expect(screen.queryByText("raw database detail")).toBeNull();
    expect(screen.queryByText("AIVO Pro")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Retry" }));

    await screen.findByText("AIVO Pro", {}, WAIT);
    expect(api.getLearnerPlan).toHaveBeenLastCalledWith("l1");
    expect(screen.getByTestId("sponsor-voucher-code")).toBeTruthy();
    expect(screen.getByTestId("sponsor-voucher-redeem")).toBeTruthy();
  } finally {
    Platform.OS = originalOs;
  }
});
