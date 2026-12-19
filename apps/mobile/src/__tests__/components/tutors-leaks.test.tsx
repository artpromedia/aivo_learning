import * as React from "react";
import { render, waitFor } from "@testing-library/react-native";

const MOCK_NAV = jest.fn();
const MOCK_APP = {
  role: "learner",
  scenario: "populated",
  navigate: MOCK_NAV,
  setScreen: MOCK_NAV,
  currentUser: { userId: "learner-1", role: "learner", tenantId: "t1" },
};
const MOCK_INTENT = { screen: "tutors", params: {}, query: { all: "1" } };

jest.mock("@mobile/AppContext", () => ({
  useApp: () => MOCK_APP,
  useLearnerApiId: () => "learner-1",
  useSessionUserId: () => "learner-1",
  useRouteIntent: () => MOCK_INTENT,
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));

jest.mock("@mobile/i18n", () => {
  const en = require("../../../../web/messages/en.json");
  const get = (obj: unknown, path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), obj);
  const format = (tpl: string, vars?: Record<string, unknown>) =>
    vars ? tpl.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`)) : tpl;
  return {
    useLocale: () => ({ locale: "en", dir: "ltr", isRTL: false }),
    useTranslations: (ns?: string) => (key: string, vars?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const val = get(en, full);
      return typeof val === "string" ? format(val, vars) : full;
    },
  };
});

const MOCK_PROFILE = { lowStimulation: false };
const MOCK_RESOLUTION = { state: "known", mode: "standard", ageBand: "g35" };
const MOCK_AVAILABILITY = { result: { status: "ready", perTutor: {} }, refresh: jest.fn() };

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => MOCK_PROFILE,
}));

jest.mock("@mobile/presentationResolution", () => ({
  useLearnerPresentationResolution: () => MOCK_RESOLUTION,
}));

jest.mock("@/lib/api/useEffectiveAvailability", () => ({
  useEffectiveAvailability: () => MOCK_AVAILABILITY,
}));

jest.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: jest.fn(async () => ({
    status: "success",
    data: { tutors: require("@aivo/lesson-shell").listTutorShells(), homework: null },
  })),
}));

jest.mock("@/lib/api/tutor-readiness", () => {
  const actual = jest.requireActual("@/lib/api/tutor-readiness");
  return {
    ...actual,
    getTutorReadiness: jest.fn(async () => ({
      status: "ok",
      rows: require("@aivo/lesson-shell").listTutorShells().map((shell: { slug: string }) => ({
        tutorSlug: shell.slug,
        readiness: "practice_only",
        nextLessonTitle: null,
        nextBasis: null,
        readinessV2: {
          status: "practice_only",
          reasons: ["baseline_required"],
          objective: null,
          preparation: null,
        },
      })),
    })),
  };
});

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
    getLearner: jest.fn(async () => ({
      status: "success",
      data: { id: "learner-1", firstName: "Maya", gradeBand: "3-5" },
    })),
    listTutorsForLearner: jest.fn(async () => ({
      status: "success",
      data: require("@aivo/lesson-shell").listTutorShells().map((shell: { slug: string }, idx: number) => ({
        id: shell.slug,
        name: shell.name,
        subject: shell.subject,
        emoji: shell.emoji,
        unlocked: true,
        tier: idx < 2 ? "core" : "expansion",
      })),
    })),
    listLessonRuns: jest.fn(async () => ({
      status: "success",
      data: [
        { id: "run-1", tutorId: "nova", subject: "Math", title: "Math lesson", status: "ready", startedAt: null, completedAt: null },
        { id: "run-2", tutorId: "nova", subject: "Math", title: "Math lesson", status: "ready", startedAt: null, completedAt: null },
        { id: "run-3", tutorId: "nova", subject: "Math", title: "Math lesson", status: "ready", startedAt: null, completedAt: null },
      ],
    })),
    getLearnerLevels: jest.fn(async () => ({ status: "success", data: [] })),
    getLearnerUsage: jest.fn(async () => ({ status: "success", data: { usageLimited: false, remainingSeconds: null } })),
  },
  };
});

import { listTutorShells } from "@aivo/lesson-shell";
import { Tutors } from "@mobile/screens/Tutors";

function collectText(node: unknown, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out);
    return out;
  }
  const children = typeof node === "object" ? (node as { children?: unknown[] | null }).children : null;
  if (children) {
    for (const child of children) collectText(child, out);
  }
  return out;
}

function countTestIdPrefix(node: unknown, prefix: string): number {
  if (!node || typeof node !== "object") return 0;
  if (Array.isArray(node)) return node.reduce((sum: number, child: unknown) => sum + countTestIdPrefix(child, prefix), 0);
  const el = node as { props?: { testID?: unknown }; children?: unknown };
  const here = typeof el.props?.testID === "string" && el.props.testID.startsWith(prefix) ? 1 : 0;
  return here + countTestIdPrefix(el.children, prefix);
}

describe("P5 mobile Tutors leak guards (flag off)", () => {
  test("hides CORE/EXPANSION tiers, deduplicates Made for you, renders at most one LearnerNextStepNative, and omits tutor names", async () => {
    const view = render(<Tutors />);
    await waitFor(() => expect(view.queryByTestId("tutors-card-nova")).toBeTruthy());

    const tree = view.toJSON();
    const joined = collectText(tree).join(" ");

    expect(joined).not.toMatch(/\b(CORE|EXPANSION)\b/);
    expect(countTestIdPrefix(tree, "learner-next-step")).toBeLessThanOrEqual(1);

    const mathLessonMatches = joined.match(/Math lesson/g) ?? [];
    expect(mathLessonMatches.length).toBe(1);

    for (const shell of listTutorShells()) {
      expect(joined).not.toMatch(new RegExp(`\\b${shell.name}\\b`));
    }
  });
});
