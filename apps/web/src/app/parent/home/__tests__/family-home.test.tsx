// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import en from "../../../../../messages/en.json";
import copy from "@/components/parent/family-home.json";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import ar from "../../../../../messages/ar.json";
import ParentHomePage from "../page";

const stub = vi.hoisted(() => ({
  gate: vi.fn(),
  session: vi.fn(),
  progress: vi.fn(),
  plan: vi.fn(),
  tasks: vi.fn(),
  sessions: vi.fn(),
  dashboard: vi.fn(),
  conversations: vi.fn(),
  learner: { id: "sample", firstName: "Noor", age: 10, grade: "5", status: "active" },
  none: async () => ({ status: "success", data: null }),
  empty: async () => ({ status: "success", data: [] }),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
  useRouter: vi.fn(),
}));
vi.mock("next-intl/server", () => ({ getTranslations: async () => (key: string) => key }));
vi.mock("@/lib/auth/session", () => ({ getSession: stub.session }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/lib/auth/identity", () => ({ fetchIdentityMe: vi.fn() }));
vi.mock("@/lib/services/auth", () => ({ mintServiceToken: vi.fn() }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductFamilyEnabled: stub.gate }));
vi.mock("@/components/auth/GuardianPinReset", () => ({ GuardianPinReset: () => <p>PIN</p> }));
vi.mock("@/components/auth/clerk/ContextRestoredNote", () => ({ ContextRestoredNote: () => null }));
vi.mock("@/components/adult-workspace/Entry", () => ({ AdultWorkspaceEntry: () => null }));
vi.mock("@/components/prelearner/PreparationInvites", () => ({ PreparationInvites: () => null }));
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({ status: "success", activeLearner: stub.learner, learners: [stub.learner] }),
}));
vi.mock("@/lib/api", () => ({
  getLearnerDashboard: stub.dashboard,
  getIEPForLearner: stub.plan,
  getIepTeam: stub.none,
  listBrainTasks: stub.tasks,
  listRecommendations: stub.empty,
  listSessions: stub.sessions,
  listHomework: stub.empty,
  listConversations: stub.conversations,
  listFindings: stub.empty,
  getBrainCloneReadiness: stub.none,
  getBaselineReadiness: stub.none,
  getLearnerUsage: stub.none,
  getLearnerEntitlements: stub.none,
  getParentOnboardingContext: stub.none,
}));
vi.mock("@/lib/api/adaptive-learning", () => ({
  getProgressToGradeLevel: stub.progress,
  listAdaptationExplainability: stub.empty,
}));
vi.mock("@/lib/api/onboarding-projection", () => ({ getAdaptiveOnboardingProjection: stub.none }));
vi.mock("@/components/learning-experience/CapabilityLinks", () => ({ CapabilityLinks: () => null }));
vi.mock("@/components/learning-experience/ParentCoLearning", () => ({ ParentLiveLessonCard: () => null }));
vi.mock("@/components/parent/DiscoveryResultsReadyCard", () => ({ DiscoveryResultsReadyCard: () => null }));
vi.mock("@/components/journey", () => ({ SetupHomeStation: () => null }));

const ok = (data: unknown) => ({ status: "success", data });
const subject = {
  subjectKey: "math",
  distinctSkills: 6,
  counts: { masteredIndependent: 3, masteredWithSupport: 2, notAssessed: 0 },
  lastEvidenceAt: "2026-12-12T12:30:00Z",
};
const engagement = {
  learnerId: "sample",
  currentStreakDays: 19,
  lessonsToday: 1,
  minutesToday: 10,
  week: [{ date: "2026-12-10", active: true }],
};
const plan = {
  learnerId: "sample",
  updatedAt: "2026-12-11T12:30:00Z",
  goals: [
    { id: "one", title: "Read a graph", progressPct: null },
    { id: "two", title: "Count points", progressPct: 0 },
  ],
};
beforeEach(() => {
  vi.clearAllMocks();
  stub.session.mockResolvedValue({ role: "parent", userId: "parent", name: "Rae" });
  stub.dashboard.mockResolvedValue(ok({ engagement }));
  stub.plan.mockResolvedValue(ok(plan));
  stub.progress.mockResolvedValue(ok({ learnerId: "sample", subjects: { math: subject } }));
  stub.sessions.mockResolvedValue(ok([]));
  stub.conversations.mockResolvedValue(ok([]));
  stub.tasks.mockResolvedValue(
    ok({
      tasks: [
        {
          id: "review",
          learnerId: "sample",
          kind: "brain_review",
          title: "Review the learning profile",
          status: "pending",
        },
        {
          id: "unrelated",
          learnerId: "other",
          kind: "brain_review",
          title: "Private task",
          status: "pending",
        },
      ],
    }),
  );
});
afterEach(cleanup);
async function show(enabled: boolean, locale: "en" | "ar" = "en") {
  stub.gate.mockResolvedValue(enabled);
  const m = locale === "ar" ? ar : en;
  const view = render(
    <NextIntlClientProvider
      locale={locale}
      messages={{
        parent: { home: m.parent.home, nav: m.parent.nav, learners: m.parent.learners },
        mobile: { components: { learnerMeta: m.mobile.components.learnerMeta } },
        home: m.home,
        common: { actions: m.common.actions },
        errors: m.errors,
        tutors: { subjects: m.tutors.subjects },
      }}
      timeZone="UTC"
    >
      {await ParentHomePage()}
    </NextIntlClientProvider>,
  );
  await screen.findByRole("heading", { level: 1 });
  return view;
}

describe("parent home area gate", () => {
  it.each(SUPPORTED_LOCALES)("has all family home messages in %s", (locale) => {
    expect(Object.keys(copy[locale]).sort()).toEqual(Object.keys(copy.en).sort());
    expect(Object.values(copy[locale]).every((value) => value.trim().length > 0)).toBe(true);
  });
  it("shows only authorized meetings and retains the calendar time zone", async () => {
    const meeting = {
      id: "event",
      kind: "meeting",
      learnerId: "sample",
      startsAt: "2099-12-17T16:30:00Z",
      title: "Annual review",
    };
    stub.sessions.mockResolvedValue(
      ok([meeting, { ...meeting, learnerId: "other", title: "Private meeting" }]),
    );
    await show(true);
    expect(screen.queryByText("Private meeting")).toBeNull();
    const region = screen.getByRole("region", { name: "Upcoming meetings" });
    expect(within(region).getByText("Annual review")).toBeTruthy();
    const stamp = region.querySelector("time");
    expect(stamp?.dateTime).toBe(meeting.startsAt);
    const zone = new Intl.DateTimeFormat("en", { timeZoneName: "short" })
      .formatToParts(new Date(meeting.startsAt))
      .find((part) => part.type === "timeZoneName");
    expect(stamp?.textContent).toContain(zone?.value);
  });
  it("keeps admission and the existing PIN handoff ahead of the area read", async () => {
    stub.session.mockResolvedValueOnce(null);
    await expect(ParentHomePage()).rejects.toThrow("/signin");
    render(await ParentHomePage({ searchParams: Promise.resolve({ pinReset: "1" }) }));
    expect(screen.getByText("PIN")).toBeTruthy();
    expect(stub.gate).not.toHaveBeenCalled();
    expect(stub.dashboard).not.toHaveBeenCalled();
  });
  it("keeps the current home and current read arguments when off", async () => {
    await show(false);
    expect(screen.getByText("streak")).toBeTruthy();
    expect(screen.queryByText("To decide today")).toBeNull();
    expect(stub.sessions).toHaveBeenCalledWith("sample");
    expect(stub.conversations).toHaveBeenCalledWith();
    expect(stub.gate).toHaveBeenCalledTimes(1);
  });
  it("shows only this learner's decisions and separates latest mastery from weekly activity", async () => {
    await show(true);
    expect(screen.getByRole("heading", { name: "To decide today" })).toBeTruthy();
    expect(screen.getByText("Review the learning profile")).toBeTruthy();
    expect(screen.queryByText("Private task")).toBeNull();
    expect(screen.queryByText("streak")).toBeNull();
    expect(screen.getByText("Weekly support details are unavailable.")).toBeTruthy();
    const table = within(screen.getByRole("table", { name: "Latest skills mastered" }));
    expect(table.getByText("Math")).toBeTruthy();
    expect(table.getByText("3")).toBeTruthy();
    expect(table.getByText("2")).toBeTruthy();
    expect(screen.getByText("Not measured")).toBeTruthy();
    expect(screen.getByText("0%")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Full progress" }).getAttribute("href")).toBe(
      "/parent/learners/sample/progress",
    );
    expect(screen.getByRole("link", { name: "View full IEP report" }).getAttribute("href")).toBe(
      "/parent/learners/sample/iep",
    );
    expect(stub.sessions).toHaveBeenCalledWith("sample", undefined, { strict: true });
    expect(stub.conversations).toHaveBeenCalledWith("sample");
    expect(screen.getByRole("link", { name: "Open learning for Noor" }).getAttribute("href")).toBe(
      "/onboarding/pin-gate?learnerId=sample",
    );
  });
  it("keeps failed reads distinct from empty, and retries only a failed session read", async () => {
    stub.sessions.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE" } });
    stub.plan.mockResolvedValue(ok({ ...plan, degraded: true, goals: [] }));
    stub.progress.mockResolvedValue(ok(null));
    stub.dashboard.mockResolvedValue(ok({ engagement, degraded: true }));
    stub.tasks.mockResolvedValue(ok(null));
    await show(true);
    expect(screen.queryByText(en.parent.home.livingIep.noGoals)).toBeNull();
    expect(screen.queryByText(en.home.common.nothingNeedsAttention)).toBeNull();
    expect(screen.queryByText(/learned on/)).toBeNull();
    const sessions = within(screen.getByRole("region", { name: "Upcoming meetings" }));
    expect(sessions.getByText("Meetings are unavailable.")).toBeTruthy();
    fireEvent.click(sessions.getByRole("button", { name: en.common.actions.tryAgain }));
    expect(await sessions.findByText("No upcoming meetings in these sessions.")).toBeTruthy();
    expect(stub.sessions).toHaveBeenCalledTimes(2);
    expect(stub.plan).toHaveBeenCalledTimes(1);
  });
  it("withholds data from other learners and never retries a denied source", async () => {
    stub.plan.mockResolvedValue(ok({ ...plan, learnerId: "other" }));
    stub.progress.mockResolvedValue(ok({ learnerId: "other", subjects: { math: subject } }));
    stub.sessions.mockResolvedValue({ status: "error", error: { code: "403" } });
    await show(true);
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText("Read a graph")).toBeNull();
    const sessions = within(screen.getByRole("region", { name: "Upcoming meetings" }));
    expect(sessions.getByText(en.errors.denied)).toBeTruthy();
    expect(sessions.queryByRole("button")).toBeNull();
  });
  it("localizes the rebuilt home in Arabic", async () => {
    await show(true, "ar");
    expect(screen.getByRole("heading", { name: "قرارات اليوم" })).toBeTruthy();
    expect(screen.getByText(ar.home.common.notMeasured)).toBeTruthy();
  });
});
