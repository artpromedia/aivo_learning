// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import ParentProgressPage from "@/app/parent/progress/page";
import OverviewTab from "@/app/parent/learners/[learnerId]/page";
import HomeworkTab from "@/app/parent/learners/[learnerId]/homework/page";
import { LearnersView } from "./views/LearnersView";
import { ReportsView } from "./views/ReportsView";
import { SessionsView } from "./views/SessionsView";
import { TeamView } from "./views/TeamView";
import { CalendarView } from "./views/CalendarView";
import { ParentLearnerProvider } from "./ParentLearnerContext";

const api = vi.hoisted(() => ({
  listLearnersForParent: vi.fn(), getLearner: vi.fn(), getMasteryMap: vi.fn(),
  getIEPForLearner: vi.fn(), listLessonRuns: vi.fn(), listTeamMembers: vi.fn(),
  getBrainProfile: vi.fn(), listHomework: vi.fn(), listReports: vi.fn(),
  listSessions: vi.fn(), listCalendarEvents: vi.fn(), getBaselineReadiness: vi.fn(),
}));
const tenantFlags = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ userId: "parent", role: "parent", tenantId: "family" }),
}));
vi.mock("@/server/services/tenant-flags", () => ({ resolveWebTenantFlags: tenantFlags }));
vi.mock("@/lib/api", () => api);
vi.mock("next/navigation", () => ({ useParams: () => ({ learnerId: "sample" }) }));

// Keep the real roster provider, useResult, translations, error and retry controls.
// Independent panels below these reads do not participate in their state.
vi.mock("@/components/home/contract", () => ({ trackHomeEvent: vi.fn() }));
vi.mock("./views/ProgressView", () => ({
  ParentProgressPanel: ({ learnerId }: { learnerId: string }) => <div data-testid="progress-panel">{learnerId}</div>,
}));
vi.mock("./views/FamilyProgress", () => ({
  FamilyProgress: ({ learnerId }: { learnerId: string }) => <div data-testid="family-progress">{learnerId}</div>,
}));
vi.mock("./RecommendationApprovalsCard", () => ({ RecommendationApprovalsCard: () => null }));
vi.mock("./AdaptationExplainabilityCard", () => ({ AdaptationExplainabilityCard: () => null }));
vi.mock("./LevelVsGradeStrip", () => ({ LevelVsGradeStrip: () => null }));
vi.mock("./KParentProgressMount", () => ({ KParentProgressMount: () => null }));
vi.mock("@/components/oversight/OversightPanel", () => ({ OversightPanel: () => null }));
vi.mock("@/components/measurement/GuardianParticipationCard", () => ({ GuardianParticipationCard: () => null }));
vi.mock("@/components/shared/LearnerSupportCasesCard", () => ({ LearnerSupportCasesCard: () => null }));
vi.mock("@/components/learner/homework/homeworkStudioModel", () => ({ resolveHomeworkStudioDomain: vi.fn() }));
vi.mock("@/components/shared/HomeworkOversightReview", () => ({ HomeworkReviewButton: () => null }));
vi.mock("./ParentHomeworkSolutionHistory", () => ({ ParentHomeworkSolutionHistory: () => null }));
vi.mock("./ParentHomeworkHelperStatus", () => ({ ParentHomeworkHelperStatus: () => null }));

vi.mock("@/lib/subjects/canonical", () => ({ subjectDisplayName: (id: string) => id }));
vi.mock("@/lib/download", () => ({ downloadPdf: vi.fn() }));
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/states/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
const teamReads = vi.hoisted(() => ({
  listGrantsForLearner: vi.fn(), listInvitationsForLearner: vi.fn(), getCatalogue: vi.fn(),
}));
vi.mock("@/lib/api/wire/access", () => teamReads);
vi.mock("@/lib/readiness/model", () => ({}));
vi.mock("./readiness/RequirementChip", () => ({}));
vi.mock("./readiness/EvidenceStateBadge", () => ({}));
vi.mock("./views/LessonShellSummaryCard", () => ({ LessonShellSummariesSection: () => null }));

const learner = { id: "sample", firstName: "Sam", status: "active", streakDays: 0, age: 9, gradeBand: "3-5" };
const success = (data: unknown) => ({ status: "success", data });
const outage = { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "private service details" } };
const retry = en.common.actions.tryAgain;
const unavailable = en.states.data.unavailable;
const overview = en.parent.learnerProfile.overview;

// The calendar reads the weekday array separately via t.raw().
const calendar: Omit<typeof en.parent.calendar, "weekdays"> = en.parent.calendar;
const messages = {
  parent: {
    progress: en.parent.progress, learnerProfile: en.parent.learnerProfile, learners: en.parent.learners,
    reports: en.parent.reports, team: en.parent.team, sessions: en.parent.sessions, calendar,
  },
  common: { actions: en.common.actions, states: en.common.states, aLearner: en.common.aLearner },
  states: { data: en.states.data }, progress: { align: en.progress.align },
  errors: { signedOut: en.errors.signedOut, denied: en.errors.denied },
  auth: { profile: en.auth.profile, password: { cta: en.auth.password.cta } }, continuity: en.continuity,
  tutors: { subjects: en.tutors.subjects }, subjectNames: en.subjectNames,
  mobile: { components: { learnerMeta: en.mobile.components.learnerMeta } },
};

function mount(page: ReactNode) {
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <ParentLearnerProvider parentId="parent">{page}</ParentLearnerProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  api.listLearnersForParent.mockResolvedValue(success([learner]));
  api.getLearner.mockResolvedValue(success(learner));
  api.getMasteryMap.mockResolvedValue(success({ overallPct: 75, skills: [], deltaPct: 2 }));
  api.getIEPForLearner.mockResolvedValue(success({ goals: [{}], acceptedAccommodations: [] }));
  api.listLessonRuns.mockResolvedValue(success([{}, {}]));
  api.listTeamMembers.mockResolvedValue(success([{}, {}, {}]));
  api.getBrainProfile.mockResolvedValue(success(null));
  api.listHomework.mockResolvedValue(success([]));
  api.listSessions.mockResolvedValue(success([]));
  api.listReports.mockResolvedValue(success([]));
  api.listCalendarEvents.mockResolvedValue(success([]));
  api.getBaselineReadiness.mockResolvedValue(success(null));
  teamReads.listGrantsForLearner.mockResolvedValue({ grants: [] });
  teamReads.listInvitationsForLearner.mockResolvedValue({ invitations: [] });
  teamReads.getCatalogue.mockResolvedValue({ permissions: [], presets: [] });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("parent roster and progress reads", () => {
  async function expectSignIn() {
    const link = await screen.findByRole("link", { name: en.auth.password.cta });
    expect(link.getAttribute("href")).toBe("/signin");
    expect(screen.queryByRole("button", { name: retry })).toBeNull();
    expect(api.listLearnersForParent).toHaveBeenCalledTimes(1);
  }

  describe.each([false, true])("progress with family switch %s", (family) => {
    async function showProgress() {
      tenantFlags.mockResolvedValue({ oneProductFamily: family });
      const page = await ParentProgressPage();
      expect(tenantFlags).toHaveBeenCalledWith("family");
      expect(page.props.rebuilt).toBe(family);
      mount(page);
    }

    it("offers sign-in instead of retry on an expired progress roster", async () => {
      api.listLearnersForParent.mockResolvedValue({ status: "error", error: { code: "SVC_401" } });
      await showProgress();
      await expectSignIn();
      expect(screen.queryByText(en.parent.progress.addLearner)).toBeNull();
    });

    it("retries the roster without suggesting a new learner or mounting another learner's progress", async () => {
      api.listLearnersForParent.mockResolvedValueOnce(outage);
      await showProgress();
      await screen.findByRole("alert");
      expect(screen.queryByText(en.parent.progress.emptyTitle)).toBeNull();
      expect(screen.queryByText(en.parent.progress.addLearner)).toBeNull();
      expect(screen.queryByTestId("progress-panel")).toBeNull();
      expect(screen.queryByTestId("family-progress")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: retry }));
      const panel = await screen.findByTestId(family ? "family-progress" : "progress-panel");
      expect(panel.textContent).toBe(learner.id);
      expect(screen.queryByRole("alert")).toBeNull();
      expect(api.listLearnersForParent).toHaveBeenCalledTimes(2);
    });

    it("still offers onboarding after a successful empty roster", async () => {
      api.listLearnersForParent.mockResolvedValue(success([]));
      await showProgress();
      const add = await screen.findByRole("link", { name: en.parent.progress.addLearner });
      expect(add.getAttribute("href")).toBe("/onboarding/learner/new");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(api.listLearnersForParent).toHaveBeenCalledTimes(1);
    });
  });

  it.each([
    ["reports", ReportsView], ["sessions", SessionsView],
    ["team", TeamView], ["calendar", CalendarView], ["learners", LearnersView],
  ] as const)("offers sign-in instead of retry on an expired %s roster", async (_view, View) => {
    api.listLearnersForParent.mockResolvedValue({ status: "error", error: { code: "SVC_401" } });
    mount(<View />);
    await expectSignIn();
  });

  it.each([401, 403])("handles a %i when loading family invitations without offering retry", async (status) => {
    teamReads.listInvitationsForLearner.mockRejectedValueOnce({ status, code: "invitation_read_failed" });
    mount(<TeamView />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(status === 401 ? en.errors.signedOut : en.errors.denied);
    const signIn = screen.queryByRole("link", { name: en.auth.password.cta });
    expect(signIn?.getAttribute("href")).toBe(status === 401 ? "/signin" : undefined);
    expect(screen.queryByRole("button", { name: retry })).toBeNull();
    expect(teamReads.listInvitationsForLearner).toHaveBeenCalledWith(learner.id);
  });

  it("shows an empty list of invitations only after a successful retry", async () => {
    teamReads.listInvitationsForLearner.mockRejectedValueOnce({ status: 503 });
    mount(<TeamView />);
    const button = await screen.findByRole("button", { name: retry });
    expect(screen.queryByText(en.parent.team.empty.invitations)).toBeNull();
    fireEvent.click(button);
    fireEvent.click(await screen.findByRole("button", { name: en.parent.team.tabs.invitations }));
    await screen.findByText(en.parent.team.empty.invitations);
    expect(teamReads.listInvitationsForLearner).toHaveBeenCalledTimes(2);
  });

  it("does not retry forbidden reads or lose the available lesson count", async () => {
    api.listTeamMembers.mockResolvedValue({ status: "error", error: { code: "SVC_403" } });
    mount(<OverviewTab />);
    await screen.findByText("75%");
    expect(screen.getByText(en.progress.align.colLessons).nextElementSibling?.textContent).toBe("2");
    expect(screen.queryByRole("button", { name: retry })).toBeNull();
    expect(screen.queryByRole("link", { name: en.auth.password.cta })).toBeNull();
  });

  it("prioritizes a session error when multiple homework sources fail", async () => {
    api.listLessonRuns.mockResolvedValue(outage);
    api.listHomework.mockResolvedValue({ status: "error", error: { code: "SVC_401" } });
    mount(<HomeworkTab />);
    await screen.findByRole("link", { name: en.auth.password.cta });
    expect(screen.queryByRole("button", { name: retry })).toBeNull();
  });

  it("retries a failed learner lookup without reloading the homework list", async () => {
    api.getLearner.mockResolvedValueOnce(outage);
    api.listLessonRuns.mockResolvedValue(success([]));
    mount(<HomeworkTab />);
    fireEvent.click(await screen.findByRole("button", { name: retry }));
    await waitFor(() => expect(api.getLearner).toHaveBeenCalledTimes(2));
    expect(api.listHomework).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["listLessonRuns", en.progress.align.colLessons, "2", overview.careTeam, "3"],
    ["listTeamMembers", overview.careTeam, "3", en.progress.align.colLessons, "2"],
  ] as const)("retries only the failed %s count and keeps the other count visible", async (key, failed, count, ready, value) => {
    api[key].mockResolvedValueOnce(outage);
    mount(<OverviewTab />);
    await screen.findByText("75%");
    const stat = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
    expect(stat(failed)).toBe(unavailable);
    expect(stat(ready)).toBe(value);
    expect(screen.queryByText(outage.error.message)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: retry }));
    await waitFor(() => expect(stat(failed)).toBe(count));
    expect(api[key]).toHaveBeenCalledTimes(2);
    expect(api.getMasteryMap).toHaveBeenCalledTimes(1);
  });

  it("keeps genuine zero counts and does not claim a 30-day window", async () => {
    api.listLessonRuns.mockResolvedValue(success([]));
    api.listTeamMembers.mockResolvedValue(success([]));
    mount(<OverviewTab />);
    await screen.findByText("75%");
    expect(screen.getByText(en.progress.align.colLessons).nextElementSibling?.textContent).toBe("0");
    expect(screen.getByText(overview.careTeam).nextElementSibling?.textContent).toBe("0");
    expect(screen.queryByRole("button", { name: retry })).toBeNull();
  });

  it("does not label a profile outage as setup in progress or an empty strengths list", async () => {
    api.getBrainProfile.mockResolvedValueOnce(outage);
    mount(<OverviewTab />);
    await screen.findByText("75%");
    expect(screen.queryByText(overview.brainNotReadyTitle)).toBeNull();
    expect(screen.queryByText(overview.workingWell)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: retry }));
    await screen.findByText(overview.brainNotReadyTitle);
  });

  it("never presents a degraded plan as zero active goals", async () => {
    api.getIEPForLearner.mockResolvedValueOnce(success({ goals: [], degraded: true }));
    mount(<OverviewTab />);
    const button = await screen.findByRole("button", { name: retry });
    expect(screen.queryByText("0")).toBeNull();
    fireEvent.click(button);
    await screen.findByText("1");
  });

  it("does not offer onboarding while the learners list is unavailable", async () => {
    api.listLearnersForParent.mockResolvedValueOnce(outage);
    mount(<LearnersView />);
    await screen.findByRole("alert");
    expect(screen.queryByText(en.parent.learners.addLearner)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: retry }));
    await screen.findByText("75%");
  });

  it("retries unavailable roster statistics without losing the other metrics", async () => {
    api.getIEPForLearner.mockResolvedValueOnce(outage);
    mount(<LearnersView />);
    await screen.findByText("75%");
    expect(screen.getByText(en.parent.learners.stats.goals).nextElementSibling?.textContent).toBe(unavailable);
    fireEvent.click(screen.getByRole("button", { name: retry }));
    await screen.findByText("1");
    expect(api.listTeamMembers).toHaveBeenCalledTimes(1);
  });

  it("shows the homework empty state only after both sources succeed", async () => {
    api.listLessonRuns.mockResolvedValueOnce(outage).mockResolvedValue(success([]));
    mount(<HomeworkTab />);
    await screen.findByText(en.parent.learnerProfile.homework.partialError);
    expect(screen.queryByText(en.parent.learnerProfile.homework.empty)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: retry }));
    await screen.findByText(en.parent.learnerProfile.homework.empty);
  });

  it.each([
    ["reports", ReportsView], ["sessions", SessionsView], ["team", TeamView], ["calendar", CalendarView],
  ] as const)("retries a failed roster in %s without reading with an empty id", async (_view, View) => {
    api.listLearnersForParent.mockResolvedValueOnce(outage).mockResolvedValue(success([]));
    mount(<View />);
    const button = await screen.findByRole("button", { name: retry });
    expect(screen.queryByText(en.parent.team.noLearners)).toBeNull();
    fireEvent.click(button);
    await waitFor(() => expect(api.listLearnersForParent).toHaveBeenCalledTimes(2));
    expect(api.listReports).not.toHaveBeenCalled();
    expect(api.listSessions).not.toHaveBeenCalled();
    expect(api.listCalendarEvents).not.toHaveBeenCalled();
  });

  it("retries the ready lesson separately from the successful session history", async () => {
    api.listLessonRuns.mockResolvedValueOnce(outage).mockResolvedValue(success([]));
    mount(<SessionsView />);
    fireEvent.click(await screen.findByRole("button", { name: retry }));
    await waitFor(() => expect(api.listLessonRuns).toHaveBeenCalledTimes(2));
    expect(api.listSessions).toHaveBeenCalledTimes(1);
  });

  it("shows a failed plan as unavailable alongside valid report data", async () => {
    api.listLessonRuns.mockResolvedValue(success([]));
    api.getIEPForLearner.mockResolvedValueOnce(outage);
    mount(<ReportsView />);
    await screen.findByText("75%");
    expect(screen.getByText(en.parent.reports.kpis.supports).nextElementSibling?.textContent).toBe(unavailable);
    fireEvent.click(screen.getByRole("button", { name: retry }));
    await waitFor(() => expect(api.getIEPForLearner).toHaveBeenCalledTimes(2));
    expect(api.listReports).toHaveBeenCalledTimes(1);
  });
});
