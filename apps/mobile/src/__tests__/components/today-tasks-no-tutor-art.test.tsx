import * as React from "react";
import { Image } from "react-native";
import { render } from "@testing-library/react-native";
import { listTutorShells } from "@aivo/lesson-shell";
import { TodayTasks } from "@mobile/components/learner-stage/TodayTasks";
import { TodayScreen } from "@mobile/components/today/TodayScreen";
import { todayFixture } from "./TodayTasks.fixture";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "learner", navigate: jest.fn(), currentUser: { userId: "l1", tenantId: "t1", role: "learner" } }),
}));
jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));

const TUTOR_NAMES = listTutorShells().map((shell) => shell.name);

describe("Mobile Today — no tutor art, names, or planner jargon", () => {
  test("Stage TodayTasks renders zero TodayTutorArt images for tutor-targeted tasks", () => {
    const view = render(
      <TodayTasks
        vm={todayFixture}
        choices={{}}
        onActivate={jest.fn()}
        onRefresh={jest.fn()}
        onChoose={jest.fn()}
        onRetrySync={jest.fn()}
        onNavigate={jest.fn()}
      />,
    );

    // No Image elements (TodayTutorArt renders <Image source={require(.../tutors/*.png)} />)
    expect(view.UNSAFE_queryAllByType(Image)).toHaveLength(0);
  });

  test("Legacy TodayScreen hides planner/degraded copy and tutor display names", () => {
    const envelope = {
      state: "degraded" as const,
      data: {
        planId: "plan-mobile-p4",
        greetingName: "Ama",
        ageBand: "older" as const,
        estMinutesTotal: 10,
        estMinutesKnownOf: { known: 2, total: 2 },
        sourceState: "degraded" as const,
        day: "2026-01-15",
        timezone: "UTC",
        workloadSourceState: "partial" as const,
        items: [
          {
            id: "discovery:baseline",
            kind: "build" as const,
            titleKey: "discoveryWaiting" as const,
            estMinutes: null,
            modes: ["type" as const],
            required: true,
            itemState: "unavailable" as const,
            whyThis: null,
            href: null,
          },
          {
            id: "build:nova",
            kind: "build" as const,
            subjectKey: "math",
            tutor: {
              id: "nova",
              name: "Nova",
              emoji: "🔢",
              color: "#7C3AED",
              tint: "#F5F3FF",
              subjectLabel: "Math",
              subjectKey: "math",
            },
            titleKey: "buildNext" as const,
            titleParams: { tutor: "Nova" },
            estMinutes: 8,
            modes: ["type" as const],
            required: false,
            itemState: "ready" as const,
            whyThis: {
              sections: [{ headingKey: "whyNow" as const, bodyKey: "buildWhyNow" as const }],
              evidence: [],
              choices: [],
              footerKey: "planSafe" as const,
              ctaLabelKey: "startNow" as const,
            },
            href: "/learner/stage/nova",
          },
        ],
      },
    };

    const view = render(<TodayScreen envelope={envelope as never} reload={jest.fn()} />);
    const treeText = JSON.stringify(view.toJSON());

    for (const forbidden of [
      "How Aivo made this plan",
      "may be incomplete",
      "fallback activities",
      "syncing",
      "reviewing your learning profile",
      "Why this next",
      "No timers",
    ]) {
      expect(treeText.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }
    for (const tutorName of TUTOR_NAMES) {
      expect(treeText).not.toMatch(new RegExp(`\\b${tutorName}\\b`, "i"));
    }
  });
});
