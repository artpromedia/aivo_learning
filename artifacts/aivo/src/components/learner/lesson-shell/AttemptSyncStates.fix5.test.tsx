// @vitest-environment jsdom
/**
 * D01 §1 — lesson evidence sync, fix round 5 (verify-4 F1 / F2), rendered by
 * the REAL `LessonShellClient` over the REAL `useLessonSession` hook with only
 * the transport (`@/lib/api/lesson-shell`) mocked to the C04 wire shapes and
 * the device-record module wrapped (real module, ONE write gated) so the
 * pre-`pending` window of a resend can be held open like SecureStore I/O.
 * The verifier's `d01-learning-probe-verify4-pending-alert.test.tsx` stays
 * the regression test for the finding-bearing flows; this file pins the
 * mechanics beside them:
 *
 *   F1  `role="alert"` ONCE per failure, on every step kind the card owns
 *       (here the plain `mcq` step, the bulk of a lesson): while a resend is
 *       on the wire — the learner's "Try again" or the reconnect's — the page
 *       announces NOTHING (the hook supersedes the stale `errorCode` when a
 *       new send starts; the shell yields the legacy line whenever the hook
 *       describes the attempt at all). A SECOND loss of the same key mounts
 *       the card again as the one alert; a landed verdict ends with none.
 *   F2  "change my answer" inside the pre-`pending` window of the reconnect
 *       resend (the discard generation): when that send then FAILS the page
 *       shows no card, no alert and no legacy line, the grid is open, and the
 *       next reconnect sends nothing; when it LANDS the attempt stays
 *       committed (the server scored it) and still nothing is resent — one
 *       attempt key for the whole recovery either way.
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
import type { ClientLesson, Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { STAGE_MOTION } from "@aivo/brand";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack/scenes";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import { CADENCE_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/cadence.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
import { projectLessonForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      fn.raw = (key: string) => key;
      return fn;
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

const api = vi.hoisted(() => ({
  prepareLessonShell: vi.fn(),
  listLessonShellTutors: vi.fn(),
  openAgentSession: vi.fn(),
  sendAgentObservation: vi.fn(),
  closeAgentSession: vi.fn(),
  answerLessonShellStep: vi.fn(),
  completeLessonShellSession: vi.fn(),
  pauseLessonShellSession: vi.fn(),
  sendLessonShellEvent: vi.fn(),
  sendLessonShellEventDurable: vi.fn(),
  flushLessonShellEventOutbox: vi.fn(),
  sendLessonShellExplainerEvent: vi.fn(),
  queueLessonShellExplainerEvent: vi.fn(),
  setLessonShellResponseMethod: vi.fn(),
  pendingLessonShellEventCount: vi.fn(() => 0),
  subscribeLessonShellOutbox: vi.fn(() => () => {}),
}));
vi.mock("@/lib/api/lesson-shell", () => api);

/** A gate on the device-record WRITE (the SecureStore round trip on native). */
const deviceWrite = vi.hoisted(() => ({ gate: null as Promise<void> | null }));
vi.mock("@/lib/lesson-shell/pendingAttemptStore", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/lesson-shell/pendingAttemptStore")>();
  return {
    ...actual,
    writePendingAttemptSafely: async (...args: Parameters<typeof actual.writePendingAttemptSafely>) => {
      if (deviceWrite.gate) await deviceWrite.gate;
      return actual.writePendingAttemptSafely(...args);
    },
  };
});

import { LessonShellClient } from "./LessonShellClient";

// ---------------------------------------------------------------- fixtures

const novaLesson: Lesson = NOVA_TEMPLATES[0].lesson;
/** The plain multiple-choice practice step — no scene, so the card owns every state. */
const mcq = novaLesson.steps.find((s): s is Step => s.kind === "mcq" && s.stage === "practice")!;
const mcqIndex = novaLesson.steps.indexOf(mcq);
const CORRECT_CHOICE = mcq.choices!.findIndex((c) => c.correct);

const cadence = CADENCE_TEMPLATES.find((tpl) => tpl.lesson.steps.some((s) => s.kind === "pads" && s.scene?.answer.kind === "echo"))!;
const padsIndex = cadence.lesson.steps.findIndex((s) => s.kind === "pads" && s.scene?.answer.kind === "echo");
const CODE_SCENE = ALL_TUTORS_SCENES.find((s) => s.sceneId === "pixel-program-the-robot")!;
const codeLesson: ClientLesson = projectLessonForClient({
  ...cadence.lesson,
  steps: cadence.lesson.steps.map((s, i) => (i === padsIndex ? sceneToStep(CODE_SCENE, { id: "code-1", stage: "practice" }) : s)),
});
const codeStep = codeLesson.steps[padsIndex]!;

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

const ok = <T,>(data: T) => ({ status: "success" as const, data });
const NETWORK = { status: "error" as const, error: { code: "NETWORK", message: "Network error", ref: "AIVO-LESSON-NETWORK" } };

function receiptFor(attemptKey: string, stepId: string, eventType: string) {
  return {
    kind: "lesson_shell_step" as const,
    receiptId: `row-${attemptKey}`,
    lessonSessionId: "sess-1",
    stepId,
    attemptKey,
    clientEventId: `${attemptKey}:verdict`,
    eventType,
    recordedAt: "2026-09-22T00:00:00.000Z",
  };
}

function correctVerdict(attemptKey: string) {
  return ok({
    result: "correct",
    feedback: "Yes! Halves are bigger pieces than thirds.",
    revealHint: null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 10,
    starsDelta: 1,
    masteryEst: 60,
    stars: 1,
    advance: true,
    nextStepIndex: mcqIndex + 1,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, mcq.id, "answer_correct"),
  });
}

const CODE_FEEDBACK = "Robo stopped one square short.";
const CODE_HINT = "Robo needs to go up and to the right. Count the squares.";

function wrongCodeVerdict(attemptKey: string) {
  return ok({
    result: "incorrect",
    feedback: CODE_FEEDBACK,
    revealHint: CODE_HINT,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: 50,
    stars: 0,
    advance: false,
    nextStepIndex: padsIndex,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, codeStep.id, "answer_incorrect"),
  });
}

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown> };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);
const distinctKeys = () => new Set(answerCalls().map((c) => c.clientEventId)).size;

let host: HTMLDivElement;
let root: Root;
let onLine = true;

beforeEach(() => {
  onLine = true;
  deviceWrite.gate = null;
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => onLine });
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.answerLessonShellStep.mockReset();
  api.pauseLessonShellSession.mockReset();
  api.pauseLessonShellSession.mockResolvedValue(ok({}));
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.clearAllMocks();
});

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
  await settle();
}

const M = enMessages.learner.lesson.attemptSync;
const S = enMessages.learner.lesson.stage.band;
const LEGACY_ANSWER_LINE = enMessages.learner.lesson.session.error.answer;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const alerts = () => [...host.querySelectorAll<HTMLElement>('[role="alert"]')];
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const buttonByLabel = (label: string) => buttons().find((b) => b.getAttribute("aria-label") === label) ?? null;
const goButton = () => host.querySelector<HTMLButtonElement>('[data-testid="code-grid-go"]');

function choiceButton(index: number): HTMLButtonElement | null {
  const label = mcq.choices![index].t;
  return buttons().find((b) => (b.textContent ?? "").includes(label)) ?? null;
}

async function mountMcq() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: novaLesson, stepIndex: mcqIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choiceButton(CORRECT_CHOICE), "the mcq step is on stage").toBeTruthy();
}

async function mountCode() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: codeLesson, stepIndex: padsIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="pixel" />);
  });
  await settle();
  await settle();
  expect(goButton(), "the code grid is on stage").toBeTruthy();
}

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
}

async function goOffline() {
  await act(async () => {
    setOnline(false);
  });
  await settle();
}

async function goOnline() {
  await act(async () => {
    setOnline(true);
  });
  await settle();
  await settle();
}

/** A transport answer held on the wire until the test releases it. */
function heldAnswer<T>(build: (input: AnswerInput) => T): { impl: (s: string, input: AnswerInput) => Promise<T>; release: () => void } {
  let release: (() => void) | null = null;
  return {
    impl: (_s: string, input: AnswerInput) =>
      new Promise<T>((resolve) => {
        release = () => resolve(build(input));
      }),
    release: () => {
      expect(release, "a send is on the wire").toBeTruthy();
      release!();
    },
  };
}

const ROBOT_WALK_MS = STAGE_MOTION.robotStepMs * 6 + 100;

async function buildAndRun(plan: Array<"up" | "down" | "left" | "right">) {
  for (const dir of plan) {
    await act(async () => {
      buttonByLabel(`Add ${dir} step`)!.click();
    });
  }
  await act(async () => {
    goButton()!.click();
  });
}

/** Opens the pre-`pending` window of the reconnect resend: the device write is held. */
async function reconnectWithHeldDeviceWrite(): Promise<() => void> {
  let releaseWrite: () => void = () => {};
  deviceWrite.gate = new Promise<void>((r) => {
    releaseWrite = r;
  });
  await goOffline();
  await act(async () => {
    setOnline(true);
  });
  await settle();
  return () => {
    deviceWrite.gate = null;
    releaseWrite();
  };
}

// ---------------------------------------------------------------- F1: one alert per failure, none in flight (mcq)

describe("fix 5 / F1 — the card is the ONE alert per failure on a plain mcq step; a resend on the wire announces nothing", () => {
  it("'Try again' → pending: zero alerts, no legacy line; the SAME key lost again → the card is again the one alert; the verdict lands → none", async () => {
    const firstRetry = heldAnswer(() => NETWORK);
    const secondRetry = heldAnswer((input) => correctVerdict(input.clientEventId));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(firstRetry.impl).mockImplementationOnce(secondRetry.impl);
    await mountMcq();
    await act(async () => {
      choiceButton(CORRECT_CHOICE)!.click();
    });
    await settle();
    // The loss: the card is the one alert, focused on its ≥44px retry; the legacy line is absent.
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]).toBe(sync());
    expect(text()).toContain(M.failedTitle);
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);
    expect(document.activeElement).toBe(retryButton());

    // The learner's "Try again" is on the wire: pending renders nothing, and NOTHING announces.
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(answerCalls()[0].clientEventId);
    expect(sync()).toBeNull();
    expect(alerts()).toHaveLength(0);
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);
    expect(text()).not.toContain(M.failedTitle);
    // The choices stay on stage: the child's work is never lost.
    expect(choiceButton(CORRECT_CHOICE)).toBeTruthy();

    // The same key is lost a second time: the card mounts again as the ONE alert (not two).
    await act(async () => {
      firstRetry.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]).toBe(sync());
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);
    expect(document.activeElement, "focus returns to the retry for the second loss").toBe(retryButton());

    // The reconnect's own resend has the same silent window.
    await goOffline();
    expect(sync()?.dataset.attemptSync).toBe("awaiting");
    expect(alerts()).toHaveLength(0);
    await goOnline();
    expect(answerCalls()).toHaveLength(3);
    expect(sync()).toBeNull();
    expect(alerts()).toHaveLength(0);
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);

    await act(async () => {
      secondRetry.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(alerts()).toHaveLength(0);
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);
    expect(distinctKeys(), "one attempt key for the whole recovery").toBe(1);
    // Fix 6 (verify-5 F1): the recovery's focus is not dropped to the document
    // start when the focused control leaves the DOM — it lands on the card.
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(sync());
  });
});

// ---------------------------------------------------------------- F2: the discard generation (code grid)

describe("fix 5 / F2 — 'change my answer' inside the pre-`pending` window of the reconnect resend", () => {
  it("when the superseded send then FAILS: no card, no alert, no legacy line, the grid is open, and the next reconnect sends nothing", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockResolvedValueOnce(NETWORK).mockResolvedValueOnce(NETWORK);
    await mountCode();
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);
    expect(text()).toContain(S.unverifiedOnline);

    const releaseWrite = await reconnectWithHeldDeviceWrite();
    // Inside the window: the resend has entered answer() but is not on the wire and not `pending`.
    expect(answerCalls()).toHaveLength(1);
    expect(sync()).toBeNull();
    expect(goButton()!.disabled).toBe(false);
    // The learner edits the plan now (the grid's discard → the hook's discardAttempt()).
    await act(async () => {
      buttonByLabel("Add up step")!.click();
    });
    await settle();
    expect(text()).not.toContain(S.unverifiedOnline);

    await act(async () => {
      releaseWrite();
    });
    await settle();
    await settle();
    // The superseded send went out under the same key and was lost: nothing to show, nothing to resend.
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(answerCalls()[0].clientEventId);
    expect(sync(), "no failure card for work the learner walked away from").toBeNull();
    expect(alerts(), "no alert either").toHaveLength(0);
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);
    expect(text()).not.toContain(M.failedTitle);
    expect(goButton()!.disabled, "the grid is open for the edited plan").toBe(false);
    expect(buttonByLabel("Add up step")!.disabled).toBe(false);

    await goOffline();
    await goOnline();
    expect(answerCalls().map((c) => c.response), "nothing resent for the abandoned plan").toHaveLength(2);
    expect(distinctKeys()).toBe(1);
  });

  it("when the superseded send LANDS: the attempt stays committed (the server scored it), the grid paints nothing over the edited plan, and still nothing is resent", async () => {
    const held = heldAnswer((input) => wrongCodeVerdict(input.clientEventId));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountCode();
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);

    const releaseWrite = await reconnectWithHeldDeviceWrite();
    expect(answerCalls()).toHaveLength(1);
    await act(async () => {
      buttonByLabel("Add up step")!.click();
    });
    await settle();
    expect(text()).not.toContain(S.unverifiedOnline);

    await act(async () => {
      releaseWrite();
    });
    await settle();
    expect(answerCalls(), "the superseded send still goes out (same key)").toHaveLength(2);
    expect(sync(), "pending renders nothing").toBeNull();
    expect(alerts()).toHaveLength(0);
    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    // Honest: the server scored the plan that was sent; the card says so, with no alert.
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(alerts()).toHaveLength(0);
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);
    // The grid held nothing unverified any more: its coach line is the prompt, not the verdict.
    const coach = host.querySelector<HTMLElement>('p[role="status"]:not([data-testid="lesson-engagement-status"])')!;
    expect(coach.textContent).toBe(codeStep.scene!.prompt);
    expect(coach.textContent).not.toContain(CODE_HINT);

    await goOffline();
    await goOnline();
    expect(answerCalls(), "nothing resent for the abandoned plan").toHaveLength(2);
    expect(distinctKeys()).toBe(1);
  });
});
