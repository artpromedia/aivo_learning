// @vitest-environment jsdom
/**
 * D01 §1 — fix round 9 (verify-8 F1): on a BAND activity step (also
 * `kind === "manipulate"`, owned by the support ladder rather than by
 * `StageScene`, and the shell hides its own FeedbackBanner / HintPanel for
 * it) the verdict the hook's OWN resend lands for a RESTORED attempt
 * (rebuilt from the device record after a tab restore) runs through the
 * fresh ladder — the wrong-#1 `revealHint` cards itself with the miss tone,
 * the win line lands for a right answer — instead of being rendered by
 * nobody. Real `LessonShellClient` + real `useLessonSession`, transport
 * mocked to the C04 shapes, real localStorage device record (the verifier's
 * round-8 band harness).
 *
 *  1  Restore ONLINE; the resend lands wrong #1: the hint card + "Keep going"
 *     tone + the interface's oops line, ONE `stage_answer_submit` (attempts
 *     1) and ONE auto `stage_help_request`, the card reads "Saved … have
 *     another go", no alert, one key, record spent, "I'm stuck" open; the
 *     learner's next check (the right tick) is a fresh attempt sent with
 *     hint level 1, rendered once by the ladder's own promise: the win line,
 *     "Verified", "Next".
 *  2  Restore ONLINE; the resend is LOST (the card's alert + focused "Try
 *     again", restored); the learner re-checks the SAME tick from the line →
 *     the same key (C04 rebind), the verdict rendered ONCE from the ladder's
 *     own promise — never a second time through the restored branch.
 *  3  Restore ONLINE; the resend lands CORRECT: the ladder's win line (⭐)
 *     beside "Verified" + "Next", the line resolved, one event, one key.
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
import { createRoot, type Root } from "react-dom/client";
import type { ClientStep, Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { BAND_SCENES } from "@aivo/content-pack/scenes";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
import { projectStepForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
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

/** The fourths number line (band-fracline: denominator 4, numerator 3). */
const BAND_SCENE = BAND_SCENES.find((s) => s.sceneId === "band-fracline")!;
const BAND_DENOM = (BAND_SCENE.bandActivity as { kind: "fracline"; denominator: number; numerator: number }).denominator;
const BAND_RIGHT = (BAND_SCENE.bandActivity as { kind: "fracline"; denominator: number; numerator: number }).numerator;
const BAND_WRONG = BAND_RIGHT === 1 ? 2 : 1;
const BAND_OOPS = BAND_SCENE.oops!;
const bandStep: ClientStep = projectStepForClient(sceneToStep(BAND_SCENE, { id: "band-1", stage: "show" }));
const bandLesson: Lesson = { ...novaLesson, steps: novaLesson.steps.map((s, i) => (i === guidedIndex ? (bandStep as never) : s)) };

const BAND_FEEDBACK = "Not quite — count the hops from zero.";
const BAND_HINT = "Count the hops: 1/4… 2/4… 3/4. Stop there!";
const BAND_WIN = "3/4 found! Three hops of one-fourth each.";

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

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown>; hintsUsed?: number };
type ShellEventInput = { eventType: string; payload?: Record<string, unknown> };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);
const distinctKeys = () => new Set(answerCalls().map((c) => c.clientEventId)).size;
const shellEvents = (type: string) =>
  api.sendLessonShellEventDurable.mock.calls
    .map((c) => c[1] as ShellEventInput)
    .filter((e) => e.eventType === type)
    .map((e) => e.payload);
/** `stage_answer_submit` learner events (one per verdict the ladder renders). */
const submitEvents = () => shellEvents("stage_answer_submit");
/** `stage_help_request` learner events (the auto-carded nudge is rung 0, `auto: true`). */
const helpEvents = () => shellEvents("stage_help_request");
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
const B = enMessages.learner.lesson.stage.band;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const nextButton = () => host.querySelector<HTMLButtonElement>('[data-testid="lesson-next"]');
const alerts = () => [...host.querySelectorAll<HTMLElement>('[role="alert"]')];
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const occurrences = (needle: string) => text().split(needle).length - 1;

/** Tab restore: a brand-new shell + hook instance over the SAME device record. */
function restart() {
  act(() => root.unmount());
  root = createRoot(host);
}

// ---------------------------------------------------------------- band harness

const tickLabel = (i: number) => B.a11yTick.replace("{index}", String(i)).replace("{total}", String(BAND_DENOM));
const tick = (i: number) => host.querySelector<HTMLButtonElement>(`button[aria-label="${tickLabel(i)}"]`);
const bandCheck = () => buttons().find((b) => b.textContent?.includes(B.check));
const bandRetry = () => buttons().find((b) => b.textContent?.includes(B.retrySend));
const bandStuck = () => buttons().find((b) => b.textContent?.includes(B.imStuck));

async function mountBand() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: bandLesson, stepIndex: guidedIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(tick(BAND_RIGHT), "the fraction line rendered").toBeTruthy();
}

async function bandCheckTick(i: number) {
  await act(async () => {
    tick(i)!.click();
  });
  await settle();
  const check = bandCheck();
  expect(check, "the band Check").toBeTruthy();
  expect(check!.disabled).toBe(false);
  await act(async () => {
    check!.click();
  });
  await settle();
  await settle();
}

/** An offline band check whose response is lost — the ladder holds it unverified, the card yields (ownership `true`). */
async function bandLostOffline(i: number) {
  api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
  await mountBand();
  await act(async () => {
    setOnline(false);
  });
  await settle();
  await bandCheckTick(i);
  expect(answerCalls()).toHaveLength(1);
  expect(bandRetry(), "the ladder owns the offline loss (its own 'Send it again')").toBeTruthy();
  expect(sync(), "the card yields to the renderer that holds the snapshot").toBeNull();
  expect(submitEvents()).toHaveLength(0);
  return answerCalls()[0].clientEventId;
}

/** The invariants every restored landing keeps: one key, the receipt on the card, no alert, no stale retry, record spent. */
function expectRestoredLandingInvariants(firstKey: string, tone: "saved" | "verified") {
  expect(answerCalls(), "the hook's own resend of the restored attempt").toHaveLength(2);
  expect(answerCalls()[1].clientEventId).toBe(firstKey);
  expect(answerCalls()[1].response).toEqual(answerCalls()[0].response);
  expect(distinctKeys()).toBe(1);
  const card = sync();
  expect(card, "the receipt landed: the card presents it").toBeTruthy();
  expect(card!.dataset.attemptSync).toBe(tone);
  expect(card!.getAttribute("role")).toBe("status");
  expect(card!.dataset.receiptId).toBe(`row-${firstKey}`);
  expect(alerts()).toHaveLength(0);
  expect(retryButton()).toBeNull();
  expect(bandRetry(), "no 'Send it again' for a verdict that landed").toBeUndefined();
  expect(window.localStorage.getItem(RECORD_KEY), "the record is spent").toBeNull();
}

// ================================================================ cases

describe("fix 9 (verify-8 F1) — the verdict of a restored BAND attempt runs through the fresh ladder", () => {
  it("1: wrong #1 lands → the server's revealHint cards itself with the miss tone and the oops line, one event, one auto rung, card 'Saved … have another go'; the learner's next check is a fresh attempt at hint level 1, rendered once: the win, 'Verified', 'Next'", async () => {
    const firstKey = await bandLostOffline(BAND_WRONG);

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, "band-1", BAND_FEEDBACK, BAND_HINT, guidedIndex),
    );
    await mountBand();
    await settle();
    await settle();

    expectRestoredLandingInvariants(firstKey, "saved");
    expect(sync()!.textContent).toContain(M.savedRetryBody);
    expect(text()).not.toContain(M.verifiedLabel);
    expect(nextButton(), "advance=false: no Next").toBeNull();

    // The finding: the tutor's words for THIS attempt are on the page, as after a live wrong check.
    expect(text(), "the hint the server recorded as level 1").toContain(BAND_HINT);
    expect(occurrences(BAND_HINT), "one hint card").toBe(1);
    expect(text()).toContain(`${B.hintLabel}: `);
    expect(text(), "the miss tone").toContain(`${B.missLabel}: `);
    expect(text(), "the interface's own status line").toContain(BAND_OOPS);
    expect(submitEvents(), "rendered exactly once").toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(helpEvents(), "the auto-carded nudge on the learner-event stream, once").toEqual([
      expect.objectContaining({ rung: 0, served: true, auto: true, reason: "wrong_answer_auto_hint" }),
    ]);
    expect(bandStuck()?.disabled, "'I'm stuck' still open (the retry stays open)").toBe(false);

    // The learner's own next check: the right tick, a fresh attempt sent at the rung the server is on.
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      correctVerdict(input.clientEventId, "band-1", BAND_WIN, guidedIndex + 1),
    );
    await bandCheckTick(BAND_RIGHT);
    expect(answerCalls()).toHaveLength(3);
    expect(distinctKeys(), "different work is a different attempt").toBe(2);
    expect(answerCalls()[2].hintsUsed, "hint level 1 — the level the server already recorded for the restored attempt").toBe(1);
    expect(submitEvents()).toEqual([
      expect.objectContaining({ verdict: "incorrect", attempts: 1 }),
      expect.objectContaining({ verdict: "correct", attempts: 1 }),
    ]);
    expect(text()).toContain(BAND_WIN);
    expect(text()).toContain(`${B.winLabel}: `);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(nextButton()).toBeTruthy();
    expect(alerts()).toHaveLength(0);
    expect(occurrences(BAND_HINT), "still one hint card").toBe(1);
    await settle();
    await settle();
    expect(submitEvents(), "nothing applied twice after everything settled").toHaveLength(2);
  });

  it("2: the resend is LOST (the card's alert, restored) → the learner re-checks the SAME tick → the same key by C04 rebind, the verdict rendered ONCE from the ladder's own promise", async () => {
    const firstKey = await bandLostOffline(BAND_WRONG);

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountBand();
    await settle();
    await settle();
    expect(answerCalls(), "the hook resent the restored attempt by itself").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(sync()?.dataset.attemptSync, "an online loss of the restored resend: the card's alert").toBe("failed");
    expect(sync()?.getAttribute("role")).toBe("alert");
    expect(document.activeElement, "focus on the ≥44px retry").toBe(retryButton());
    expect(bandRetry(), "the ladder holds nothing to resend").toBeUndefined();
    expect(submitEvents()).toHaveLength(0);
    expect(text()).not.toContain(BAND_HINT);

    // The learner ignores "Try again" and re-does the SAME work on the line.
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, "band-1", BAND_FEEDBACK, BAND_HINT, guidedIndex),
    );
    await bandCheckTick(BAND_WRONG);
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].clientEventId, "the same work is the same attempt (C04 rebind)").toBe(firstKey);
    expect(distinctKeys()).toBe(1);
    // ONE rendering: the ladder's own promise. The restored branch must not apply it a second time.
    expect(submitEvents(), "rendered exactly once").toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(helpEvents()).toHaveLength(1);
    expect(occurrences(BAND_HINT), "one hint card").toBe(1);
    expect(text()).toContain(`${B.missLabel}: `);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(sync()?.textContent).toContain(M.savedRetryBody);
    expect(alerts()).toHaveLength(0);
    expect(retryButton()).toBeNull();
    expect(bandRetry()).toBeUndefined();
    expect(window.localStorage.getItem(RECORD_KEY), "the record is spent").toBeNull();
    await settle();
    await settle();
    expect(submitEvents(), "still once after everything settled").toHaveLength(1);
    // The line is still the learner's.
    await act(async () => {
      tick(BAND_RIGHT)!.click();
    });
    await settle();
    expect(bandCheck()?.disabled).toBe(false);
  });

  it("3: CORRECT lands → the ladder's win line beside 'Verified' + 'Next', the line resolved (no re-send of credited work), one event, one key", async () => {
    const firstKey = await bandLostOffline(BAND_RIGHT);

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      correctVerdict(input.clientEventId, "band-1", BAND_WIN, guidedIndex + 1),
    );
    await mountBand();
    await settle();
    await settle();

    expectRestoredLandingInvariants(firstKey, "verified");
    expect(nextButton(), "advance=true: the shell offers Next").toBeTruthy();
    expect(text(), "the verdict's feedback is the ladder's win line").toContain(BAND_WIN);
    expect(text()).toContain(`${B.winLabel}: `);
    expect(occurrences(BAND_WIN), "once: the win banner and the interface's status line share the words, nothing else").toBeLessThanOrEqual(2);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "correct", attempts: 0 })]);
    expect(text()).not.toContain(BAND_HINT);

    // Resolved: a tap is ignored, Check stays closed, "I'm stuck" is off — nothing else goes out.
    await act(async () => {
      tick(BAND_WRONG)!.click();
    });
    await settle();
    expect(bandCheck()?.disabled).toBe(true);
    expect(bandStuck()?.disabled).toBe(true);
    expect(answerCalls()).toHaveLength(2);
    expect(nextButton()).toBeTruthy();
  });
});
