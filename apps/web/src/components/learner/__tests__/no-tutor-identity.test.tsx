// @vitest-environment jsdom
/**
 * P6 Guard Test (D12 items 1, 2, 3, 8; owner decision):
 * Renders learner surfaces outside homework help with real `en` messages and
 * asserts zero tutor display names from `listTutorShells()`, zero
 * `/images/tutors/*` artwork, and zero mounted `TutorAvatar` components.
 *
 * Note: `ProjectWorkspace` lives in `components/learning-experience/` which is
 * owned by the lead (`prompt-antigravity.md:34`) and excluded from this suite.
 */
import * as React from "react";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getTutorShell, listTutorShells, type TutorShellIdentity } from "@aivo/lesson-shell";
import { renderWithIntl } from "@/test/render-with-intl";

const tutorAvatarMounted = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/learner",
}));

vi.mock("@aivo/learner-ui", async (original) => {
  const actual = await original<typeof import("@aivo/learner-ui")>();
  return {
    ...actual,
    TutorAvatar: (props: Record<string, unknown>) => {
      tutorAvatarMounted(props);
      return React.createElement("div", { "data-testid": "mounted-tutor-avatar" });
    },
  };
});

vi.mock("@/components/brand/TutorAvatar", () => ({
  TutorAvatar: (props: Record<string, unknown>) => {
    tutorAvatarMounted(props);
    return React.createElement("div", { "data-testid": "mounted-tutor-avatar" });
  },
}));

vi.mock("@/components/adaptive/ReceiptToast", () => ({
  useReceiptToast: () => ({ show: vi.fn() }),
}));
vi.mock("@/components/learner/ReadAloudButton", () => ({
  ReadAloudButton: ({ label }: { label: string }) => React.createElement("button", { type: "button" }, label),
}));
vi.mock("@/components/learner/TopicIntake", () => ({ TopicIntake: () => null }));
vi.mock("@/components/learning-experience/CapabilityLinks", () => ({ CapabilityLinks: () => null }));
vi.mock("@/components/learning-experience/ClassroomExperience", () => ({ ClassroomLiveCard: () => null }));
vi.mock("@/lib/a11y/low-stimulation", () => ({
  useCalmDimEverything: () => ({ dimmed: false }),
  useLearnerRenderSettings: () => ({
    renderSettings: { lowStimulation: false },
    accessSupport: { photosensitive: false },
  }),
}));

vi.mock("@/lib/api", () => ({
  listTutorsForLearner: vi.fn(async () => ({
    status: "success",
    data: listTutorShells().map((s) => ({
      id: s.slug,
      name: s.name,
      subject: s.subject,
      tier: "CORE",
      unlocked: true,
    })),
  })),
  listTutorLessonRuns: vi.fn(async () => ({
    status: "success",
    data: [
      { id: "run-1", tutorId: "nova", title: "Fractions", status: "ready", updatedAt: "2026-12-10T10:00:00Z" },
    ],
  })),
  getLearnerLevels: vi.fn(async () => ({
    status: "success",
    data: [{ tutorSlug: "nova", deliveryBand: "G4", gradeBand: "G4", caughtUp: false }],
  })),
  getBaselineReadiness: vi.fn(async () => ({ status: "error", error: { code: "NOT_FOUND", message: "" } })),
  listAssignments: vi.fn(async () => ({ status: "success", data: [] })),
  listLearnerWork: vi.fn(async () => ({ status: "success", data: [] })),
  getLearner: vi.fn(async () => ({ status: "success", data: { id: "learner-1", firstName: "Maya", grade: "4" } })),
}));

vi.mock("@/lib/api/adaptive-learning", () => ({
  listLearnerPathProgress: vi.fn(async () => ({ status: "success", data: { skills: [], partial: false } })),
}));

vi.mock("@/lib/api/adaptive-plan", () => ({
  fetchReviewCheck: vi.fn(async () => ({
    state: "live",
    data: {
      id: "rc-1",
      tutor: { id: "nova", name: "Nova", emoji: "🔢", color: "#7C3AED", tint: "#F5F3FF", subjectLabel: "Math", subjectKey: "math" },
      delayDays: 5,
      estMinutes: 3,
      prompt: "Which fraction equals one half?",
      choices: [{ id: "a", label: "2/4" }],
      answered: false,
      outcome: null,
    },
  })),
  submitReviewResponse: vi.fn(async () => ({ ok: true, receipt: { id: "r1" }, data: { outcome: { outcome: "remembered" } } })),
  startPlanItem: vi.fn(async () => ({ ok: true, receipt: { id: "r1" } })),
  choosePlanOption: vi.fn(async () => ({ ok: true, receipt: { id: "r1" } })),
}));

vi.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: vi.fn(async () => ({
    status: "success",
    data: { tutors: listTutorShells(), homework: null },
  })),
}));

vi.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: vi.fn(async () => ({ rows: [] })),
  effectiveReadiness: () => "ready",
}));

vi.mock("@/lib/api/learner-work", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/learner-work")>();
  return {
    ...actual,
    getLearnerWork: vi.fn(async () => ({
      status: "success",
      data: {
        rows: [
          {
            key: "hw-1",
            source: "aivo_homework",
            title: "Fractions practice",
            context: "math",
            progress: "ready",
            dueAt: null,
            questionCount: null,
            removedAtSource: false,
            href: "/learner/homework/hw-1",
          },
        ],
        sources: { assignments: "ok", quizzes: "ok", homework: "ok" },
      },
    })),
  };
});

import { TodayTasks } from "@/components/learner/stage/TodayTasks";
import { todayFixture } from "@/components/learner/stage/today.fixture";
import { TodayScreen } from "@/components/learner/today/TodayScreen";
import { StagesClient } from "@/components/learner/StagesClient";
import { LessonHeader } from "@/components/learner/lesson-shell/LessonHeader";
import { SupportTray } from "@/components/learner/lesson-shell/SupportTray";
import { FeedbackBanner } from "@/components/learner/lesson-shell/FeedbackBanner";
import { PathMapClient } from "@/components/learner/PathMapClient";
import { WorkFeedClient } from "@/components/learner/work/WorkFeedClient";
import { ReviewCheck } from "@/components/learner/review/ReviewCheck";
import { lessonShellPresentation } from "@/components/home/contract";

const TUTOR_NAMES = listTutorShells().map((s) => s.name);
const novaShell = getTutorShell("nova")!;
const NOVA_TUTOR: TutorShellIdentity = {
  slug: novaShell.slug,
  name: novaShell.name,
  emoji: novaShell.emoji,
  subject: novaShell.subject,
  color: novaShell.color,
  tint: novaShell.tint,
  border: novaShell.border,
  promise: novaShell.promise,
  shell: novaShell.shell,
  shellName: novaShell.shellName,
};

let cleanupFn: (() => void) | null = null;
afterEach(() => {
  cleanupFn?.();
  cleanupFn = null;
  tutorAvatarMounted.mockClear();
});

async function assertNoTutorIdentity(label: string, element: React.ReactElement) {
  tutorAvatarMounted.mockClear();
  const rendered = await renderWithIntl(element, { locale: "en" });
  cleanupFn = rendered.unmount;
  await act(async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  });

  expect(rendered.intlErrors, `${label}: intlErrors`).toEqual([]);
  expect(tutorAvatarMounted, `${label}: TutorAvatar must not mount`).not.toHaveBeenCalled();
  expect(
    rendered.container.querySelectorAll('img[src*="/images/tutors/"]'),
    `${label}: /images/tutors/ img`,
  ).toHaveLength(0);

  const text = rendered.container.textContent ?? "";
  for (const name of TUTOR_NAMES) {
    expect(text, `${label}: leaked tutor name "${name}"`).not.toMatch(new RegExp(`\\b${name}\\b`, "i"));
  }
}

describe("P6 guard — no tutor names or art outside homework help (web)", () => {
  it("TodayTasks", async () => {
    await assertNoTutorIdentity(
      "TodayTasks",
      <TodayTasks
        vm={{ ...todayFixture, primary: { ...todayFixture.primary!, title: "Fractions on a number line" } }}
        choices={{}}
        onActivate={vi.fn()}
        onRefresh={vi.fn()}
        onChoose={vi.fn()}
        onRetrySync={vi.fn()}
      />,
    );
  });

  it("TodayScreen", async () => {
    await assertNoTutorIdentity(
      "TodayScreen",
      <TodayScreen
        envelope={{
          state: "live",
          data: {
            planId: "p1",
            greetingName: "Maya",
            ageBand: "older",
            estMinutesTotal: 8,
            sourceState: "live",
            items: [
              {
                id: "build:nova",
                kind: "build",
                subjectKey: "math",
                tutor: { id: "nova", name: "Nova", emoji: "🔢", color: "#7C3AED", tint: "#F5F3FF", subjectLabel: "Math", subjectKey: "math" },
                titleKey: "buildNext",
                estMinutes: 8,
                modes: ["type"],
                required: false,
                itemState: "ready",
                whyThis: null,
                href: "/learner/stage/nova",
              },
            ],
          },
        }}
        fallbackName="Maya"
        learnerId="learner-1"
        reload={vi.fn()}
      />,
    );
  });

  it("StagesClient", async () => {
    await assertNoTutorIdentity("StagesClient", <StagesClient learnerId="learner-1" sessionUserId="learner-1" />);
  });

  it("LessonHeader", async () => {
    await assertNoTutorIdentity(
      "LessonHeader",
      <LessonHeader
        tutor={NOVA_TUTOR}
        lessonTitle="Fractions on a number line"
        stageIndex={1}
        minutesLeft={null}
        sessionState="saved"
        onExit={vi.fn()}
      />,
    );
  });

  it("SupportTray", async () => {
    await assertNoTutorIdentity(
      "SupportTray",
      <SupportTray
        learnerId="learner-1"
        tutor={NOVA_TUTOR}
        presentation={lessonShellPresentation("standard", "g68")}
        open
        onOpenChange={vi.fn()}
        wide
        revealedHints={["Try splitting the shape into two equal parts."]}
        hintsTotal={2}
        supportPending={null}
        supportNotice={{ kind: "none_available", control: "hint" }}
        onReadAloud={vi.fn()}
        onAnotherWay={vi.fn()}
        onHint={vi.fn()}
        onAskTutor={vi.fn()}
        onBreak={vi.fn()}
        onScratchpad={vi.fn()}
        onAacInput={vi.fn()}
        onSaveExit={vi.fn()}
        onEmergencyAssist={vi.fn()}
      />,
    );
  });

  it("FeedbackBanner", async () => {
    await assertNoTutorIdentity(
      "FeedbackBanner",
      <FeedbackBanner
        phase="idle"
        text={null}
        tutorName="Nova"
        supportNotice={{ kind: "none_available", control: "hint" }}
      />,
    );
  });

  it("PathMapClient", async () => {
    await assertNoTutorIdentity("PathMapClient", <PathMapClient learnerId="learner-1" tutorId="nova" />);
  });

  it("WorkFeedClient", async () => {
    await assertNoTutorIdentity("WorkFeedClient", <WorkFeedClient learnerId="learner-1" />);
  });

  it("ReviewCheck", async () => {
    await assertNoTutorIdentity("ReviewCheck", <ReviewCheck checkId="rc-1" />);
  });
});
