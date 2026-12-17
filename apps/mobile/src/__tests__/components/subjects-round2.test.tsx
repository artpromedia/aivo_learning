import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const MOCK_NAV = jest.fn();
let MOCK_LOCALE = "en";
let MOCK_REC_COUNT = 2;
let MOCK_PAUSED = false;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    scenario: "populated",
    navigate: MOCK_NAV,
    setScreen: MOCK_NAV,
    currentUser: { userId: "learner-1", role: "learner", tenantId: "t1" },
  }),
  useLearnerApiId: () => "learner-1",
  useSessionUserId: () => "learner-1",
  useRouteIntent: () => null,
}));

jest.mock("@mobile/i18n", () => {
  const catalogs: Record<string, unknown> = {
    en: require("../../../../web/messages/en.json"),
    es: require("../../../../web/messages/es.json"),
    ar: require("../../../../web/messages/ar.json"),
  };
  const get = (obj: unknown, p: string): unknown =>
    p.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), obj);
  const format = (tpl: string, vars?: Record<string, unknown>) =>
    vars ? tpl.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`)) : tpl;
  return {
    useLocale: () => ({ locale: MOCK_LOCALE, dir: MOCK_LOCALE === "ar" ? "rtl" : "ltr", isRTL: MOCK_LOCALE === "ar" }),
    useTranslations: (ns?: string) => (key: string, vars?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const val = get(catalogs[MOCK_LOCALE] ?? catalogs.en, full);
      return typeof val === "string" ? format(val, vars) : full;
    },
  };
});

const MOCK_TUTORS = [
  { id: "nova", name: "Nova", subject: "Math", unlocked: true },
  { id: "sage", name: "Sage", subject: "Reading & Writing", unlocked: true },
  { id: "spark", name: "Spark", subject: "Science", unlocked: false },
];

const MOCK_RUNS = [
  { id: "run-1", tutorId: "nova", subject: "Math", title: "Fractions", status: "in_progress" },
  { id: "run-2", tutorId: "sage", subject: "Reading", title: "Story details", status: "ready" },
];

jest.mock("@mobile/shared", () => ({
  ...jest.requireActual("@mobile/shared"),
  api: {
    getLearner: jest.fn(async () => ({ status: "success", data: { id: "learner-1", firstName: "Maya", grade: "3", gradeBand: "3" } })),
    listTutorsForLearner: jest.fn(async () => ({ status: "success", data: MOCK_TUTORS })),
    listLessonRuns: jest.fn(async () => ({ status: "success", data: MOCK_RUNS })),
    getLearnerLevels: jest.fn(async () => ({ status: "success", data: [] })),
    getLearnerUsage: jest.fn(async () => ({ status: "success", data: { usageLimited: false } })),
  },
}));

jest.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: jest.fn(async () => ({
    status: "success",
    data: {
      tutors: MOCK_TUTORS.map((t) => ({ slug: t.id, name: t.name, subject: t.subject, promise: "Learn" })),
      homework: { slug: "homework", name: "Homework", subject: "Homework", promise: "Step by step" },
      ...(MOCK_PAUSED ? { lessonServing: { state: "paused", code: "lesson_generation_paused", retryable: true } } : {}),
    },
  })),
}));

jest.mock("@/lib/api/useEffectiveAvailability", () => ({
  useEffectiveAvailability: () => ({
    result: { status: "ready", perTutor: {}, expiresAt: Date.now() + 60_000 },
    retry: jest.fn(),
  }),
}));

jest.mock("@/lib/api/effective-availability", () => ({
  availabilityNotice: () => null,
  tutorAvailabilityState: () => "available",
}));

jest.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: jest.fn(async () => ({ status: "ok", rows: [] })),
  effectiveReadiness: () => "ready",
  PREPARATION_STATUS_KEYS: {},
}));

jest.mock("@mobile/presentationResolution", () => ({
  useLearnerPresentationResolution: () => ({
    state: "known",
    mode: "standard",
    ageBand: "g35",
  }),
}));

jest.mock("@/components/home/contract", () => ({
  learnerHomePresentation: () => ({
    mode: "standard",
    recCount: MOCK_REC_COUNT,
    collapseCatalog: false,
    showRecentlyVisited: true,
    showIntentChips: true,
    vars: { gap: 16, h2: 24, h3: 18, radius: 16, hitTarget: 64 },
  }),
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({ lowStimulation: false }),
}));

jest.mock("@mobile/speak", () => ({
  speak: jest.fn(),
}));

import { SubjectsBrowserNative } from "@mobile/components/learner-stage/SubjectsBrowserNative";
import { Tutors } from "@mobile/screens/Tutors";
import { resolveSubjectSkillId, topicsForSubject } from "@/components/learner/subjects/catalogue";

const HIGH_SCHOOL_BANDS = new Set(["9", "10", "11", "12", "ADULT"]);

describe("Round 2 Gaps 1-4 (mobile SubjectsBrowserNative & Tutors)", () => {
  beforeEach(() => {
    MOCK_NAV.mockReset();
    MOCK_LOCALE = "en";
    MOCK_REC_COUNT = 2;
    MOCK_PAUSED = false;
  });

  test("Gap 1: tapping a skill navigates to stage with resolved graphSkillId in intent.query; unknown id resolves to undefined", () => {
    const view = render(<SubjectsBrowserNative gradeBand="3" />);
    fireEvent.press(view.getByTestId("subject-tile-math"));
    fireEvent.press(view.getAllByTestId(/^subject-topic-/)[0]);
    fireEvent.press(view.getAllByTestId(/^start-skill-/)[0]);

    expect(MOCK_NAV).toHaveBeenCalledTimes(1);
    const [screen, params] = MOCK_NAV.mock.calls[0];
    expect(screen).toBe("stage");
    expect(params?.stageTutor).toBe("nova");
    expect(params?.intent?.query?.graphSkillId).toBeTruthy();
    expect(typeof params?.intent?.query?.graphSkillId).toBe("string");

    // Unknown or cross-subject id resolves to undefined (normal next lesson, no error).
    expect(resolveSubjectSkillId("nova", "totally.unknown.999")).toBeUndefined();
    expect(resolveSubjectSkillId("nova", "actfl.communities.12")).toBeUndefined();
  });

  test("Gap 2: grade 3 learner sees no grade 9-12 skills on mobile", () => {
    const view = render(<SubjectsBrowserNative gradeBand="3" />);
    fireEvent.press(view.getByTestId("subject-tile-math"));

    expect(view.queryByTestId("subject-topic-algebra-hs")).toBeNull();
    expect(view.queryByTestId("subject-topic-geometry-hs")).toBeNull();

    const allMathById = new Map(
      topicsForSubject("math").flatMap((t) => t.skills.map((s) => [s.id, s] as const)),
    );
    const topicBtns = view.getAllByTestId(/^subject-topic-/);
    fireEvent.press(topicBtns[0]);
    const skillCards = view.getAllByTestId(/^subject-skill-/);
    expect(skillCards.length).toBeGreaterThan(0);
    for (const card of skillCards) {
      const id = String(card.props.testID).replace("subject-skill-", "");
      const sk = allMathById.get(id);
      expect(sk).toBeTruthy();
      expect(HIGH_SCHOOL_BANDS.has(sk!.gradeBand)).toBe(false);
    }
  });

  test("Gap 3: switching locale to es shows translated skill names with no English skill title", () => {
    MOCK_LOCALE = "es";
    const view = render(<SubjectsBrowserNative gradeBand="3" />);
    fireEvent.press(view.getByTestId("subject-tile-math"));
    fireEvent.press(view.getAllByTestId(/^subject-topic-/)[0]);

    const allMathById = new Map(
      topicsForSubject("math").flatMap((t) => t.skills.map((s) => [s.id, s] as const)),
    );
    const json = JSON.stringify(view.toJSON());
    const skillCards = view.getAllByTestId(/^subject-skill-/);
    expect(skillCards.length).toBeGreaterThan(0);
    for (const card of skillCards) {
      const id = String(card.props.testID).replace("subject-skill-", "");
      const enSkill = allMathById.get(id)!;
      expect(json).not.toContain(enSkill.label);
    }
  });

  test("Gap 2 + Gap 4: Tutors with subjectsEnabled keeps tutors-root, Continue-with, Made-for-you, homework, and filters locked tutors", async () => {
    const view = render(<Tutors subjectsEnabled />);

    await waitFor(() => {
      expect(view.queryByTestId("tutors-root")).toBeTruthy();
      expect(view.queryByTestId("subjects-browser-native")).toBeTruthy();
    });

    // Continue-with & Made-for-you & Homework preserved
    expect(view.queryByTestId("tutors-continue")).toBeTruthy();
    expect(view.queryByTestId("tutors-made-sage")).toBeTruthy();
    expect(view.queryByTestId("tutors-homework")).toBeTruthy();

    // Entitlement filter: math (nova) and reading/writing (sage) unlocked; science (spark) locked -> hidden
    expect(view.queryByTestId("subject-tile-math")).toBeTruthy();
    expect(view.queryByTestId("subject-tile-reading")).toBeTruthy();
    expect(view.queryByTestId("subject-tile-science")).toBeNull();
  });

  test("Gap 4: Tutors with subjectsEnabled respects recCount=0 and lessonServingPaused", async () => {
    MOCK_REC_COUNT = 0;
    MOCK_PAUSED = true;
    const view = render(<Tutors subjectsEnabled />);

    await waitFor(() => {
      expect(view.queryByTestId("lesson-serving-paused")).toBeTruthy();
    });

    expect(view.queryByTestId("tutors-made-sage")).toBeNull();
    expect(view.queryByTestId("subjects-browser-native")).toBeNull();
    expect(view.queryByTestId("tutors-continue")).toBeTruthy();
  });
});
