// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import { CaregiverGoalsView, CaregiverReportsView } from "./CaregiverViews";

const api = vi.hoisted(() => ({
  getIEPForLearner: vi.fn(),
  listReports: vi.fn(),
  has: vi.fn(),
}));

vi.mock("@/lib/api", () => api);
vi.mock("@/lib/api/wire/access", () => ({ getEffectivePermissions: vi.fn() }));
vi.mock("@/components/parent/views/LessonShellSummaryCard", () => ({ LessonShellSummariesSection: () => null }));
vi.mock("./CaregiverScope", () => ({
  useCaregiverScope: () => ({
    status: "ready",
    activeLearnerId: "selected",
    activeLearner: { learnerId: "selected" },
    learners: [{ learnerId: "selected" }],
    nameFor: () => "Sam",
    invitingParentName: "Ari",
    has: api.has,
  }),
}));

beforeEach(() => { api.has.mockReturnValue(true); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const cases = [
  {
    page: "goals", View: CaregiverGoalsView, read: api.getIEPForLearner,
    empty: { goals: [] }, emptyText: en.caregiver.goals.empty,
    ready: { goals: [{ id: "goal", title: "Compare lengths", progressPct: null }] },
    title: "Compare lengths",
  },
  {
    page: "reports", View: CaregiverReportsView, read: api.listReports,
    empty: [], emptyText: en.caregiver.reports.empty,
    ready: [{ id: "report", title: "Spring report" }], title: "Spring report",
  },
];

function show(View: typeof CaregiverGoalsView) {
  const { accessTitle, accessBody, denied, goals, learnersPicker, reports } = en.caregiver;
  const { actions, aLearner, states, theParent } = en.common;
  const messages = {
    caregiver: { accessTitle, accessBody, denied, goals, learnersPicker, reports },
    common: { actions, aLearner, states, theParent },
    errors: en.errors,
  };
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <View />
    </NextIntlClientProvider>,
  );
}

describe.each(cases)("caregiver $page", ({ View, read, empty, emptyText, ready, title }) => {
  it("retries an unavailable read for the selected learner without showing an empty result", async () => {
    read.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "raw service error" } })
      .mockResolvedValueOnce({ status: "success", data: ready });
    const user = userEvent.setup();
    show(View);
    expect(screen.getByText(en.common.states.loading)).toBeTruthy();
    const alert = await screen.findByRole("alert");
    expect(screen.queryByText(emptyText)).toBeNull();
    expect(screen.queryByText("raw service error")).toBeNull();
    await user.click(within(alert).getByRole("button", { name: en.common.actions.tryAgain }));
    expect(await screen.findByText(title)).toBeTruthy();
    expect(read.mock.calls).toEqual([["selected"], ["selected"]]);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText("0%")).toBeNull();
  });

  it("requires a real successful empty list before showing the empty state", async () => {
    read.mockResolvedValue({ status: "success", data: empty });
    show(View);
    expect(await screen.findByText(emptyText)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not infer an empty list from a missing payload", async () => {
    read.mockResolvedValue({ status: "success" });
    show(View);
    expect(await screen.findByRole("button", { name: en.common.actions.tryAgain })).toBeTruthy();
    expect(screen.queryByText(emptyText)).toBeNull();
  });

  it("makes no read when permission is withheld", () => {
    api.has.mockReturnValue(false);
    show(View);
    expect(screen.getByText(en.caregiver.denied.title)).toBeTruthy();
    expect(read).not.toHaveBeenCalled();
  });
});

it("treats a degraded IEP with no goals as unavailable", async () => {
  api.getIEPForLearner.mockResolvedValue({ status: "success", data: { degraded: true, goals: [] } });
  show(CaregiverGoalsView);
  expect(await screen.findByRole("button", { name: en.common.actions.tryAgain })).toBeTruthy();
  expect(screen.queryByText(en.caregiver.goals.empty)).toBeNull();
});
