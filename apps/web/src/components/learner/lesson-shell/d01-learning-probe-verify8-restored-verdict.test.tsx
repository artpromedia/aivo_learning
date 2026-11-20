// @vitest-environment jsdom
/**
 * D01 §1 — design verification round 8 probe (verifier-authored; kept as a
 * regression test). Real `LessonShellClient` + real `useLessonSession`,
 * transport mocked to the C04 shapes, real device record (localStorage).
 * Attacks fix 8 ("the verdict of a RESTORED attempt is applied to the fresh
 * board") from the sides fix 8 did not test:
 *
 *  S1  Stage: the restored mark must never ride onto a LIVE send of the same
 *      key. Restore ONLINE, the hook's resend is LOST (card alert, restored);
 *      the learner then checks the SAME answer from the board (C04 rebinds the
 *      key) → the Stage renders that verdict ONCE from its own promise — never
 *      a second time through the restored branch.
 *  S2  Stage: the hook's restored resend is on the wire while the learner is
 *      already working; a Check inside that window is refused (busy) and sends
 *      nothing; the verdict then applies once; the learner's next check is a
 *      fresh key rendered once.
 *  S3  Stage: a CORRECT restored verdict parked during the instruction beat;
 *      the learner presses the shell's "Next" before "Let's go" → the shell
 *      advances, the parked verdict is dropped with the instance, nothing
 *      leaks onto the next step.
 *  B1  BAND activity (also `kind === "manipulate"`, owned by the support
 *      ladder, not by `StageScene`): restore ONLINE, the hook's resend lands
 *      wrong #1 → invariants (one key, "Saved … have another go", no alert,
 *      record spent, interface still answerable) — FINDING-BEARING: the
 *      server's `revealHint` / feedback for that attempt is rendered by nobody
 *      (the ladder applies a host verdict only while it holds an unverified
 *      response; the shell hides FeedbackBanner / HintPanel on every
 *      manipulate step). Same class as verify-7 F1, on the band path.
 *  B2  BAND activity: restore ONLINE, the resend lands CORRECT → "Verified" +
 *      "Next" from the server facts, one key, and the line is honestly locked
 *      by the shell's `awaitingNext` (no re-send of credited work). GREEN.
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
import { BAND_SCENES } from "@aivo/content-pack/scenes";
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

/** The fourths number line (band-fracline: denominator 4, numerator 3). */
const BAND_SCENE = BAND_SCENES.find((s) => s.sceneId === "band-fracline") ?? BAND_SCENES.find((s) => s.bandActivity?.kind === "fracline")!;
const BAND_DENOM = (BAND_SCENE.bandActivity as { kind: "fracline"; denominator: number; numerator: number }).denominator;
const BAND_RIGHT = (BAND_SCENE.bandActivity as { kind: "fracline"; denominator: number; numerator: number }).numerator;
const BAND_WRONG = BAND_RIGHT === 1 ? 2 : 1;
const bandStep: ClientStep = projectStepForClient(sceneToStep(BAND_SCENE, { id: "band-1", stage: "show" }));
const bandLesson: Lesson = { ...novaLesson, steps: novaLesson.steps.map((s, i) => (i === guidedIndex ? (bandStep as never) : s)) };

const STAGE_FEEDBACK = "Almost. Count the shaded pieces one more time.";
const STAGE_HINT = "Every piece is the same size, so count only the shaded ones.";
const STAGE_WIN = "Three shaded pieces — counted like a captain!";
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
/** `stage_answer_submit` learner events (one per verdict a renderer renders). */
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
const B = enMessages.learner.lesson.stage.band;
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

// ---------------------------------------------------------------- Stage harness (fix-8's)

async function mountStageToInstruction() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: stageLesson, stepIndex: guidedIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  await waitFor(() => {
    expect([...host.querySelectorAll<HTMLButtonElement>("button")].some((b) => b.textContent?.includes(S.letsGo)), "the Stage reached its instruction beat").toBe(true);
  }, { timeout: 10000 });
  expect(letsGoButton(), "the Stage reached its instruction beat").toBeTruthy();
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

/** An offline Stage check whose response is lost — the restored attempt of the Stage cases. */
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

// ---------------------------------------------------------------- band harness

const tickLabel = (i: number) => B.a11yTick.replace("{index}", String(i)).replace("{total}", String(BAND_DENOM));
const tick = (i: number) => host.querySelector<HTMLButtonElement>(`button[aria-label="${tickLabel(i)}"]`);
const bandCheck = () => buttons().find((b) => b.textContent?.includes(B.check));
const bandRetry = () => buttons().find((b) => b.textContent?.includes(B.retrySend));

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
  return answerCalls()[0].clientEventId;
}

// ================================================================ Stage

describe("verify-8 probe — S1: the restored mark never rides onto the learner's own live send of the same key", () => {
  it("restore online → resend LOST (alert, restored) → the learner checks the SAME answer from the board → same key by C04 rebind, the verdict rendered ONCE from the Stage's own promise", async () => {
    const wrongValue = SCENE_OPTIONS.find((o) => o !== "5")!;
    const firstKey = await stageLostOffline(wrongValue);

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountStageToInstruction();
    await settle();
    await settle();
    expect(answerCalls(), "the hook resent the restored attempt by itself").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(sync()?.dataset.attemptSync, "an online loss of the restored resend: the card's alert").toBe("failed");
    expect(sync()?.getAttribute("role")).toBe("alert");
    expect(document.activeElement, "focus on the ≥44px retry").toBe(retryButton());
    expect(submitEvents()).toHaveLength(0);

    // The learner ignores "Try again" and re-does the SAME work on the board.
    await letsGo();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, "stage-1", STAGE_FEEDBACK, STAGE_HINT, guidedIndex),
    );
    await checkAnswer(wrongValue);
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].clientEventId, "the same work is the same attempt (C04 rebind)").toBe(firstKey);
    expect(distinctKeys()).toBe(1);
    // ONE rendering: the Stage's own promise. The restored branch must not apply it a second time.
    expect(submitEvents(), "rendered exactly once").toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(text()).toContain(STAGE_HINT);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(sync()?.textContent).toContain(M.savedRetryBody);
    expect(alerts()).toHaveLength(0);
    expect(retryButton()).toBeNull();
    expect(stageAwaiting()).toBeNull();
    expect(chip("5").disabled, "the board is answerable").toBe(false);
    expect(window.localStorage.getItem(RECORD_KEY), "the record is spent").toBeNull();
    await settle();
    await settle();
    expect(submitEvents(), "still once after everything settled").toHaveLength(1);
  });
});

describe("verify-8 probe — S2: a Check inside the hook's pending restored resend sends nothing; the verdict applies once; the next check is a fresh key", () => {
  it("restore online, resend on the wire, learner working → Check refused (busy), no second send, no overlay left; release → nudge once; a different answer → fresh key, rendered once", async () => {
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

    // The learner checks a DIFFERENT answer while the hook's resend is pending.
    await checkAnswer("5");
    expect(answerCalls(), "nothing else went out: the hook is busy with the restored key").toHaveLength(2);
    expect(stageAwaiting(), "the refused check leaves no awaiting overlay behind").toBeNull();
    expect(submitEvents()).toHaveLength(0);
    expect(dock(), "the board is still the learner's").toBeTruthy();

    await act(async () => {
      release!();
    });
    await settle();
    await settle();
    expect(text(), "the restored verdict's nudge renders on the board").toContain(STAGE_HINT);
    expect(submitEvents()).toEqual([expect.objectContaining({ verdict: "incorrect", attempts: 1 })]);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(alerts()).toHaveLength(0);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();

    // Now the learner's own check of "5": a fresh key, the Stage's own promise, once.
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
    expect(text()).toContain(STAGE_WIN);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(nextButton()).toBeTruthy();
    expect(alerts()).toHaveLength(0);
  });
});

describe("verify-8 probe — S3: a parked CORRECT restored verdict is dropped when the learner advances before 'Let's go'", () => {
  it("restore online → correct lands during the beats → 'Next' + 'Verified' at once → Next before Let's go → the shell advances, nothing from the parked verdict renders", async () => {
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
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(nextButton()).toBeTruthy();
    expect(text()).not.toContain(STAGE_WIN);
    expect(submitEvents()).toHaveLength(0);

    await act(async () => {
      nextButton()!.click();
    });
    await settle();
    await settle();
    expect(letsGoButton(), "the Stage step is gone").toBeUndefined();
    expect(dock()).toBeNull();
    expect(sync(), "no attempt in play on the next step").toBeNull();
    expect(text()).not.toContain(STAGE_WIN);
    expect(submitEvents(), "the parked verdict was dropped with the instance — never applied to another step").toHaveLength(0);
    expect(answerCalls(), "nothing was resent").toHaveLength(2);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();
  });
});

// ================================================================ band activity (kind "manipulate", ladder-owned)

describe("verify-8 probe — B1: a restored BAND attempt whose hook resend lands wrong #1", () => {
  it("invariants: one key, 'Saved … have another go' from the receipt, no alert, record spent, the interface answerable; FINDING (expected RED until fixed): the server's revealHint / feedback for the attempt is rendered by nobody on a band step", async () => {
    const firstKey = await bandLostOffline(BAND_WRONG);

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, "band-1", BAND_FEEDBACK, BAND_HINT, guidedIndex),
    );
    await mountBand();
    await settle();
    await settle();

    expect(answerCalls(), "the hook's own resend of the restored attempt").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(answerCalls()[1].response).toEqual(answerCalls()[0].response);
    expect(distinctKeys()).toBe(1);
    const card = sync();
    expect(card, "the receipt landed: the card presents it").toBeTruthy();
    expect(card!.dataset.attemptSync).toBe("saved");
    expect(card!.getAttribute("role")).toBe("status");
    expect(card!.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(card!.textContent).toContain(M.savedRetryBody);
    expect(text()).not.toContain(M.verifiedLabel);
    expect(alerts()).toHaveLength(0);
    expect(retryButton()).toBeNull();
    expect(bandRetry(), "no 'Send it again' for a verdict that landed").toBeUndefined();
    expect(nextButton(), "advance=false: no Next").toBeNull();
    expect(window.localStorage.getItem(RECORD_KEY), "the record is spent").toBeNull();
    // A fresh line has no tick selected (Check is disabled for THAT reason);
    // a tap must take, and Check must open: the learner's next go is real.
    await act(async () => {
      tick(BAND_RIGHT)!.click();
    });
    await settle();
    expect(bandCheck()?.disabled, "the interface is still answerable (a tap takes, Check opens)").toBe(false);

    // FINDING-BEARING: the tutor's words for THIS attempt. After a live wrong
    // check the ladder auto-cards the verdict's `revealHint` (`miss()` →
    // `autoHint(servedHint)`) and shows the miss tone; after a restore the
    // ladder holds no unverified response, so its host-verdict effect returns
    // (`useSupportLadder.ts`: "only while an unverified response is held"),
    // `hostVerdict.restored` is not in its prop type, and the shell hides
    // FeedbackBanner / HintPanel on every `manipulate` step.
    const hintVisible = text().includes(BAND_HINT);
    const feedbackVisible = text().includes(BAND_FEEDBACK);
    expect(
      { hintVisible, feedbackVisible },
      "RED until fixed: the server's revealHint / feedback for the restored band attempt is dropped",
    ).toSatisfy((v: { hintVisible: boolean; feedbackVisible: boolean }) => v.hintVisible || v.feedbackVisible);
  });
});

describe("verify-8 probe — B2: a restored BAND attempt whose hook resend lands CORRECT", () => {
  it("invariants: 'Verified' + 'Next' from the server facts, one key, no alert, the line locked by awaitingNext (no re-send of credited work)", async () => {
    const firstKey = await bandLostOffline(BAND_RIGHT);

    setOnline(true);
    restart();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      correctVerdict(input.clientEventId, "band-1", BAND_WIN, guidedIndex + 1),
    );
    await mountBand();
    await settle();
    await settle();

    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync, "credited from the receipt + verdict fields").toBe("verified");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(nextButton(), "advance=true: the shell offers Next").toBeTruthy();
    expect(alerts()).toHaveLength(0);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();

    // The line is honestly LOCKED — by the shell's `awaitingNext` (a server
    // fact), not by the ladder: a tap is ignored and Check stays closed, so
    // the learner cannot re-send work the server already credited. (The
    // ladder's own win line / ⭐ tone does not render on this path — the same
    // cosmetic gap verify-6 accepted for the Stage's celebration line; the
    // card's "Verified" + the shell's Next carry the server facts.)
    await act(async () => {
      tick(BAND_WRONG)!.click();
    });
    await settle();
    expect(bandCheck()?.disabled, "locked by awaitingNext: no re-send of credited work").toBe(true);
    expect(answerCalls(), "nothing else went out").toHaveLength(2);
    expect(nextButton()).toBeTruthy();
  });
});
