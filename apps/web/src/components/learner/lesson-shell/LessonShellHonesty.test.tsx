// @vitest-environment jsdom
/**
 * Two honesty rules the shell renders, through the REAL renderer with the
 * session hook mocked to a crafted view:
 *
 *  1. LANGUAGE (requirement 9). The server reports the locale it was asked
 *     for and the one it actually served. A line appears ONLY when those
 *     genuinely differ. No languageState at all means the server said nothing
 *     about language, so neither does the shell, and English content is never
 *     labelled as another language.
 *  2. FAILURES. The hook reports a closed CODE and the shell renders it
 *     through the message catalog. A raw transport string ("Network error",
 *     "Request failed (500)") must never reach a learner, and an English
 *     literal buried in a shared hook cannot be translated at all.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no ResizeObserver; the Stage (rendered for the scene-step case) fits itself with one.
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ClientStep, Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
import { projectStepForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack/scenes";

// The page locale. English unless a case sets it; a key the locale's catalog
// lacks resolves through English, as the app's own merge does.
const intl = vi.hoisted(() => ({ locale: "en" }));
vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const load = (locale: string) =>
    JSON.parse(
      nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", `${locale}.json`), "utf8"),
    ) as Record<string, unknown>;
  const catalogs: Record<string, Record<string, unknown>> = { en: load("en") };
  const lookup = (messages: Record<string, unknown>, parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  const resolve = (parts: string[]): unknown => {
    catalogs[intl.locale] ??= load(intl.locale);
    const found = lookup(catalogs[intl.locale]!, parts);
    return typeof found === "string" ? found : lookup(catalogs.en!, parts);
  };
  return {
    useLocale: () => intl.locale,
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: false }),
  useSpeechRecognition: () => ({ start: vi.fn(), stop: vi.fn(), listening: false, supported: false }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => null,
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({ cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: true, toggle: vi.fn() }),
}));
const stageFlag = vi.hoisted(() => ({ getLearnerStageEnabled: vi.fn() }));
vi.mock("@/lib/api/learner-stage", () => stageFlag);
vi.mock("../stage/MasteryCeremony", () => ({
  CompletionCeremony: () => <div data-testid="completion-ceremony" />,
}));

let currentView: Record<string, unknown>;
vi.mock("@/lib/lesson-shell/useLessonSession", () => ({
  // Engagement lifecycle (D03) is covered by its own suites; idle here.
  useLessonSession: () => ({ engagement: { snapshot: { status: "idle", pendingCount: 0, droppedCount: 0 }, appState: () => {} }, ...currentView }),
}));

import { LessonShellClient, languageName } from "./LessonShellClient";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = lesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = lesson.steps.indexOf(guided);

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};

const rp: RenderProfile = {
  readAloudAuto: false,
  chunking: false,
  reducedChoices: false,
  largeText: false,
  visualsFirst: false,
  simplifiedCopy: false,
  breakReminders: false,
  confidenceGoal: false,
  voiceSupport: false,
  extraWaitTime: false,
  reducedMotion: false,
  highContrast: false,
  switchScan: false,
  supports: [],
  brainLine: "Made for how you learn.",
};

function makeView(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    status: "inStep",
    systemState: null,
    stateContext: null,
    tutor,
    lesson,
    contentProvenance: null,
    renderProfile: rp,
    sessionId: "sess-1",
    stepIndex: guidedIndex,
    step: lesson.steps[guidedIndex],
    stageIndex: 2,
    phase: "idle",
    feedback: null,
    reveal: null,
    revealedHints: [],
    anotherWayText: null,
    encouragement: null,
    showMeText: null,
    stars: 0,
    masteryStart: 50,
    masteryEst: 50,
    breaks: 0,
    hintsUsedTotal: 0,
    onBreak: false,
    chatOpen: false,
    awaitingNext: false,
    usage: null,
    resume: null,
    summary: null,
    breakNudge: false,
    online: true,
    error: null,
    errorCode: null,
    responseMethod: null,
    responseMethodSaved: true,
    languageState: null,
    explainer: null,
    explainerView: "hidden",
    agentSay: null,
    agentStatus: null,
    agentBreakOffer: false,
    agentEndEarlyOffer: false,
    agentSurface: null,
    start: vi.fn(),
    answer: vi.fn(async () => {}),
    setResponseMethod: vi.fn(async () => {}),
    next: vi.fn(),
    stuck: vi.fn(async () => {}),
    anotherWay: vi.fn(async () => {}),
    readAloud: vi.fn(),
    startBreak: vi.fn(async () => {}),
    endBreak: vi.fn(async () => {}),
    exitAndSave: vi.fn(async () => {}),
    acceptAgentBreak: vi.fn(),
    declineAgentBreak: vi.fn(),
    confirmAgentEndEarly: vi.fn(),
    declineAgentEndEarly: vi.fn(),
    dismissAgentSurface: vi.fn(),
    openChat: vi.fn(),
    logChat: vi.fn(),
    voiceFallback: vi.fn(),
    stageEvent: vi.fn(),
    retryCompletion: vi.fn(),
    dismissBreakNudge: vi.fn(),
    beginExplainer: vi.fn(),
    completeExplainer: vi.fn(),
    skipExplainer: vi.fn(),
    replayExplainer: vi.fn(),
    closeExplainer: vi.fn(),
    logExplainerEvent: vi.fn(),
    ...overrides,
  };
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  stageFlag.getLearnerStageEnabled.mockResolvedValue(false);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
  intl.locale = "en";
});

function render(view: Record<string, unknown>, learnerStageV1 = false) {
  currentView = view;
  act(() => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" learnerStageV1={learnerStageV1} />);
  });
}

const languageLine = () =>
  Array.from(host.querySelectorAll('[role="status"]')).find((el) =>
    el.textContent?.includes("This lesson is in English"),
  ) ?? null;

describe("lesson shell honesty: served language", () => {
  it("shows phase evidence beside the goal rather than changing the feedback", () => {
    render(makeView({ step: { ...lesson.steps[guidedIndex], purpose: "independent_check" }, lastAnswer: { attemptKey: "a1", verdict: { independence: "independent", validity: "valid", countsTowardMastery: true } } }));
    expect(host.querySelector('[data-testid="lesson-phase-strip"]')?.textContent).toContain("Try it on your own");
    expect(host.querySelector('[data-testid="lesson-evidence-line"]')?.textContent).toBe("This one counts toward your goal");
  });
  it("offers the next recommendation after completion without inferring bridge re-entry", () => {
    render(makeView({ status: "complete", lessonGoal: { goal: "Energy", role: "bridge", warmUp: "Compare energy", supports: [] }, summary: {
      learnerId: "l1", learner: "Learner", tutorSlug: "nova", tutorName: "Nova", subject: "math", lesson: "Energy", skillCode: "energy", completed: true,
      date: "2026-11-16", mins: 5, hintsUsed: 0, breaks: 0, stars: 0, masteryFrom: 0, masteryTo: 0, confidence: {}, flagsUsed: [], supportsActive: [], nextUp: "Compare energy transfers", homeworkTie: null,
    } }));
    const next = host.querySelector('[data-testid="learner-next-step"]')!;
    expect(next.textContent).toContain("This lesson is complete");
    expect(next.textContent).not.toContain("Back to your goal");
    expect(next.querySelector("button")?.textContent).toBe("Keep going");
    expect(host.textContent).toContain("Compare energy transfers");
  });
  it("uses the stage ceremony instead of the legacy next recommendation when enabled", () => {
    stageFlag.getLearnerStageEnabled.mockResolvedValue(true);
    render(makeView({ status: "complete", summary: { completed: true } }), true);
    expect(host.querySelector('[data-testid="completion-ceremony"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="learner-next-step"]')).toBeNull();
  });
  it("says nothing about language when the server reported no language state", () => {
    render(makeView({ languageState: null }));
    expect(languageLine()).toBeNull();
  });

  it("says nothing when the served locale is the one that was asked for", () => {
    render(
      makeView({
        languageState: { requestedLocale: "en", servedLocale: "en", fallbackApplied: false },
      }),
    );
    expect(languageLine()).toBeNull();
  });

  it("says so, in a live region, when the lesson is served in a different language", () => {
    render(
      makeView({
        languageState: { requestedLocale: "es", servedLocale: "en", fallbackApplied: true },
      }),
    );
    expect(languageLine()).toBeTruthy();
  });

  it("names the learner's language in their own language, never a bare tag", () => {
    // The line's one interpolation. A learner reading Spanish should see
    // "español", not "es", and never a claim that the lesson is in it.
    expect(languageName("es")).toBe("español");
    expect(languageName("ja")).toBe("日本語");
  });

  it("falls back to the raw tag rather than inventing a language name", () => {
    expect(languageName("not a locale")).toBe("not a locale");
  });
});

describe("lesson shell honesty: the language of a literacy lesson (E2E-13)", () => {
  const sage = { ...tutor, slug: "sage" as never, name: "Sage", subject: "Reading & Writing" };
  const literacyLine = () => host.querySelector('[data-testid="lesson-literacy-language"]');

  it("a Spanish reader in a Sage lesson is told, in Spanish, that it is taught in English by design", () => {
    intl.locale = "es";
    render(makeView({ tutor: sage, languageState: { requestedLocale: "es", servedLocale: "en", fallbackApplied: true } }));
    const line = literacyLine();
    expect(line?.getAttribute("role")).toBe("status");
    expect(line?.textContent).toBe(
      "Las lecciones de lectura, escritura y habla se imparten en inglés. Los menús y los botones siguen en español.",
    );
    // Not the temporary "in English right now" line: this is the policy, not a fallback.
    expect(host.textContent).not.toContain("Esta lección está en inglés por ahora");
    expect(languageLine()).toBeNull();
  });

  it("says it from the page language when the server reports no language state", () => {
    intl.locale = "ar";
    render(makeView({ tutor: sage, languageState: null }));
    expect(literacyLine()?.textContent).toContain("تُقدَّم دروس القراءة والكتابة والتحدث باللغة الإنجليزية.");
  });

  it("an English page with a Spanish content request still states it, in English", () => {
    render(makeView({ tutor: sage, languageState: { requestedLocale: "es", servedLocale: "en", fallbackApplied: true } }));
    expect(literacyLine()?.textContent).toBe(
      "Reading, writing and speech lessons are taught in English. Menus and buttons stay in English.",
    );
    expect(languageLine()).toBeNull();
  });

  it("an English reader in a Sage lesson is told nothing", () => {
    render(makeView({ tutor: sage, languageState: { requestedLocale: "en", servedLocale: "en", fallbackApplied: false } }));
    expect(literacyLine()).toBeNull();
  });

  it("a math lesson keeps the temporary fallback line, and no literacy statement", () => {
    intl.locale = "es";
    render(makeView({ languageState: { requestedLocale: "es", servedLocale: "en", fallbackApplied: true } }));
    expect(literacyLine()).toBeNull();
    expect(host.textContent).toContain("Esta lección está en inglés por ahora.");
  });
});

describe("lesson shell honesty: failures", () => {
  it("renders nothing when there is no failure", () => {
    render(makeView({ errorCode: null }));
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("renders the catalog copy for the failure code, never transport prose", () => {
    render(makeView({ errorCode: "answer" }));
    const alert = host.querySelector('[role="alert"]')!;
    expect(alert).toBeTruthy();
    // Keyed copy, resolved through next-intl at the render site.
    expect(alert.textContent).toContain("That did not save. Try again.");
    expect(host.textContent).not.toContain("Network error");
    expect(host.textContent).not.toContain("Request failed");
  });

  it("on a Stage (scene) step the answer-failure line stays off: the Stage owns the awaiting-verification state (C03)", () => {
    // A failed scene submission is rendered ONCE, by the Stage ("Not checked
    // yet … Send it again"), never as a second, contradicting shell banner.
    const stored = sceneToStep(ALL_TUTORS_SCENES.find((s) => s.answer.kind === "choice")!, { id: "stage-1", stage: "show" });
    const step = projectStepForClient(stored);
    // A stored Step is assignable to the wire ClientStep, never the reverse.
    const steps: ClientStep[] = [...lesson.steps];
    steps.splice(guidedIndex, 1, step);
    render(makeView({ lesson: { ...lesson, steps }, step, errorCode: "answer" }));
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).not.toContain("That did not save");
    // Any other failure (a lost save) still surfaces on a Stage step.
    render(makeView({ lesson: { ...lesson, steps }, step, errorCode: "save" }));
    expect(host.querySelector('[role="alert"]')).toBeTruthy();
  });
});
