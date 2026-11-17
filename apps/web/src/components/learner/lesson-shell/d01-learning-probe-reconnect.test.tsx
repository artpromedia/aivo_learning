// @vitest-environment jsdom
/**
 * D01 §1 verifier probe (round 1) — reconnect semantics and the Stage's own
 * resend, on the REAL `LessonShellClient` over the REAL `useLessonSession`
 * hook with only the transport mocked (same harness as the D01 suites).
 *
 *  R1 (hunt) — a RETRYABLE failure that landed while online is presented as
 *     "Awaiting check · … We'll confirm it once you're back online" the
 *     moment the device goes offline (the card's `offline` presentation), but
 *     the hook's reconnect effect resends only the `awaiting` PHASE, so when
 *     the device comes back the promise is not kept: nothing is resent and
 *     the alert + "Try again" reappears. Either the reconnect should resend
 *     it (the native screen's rule: `failed && retryable && !keyRefusal`) or
 *     the card should not promise an automatic confirmation for that state.
 *  R2 (control, GREEN) — the Stage's OWN "Send it again" (offline, Stage-
 *     owned) lands the verdict once: one `stage_answer_submit` event, one
 *     card state, the same attempt key on the resend.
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
import { waitFor } from "@testing-library/react";
import { createRoot, type Root } from "react-dom/client";
import type { ClientStep, Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
import { projectStepForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
import { ALL_TUTORS_SCENES } from "@aivo/content-pack/scenes";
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

import { LessonShellClient } from "./LessonShellClient";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = lesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = lesson.steps.indexOf(guided);
const CORRECT_CHOICE = guided.choices!.findIndex((c) => c.correct);

const STAGE_SCENE = ALL_TUTORS_SCENES.find((s) => s.answer.kind === "choice")!;
const stageStep: ClientStep = projectStepForClient(sceneToStep(STAGE_SCENE, { id: "stage-1", stage: "show" }));
const stageLesson: Lesson = { ...lesson, steps: lesson.steps.map((s, i) => (i === guidedIndex ? (stageStep as never) : s)) };
const SCENE_WIN = STAGE_SCENE.win!;
const SCENE_QUESTION = (STAGE_SCENE.answer as { question: string }).question;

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

function receiptFor(attemptKey: string, eventType: string, stepId = guided.id) {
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

function verdict(result: "correct" | "incorrect", attemptKey: string, opts: { replayed?: boolean; stepId?: string; feedback?: string } = {}) {
  return ok({
    result,
    feedback: opts.feedback ?? (result === "correct" ? "Yes — 3 shaded pieces is more than 2." : "Count the shaded pieces again."),
    revealHint: result === "incorrect" ? "The pieces are the same size, so count how many are shaded." : null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: result === "correct" ? 8 : 0,
    starsDelta: result === "correct" ? 1 : 0,
    masteryEst: 58,
    stars: 1,
    advance: result === "correct",
    nextStepIndex: result === "correct" ? guidedIndex + 1 : guidedIndex,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, result === "correct" ? "answer_correct" : "answer_incorrect", opts.stepId),
    ...(opts.replayed ? { replayed: true } : {}),
  });
}

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown> };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);

let host: HTMLDivElement;
let root: Root;
let onLine = true;

beforeEach(() => {
  onLine = true;
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => onLine });
  window.localStorage.clear();
  window.matchMedia =
    window.matchMedia ??
    (((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.answerLessonShellStep.mockReset();
  api.sendLessonShellEventDurable.mockReset();
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
  api.prepareLessonShell.mockResolvedValue(
    ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: guidedIndex, renderProfile: rp }),
  );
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

function choiceButton(index: number): HTMLButtonElement | null {
  const label = guided.choices![index].t;
  return (
    ([...host.querySelectorAll("button")] as HTMLButtonElement[]).find((b) => (b.textContent ?? "").includes(label)) ?? null
  );
}

async function mount() {
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choiceButton(CORRECT_CHOICE), "the guided step is on stage").toBeTruthy();
}

async function pick(index: number) {
  await act(async () => {
    choiceButton(index)!.click();
  });
  await settle();
}

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
}

const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const M = enMessages.learner.lesson.attemptSync;
const S = enMessages.learner.lesson.stage;
const text = () => host.textContent ?? "";

describe("D01 learning probe — R1: the awaiting promise made for a failed attempt is kept on reconnect", () => {
  it("online loss → device goes offline (card reads 'Awaiting check … once you're back online') → back online: the same key is resent by the reconnect", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId, { replayed: true }));
    await mount();
    await pick(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(retryButton()).toBeTruthy();

    await act(async () => {
      setOnline(false);
    });
    await settle();
    const awaiting = sync()!;
    // The card now promises an automatic confirmation.
    expect(awaiting.dataset.attemptSync).toBe("awaiting");
    expect(awaiting.textContent).toContain(M.awaitingLabel);
    expect(awaiting.textContent).toContain("once you're back online");
    expect(retryButton()).toBeNull();
    expect(answerCalls()).toHaveLength(1);

    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    const calls = answerCalls();
    expect(
      calls,
      `R1: the card said "We'll confirm it once you're back online" but the reconnect resent nothing (state after: ${sync()?.dataset.attemptSync}, retry button: ${retryButton() ? "shown" : "absent"})`,
    ).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(text()).not.toContain(M.failedTitle);
  });
});

// ---------------------------------------------------------------- Stage (R2)

async function mountStage() {
  api.prepareLessonShell.mockResolvedValue(
    ok({ status: "ready", sessionId: "sess-1", lesson: stageLesson, stepIndex: guidedIndex, renderProfile: rp }),
  );
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  await waitFor(() => {
    expect([...host.querySelectorAll<HTMLButtonElement>("button")].some((b) => b.textContent?.includes(S.letsGo)), "the Stage reached its instruction beat").toBe(true);
  }, { timeout: 10000 });
  const letsGo = [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(S.letsGo))!;
  expect(letsGo, "the Stage reached its instruction beat").toBeTruthy();
  await act(async () => {
    letsGo.click();
  });
  await settle();
}

function chip(value: string): HTMLButtonElement {
  const group = host.querySelector(`[role="group"][aria-label="${SCENE_QUESTION}"]`)!;
  expect(group, "the Stage's answer dock").toBeTruthy();
  return [...group.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === value)!;
}

async function checkAnswer(value: string) {
  await act(async () => {
    chip(value).click();
  });
  const check = [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === S.check)!;
  expect(check, "Check my answer").toBeTruthy();
  await act(async () => {
    check.click();
  });
  await settle();
  await settle();
}

const stageAwaiting = () => host.querySelector<HTMLElement>('[data-testid="stage-awaiting"]');
const stageButton = (label: string) =>
  stageAwaiting() ? [...stageAwaiting()!.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label) ?? null : null;
const submitEvents = () =>
  api.sendLessonShellEventDurable.mock.calls.filter((c) => (c[1] as { eventType?: string })?.eventType === "stage_answer_submit");

describe("D01 learning probe — R2 (control): the Stage's own 'Send it again' lands the verdict exactly once", () => {
  it("offline Stage loss → 'Send it again' (Stage-owned) → verdict: one stage_answer_submit event, same key, card verified, no duplicate celebration", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId, { stepId: "stage-1", feedback: SCENE_WIN }));
    await mountStage();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await checkAnswer("5");
    expect(stageAwaiting()?.dataset.stageAwaiting).toBe("unverified-offline");
    expect(sync()).toBeNull();
    expect(submitEvents()).toHaveLength(0);

    // The network is back but no `online` event fired (a stale navigator.onLine): the learner uses the Stage's own resend.
    await act(async () => {
      stageButton(S.retrySend)!.click();
    });
    await settle();
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(stageAwaiting()).toBeNull();
    expect(text()).toContain(SCENE_WIN);
    expect(submitEvents(), "the landed verdict is rendered once (no double apply from hostVerdict + the Stage's own promise)").toHaveLength(1);
    // The card still reads offline (navigator.onLine=false) → the committed receipt renders as saved/verified regardless.
    expect(sync()?.dataset.attemptSync).toBe("verified");
  });
});
