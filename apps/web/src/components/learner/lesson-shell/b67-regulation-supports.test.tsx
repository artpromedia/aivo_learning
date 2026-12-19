// @vitest-environment jsdom
/**
 * B6.7 (Gate B, regulation-supports delivery), served session to widget on
 * web. The render profile is built the way the server builds it
 * (@aivo/lesson-shell deriveAdaptationProfile from a support profile, then
 * renderProfileSchema.parse as the wire does) and fed to the REAL
 * LessonShellClient through the session hook. The first-then strip and the
 * visual timer render, in the classic shell and inside the learner stage
 * frame, and stay absent when the profile omits them or says false.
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
import type { Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { deriveAdaptationProfile, renderProfileSchema } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";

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


function servedProfile(regulation: string[] | null): RenderProfile {
  const derived = deriveAdaptationProfile({
    learnerTenantId: "t",
    tutorSlug: "nova",
    brain: null,
    supportProfile: (regulation ? { regulation: { supports: regulation } } : null) as never,
  });
  return renderProfileSchema.parse(JSON.parse(JSON.stringify(derived.renderProfile)));
}

const strip = () => host.querySelector('[data-testid="lesson-first-then-strip"]');
const timer = () => host.querySelector('[data-testid="lesson-visual-timer"]');

function StageFrameShowingWorkspace({ slots }: { slots: { workspace?: React.ReactNode } }) {
  return <div data-testid="stage-frame">{slots.workspace}</div>;
}

function renderShell(renderProfile: RenderProfile, stage: boolean) {
  currentView = makeView({ renderProfile });
  act(() => {
    root.render(
      <LessonShellClient
        learnerId="l1"
        tutorSlug="nova"
        learnerStageV1={stage}
        {...(stage ? { StageFrame: StageFrameShowingWorkspace as never } : {})}
      />,
    );
  });
}

describe.each([["classic shell", false], ["learner stage", true]] as const)("B6.7 widgets in the %s", (_name, stage) => {
  it("a served profile with both supports shows the strip and the timer", () => {
    const rp = servedProfile(["first_then", "visual_timer"]);
    expect(rp).toMatchObject({ firstThen: true, visualTimer: true });
    renderShell(rp, stage);
    if (stage) expect(host.querySelector('[data-testid="stage-frame"]')).not.toBeNull();
    expect(strip()).not.toBeNull();
    expect(timer()).not.toBeNull();
  });

  it("one support shows only its widget", () => {
    renderShell(servedProfile(["visual_timer"]), stage);
    expect(strip()).toBeNull();
    expect(timer()).not.toBeNull();
  });

  it("a profile without them shows neither", () => {
    const rp = servedProfile(null);
    expect("firstThen" in rp || "visualTimer" in rp).toBe(false);
    renderShell(rp, stage);
    expect(strip()).toBeNull();
    expect(timer()).toBeNull();
  });

  it("an explicit false shows neither", () => {
    renderShell({ ...servedProfile(null), firstThen: false, visualTimer: false }, stage);
    expect(strip()).toBeNull();
    expect(timer()).toBeNull();
  });
});
