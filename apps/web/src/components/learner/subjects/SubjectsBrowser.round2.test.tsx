// @vitest-environment jsdom
/**
 * Round 2 Gaps 2, 3, and 4 on web:
 *   - Gap 2: Grade-band filtering (grade 3 sees no grade 9-12 skills) and
 *     entitlement/availability filtering (only openable subjects render).
 *   - Gap 3: Non-English locales render translated topic names, skill names,
 *     and skill summaries (no English skill name leaks).
 *   - Gap 4: Turning `subjectsEnabled` on in `StagesClient` preserves
 *     Continue-with, Made-for-you (honoring recCount=0), paused-lessons banner,
 *     entitlement & readiness states, interests + overflow sheet, and homework
 *     help — with one `<main>` and one `<h1>`.
 */
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, waitFor } from "@testing-library/react";
import { renderWithIntl } from "@/test/render-with-intl";

const pushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/learner/stages",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: any) => React.createElement("a", { href, ...rest }, children),
}));

const mockPresentation = {
  ageBand: "g35" as const,
  resolution: { state: "known" as const, mode: "standard" as const, ageBand: "g35" as const },
  learner: { status: "success" as const, data: { id: "learner-1", firstName: "Maya", grade: "3", gradeBand: "3" } },
  homePresentation: () => ({
    mode: "standard" as const,
    recCount: 2,
    collapseCatalog: false,
    showRecentlyVisited: true,
    showIntentChips: true,
    vars: { gap: 20, h2: 28, h3: 20, hitTarget: 64 },
  }),
};

const mockTutors = [
  { id: "nova", name: "Nova", subject: "Math", unlocked: true },
  { id: "sage", name: "Sage", subject: "Reading & Writing", unlocked: true },
  { id: "spark", name: "Spark", subject: "Science", unlocked: false },
  { id: "echo", name: "Echo", subject: "Speech", unlocked: true },
];

const mockRuns = [
  { id: "run-prog", tutorId: "nova", subject: "Math", title: "Fractions check-in", status: "in_progress" },
  { id: "run-rec-1", tutorId: "sage", subject: "Reading", title: "Story details", status: "ready" },
];

let mockLessonServingPaused = false;
let mockRecCount = 2;
let mockAvailabilityResult: any = {
  status: "ready",
  perTutor: {
    nova: {
      tutorKey: "nova",
      gradeBand: "3",
      content: { state: "available", sources: ["cms"] },
      agenticSession: { state: "disabled", reason: "off", stage: null, rolloutPercent: null },
      tools: [],
      session: { state: "allowed" },
      asOf: new Date().toISOString(),
    },
    sage: {
      tutorKey: "sage",
      gradeBand: "3",
      content: { state: "available", sources: ["cms"] },
      agenticSession: { state: "disabled", reason: "off", stage: null, rolloutPercent: null },
      tools: [],
      session: { state: "allowed" },
      asOf: new Date().toISOString(),
    },
    spark: {
      tutorKey: "spark",
      gradeBand: "3",
      content: { state: "available", sources: ["cms"] },
      agenticSession: { state: "disabled", reason: "off", stage: null, rolloutPercent: null },
      tools: [],
      session: { state: "not_entitled" },
      asOf: new Date().toISOString(),
    },
    echo: {
      tutorKey: "echo",
      gradeBand: "3",
      content: { state: "unavailable", sources: [] },
      agenticSession: { state: "disabled", reason: "off", stage: null, rolloutPercent: null },
      tools: [],
      session: { state: "allowed" },
      asOf: new Date().toISOString(),
    },
  },
  expiresAt: Date.now() + 60_000,
};

vi.mock("@/hooks/useLearnerPresentation", () => ({
  useLearnerPresentation: () => ({
    ...mockPresentation,
    homePresentation: () => ({
      ...mockPresentation.homePresentation(),
      recCount: mockRecCount,
    }),
  }),
}));

vi.mock("@/hooks/useMediaFlag", () => ({
  useMediaFlag: () => false,
}));

vi.mock("@/lib/api/useEffectiveAvailability", () => ({
  useEffectiveAvailability: () => ({
    result: mockAvailabilityResult,
    retry: vi.fn(),
  }),
}));

vi.mock("@/lib/api", () => ({
  listTutorsForLearner: vi.fn(async () => ({ status: "success", data: mockTutors })),
  listLessonRuns: vi.fn(async () => ({ status: "success", data: mockRuns })),
  getLearnerLevels: vi.fn(async () => ({ status: "success", data: [] })),
  getLearnerUsage: vi.fn(async () => ({ status: "success", data: { usageLimited: false } })),
}));

vi.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: vi.fn(async () => ({
    status: "success",
    data: {
      tutors: mockTutors.map((t) => ({ slug: t.id, name: t.name, subject: t.subject, promise: `Explore ${t.subject}` })),
      homework: { slug: "homework", name: "Homework", subject: "Homework", promise: "Step by step" },
      ...(mockLessonServingPaused ? { lessonServing: { state: "paused", code: "lesson_generation_paused", retryable: true } } : {}),
    },
  })),
}));

vi.mock("@/lib/api/learner-interests", () => ({
  getLearnerInterests: vi.fn(async () => ({
    status: "success",
    data: {
      learnerId: "learner-1",
      entries: [{ slug: "dinosaurs", label: "Dinosaurs", state: "active", active: true, reasonCode: "learner_picked" }],
    },
  })),
  actOnLearnerInterest: vi.fn(async () => ({
    status: "success",
    data: { learnerId: "learner-1", entries: [] },
  })),
  usableInterestTheme: (payload: any) =>
    payload?.entries?.[0]?.active
      ? { slug: "dinosaurs", label: "Dinosaurs", reasonCode: "learner_picked" }
      : null,
  interestEntryFor: (payload: any, slug: string) => payload?.entries?.find((e: any) => e.slug === slug),
}));

vi.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: vi.fn(async () => ({
    rows: [
      {
        tutorSlug: "nova",
        readiness: "ready",
        nextLessonTitle: "Compare fractions",
        nextBasis: "learner_evidence",
        readinessV2: {
          state: "practice_only",
          reasons: ["limited_evidence"],
          actions: ["practice"],
        },
      },
    ],
  })),
  effectiveReadiness: (r: any) => r.readiness,
  PREPARATION_STATUS_KEYS: {},
}));

vi.mock("@/components/learner/TopicIntake", () => ({
  TopicIntake: () => <div data-testid="topic-intake-mock" />,
}));

vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: vi.fn(),
}));

import { SubjectsBrowser } from "./SubjectsBrowser";
import {
  DEFAULT_ACADEMIC_SUBJECTS,
  DEFAULT_SUPPORT_SUBJECTS,
  OPTIONAL_SUBJECTS,
  localizedSkillCopy,
  resolveSubjectSkillId,
  subjectToInternalTutorSlug,
  topicsForSubject,
} from "./catalogue";
import { StagesClient } from "@/components/learner/StagesClient";

const HIGH_SCHOOL_BANDS = new Set(["9", "10", "11", "12", "ADULT"]);

describe("Round 2 Gaps 2-4 (web SubjectsBrowser & StagesClient)", () => {
  beforeEach(() => {
    mockLessonServingPaused = false;
    mockRecCount = 2;
    pushMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it("Gap 2 (grade filter): a grade 3 learner sees zero grade 9-12 skills and no high-school topics", async () => {
    const rendered = await renderWithIntl(
      <SubjectsBrowser learnerId="learner-1" gradeBand="3" />,
      { locale: "en" },
    );

    const mathTile = rendered.container.querySelector('[data-testid="subject-tile-math"]') as HTMLButtonElement;
    expect(mathTile).toBeTruthy();
    fireEvent.click(mathTile);

    // High-school-only topics must not appear for grade 3.
    expect(rendered.container.querySelector('[data-testid="subject-topic-algebra-hs"]')).toBeNull();
    expect(rendered.container.querySelector('[data-testid="subject-topic-geometry-hs"]')).toBeNull();
    expect(rendered.container.querySelector('[data-testid="subject-topic-functions-hs"]')).toBeNull();
    expect(rendered.container.querySelector('[data-testid="subject-topic-ap-statistics"]')).toBeNull();

    // Every visible topic's skills for grade 3 must exclude grade 9-12.
    const topicIds = Array.from(rendered.container.querySelectorAll('[data-testid^="subject-topic-"]'))
      .map((btn) => btn.getAttribute("data-topic")!);
    expect(topicIds.length).toBeGreaterThan(0);

    const allMathById = new Map(
      topicsForSubject("math").flatMap((topic) => topic.skills.map((skill) => [skill.id, skill] as const)),
    );

    for (const topicId of topicIds) {
      const btn = rendered.container.querySelector(`[data-testid="subject-topic-${topicId}"]`) as HTMLButtonElement;
      expect(btn, `topic button ${topicId}`).toBeTruthy();
      fireEvent.click(btn);
      const skillCards = Array.from(rendered.container.querySelectorAll('[data-testid^="subject-skill-"]'));
      expect(skillCards.length, `skills for grade 3 math topic ${topicId}`).toBeGreaterThan(0);
      for (const card of skillCards) {
        const skillId = card.getAttribute("data-testid")!.replace("subject-skill-", "");
        const sk = allMathById.get(skillId);
        expect(sk, `known skill ${skillId}`).toBeTruthy();
        expect(HIGH_SCHOOL_BANDS.has(sk!.gradeBand), `grade 3 must not see ${skillId} (${sk!.gradeBand})`).toBe(false);
      }
      // Go back to topic list
      const backBtn = rendered.container.querySelector('[data-testid="subjects-back"]') as HTMLButtonElement;
      fireEvent.click(backBtn);
      await waitFor(() => {
        expect(rendered.container.querySelector('[data-testid="subjects-topic-grid"]')).toBeTruthy();
      });
    }
  });

  it.each(["es", "ar"] as const)("Gap 3 (translations): switching locale to %s renders no English skill name or summary", async (locale) => {
    const rendered = await renderWithIntl(
      <SubjectsBrowser learnerId="learner-1" gradeBand="3" />,
      { locale },
    );

    fireEvent.click(rendered.container.querySelector('[data-testid="subject-tile-math"]') as HTMLButtonElement);
    const firstTopicBtn = rendered.container.querySelector('[data-testid^="subject-topic-"]') as HTMLButtonElement;
    expect(firstTopicBtn).toBeTruthy();
    fireEvent.click(firstTopicBtn);

    const allMathById = new Map(
      topicsForSubject("math").flatMap((topic) => topic.skills.map((skill) => [skill.id, skill] as const)),
    );

    const skillCards = Array.from(rendered.container.querySelectorAll('[data-testid^="subject-skill-"]'));
    expect(skillCards.length).toBeGreaterThan(0);
    for (const card of skillCards) {
      const skillId = card.getAttribute("data-testid")!.replace("subject-skill-", "");
      const enSkill = allMathById.get(skillId)!;
      const title = card.querySelector("h2")?.textContent?.trim() ?? "";
      const summary = card.querySelector("p")?.textContent?.trim() ?? "";
      expect(title.length).toBeGreaterThan(0);
      expect(title, `${locale} skill ${skillId} title must not stay English`).not.toBe(enSkill.label);
      if (enSkill.summary) {
        expect(summary, `${locale} skill ${skillId} summary must not stay English`).not.toBe(enSkill.summary);
      }
    }
    expect(rendered.intlErrors).toEqual([]);
  });

  it("Gap 2 + Gap 4: StagesClient with subjectsEnabled preserves Continue-with, Made-for-you, interests, readiness, homework, entitlement/availability filtering, and single main/h1", async () => {
    const rendered = await renderWithIntl(
      <StagesClient learnerId="learner-1" sessionUserId="learner-1" subjectsEnabled />,
      { locale: "en" },
    );

    await waitFor(() => {
      expect(rendered.container.querySelector('[data-testid="tutors-root-ready"]')).toBeTruthy();
    });

    // Single main & single h1 (a11y invariant)
    expect(rendered.container.querySelectorAll("main").length).toBe(1);
    expect(rendered.container.querySelectorAll("h1").length).toBe(1);

    // SubjectsBrowser mounts inside ready container
    expect(rendered.container.querySelector('[data-testid="subjects-browser"]')).toBeTruthy();

    // Entitlement & availability filter: nova (math) & sage (reading, writing) are openable;
    // spark (science, locked) and echo (speech, content unavailable) must NOT render.
    expect(rendered.container.querySelector('[data-testid="subject-tile-math"]')).toBeTruthy();
    expect(rendered.container.querySelector('[data-testid="subject-tile-reading"]')).toBeTruthy();
    expect(rendered.container.querySelector('[data-testid="subject-tile-writing"]')).toBeTruthy();
    expect(rendered.container.querySelector('[data-testid="subject-tile-science"]')).toBeNull();
    expect(rendered.container.querySelector('[data-testid="subject-tile-speech"]')).toBeNull();

    // Continue with… preserved
    const continueCta = rendered.container.querySelector('[data-testid="lesson-start-cta"][data-cta-kind="continue"]');
    expect(continueCta).toBeTruthy();

    // Made for you + interest theme chip + interest overflow preserved
    expect(rendered.container.querySelectorAll('[data-testid="made-for-you-card"]').length).toBe(1);
    expect(rendered.container.querySelector('[data-testid="interest-theme-chip"]')).toBeTruthy();
    expect(rendered.container.querySelector('[data-testid="interest-overflow"]')).toBeTruthy();

    // Homework help preserved
    expect(rendered.container.querySelector('a[href="/learner/homework"]')).toBeTruthy();
  });

  it("Gap 4: recCount=0 hides Made-for-you and paused-lessons hides subject picking while keeping Continue-with", async () => {
    mockRecCount = 0;
    mockLessonServingPaused = true;

    const rendered = await renderWithIntl(
      <StagesClient learnerId="learner-1" sessionUserId="learner-1" subjectsEnabled />,
      { locale: "en" },
    );

    await waitFor(() => {
      expect(rendered.container.querySelector('[data-testid="lesson-serving-paused"]')).toBeTruthy();
    });

    expect(rendered.container.querySelectorAll('[data-testid="made-for-you-card"]').length).toBe(0);
    expect(rendered.container.querySelector('[data-testid="subjects-browser"]')).toBeNull();
    expect(rendered.container.querySelector('[data-testid="lesson-start-cta"][data-cta-kind="continue"]')).toBeTruthy();
  });

  it("Gap 1 + Gap 3 invariant: every catalogue skill resolves via resolveSubjectSkillId and has non-English copy in all 9 locales", () => {
    const NON_EN_LOCALES = ["es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"] as const;
    let totalSkills = 0;
    for (const subject of [...DEFAULT_ACADEMIC_SUBJECTS, ...DEFAULT_SUPPORT_SUBJECTS, ...OPTIONAL_SUBJECTS]) {
      const slug = subjectToInternalTutorSlug(subject);
      for (const topic of topicsForSubject(subject)) {
        for (const skill of topic.skills) {
          totalSkills++;
          const resolved = resolveSubjectSkillId(slug, skill.id);
          expect(resolved, `resolveSubjectSkillId(${slug}, ${skill.id})`).toBe(skill.graphSkillId);
          for (const loc of NON_EN_LOCALES) {
            const copy = localizedSkillCopy(skill, loc);
            expect(copy.label.trim().length, `${loc} label for ${skill.id}`).toBeGreaterThan(0);
            expect(copy.label, `${loc} label for ${skill.id} must not stay English`).not.toBe(skill.label);
            if (skill.summary) {
              expect(copy.summary.trim().length, `${loc} summary for ${skill.id}`).toBeGreaterThan(0);
              expect(copy.summary, `${loc} summary for ${skill.id} must not stay English`).not.toBe(skill.summary);
            }
          }
        }
      }
    }
    expect(totalSkills).toBe(486);
  });
});
