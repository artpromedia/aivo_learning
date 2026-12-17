// @vitest-environment jsdom
/**
 * D01 §1 — design verification round 7 probe (verifier-authored; kept as a
 * regression test). Real `LessonShellClient` + real `useLessonSession`,
 * transport mocked to the C04 shapes, real device record (localStorage).
 * Attacks fix 7's "ownership presumes a held snapshot" rule from the other
 * side: once the card presents a RESTORED attempt, what happens to the
 * verdict the hook's own resend lands on a scene the renderer no longer
 * holds, and does the rule ever double up or move work between attempts?
 *
 *  P1  Stage step, restore ONLINE, the hook's own resend lands an INCORRECT
 *      verdict (feedback + revealHint from the server). Invariants pinned:
 *      one key, the card reads "Saved … Have another go" from the receipt
 *      (never verified, never an alert), the record is spent, the board is
 *      still answerable. FINDING-BEARING (expected RED until fixed): the
 *      server's feedback / hint for that attempt must be visible somewhere
 *      (the Stage's coach/nudge or the shell's feedback) — today the Stage
 *      applies a host verdict only while it holds an unverified snapshot
 *      (`StageScene.tsx` `hostVerdict` effect), and the shell suppresses
 *      `FeedbackBanner` / `HintPanel` on Stage steps, so the tutor's words
 *      for the restored attempt are dropped on the floor.
 *  P2  Stage step, restore OFFLINE → the card presents the restored attempt;
 *      the learner then checks a DIFFERENT answer (still offline): a fresh
 *      key, the Stage owns the new snapshot, the card yields (ONE message);
 *      back online only the NEW attempt is resent — the superseded one is
 *      never resent on the learner's behalf.
 *  P3  Rhythm pads (ownership `true`), restore OFFLINE → the card presents
 *      the restored attempt; the learner echoes the SAME pattern → the pads
 *      hold the snapshot again (same key), the card yields; online → ONE
 *      resend, same key, saved from the receipt.
 *  P4  Pads, restore ONLINE, the hook's resend is lost, "Try again" is lost
 *      again (`answer_not_saved` 500, retryable) → the mark survives every
 *      hook resend: the card's alert (not the pads' "Send it again") each
 *      time, one alert per loss, one key; the third resend lands.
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
import type { ClientLesson, ClientStep, Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import { CADENCE_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/cadence.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
import { projectLessonForClient, projectStepForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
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
/** The dock's chip labels (the scene authors numeric options; the Stage renders them as text). */
const SCENE_OPTIONS = (STAGE_SCENE.answer as { options: Array<string | number> }).options.map(String);

const template = CADENCE_TEMPLATES.find((tpl) => tpl.lesson.steps.some((s) => s.kind === "pads" && s.scene?.answer.kind === "echo"))!;
const padsIndex = template.lesson.steps.findIndex((s) => s.kind === "pads" && s.scene?.answer.kind === "echo");
const padsLesson: ClientLesson = projectLessonForClient(template.lesson);
const pads = padsLesson.steps[padsIndex]!;
const PATTERN = (pads.scene!.answer as { kind: "echo"; pattern: number[] }).pattern;

const STAGE_FEEDBACK = "Almost. Count the shaded pieces one more time.";
const STAGE_HINT = "Every piece is the same size, so count only the shaded ones.";
const PADS_FEEDBACK = "Almost — listen for boom on 1 and clap on 3.";
const PADS_HINT = "Start with the drum on count 1.";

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
/** learning-svc through the BFF: an honest `answer_not_saved` 500 (C04, retryable, names the key). */
const notSaved = (attemptKey: string, stepId: string) => ({
  status: "error" as const,
  error: {
    code: "SVC_500",
    message: "Upstream error",
    ref: "AIVO-LESSON-500",
    details: { error: "answer_not_saved", retryable: true, attemptKey, stepId },
  },
});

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
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);
const distinctKeys = () => new Set(answerCalls().map((c) => c.clientEventId)).size;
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
const padsRetry = () => host.querySelector<HTMLButtonElement>('[data-testid="pads-retry-send"]');
const alerts = () => [...host.querySelectorAll<HTMLElement>('[role="alert"]')];
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const padButtons = () => buttons().filter((b) => (b.getAttribute("aria-label") ?? "").endsWith(" pad"));

/** Tab restore: a brand-new shell + hook instance over the SAME device record. */
function restart() {
  act(() => root.unmount());
  root = createRoot(host);
}

// ---------------------------------------------------------------- Stage

async function mountStage() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: stageLesson, stepIndex: guidedIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  await waitFor(() => {
    expect([...host.querySelectorAll<HTMLButtonElement>("button")].some((b) => b.textContent?.includes(S.letsGo)), "the Stage reached its instruction beat").toBe(true);
  }, { timeout: 10000 });
  const letsGo = buttons().find((b) => b.textContent?.includes(S.letsGo))!;
  expect(letsGo, "the Stage reached its instruction beat").toBeTruthy();
  await act(async () => {
    letsGo.click();
  });
  await settle();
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

/** An offline Stage check whose response is lost. */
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

describe("verify-7 probe — P1: a restored Stage attempt whose hook resend lands an INCORRECT verdict", () => {
  it("invariants: one key, the card reads 'Saved … have another go' from the receipt, no alert, no verified, record spent, the board still answerable; FINDING (expected RED until fixed): the server's feedback / hint for the attempt is visible somewhere", async () => {
    const wrongValue = SCENE_OPTIONS.find((o) => o !== "5")!;
    const firstKey = await stageLostOffline(wrongValue);

    // Tab restore, back ONLINE: the hook resends the remembered attempt by itself; the server says wrong #1.
    setOnline(true);
    restart();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, "stage-1", STAGE_FEEDBACK, STAGE_HINT, guidedIndex),
    );
    await mountStage();
    await settle();
    await settle();

    expect(answerCalls(), "the hook's own resend of the restored attempt").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(answerCalls()[1].response).toEqual(answerCalls()[0].response);
    expect(distinctKeys()).toBe(1);
    const card = sync();
    expect(card, "the receipt landed: the card presents it").toBeTruthy();
    expect(card!.dataset.attemptSync, "wrong #1 is saved, never verified").toBe("saved");
    expect(card!.getAttribute("role")).toBe("status");
    expect(card!.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(card!.textContent).toContain(M.savedLabel);
    expect(card!.textContent).toContain(M.savedRetryBody);
    expect(text()).not.toContain(M.verifiedLabel);
    expect(alerts()).toHaveLength(0);
    expect(retryButton()).toBeNull();
    expect(nextButton(), "advance=false: no Next").toBeNull();
    expect(window.localStorage.getItem(RECORD_KEY), "the record is spent").toBeNull();
    expect(dock(), "the learner's board is intact and answerable").toBeTruthy();
    expect(stageAwaiting()).toBeNull();

    // FINDING-BEARING: the tutor's words for THIS attempt. The verdict carried
    // `feedback` + `revealHint`; after a live send the Stage renders them
    // (coach line + nudge, `applyVerdict`); after a restore nothing does —
    // the Stage holds no unverified snapshot so its `hostVerdict` effect
    // returns, and the shell hides `FeedbackBanner` / `HintPanel` on Stage
    // steps. The learner is told "have another go" without the reason.
    const feedbackVisible = text().includes(STAGE_FEEDBACK);
    const hintVisible = text().includes(STAGE_HINT);
    expect(
      { feedbackVisible, hintVisible },
      "RED until fixed: the server's feedback / hint for the restored attempt is dropped on a Stage step",
    ).toSatisfy((v: { feedbackVisible: boolean; hintVisible: boolean }) => v.feedbackVisible || v.hintVisible);
  });
});

describe("verify-7 probe — P2: a different answer after an offline restore supersedes the restored attempt honestly", () => {
  it("the card presents the restored attempt; a DIFFERENT check (still offline) is a fresh key the Stage owns — the card yields (one message); online only the NEW attempt is resent", async () => {
    const firstKey = await stageLostOffline("5");
    restart();
    await mountStage();
    await settle();
    expect(sync()?.dataset.attemptSync, "the restored attempt is the card's").toBe("awaiting");
    expect(sync()?.dataset.attemptKey).toBe(firstKey);
    expect(stageAwaiting()).toBeNull();

    // Still offline: a DIFFERENT answer → a new attempt (new key), the Stage's own send.
    const other = SCENE_OPTIONS.find((o) => o !== "5")!;
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await checkAnswer(other);
    expect(answerCalls()).toHaveLength(2);
    const secondKey = answerCalls()[1].clientEventId;
    expect(secondKey, "different work is a different attempt").not.toBe(firstKey);
    expect(stageAwaiting()?.dataset.stageAwaiting, "the Stage owns the new snapshot").toBe("unverified-offline");
    expect(sync(), "the card yields: one message for one tap, never two").toBeNull();
    expect(alerts()).toHaveLength(0);
    const record = JSON.parse(window.localStorage.getItem(RECORD_KEY) ?? "{}") as Record<string, { clientEventId?: string } | undefined>;
    expect(record["sess-1"]?.clientEventId, "the device record follows the live attempt").toBe(secondKey);

    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, "stage-1", STAGE_FEEDBACK, STAGE_HINT, guidedIndex),
    );
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls(), "exactly one resend").toHaveLength(3);
    expect(answerCalls()[2].clientEventId, "the NEW attempt is resent, the superseded one never on the learner's behalf").toBe(secondKey);
    expect(answerCalls().filter((c) => c.clientEventId === firstKey), "the old key went out once, before the restore").toHaveLength(1);
    expect(distinctKeys()).toBe(2);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${secondKey}`);
    // The Stage held this snapshot itself, so it renders the verdict it landed (fix 1 seam):
    // the wrong #1 nudge is the verdict's `revealHint`, spoken by the coach line.
    expect(text(), "a verdict for a snapshot the Stage holds renders on the board (the coach nudge)").toContain(STAGE_HINT);
    expect(alerts()).toHaveLength(0);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();
  });
});

// ---------------------------------------------------------------- rhythm pads

async function mountPads() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: padsLesson, stepIndex: padsIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="cadence" />);
  });
  await settle();
  await settle();
  // A loaded CI runner can need more than two ticks to show the pads; wait for
  // them (bounded) instead of reading an empty list.
  for (let i = 0; i < 200 && padButtons().length === 0; i += 1) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
  expect(padButtons().length, "the rhythm pads rendered").toBeGreaterThan(Math.max(...PATTERN));
}

async function echoPattern() {
  for (const pad of PATTERN) {
    await act(async () => {
      padButtons()[pad]!.click();
    });
  }
  await settle();
  await settle();
}

async function padsLostOffline() {
  api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
  await mountPads();
  await act(async () => {
    setOnline(false);
  });
  await settle();
  await echoPattern();
  expect(answerCalls()).toHaveLength(1);
  expect(sync(), "before the restore the pads own the offline loss").toBeNull();
  expect(padsRetry()).toBeTruthy();
  return answerCalls()[0].clientEventId;
}

describe("verify-7 probe — P3: pads (ownership `true`) — the learner re-holds the restored attempt by echoing the same pattern", () => {
  it("restore offline → the card presents it; the SAME echo → same key, the pads own it again, the card yields; online → ONE resend, saved from the receipt", async () => {
    const firstKey = await padsLostOffline();
    restart();
    await mountPads();
    await settle();
    const card = sync();
    expect(card, "the pads hold no snapshot after the restore: the card presents it").toBeTruthy();
    expect(card!.dataset.attemptSync).toBe("awaiting");
    expect(card!.dataset.attemptKey).toBe(firstKey);
    expect(card!.textContent).toContain(M.awaitingBody);
    expect(padsRetry(), "no second 'Send it again'").toBeNull();
    expect(alerts()).toHaveLength(0);
    expect(answerCalls(), "nothing sent offline").toHaveLength(1);

    // Still offline: the learner echoes the SAME pattern — the pads' own send, C04 rebinds the key.
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await echoPattern();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId, "the same work is the same attempt").toBe(firstKey);
    expect(padsRetry(), "the pads own the offline awaiting state again").toBeTruthy();
    expect(sync(), "the card yields: one message, never two").toBeNull();
    expect(alerts()).toHaveLength(0);

    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, pads.id, PADS_FEEDBACK, PADS_HINT, padsIndex),
    );
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].clientEventId).toBe(firstKey);
    expect(distinctKeys(), "one attempt, however many restores and echoes").toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(padsRetry()).toBeNull();
    expect(alerts()).toHaveLength(0);
    // Contrast with P1: on a non-Stage step the SHELL's feedback banner / hint panel carry the
    // tutor's words for a verdict the hook landed, so nothing is dropped here.
    expect(text(), "the shell renders the verdict's feedback on a pads step").toContain(PADS_FEEDBACK);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();
  });
});

describe("verify-7 probe — P4: pads — the mark survives every hook resend of the restored key", () => {
  it("restore online → resend lost → alert; 'Try again' → answer_not_saved 500 → alert again (same key, one alert at a time, never the pads' retry); 'Try again' → landed, one key", async () => {
    const firstKey = await padsLostOffline();
    setOnline(true);
    restart();
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountPads();
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(sync()?.getAttribute("role")).toBe("alert");
    expect(document.activeElement).toBe(retryButton());
    expect(padsRetry()).toBeNull();
    expect(alerts()).toHaveLength(1);

    // The card's own "Try again": the hook's resend, lost again as an honest server 500.
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) => notSaved(input.clientEventId, pads.id));
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].clientEventId).toBe(firstKey);
    const card = sync();
    expect(card, "the mark survived the hook's second resend: still the card's alert, not the pads'").toBeTruthy();
    expect(card!.dataset.attemptSync).toBe("failed");
    expect(card!.getAttribute("role")).toBe("alert");
    expect(card!.textContent).toContain(M.failedTitle);
    expect(retryButton()).toBeTruthy();
    expect(document.activeElement, "focus lands on the retry once per loss").toBe(retryButton());
    expect(padsRetry(), "never a second 'Send it again'").toBeNull();
    expect(alerts(), "one alert at a time").toHaveLength(1);
    expect(card!.dataset.receiptId).toBeUndefined();

    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) =>
      wrongVerdict(input.clientEventId, pads.id, PADS_FEEDBACK, PADS_HINT, padsIndex),
    );
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(4);
    expect(distinctKeys(), "one key across three losses and a landing").toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(alerts()).toHaveLength(0);
    expect(document.activeElement, "focus continuity: the card").toBe(sync());
    expect(text(), "the shell renders the verdict's feedback on a pads step").toContain(PADS_FEEDBACK);
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();
  });
});
