// @vitest-environment jsdom
/**
 * Step presentation rendering — applied switch_modality re-presentation
 * (design: AIVO Learner Shell spec §2) through the REAL shell renderer
 * (LessonShellClient with the session hook mocked to a crafted view):
 *
 *  1. `presentation.simplifiedText` renders the authored simplePrompt in
 *     place of the prompt (same rule the simplifiedCopy flag uses);
 *  2. `presentation.visualsFirst` reorders: the authored visual renders
 *     BEFORE the prompt bubble (instant swap — no crossfade required);
 *  3. `presentation.autoReadAloud` lights the existing auto read-aloud
 *     badge (the TTS trigger itself is the hook's one read-aloud effect,
 *     pinned in lib/lesson-shell/__tests__/switchModalityAutoRead);
 *  4. one SR line per applied re-presentation: "Same idea, new way to try
 *     it: {modality}" (real en.json copy);
 *  5. an agent-presented surface replaces the STEP AREA only — the support
 *     toolbar stays.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";

// Real-catalog next-intl mock (approved copy pinned end to end).
vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => "en",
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
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({ useLearnerAccessibilityProfile: () => null, useLearnerReadingPrefs: () => ({}) }));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({
    cue: vi.fn(),
    count: vi.fn(),
    note: vi.fn(),
    muted: true,
    toggle: vi.fn(),
  }),
}));

// The session hook is mocked to a crafted view — this suite tests the
// RENDERER honoring step.presentation, not the hook (covered elsewhere).
let currentView: Record<string, unknown>;
vi.mock("@/lib/lesson-shell/useLessonSession", () => ({
  // Engagement lifecycle (D03) is covered by its own suites; idle here.
  useLessonSession: () => ({ engagement: { snapshot: { status: "idle", pendingCount: 0, droppedCount: 0 }, appState: () => {} }, ...currentView }),
}));

import { LessonShellClient } from "./LessonShellClient";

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

function lessonPresenting(presentation: Step["presentation"]): Lesson {
  return {
    ...lesson,
    steps: lesson.steps.map((s, i) => (i === guidedIndex ? { ...s, presentation } : s)),
  };
}

function makeView(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const l = (overrides.lesson as Lesson) ?? lesson;
  const idx = (overrides.stepIndex as number) ?? guidedIndex;
  return {
    status: "inStep",
    systemState: null,
    stateContext: null,
    tutor,
    lesson: l,
    contentProvenance: null,
    renderProfile: rp,
    sessionId: null,
    stepIndex: idx,
    step: l.steps[idx],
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
    explainer: null,
    explainerView: "hidden",
    agentSay: null,
    agentStatus: null,
    agentBreakOffer: false,
    agentEndEarlyOffer: false,
    agentSurface: null,
    start: vi.fn(),
    answer: vi.fn(async () => {}),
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
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

function render(view: Record<string, unknown>) {
  currentView = view;
  act(() => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
}

/** The prompt bubble heading (TutorPromptBubble renders the step's h2). */
function promptHeading(): HTMLElement | null {
  return (
    Array.from(host.querySelectorAll("h2")).find(
      (h) =>
        h.textContent?.includes(guided.prompt) ||
        h.textContent?.includes(guided.simplePrompt ?? "~none~"),
    ) ?? null
  );
}

describe("step presentation rendering (applied switch_modality)", () => {
  it("baseline: the authored prompt renders, pictures after the prompt, no switch announcement", () => {
    render(makeView());
    expect(promptHeading()?.textContent).toContain(guided.prompt);
    const visual = host.querySelector('main [role="img"]')!;
    expect(visual).toBeTruthy();
    // Prompt precedes visual in DOM order.
    expect(
      promptHeading()!.compareDocumentPosition(visual) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(host.textContent).not.toContain("Same idea, new way to try it");
  });

  it("simplifiedText: the authored simplePrompt renders in place of the prompt, announced as simpler words", () => {
    render(
      makeView({ lesson: lessonPresenting({ modality: "reading", simplifiedText: true }) }),
    );
    const heading = promptHeading()!;
    expect(heading.textContent).toContain(guided.simplePrompt!);
    expect(heading.textContent).not.toContain(guided.prompt);
    expect(host.textContent).toContain("Same idea, new way to try it: simpler words");
  });

  it("visualsFirst: the authored visual reorders BEFORE the prompt bubble, announced as pictures", () => {
    render(makeView({ lesson: lessonPresenting({ modality: "visual", visualsFirst: true }) }));
    const visual = host.querySelector('main [role="img"]')!;
    const heading = promptHeading()!;
    // Visual precedes prompt in DOM order now.
    expect(visual.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host.textContent).toContain("Same idea, new way to try it: pictures");
  });

  it("autoReadAloud: the existing auto read-aloud badge lights (same mechanism as the readAloudAuto flag)", () => {
    render(makeView({ lesson: lessonPresenting({ modality: "auditory", autoReadAloud: true }) }));
    expect(host.textContent).toContain("Auto read-aloud on");
    expect(host.textContent).toContain("Same idea, new way to try it: listening");
  });

  it("an agent-presented surface replaces the step area only — the Support control stays", () => {
    render(
      makeView({
        agentSurface: {
          surfaceType: "choice_grid",
          spec: { prompt: "Pick one", choices: [{ id: "a", label: "A" }] },
        },
      }),
    );
    expect(host.querySelector('[data-testid="domain-surface-slot"]')).toBeTruthy();
    // The step's own activity is off stage while the surface is up…
    expect(host.textContent).not.toContain(guided.prompt);
    // …but the consolidated Support control (W2 §4.7 tray FAB) is untouched.
    expect(host.textContent).toContain("Support");
  });
});
