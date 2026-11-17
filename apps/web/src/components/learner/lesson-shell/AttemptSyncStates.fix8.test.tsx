// @vitest-environment jsdom
/**
 * D01 §1 — fix round 8 (verify-7 F1): on a Stage (`manipulate`) step the
 * verdict the hook's OWN resend lands for a RESTORED attempt (rebuilt from
 * the device record after a tab restore) is rendered on the board — the
 * wrong-#1 nudge, the celebration line — instead of being dropped because no
 * Stage instance holds a snapshot for it. Real `LessonShellClient` + real
 * `useLessonSession`, transport mocked to the C04 shapes, real localStorage
 * device record (the verifier's round-7 probe harness).
 *
 *  1  Restore ONLINE; the resend lands wrong #1 while the Stage is still on
 *     its load / instruction beats: nothing is skipped (the nudge waits),
 *     "Let's go" → the nudge greets the learner on the board, ONE
 *     `stage_answer_submit` (attempts 1), the card reads "Saved … have
 *     another go", no alert, one key; the learner's own next check is a
 *     fresh attempt rendered once by the Stage's own promise (two events,
 *     two keys, verified from the receipt, "Next").
 *  2  Restore ONLINE; the resend lands CORRECT before the board: the shell
 *     offers "Next" and the card reads "Verified" at once (server facts);
 *     the Stage's celebration line waits for "Let's go" and then renders.
 *  3  Restore ONLINE; the resend lands wrong #1 while the learner is already
 *     WORKING: the nudge renders at once — no deferral, one event, one key.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { pendingAttemptStorageKey } from "@/lib/lesson-shell/pendingAttemptStore";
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

// ---------------------------------------------------------------- fixtures

const novaLesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = novaLesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = novaLesson.steps.indexOf(guided);
const STAGE_SCENE = ALL_TUTORS_SCENES.find((s) => s.answer.kind === "choice")!;
const stageStep: ClientStep = projectStepForClient(sceneToStep(STAGE_SCENE, { id: "stage-1", stage: "show" }));
const stageLesson: Lesson = { ...novaLesson, steps: novaLesson.steps.map((s, i) => (i === guidedIndex ? (stageStep as never) : s)) };
const SCENE_QUESTION = (STAGE_SCENE.answer as { question: string }).question;
const SCENE_OPTIONS = (STAGE_SCENE.answer as { options: Array<string | number> }).options.map(String);

const STAGE_FEEDBACK = "Almost. Count the shaded pieces one more time.";
const STAGE_HINT = "Every piece is the same size, so count only the shaded ones.";
const STAGE_WIN = "Three shaded pieces — counted like a captain!";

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

function receiptFor(attemptKey: string, eventType: string, stepId: string) {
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

function correctVerdict(attemptKey: string, stepId: string, feedback: string, nextStepIndex: number) {
  return ok({
    result: "correct",
    feedback,
    revealHint: null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 8,
    starsDelta: 1,
    masteryEst: 58,
    stars: 1,
    advance: true,
    nextStepIndex,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, "answer_correct", stepId),
  });
}

function wrongVerdict(attemptKey: string, stepId: string, feedback: string, revealHint: string, nextStepIndex: number) {
  return ok({
    result: "incorrect",
    feedback,
    revealHint,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: 50,
    stars: 0,
    advance: false,
    nextStepIndex,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, "answer_incorrect", stepId),
  });
}

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown> };
type ShellEventInput = { eventType: string; payload?: Record<string, unknown> };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);
const distinctKeys = () => new Set(answerCalls().map((c) => c.clientEventId)).size;
/** The Stage's `stage_answer_submit` learner events (one per verdict it renders). */
const submitEvents = () =>
  api.sendLessonShellEventDurable.mock.calls
    .map((c) => c[1] as ShellEventInput)
    .filter((e) => e.eventType === "stage_answer_submit")
    .map((e) => e.payload);
const RECORD_KEY = pendingAttemptStorageKey("l1");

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

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
}

const M = enMessages.learner.lesson.attemptSync;
const S = enMessages.learner.lesson.stage;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const nextButton = () => host.querySelector<HTMLButtonElement>('[data-testid="lesson-next"]');
const stageAwaiting = () => host.querySelector<HTMLElement>('[data-testid="stage-awaiting"]');
const alerts = () => [...host.querySelectorAll<HTMLElement>('[role="alert"]')];
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const letsGoButton = () => buttons().find((b) => b.textContent?.includes(S.letsGo));

/** Tab restore: a brand-new shell + hook instance over the SAME device record. */
function restart() {
  act(() => root.unmount());
  root = createRoot(host);
}

/** Mounts the Stage step and waits out the load beat: the Stage sits on its INSTRUCTION beat. */
async function mountStageToInstruction() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: stageLesson, stepIndex: guidedIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  await waitFor(() => {
    expect(letsGoButton(), "the Stage reached its instruction beat").toBeTruthy();
  }, { timeout: 10000 });
}

async function letsGo() {
  await act(async () => {
    letsGoButton()!.click();
  });
  await settle();
}

async function mountStage() {
  await mountStageToInstruction();
  await letsGo();
}

function dock() {
  return host.querySelector(`[role="group"][aria-label="${SCENE_QUESTION}"]`);
}

function chip(label: string): HTMLButtonElement {
  const group = dock()!;
  expect(group, "the Stage's answer dock").toBeTruthy();
  return [...group.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
}

async function checkAnswer(value: string) {
  await act(async () => {
    chip(value).click();
  });
  const check = buttons().find((b) => b.textContent === S.check)!;
  expect(check, "Check my answer").toBeTruthy();
  await act(async () => {
    check.click();
  });
  await settle();
  await settle();
}

/** An offline Stage check whose response is lost — the restored attempt of every case below. */
async function stageLostOffline(value: string) {
  api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
  await mountStage();
  await act(async () => {
    setOnline(false);
  });
  await settle();
  await checkAnswer(value);
  expect(stageAwaiting()?.dataset.stageAwaiting).toBe("unverified-offline");
  expect(sync()).toBeNull();
  expect(answerCalls()).toHaveLength(1);
  return answerCalls()[0].clientEventId;
}

describe("fix 8 (verify-7 F1) — the verdict of a restored Stage attempt is rendered on the board", () => {
  it("1: wrong #1 lands during the load / instruction beats → nothing skipped, the nudge greets the learner after 'Let's go', one event, one key; the next check is a fresh attempt rendered once", async () => {
    const wrongValue = SCENE_OPTIONS.find((o) => o !== "5")!;
    const firstKey = await stageLostOffline(wrongValue);

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, "stage-1", STAGE_FEEDBACK, STAGE_HINT, guidedIndex),
    );
    await mountStageToInstruction();
    await settle();

    // The hook's own resend landed while the Stage was loading: the server
    // facts render at once (receipt → "Saved"), the board's own beats do not.
    expect(answerCalls(), "the hook resent the restored attempt by itself").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(text(), "the instruction beat is not skipped: the nudge waits").not.toContain(STAGE_HINT);
    expect(submitEvents(), "no verdict rendered yet").toHaveLength(0);
    expect(letsGoButton()).toBeTruthy();

    await letsGo();
    expect(text(), "the wrong-#1 nudge (the verdict's revealHint) greets the learner on the board").toContain(STAGE_HINT);
    expect(submitEvents(), "rendered exactly once, as wrong #1").toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.textContent).toContain(M.savedRetryBody);
    expect(alerts()).toHaveLength(0);
    expect(retryButton()).toBeNull();
    expect(nextButton()).toBeNull();
    expect(stageAwaiting()).toBeNull();
    expect(dock(), "the board is answerable").toBeTruthy();
    expect(chip("5").disabled).toBe(false);
    expect(window.localStorage.getItem(RECORD_KEY), "the record is spent").toBeNull();

    // The learner's own next check: a DIFFERENT answer is a fresh attempt the
    // Stage holds itself; its verdict is rendered once by the Stage's promise
    // and never again by the host seam (the restored key was applied once).
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      correctVerdict(input.clientEventId, "stage-1", STAGE_WIN, guidedIndex + 1),
    );
    await checkAnswer("5");
    expect(answerCalls()).toHaveLength(3);
    expect(distinctKeys(), "different work is a different attempt").toBe(2);
    expect(submitEvents()).toEqual([
      expect.objectContaining({ verdict: "incorrect", attempts: 1 }),
      expect.objectContaining({ verdict: "correct", attempts: 2 }),
    ]);
    expect(text(), "the celebration line is the verdict's feedback").toContain(STAGE_WIN);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.dataset.receiptId).toBe(`row-${answerCalls()[2].clientEventId}`);
    expect(nextButton()).toBeTruthy();
    expect(alerts()).toHaveLength(0);
  });

  it("2: a CORRECT verdict lands before the board → 'Next' and 'Verified' at once from the server facts; the Stage's celebration line waits for 'Let's go' and then renders once", async () => {
    const firstKey = await stageLostOffline("5");

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      correctVerdict(input.clientEventId, "stage-1", STAGE_WIN, guidedIndex + 1),
    );
    await mountStageToInstruction();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync, "credited from the receipt + verdict fields").toBe("verified");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(nextButton(), "advance=true: the shell offers Next (a server fact)").toBeTruthy();
    expect(text(), "the celebration waits for the board").not.toContain(STAGE_WIN);
    expect(submitEvents()).toHaveLength(0);

    await letsGo();
    expect(text(), "the celebration line (the verdict's feedback) renders on the board").toContain(STAGE_WIN);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "correct", attempts: 1 })]);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(nextButton()).toBeTruthy();
    expect(alerts()).toHaveLength(0);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();
  });

  it("3: wrong #1 lands while the learner is already working → the nudge renders at once, one event, one key", async () => {
    const wrongValue = SCENE_OPTIONS.find((o) => o !== "5")!;
    const firstKey = await stageLostOffline(wrongValue);

    setOnline(true);
    restart();
    let release: (() => void) | null = null;
    api.answerLessonShellStep.mockImplementationOnce(
      (_s: string, input: AnswerInput) =>
        new Promise((resolve) => {
          release = () => resolve(wrongVerdict(input.clientEventId, "stage-1", STAGE_FEEDBACK, STAGE_HINT, guidedIndex));
        }),
    );
    await mountStage();
    await settle();
    expect(answerCalls(), "the resend is on the wire").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(sync(), "pending renders nothing").toBeNull();
    expect(text()).not.toContain(STAGE_HINT);
    expect(submitEvents()).toHaveLength(0);
    expect(dock(), "the learner is on the board").toBeTruthy();

    await act(async () => {
      release!();
    });
    await settle();
    await settle();
    expect(text(), "no deferral needed: the nudge renders the moment the verdict lands").toContain(STAGE_HINT);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(distinctKeys()).toBe(1);
    expect(alerts()).toHaveLength(0);
    expect(stageAwaiting()).toBeNull();
    expect(chip("5").disabled, "the board is answerable").toBe(false);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();
  });
});
