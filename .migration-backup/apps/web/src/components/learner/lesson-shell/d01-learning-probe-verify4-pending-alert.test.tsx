// @vitest-environment jsdom
/**
 * D01 §1 — verify-4 probe (design verifier). Real `LessonShellClient` over the
 * REAL `useLessonSession`, only the transport (`@/lib/api/lesson-shell`) mocked
 * to the C04 answer shapes; the device record module is wrapped (not
 * replaced) so ONE write can be held on the wire like SecureStore I/O.
 *
 * Refutation targets (handoff §1 "Retryable sync failure": `role="alert"`
 * ONCE; "pending renders nothing — a click is never a claim"):
 *
 *  P1  after a lost response the learner presses the card's "Try again". While
 *      that resend is on the wire the card is (correctly) unmounted — but the
 *      hook's `errorCode` is still "answer" (only a SUCCESS clears it), and
 *      `LessonShellClient` suppresses the legacy `session.error.answer` line
 *      only while `attemptSync.phase` is `failed` | `awaiting`, so the legacy
 *      `<p role="alert">That did not save. Try again.</p>` renders for the
 *      whole round trip of the retry: a second alert announcement per retry,
 *      with copy that contradicts the state ("Try again" while it IS being
 *      sent, and no button to press).
 *  P2  the same on the hook's own reconnect resend (offline → online): the
 *      learner did nothing, and the page announces "That did not save".
 *  P3  (minor) `discardAttempt()` inside the window between the reconnect's
 *      `retryAnswer()` entering `answer()` and the `pending` state being set
 *      (the awaited device-record write / read-back — microtask-only on web
 *      with localStorage, real I/O on native with SecureStore): the discard
 *      runs against the `failed` phase, `answer()` then re-arms
 *      `lastAnswerArgsRef` with the abandoned plan, and when that send fails
 *      the NEXT reconnect resends the plan the learner walked away from.
 *
 * Expected RED until fixed; the controls must stay GREEN.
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

/** P3: a gate on the device-record WRITE (the SecureStore round trip on native). */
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
const guided = novaLesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = novaLesson.steps.indexOf(guided);
const CORRECT_CHOICE = guided.choices!.findIndex((c) => c.correct);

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
    feedback: "Yes — 3 shaded pieces is more than 2.",
    revealHint: null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 8,
    starsDelta: 1,
    masteryEst: 58,
    stars: 1,
    advance: true,
    nextStepIndex: guidedIndex + 1,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, guided.id, "answer_correct"),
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
  const label = guided.choices![index].t;
  return buttons().find((b) => (b.textContent ?? "").includes(label)) ?? null;
}

async function mountGuided() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: novaLesson, stepIndex: guidedIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choiceButton(CORRECT_CHOICE), "the guided step is on stage").toBeTruthy();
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

// ---------------------------------------------------------------- P1 / P2

describe("D01 verify-4 probe — the legacy answer line during a retry's pending window (guided choice step)", () => {
  it("control (GREEN): the failure itself is ONE alert (the card) and the legacy line is absent", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountGuided();
    await act(async () => {
      choiceButton(CORRECT_CHOICE)!.click();
    });
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(alerts()).toHaveLength(1);
    expect(alerts()[0]).toBe(sync());
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);
  });

  it("P1 (expected RED): while the learner's 'Try again' is on the wire, the page must announce nothing — no second role=alert, no 'That did not save. Try again.'", async () => {
    const held = heldAnswer((input) => correctVerdict(input.clientEventId));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountGuided();
    await act(async () => {
      choiceButton(CORRECT_CHOICE)!.click();
    });
    await settle();
    const retry = retryButton()!;
    expect(retry, "the card's retry").toBeTruthy();

    await act(async () => {
      retry.click();
    });
    await settle();
    // The resend is on the wire: the card is (correctly) unmounted — pending renders nothing …
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(answerCalls()[0].clientEventId);
    expect(sync(), "pending renders no card").toBeNull();
    // … so NOTHING on the page may be an alert or say the answer did not save.
    expect(
      alerts().map((el) => el.textContent),
      "a second alert (the legacy line) announces while the retry is in flight",
    ).toHaveLength(0);
    expect(text(), "the legacy 'That did not save. Try again.' contradicts the in-flight retry").not.toContain(LEGACY_ANSWER_LINE);

    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(alerts()).toHaveLength(0);
  });

  it("P2 (expected RED): the hook's own reconnect resend has the same window — the learner did nothing, and the page announces 'That did not save'", async () => {
    const held = heldAnswer((input) => correctVerdict(input.clientEventId));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountGuided();
    await act(async () => {
      choiceButton(CORRECT_CHOICE)!.click();
    });
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("failed");

    await goOffline();
    // Offline the same loss is re-presented as awaiting (polite) — no alert at all.
    expect(sync()?.dataset.attemptSync).toBe("awaiting");
    expect(alerts()).toHaveLength(0);

    await goOnline();
    expect(answerCalls()).toHaveLength(2);
    expect(sync(), "the reconnect resend is pending: no card").toBeNull();
    expect(alerts().map((el) => el.textContent), "the legacy line announces during the automatic resend").toHaveLength(0);
    expect(text()).not.toContain(LEGACY_ANSWER_LINE);

    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(distinctKeys()).toBe(1);
  });
});

// ---------------------------------------------------------------- P3

describe("D01 verify-4 probe — 'change my answer' inside the pre-`pending` window of the reconnect resend (code grid)", () => {
  it("control (GREEN): an edit AFTER the resend is pending is honoured — nothing is resent for the abandoned plan", async () => {
    const held = heldAnswer(() => NETWORK);
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountCode();
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);
    expect(text()).toContain(S.unverifiedOnline);

    await goOffline();
    await goOnline();
    expect(answerCalls(), "the reconnect resent the same key").toHaveLength(2);
    expect(goButton()!.disabled, "Go is closed while the resend is on the wire").toBe(true);
    await act(async () => {
      buttonByLabel("Add up step")!.click();
    });
    await settle();
    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync(), "the discarded attempt's failed send leaves no card").toBeNull();

    await goOffline();
    await goOnline();
    expect(answerCalls(), "nothing resent for the abandoned plan").toHaveLength(2);
    expect(distinctKeys()).toBe(1);
  });

  it("P3 (expected RED, minor): an edit while the reconnect's answer() is still awaiting the device-record write (before `pending` renders) is lost — the next reconnect resends the plan the learner walked away from", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockResolvedValueOnce(NETWORK).mockResolvedValueOnce(NETWORK);
    await mountCode();
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);
    expect(answerCalls()[0].response).toEqual({ sceneResponse: { plan: ["u", "r"] } });
    expect(text()).toContain(S.unverifiedOnline);

    // Hold the device-record write the reconnect's answer() awaits (SecureStore I/O on native).
    let releaseWrite: () => void = () => {};
    deviceWrite.gate = new Promise<void>((r) => {
      releaseWrite = r;
    });
    await goOffline();
    await act(async () => {
      setOnline(true);
    });
    await settle();
    // The resend has entered answer() but has NOT reached the wire nor set `pending`.
    expect(answerCalls()).toHaveLength(1);
    expect(sync()).toBeNull();
    expect(goButton()!.disabled, "the grid does not know a resend is starting").toBe(false);

    // The learner edits the plan now: "change my answer" (the grid's discard → hook discardAttempt()).
    expect(buttonByLabel("Add up step")!.disabled).toBe(false);
    await act(async () => {
      buttonByLabel("Add up step")!.click();
    });
    await settle();
    expect(text(), "the grid forgot the unverified plan").not.toContain(S.unverifiedOnline);

    // The device write completes; the resend of {plan:[u,r]} goes out and is lost again.
    deviceWrite.gate = null;
    await act(async () => {
      releaseWrite();
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(answerCalls()[0].clientEventId);

    // The next reconnect must send NOTHING for the plan the learner walked away from (the board holds [u, r, u]).
    await goOffline();
    await goOnline();
    expect(
      answerCalls().map((c) => c.response),
      "the reconnect resent the abandoned plan {plan:[u,r]} after the learner edited it (the discard was lost in the pre-pending window)",
    ).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
  });
});
