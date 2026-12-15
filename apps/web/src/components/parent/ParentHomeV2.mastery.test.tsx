// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../../messages/en.json";
import { ParentHomeV2 } from "./ParentHomeV2";

const messages = {
  parent: { home: en.parent.home, nav: en.parent.nav },
  common: { actions: en.common.actions },
  home: { common: en.home.common },
  tutors: { subjects: en.tutors.subjects },
};

const { getProgressToGradeLevel, empty } = vi.hoisted(() => ({
  getProgressToGradeLevel: vi.fn(),
  empty: async () => ({ status: "success", data: null }),
}));

vi.mock("./ParentLearnerContext", () => ({
  useParentLearners: () => ({
    status: "success",
    activeLearner: { id: "sample", firstName: "Sample", status: "active" },
  }),
}));
vi.mock("@/lib/api", () => ({
  getLearnerDashboard: async () => ({
    status: "success",
    data: { engagement: { week: [{ active: true }], currentStreakDays: 1, lessonsToday: 1, minutesToday: 10 } },
  }),
  getIEPForLearner: empty, getIepTeam: empty, listBrainTasks: empty,
  listRecommendations: empty, listSessions: empty, listHomework: empty,
  listConversations: empty, listFindings: empty, getBrainCloneReadiness: empty, getBaselineReadiness: empty,
}));
vi.mock("@/lib/api/adaptive-learning", () => ({ getProgressToGradeLevel, listAdaptationExplainability: empty }));
vi.mock("@/lib/api/onboarding-projection", () => ({ getAdaptiveOnboardingProjection: empty }));

// Mount the actual story and its two progress bars, leaving unrelated panels out.
vi.mock("@/components/home", () => ({
  RoleHomeShell: ({ story }: { story: ReactNode }) => story,
  resolveNeedsBaseline: () => false, nextUpcomingSession: () => null,
  timeLabel: () => "", trackHomeEvent: () => undefined,
  HomeContextHeader: () => null, PrimaryActionCard: () => null, PriorityInbox: () => null,
  RoleQuickActions: () => null, NextSessionCard: () => null, PartialDataState: () => null,
  CompactEmptyState: () => null, CompactMetricStrip: () => null, ForwardArrow: () => null,
  HomeSkeleton: () => null, HomeSectionHeader: ({ action }: { action?: ReactNode }) => action,
}));
vi.mock("@/components/learning-experience/CapabilityLinks", () => ({ CapabilityLinks: () => null }));
vi.mock("@/components/learning-experience/ParentCoLearning", () => ({ ParentLiveLessonCard: () => null }));
vi.mock("./LearnerDetailsCard", () => ({ LearnerDetailsCard: () => null }));
vi.mock("./DiscoveryResultsReadyCard", () => ({}));
vi.mock("@/components/journey", () => ({}));
vi.mock("@/components/primitives/Button", () => ({}));
vi.mock("@/components/states/ErrorState", () => ({}));
vi.mock("@/components/states/EmptyState", () => ({}));
vi.mock("@/components/home/HomePrimaryAction", () => ({}));

afterEach(cleanup);

function subject(distinctSkills: number, notAssessed: number, masteredIndependent: number, masteredWithSupport: number) {
  return { distinctSkills, counts: { notAssessed, masteredIndependent, masteredWithSupport } };
}

async function showStory(subjects: Record<string, ReturnType<typeof subject>>) {
  getProgressToGradeLevel.mockResolvedValue({ status: "success", data: { subjects } });
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <ParentHomeV2 parentName={null} />
    </NextIntlClientProvider>,
  );
  await screen.findByText(messages.parent.home.story.seeAll);
}

describe("Parent progress story", () => {
  it("uses assessed skills across subjects and keeps supported and independent mastery separate", async () => {
    await showStory({ math: subject(8, 2, 3, 1), reading: subject(4, 0, 2, 0) });
    const own = screen.getByRole("progressbar", { name: "On their own" });
    const supported = screen.getByRole("progressbar", { name: "With support" });
    expect(own.getAttribute("aria-valuenow")).toBe("50");
    expect(supported.getAttribute("aria-valuenow")).toBe("10");
    expect(supported.getAttribute("aria-valuetext")).toBe("10%");
    expect(screen.getByText("10%")).toBeTruthy();
  });

  it("shows zero with support when every assessed skill was mastered independently", async () => {
    await showStory({ math: subject(5, 1, 4, 0) });
    expect(screen.getByRole("progressbar", { name: "With support" }).getAttribute("aria-valuenow")).toBe("0");
  });

  it("omits both percentages if no skill has been assessed", async () => {
    await showStory({ math: subject(3, 3, 0, 0) });
    expect(screen.queryAllByRole("progressbar")).toHaveLength(0);
  });
});
