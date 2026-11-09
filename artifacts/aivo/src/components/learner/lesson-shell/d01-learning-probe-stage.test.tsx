// @vitest-environment jsdom
/**
 * D01 §1 verifier probe — Stage (manipulate) steps on the WEB shell.
 *
 * F2 (expected RED until fixed): `LessonShellClient` mounts the attempt
 * sync card under `!isStageStep` only, so a Stage step never renders the
 * receipt-backed "Saved" / "Verified · counts toward mastery" states (nor
 * the online retryable-failure alert) — while the native `TutorStage`
 * mounts `AttemptSyncCard` for EVERY step and only hands the failure state
 * to the scene renderer (`sceneOwnsFailure`). Same server facts, two
 * different learner experiences; the web Stage step has no D01 §1 state
 * at all beyond C03's "not checked yet" overlay.
 *
 * Harness: the REAL renderer with the session hook mocked to a crafted
 * view (the pattern of `LessonShellHonesty.test.tsx`), because the gate
 * under test is the shell's mount condition, not the hook.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ClientStep, Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
import { projectStepForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack/scenes";
import type { AttemptSyncState } from "@/lib/lesson-shell/attemptSync";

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
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerAccessibilityProfile: () => null,
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/lib/focus/useLearnerFocusSession", () => ({ useLearnerFocusSession: () => null }));
vi.mock("@/lib/lesson-shell/useStageSound", () => ({
  useStageSound: () => ({ cue: vi.fn(), count: vi.fn(), note: vi.fn(), muted: true, toggle: vi.fn() }),
}));
vi.mock("@/lib/lesson/source-label", () => ({ readContentProvenance: () => null }));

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

const VERIFIED: AttemptSyncState = {
  phase: "committed",
  attemptKey: "k-stage-1",
  stepId: "stage-1",
  retries: 0,
  receiptId: "row-k-stage-1",
  eventType: "answer_correct",
  recordedAt: "2026-09-22T00:00:00.000Z",
  replayed: false,
  credited: true,
  guided: false,
  advance: true,
};

const FAILED_ONLINE: AttemptSyncState = {
  phase: "failed",
  attemptKey: "k-stage-1",
  stepId: "stage-1",
  retries: 0,
  savedOnDevice: true,
  code: "answer_not_saved",
  retryable: true,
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
    syncState: "synced",
    attemptSync: null,
    pendingSyncCount: 0,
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
    answer: vi.fn(async () => null),
    retryAnswer: vi.fn(async () => null),
    setResponseMethod: vi.fn(async () => {}),
    next: vi.fn(),
    stuck: vi.fn(async () => null),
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

function stageLesson(): { steps: ClientStep[]; step: ClientStep } {
  const stored = sceneToStep(ALL_TUTORS_SCENES.find((s) => s.answer.kind === "choice")!, { id: "stage-1", stage: "show" });
  const step = projectStepForClient(stored);
  const steps: ClientStep[] = [...lesson.steps];
  steps.splice(guidedIndex, 1, step);
  return { steps, step };
}

const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');

describe("D01 learning probe — F2: Stage (manipulate) steps have no evidence-sync state on web", () => {
  it("a credited verdict with a receipt on a Stage step renders 'Verified · counts toward mastery' (as the native stage does)", () => {
    const { steps, step } = stageLesson();
    expect(step.kind).toBe("manipulate");
    render(makeView({ lesson: { ...lesson, steps }, step, phase: "right", feedback: "Yes!", awaitingNext: true, attemptSync: VERIFIED }));
    const el = sync();
    expect(el, "F2: no attempt-sync card is mounted for a manipulate step on web").toBeTruthy();
    expect(el?.dataset.attemptSync).toBe("verified");
    expect(el?.dataset.receiptId).toBe("row-k-stage-1");
  });

  it("an online lost response (500 answer_not_saved) on a Stage step still yields the alert + focused 'Try again' — or the scene owns it with the SAME distinction", () => {
    const { steps, step } = stageLesson();
    render(makeView({ lesson: { ...lesson, steps }, step, errorCode: "answer", attemptSync: FAILED_ONLINE }));
    // Either the shell card (role=alert + Try again) or a scene-owned online-failure state must exist.
    // Today: neither — the card is gated off, the legacy line is suppressed, and the Stage's own
    // overlay only appears from the Stage's own submit and says "…when you're back online" while online.
    const alert = host.querySelector('[role="alert"]');
    const retry = host.querySelector('[data-testid="attempt-sync-retry"]');
    expect(alert ?? retry, "F2: a Stage step has no retryable-failure state on web").toBeTruthy();
  });

  it("parity: the native TutorStage mounts AttemptSyncCard for every step kind; the web shell gates the card off for Stage steps", () => {
    const web = readFileSync(join(process.cwd(), "src/components/learner/lesson-shell/LessonShellClient.tsx"), "utf8");
    const native = readFileSync(join(process.cwd(), "../mobile/src/screens/TutorStage.tsx"), "utf8");
    expect(native).toMatch(/<AttemptSyncCard\b/);
    // Native: the card is inside the shared `feedback` slot with only `sceneOwnsFailure` narrowing it.
    expect(native).not.toMatch(/isStageStep\s*&&\s*[\s\S]{0,40}<AttemptSyncCard/);
    // Web: the whole card is behind `!isStageStep` — the finding.
    expect(web, "F2: web gates the entire card on !isStageStep (mobile does not)").not.toMatch(/\{!isStageStep && \(\s*<AttemptSyncStatus/);
  });
});
