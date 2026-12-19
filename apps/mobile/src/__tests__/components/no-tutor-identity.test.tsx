import * as React from "react";
import { Image } from "react-native";
import { render, waitFor } from "@testing-library/react-native";
import { getTutorShell, listTutorShells } from "@aivo/lesson-shell";
import { TodayTasks } from "@mobile/components/learner-stage/TodayTasks";
import { todayFixture } from "./TodayTasks.fixture";

const mockNav = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    navigate: mockNav,
    setScreen: mockNav,
    currentUser: { userId: "learner-1", tenantId: "tenant-1", role: "learner", name: "Ama" },
  }),
  useSessionUserId: () => "learner-1",
  useLearnerApiId: () => "learner-1",
  useRouteIntent: () => ({ screen: "path", params: { tutorId: "nova" }, query: {} }),
}));
jest.mock("@/hooks/useLearnerStageFlag", () => ({ useLearnerStageFlag: () => false }));
jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared") as typeof import("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listTutorsForLearner: jest.fn(async () => ({
        status: "success",
        data: (require("@aivo/lesson-shell") as typeof import("@aivo/lesson-shell")).listTutorShells().map((s) => ({
          id: s.slug,
          name: s.name,
          subject: s.subject,
          tier: "CORE",
          unlocked: true,
        })),
      })),
      listTutorLessonRuns: jest.fn(async () => ({
        status: "success",
        data: [{ id: "r1", tutorId: "nova", title: "Fractions", status: "ready", updatedAt: "2026-12-10T10:00:00Z" }],
      })),
      getLearnerLevels: jest.fn(async () => ({
        status: "success",
        data: [{ tutorSlug: "nova", deliveryBand: "G4", gradeBand: "G4", caughtUp: false }],
      })),
      getLearner: jest.fn(async () => ({ status: "success", data: { id: "learner-1", firstName: "Ama", grade: "4" } })),
      getBaselineReadiness: jest.fn(async () => ({ status: "error", error: { code: "NOT_FOUND" } })),
    },
  };
});
jest.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: jest.fn(async () => ({
    status: "success",
    data: {
      tutors: (require("@aivo/lesson-shell") as typeof import("@aivo/lesson-shell")).listTutorShells(),
      homework: null,
    },
  })),
}));
jest.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: jest.fn(async () => ({ rows: [] })),
  effectiveReadiness: () => "ready",
}));
jest.mock("@/lib/api/adaptive-learning", () => ({
  listLearnerPathProgress: jest.fn(async () => ({ status: "success", data: { skills: [], partial: false } })),
}));
jest.mock("@/lib/api/learner-home", () => ({
  getLearnerMission: jest.fn(async () => ({
    status: "success",
    data: {
      mission: {
        kind: "continue",
        tutorId: "nova",
        tutorName: "Nova",
        title: "Fractions on a number line",
        sessionId: "s1",
      },
      alsoToday: [],
    },
  })),
}));

import { Path } from "@mobile/screens/Path";
import { Tutors } from "@mobile/screens/Tutors";
import { LearnerHome } from "@mobile/screens/LearnerHome";
import { LessonShellHeader, PromptCard, SupportSheet } from "@mobile/components/lessonShellW2";
import { FeedbackBanner } from "@mobile/components/lessonShell";

const TUTOR_NAMES = listTutorShells().map((s) => s.name);
const novaShell = getTutorShell("nova")!;

function collectText(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (!node || typeof node !== "object") return out;
  const rec = node as { children?: unknown[] };
  if (Array.isArray(rec.children)) {
    for (const child of rec.children) collectText(child, out);
  }
  return out;
}

function assertNoTutorNamesInTree(label: string, json: unknown) {
  const fullText = collectText(json).join(" ");
  for (const name of TUTOR_NAMES) {
    expect({ label, name, leaked: new RegExp(`\\b${name}\\b`, "i").test(fullText) }).toEqual({
      label,
      name,
      leaked: false,
    });
  }
}

describe("P6 guard — no tutor names or art outside homework help (mobile)", () => {
  test("TodayTasks renders zero TodayTutorArt images and zero tutor names", () => {
    const view = render(
      <TodayTasks
        vm={{ ...todayFixture, primary: { ...todayFixture.primary!, title: "Fractions on a number line" } }}
        choices={{}}
        onActivate={jest.fn()}
        onRefresh={jest.fn()}
        onChoose={jest.fn()}
        onRetrySync={jest.fn()}
        onNavigate={jest.fn()}
      />,
    );
    expect(view.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    assertNoTutorNamesInTree("TodayTasks", view.toJSON());
  });

  test("Path renders translated subject title with zero tutor names", async () => {
    const view = render(<Path />);
    await waitFor(() => expect(view.getByTestId("path-map")).toBeTruthy());
    assertNoTutorNamesInTree("Path", view.toJSON());
  });

  test("Tutors screen renders zero tutor display names", async () => {
    const view = render(<Tutors />);
    await waitFor(() => expect(view.toJSON()).toBeTruthy());
    await new Promise((r) => setTimeout(r, 80));
    assertNoTutorNamesInTree("Tutors", view.toJSON());
  });

  test("LearnerHome renders zero tutor display names", async () => {
    const view = render(<LearnerHome />);
    await waitFor(() => expect(view.toJSON()).toBeTruthy());
    await new Promise((r) => setTimeout(r, 80));
    assertNoTutorNamesInTree("LearnerHome", view.toJSON());
  });

  test("LessonShellHeader, PromptCard, SupportSheet, and FeedbackBanner render zero tutor display names", () => {
    const tutor = {
      slug: novaShell.slug,
      name: novaShell.name,
      emoji: novaShell.emoji,
      subject: novaShell.subject,
      color: novaShell.color,
      tint: novaShell.tint,
      border: novaShell.border,
      promise: novaShell.promise,
      shellName: novaShell.shellName,
    };
    const header = render(
      <LessonShellHeader tutor={tutor} narrow={false} sessionState="saved" onExit={jest.fn()} />,
    );
    assertNoTutorNamesInTree("LessonShellHeader", header.toJSON());

    const prompt = render(
      <PromptCard tutor={tutor} stageKey="guided" text="Which fraction equals 1/2?" onReadAloud={jest.fn()} />,
    );
    assertNoTutorNamesInTree("PromptCard", prompt.toJSON());

    const tray = render(
      <SupportSheet
        open
        tutor={tutor}
        presentation={{
          mode: "standard",
          supportItems: ["read_aloud", "hint", "another_way", "ask_tutor", "break"],
          supportRepresentation: {
            read_aloud: "text",
            hint: "text",
            another_way: "text",
            ask_tutor: "text",
            break: "text",
          },
          maxSupportControls: 5,
          showTimer: false,
          showProgressCount: true,
          vars: { hitTarget: 64 },
        } as unknown as React.ComponentProps<typeof SupportSheet>["presentation"]}
        revealedHints={["Try splitting the shape into two equal parts."]}
        hintsTotal={2}
        supportNotice={{ kind: "none_available", control: "hint" }}
        onClose={jest.fn()}
        onReadAloud={jest.fn()}
        onAnotherWay={jest.fn()}
        onHint={jest.fn()}
        onAskTutor={jest.fn()}
        onBreak={jest.fn()}
        onScratchpad={jest.fn()}
        onAacInput={jest.fn()}
        onSaveExit={jest.fn()}
      />,
    );
    assertNoTutorNamesInTree("SupportSheet", tray.toJSON());

    const feedback = render(
      <FeedbackBanner
        phase="idle"
        feedback={null}
        revealedHints={[]}
        anotherWayText={null}
        encouragement={null}
        tutorName="Nova"
        supportNotice={{ kind: "none_available", control: "hint" }}
      />,
    );
    assertNoTutorNamesInTree("FeedbackBanner", feedback.toJSON());
  });
});
