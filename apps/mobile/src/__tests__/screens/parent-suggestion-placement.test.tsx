/**
 * E2E-11: the parent's placement suggestion on mobile (ParentSuggestions list
 * and ParentSuggestionDetail) states which level lessons use while it is
 * unanswered, that the level is provisional, what is proposed and where the
 * 24 h and 72 h reminders stand.
 *
 * The real screens render through the real mobile i18n runtime and the real
 * shared catalogs, so a missing key or an unresolved placeholder fails here.
 * Only the network client and navigation are replaced.
 */
import * as React from "react";
import { cleanup, render, screen, within } from "@testing-library/react-native";

const mockList = jest.fn();
const mockEngagements = jest.fn();
const mockNavigate = jest.fn();
const mockIntent = { params: { learnerId: "learner-1" }, query: { recommendation: "rec-placement-math" } };
const mockRoster = { scope: "parent", list: [{ id: "learner-1" }], active: { id: "learner-1" }, activeId: "learner-1", setActiveLearnerId: jest.fn(), mustChoose: false, noAccess: false, loading: false, permitted: true };
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ navigate: mockNavigate }), useRouteIntent: () => mockIntent }));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => mockRoster,
  LearnerSwitcher: () => require("react").createElement(require("react-native").View, { testID: "learner-picker" }),
  ScopeGate: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/lib/api/recommendation-approvals", () => ({
  ...jest.requireActual("@/lib/api/recommendation-approvals"),
  listPendingProfileRecommendations: (...args: unknown[]) => mockList(...args),
  listRecommendationEngagements: (...args: unknown[]) => mockEngagements(...args),
}));

import { LocaleProvider } from "@mobile/i18n";
import { ParentSuggestions } from "@mobile/screens/ParentSuggestions";
import { ParentSuggestionDetail } from "@mobile/screens/ParentSuggestionDetail";

const UNANSWERED = {
  subjectKey: "math",
  servedBand: "7",
  servedPolicy: "delivery-policy/1",
  proposedBand: "5",
  provisional: true,
  remindersSent: 0,
  lastReminderAt: null,
  nextReminderAt: "2026-11-21T10:00:00.000Z",
  escalatedAt: null,
};

/** A placement suggestion as recommendation-svc sends it. */
function placement(placementConsent?: Record<string, unknown>) {
  return {
    id: "rec-placement-math",
    learnerId: "learner-1",
    type: "delivery_level_change",
    policyVersion: "delivery-policy/2",
    title: "Update math placement to grade 5 (parent consent required)",
    parentSummary: "Discovery places math at grade 5.",
    currentValue: "7",
    proposedValue: { subjectKey: "math", from: "7", to: "5", changeKind: "baseline_placement_v2_consent" },
    confidence: 0.8,
    safety: { requiresParentApproval: true, affectsIEP: false, affectsInstructionalAccess: true, reversible: true },
    status: "PENDING",
    createdAt: "2026-11-20T10:00:00.000Z",
    updatedAt: "2026-11-20T10:00:00.000Z",
    ...(placementConsent ? { placementConsent } : {}),
  };
}

const ok = (data: unknown) => ({ status: "success", data });
const inLocale = (locale: string, node: React.ReactElement) => render(<LocaleProvider initialLocale={locale}>{node}</LocaleProvider>);
const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { onLine: true } });
  mockEngagements.mockResolvedValue(ok([]));
});
afterEach(cleanup);
afterAll(() => {
  if (originalNavigator) Object.defineProperty(globalThis, "navigator", originalNavigator);
  else Reflect.deleteProperty(globalThis, "navigator");
});

test("the detail screen says which level is in use, that it is provisional, the proposal and the next reminder", async () => {
  mockList.mockResolvedValue(ok([placement(UNANSWERED)]));
  inLocale("en", <ParentSuggestionDetail />);
  const notice = await screen.findByTestId("placement-in-use-rec-placement-math");
  expect(within(notice).getByTestId("placement-in-use-inUse").props.children).toBe("Lessons use grade 7 for now.");
  expect(within(notice).getByTestId("placement-in-use-provisional").props.children).toBe(
    "This level is provisional. It stays in use until a parent approves or declines this placement.",
  );
  expect(within(notice).getByTestId("placement-in-use-proposed").props.children).toBe("This card proposes grade 5.");
  expect(within(notice).getByTestId("placement-in-use-nextReminder").props.children).toMatch(/^The next reminder is due on Nov 21, 2026\.$/);
  expect(within(notice).queryByTestId("placement-in-use-reminded")).toBeNull();
  // The decision stays the parent's, on the screen's own controls.
  expect(screen.getByTestId("suggestions-approve")).toBeTruthy();
  expect(screen.getByTestId("suggestions-decline")).toBeTruthy();
});

test("after both reminders and the escalation, the detail screen says so", async () => {
  mockList.mockResolvedValue(
    ok([
      placement({
        ...UNANSWERED,
        remindersSent: 2,
        lastReminderAt: "2026-11-23T10:05:00.000Z",
        nextReminderAt: null,
        escalatedAt: "2026-11-23T10:05:00.000Z",
      }),
    ]),
  );
  inLocale("en", <ParentSuggestionDetail />);
  const notice = await screen.findByTestId("placement-in-use-rec-placement-math");
  expect(within(notice).getByTestId("placement-in-use-reminded").props.children).toBe("Two reminders were sent. The last one was on Nov 23, 2026.");
  expect(within(notice).getByTestId("placement-in-use-escalated").props.children).toBe(
    "On Nov 23, 2026 the other adults on the care team were told this is still waiting. Only a parent can decide.",
  );
  expect(within(notice).queryByTestId("placement-in-use-nextReminder")).toBeNull();
});

test("the suggestions list shows the level in use on the placement row", async () => {
  mockList.mockResolvedValue(ok([placement({ ...UNANSWERED, remindersSent: 1, lastReminderAt: "2026-11-21T10:05:00.000Z", nextReminderAt: "2026-11-23T10:00:00.000Z" })]));
  inLocale("en", <ParentSuggestions />);
  const row = await screen.findByTestId("suggestion-row-rec-placement-math");
  expect(within(row).getByTestId("placement-in-use-inUse").props.children).toBe("Lessons use grade 7 for now.");
  expect(within(row).getByTestId("placement-in-use-reminded").props.children).toBe("A reminder was sent on Nov 21, 2026.");
  expect(within(row).getByTestId("placement-in-use-nextReminder").props.children).toBe("The next reminder is due on Nov 23, 2026.");
});

test("kindergarten is named, and a level the service did not send is never guessed", async () => {
  mockList.mockResolvedValue(ok([placement({ ...UNANSWERED, servedBand: "K", proposedBand: "1" })]));
  const first = inLocale("en", <ParentSuggestionDetail />);
  expect((await screen.findByTestId("placement-in-use-inUse")).props.children).toBe("Lessons use kindergarten level for now.");
  first.unmount();
  mockList.mockResolvedValue(ok([placement({ ...UNANSWERED, servedBand: "seven", proposedBand: null })]));
  inLocale("en", <ParentSuggestionDetail />);
  expect((await screen.findByTestId("placement-in-use-inUse")).props.children).toBe("Lessons stay at the current level for now.");
  expect(screen.queryByTestId("placement-in-use-proposed")).toBeNull();
});

test("the notice is in the parent's language with no placeholder left on screen", async () => {
  mockList.mockResolvedValue(ok([placement(UNANSWERED)]));
  inLocale("es", <ParentSuggestionDetail />);
  const notice = await screen.findByTestId("placement-in-use-rec-placement-math");
  expect(within(notice).getByTestId("placement-in-use-inUse").props.children).toBe("Por ahora, las lecciones usan el nivel de grado 7.");
  for (const id of ["inUse", "provisional", "proposed", "nextReminder"]) {
    expect(String(within(notice).getByTestId(`placement-in-use-${id}`).props.children)).not.toMatch(/[{}]/);
  }
});

test("a placement suggestion without the facts, and an answered one, show no notice", async () => {
  mockList.mockResolvedValue(ok([placement()]));
  const first = inLocale("en", <ParentSuggestionDetail />);
  await screen.findByTestId("suggestions-detail");
  expect(screen.queryByTestId("placement-in-use-rec-placement-math")).toBeNull();
  first.unmount();
  mockList.mockResolvedValue(ok([placement({ ...UNANSWERED, provisional: false })]));
  inLocale("en", <ParentSuggestionDetail />);
  await screen.findByTestId("suggestions-detail");
  expect(screen.queryByTestId("placement-in-use-rec-placement-math")).toBeNull();
});
