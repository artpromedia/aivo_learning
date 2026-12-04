// @vitest-environment jsdom
/**
 * D01 §1 — lesson evidence sync, fix round 7 (verify-6 F1): an attempt
 * rebuilt from the C04 device record after a tab restore / app restart on a
 * SCENE-OWNED step is VISIBLE — the card presents it, because no renderer of
 * the new instance holds the snapshot it would otherwise own. Rendered by
 * the REAL `LessonShellClient` over the REAL `useLessonSession` hook with
 * only the transport (`@/lib/api/lesson-shell`) mocked to the C04 wire
 * shapes and a real device record (localStorage). The verifier's
 * `d01-learning-probe-verify6-scene-remount.test.tsx` P1b stays the
 * regression test for the finding; this file pins the mechanics:
 *
 *   1. Stage (ownership "offline"): restore still offline → the card reads
 *      "Awaiting check — Saved on this device…" (`role="status"`, no retry,
 *      no alert) with no Stage overlay and the "Offline" chip; back online
 *      the hook resends the SAME key by itself → verified from the receipt.
 *   2. Stage: after the restore the learner re-checks the SAME answer
 *      themselves while offline → the Stage holds the snapshot again, so
 *      the card yields to its overlay (ONE message, not two) and the key is
 *      still the same; the reconnect resends it once.
 *   3. Rhythm pads (ownership `true`): restore ONLINE and the hook's own
 *      resend is lost → the card's alert + focused "Try again" (the pads
 *      hold nothing to resend); "Try again" lands the verdict with ONE key.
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

// A real Stage (choice scene) step in the Nova lesson — the verify-6 probe's harness.
const novaLesson: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = novaLesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = novaLesson.steps.indexOf(guided);
const STAGE_SCENE = ALL_TUTORS_SCENES.find((s) => s.answer.kind === "choice")!;
const stageStep: ClientStep = projectStepForClient(sceneToStep(STAGE_SCENE, { id: "stage-1", stage: "show" }));
const stageLesson: Lesson = { ...novaLesson, steps: novaLesson.steps.map((s, i) => (i === guidedIndex ? (stageStep as never) : s)) };
const SCENE_WIN = STAGE_SCENE.win!;
const SCENE_QUESTION = (STAGE_SCENE.answer as { question: string }).question;

// A real rhythm-pads (echo) step in the Cadence lesson — the fix-4 harness.
const template = CADENCE_TEMPLATES.find((tpl) => tpl.lesson.steps.some((s) => s.kind === "pads" && s.scene?.answer.kind === "echo"))!;
const padsIndex = template.lesson.steps.findIndex((s) => s.kind === "pads" && s.scene?.answer.kind === "echo");
const padsLesson: ClientLesson = projectLessonForClient(template.lesson);
const pads = padsLesson.steps[padsIndex]!;
const PATTERN = (pads.scene!.answer as { kind: "echo"; pattern: number[] }).pattern;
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
const SESSION = enMessages.learner.lesson.session;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const nextButton = () => host.querySelector<HTMLButtonElement>('[data-testid="lesson-next"]');
const stageAwaiting = () => host.querySelector<HTMLElement>('[data-testid="stage-awaiting"]');
const padsRetry = () => host.querySelector<HTMLButtonElement>('[data-testid="pads-retry-send"]');
/** The W2 §8 header session chip (`@aivo/learner-ui` SessionChip: `span[role=status][data-state]`). */
const chipEl = () => host.querySelector<HTMLElement>('span[role="status"][data-state]');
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

function chip(label: string): HTMLButtonElement {
  const group = host.querySelector(`[role="group"][aria-label="${SCENE_QUESTION}"]`)!;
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

/** An offline Stage check whose response is lost, then a tab restore while still offline. */
async function stageLostOfflineThenRestore() {
  api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
  await mountStage();
  await act(async () => {
    setOnline(false);
  });
  await settle();
  await checkAnswer("5");
  // Before the restore the Stage's own overlay carries the awaiting state (the card yields).
  expect(stageAwaiting()?.dataset.stageAwaiting).toBe("unverified-offline");
  expect(sync()).toBeNull();
  const firstKey = answerCalls()[0].clientEventId;
  expect(answerCalls()).toHaveLength(1);
  restart();
  await mountStage();
  await settle();
  return firstKey;
}

describe("fix 7 / 1 — Stage (ownership 'offline'): the restored attempt is visible on the card", () => {
  it("restore still offline → 'Awaiting check — Saved on this device…' (role=status, no retry, no alert, no Stage overlay, Offline chip); online → the hook resends the SAME key → verified from the receipt", async () => {
    const firstKey = await stageLostOfflineThenRestore();
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) => correctVerdict(input.clientEventId, "stage-1", SCENE_WIN, guidedIndex + 1));

    // The card presents the restored attempt: no renderer of this instance holds the snapshot.
    const card = sync();
    expect(card, "the awaiting card is on the page after the restore").toBeTruthy();
    expect(card!.dataset.attemptSync).toBe("awaiting");
    expect(card!.dataset.attemptKey).toBe(firstKey);
    expect(card!.getAttribute("role")).toBe("status");
    expect(card!.getAttribute("aria-live")).toBe("polite");
    expect(card!.textContent).toContain(M.awaitingLabel);
    expect(card!.textContent, "offline: the device-save promise, never 'checking it now'").toContain(M.awaitingBody);
    expect(card!.textContent).not.toContain(M.awaitingRestoredBody);
    expect(card!.querySelector('[class*="animate-"]'), "static glyph, no spinner").toBeNull();
    expect(retryButton(), "no retry: the reconnect resends by itself").toBeNull();
    expect(stageAwaiting(), "the Stage holds no snapshot, so it paints no overlay — one message, not two").toBeNull();
    expect(alerts()).toHaveLength(0);
    expect(chipEl()?.dataset.state).toBe("offline");
    expect(text()).toContain(SESSION.offline);
    // Invariants: nothing sent offline, nothing claimed, the Stage's dock is still on stage.
    expect(answerCalls()).toHaveLength(1);
    expect(card!.dataset.receiptId, "no receipt, no claim").toBeUndefined();
    expect(text()).not.toContain(M.verifiedLabel);
    expect(text()).not.toContain(M.savedBody);
    expect(host.querySelector(`[role="group"][aria-label="${SCENE_QUESTION}"]`), "the learner's board is intact").toBeTruthy();

    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls(), "the hook's own resend").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(answerCalls()[1].response).toEqual(answerCalls()[0].response);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(alerts()).toHaveLength(0);
    expect(nextButton(), "the verdict advanced the shell to 'Next'").toBeTruthy();
    expect(chipEl()?.dataset.state).toBe("saved");
    expect(window.localStorage.getItem(RECORD_KEY), "the record is spent").toBeNull();
  });
});

describe("fix 7 / 2 — Stage: the learner re-checks the same answer themselves after the restore", () => {
  it("the Stage holds the snapshot again, so the card yields to its overlay (one message); the key is still the same, and the reconnect resends it once", async () => {
    const firstKey = await stageLostOfflineThenRestore();
    expect(sync()?.dataset.attemptSync).toBe("awaiting");

    // Still offline: the learner checks the SAME answer again — the Stage's own send (C04 rebinds the key).
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await checkAnswer("5");
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId, "the same work is the same attempt").toBe(firstKey);
    expect(stageAwaiting()?.dataset.stageAwaiting, "the Stage owns the offline awaiting state again").toBe("unverified-offline");
    expect(sync(), "the card yields: never two messages for one tap").toBeNull();
    expect(alerts()).toHaveLength(0);

    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) => correctVerdict(input.clientEventId, "stage-1", SCENE_WIN, guidedIndex + 1));
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].clientEventId).toBe(firstKey);
    expect(distinctKeys(), "one attempt, however many restores and re-checks").toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(stageAwaiting()).toBeNull();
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
  // RhythmPads is a next/dynamic import, like the Stage above: on a loaded
  // runner its module can land after the two settles, so wait for every pad
  // the echo pattern presses before the test touches them.
  await waitFor(() => {
    expect(padButtons().length, "the rhythm pads rendered").toBeGreaterThan(Math.max(...PATTERN));
  }, { timeout: 10000 });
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

describe("fix 7 / 3 — rhythm pads (ownership `true`): a restored attempt's lost resend is the card's alert", () => {
  it("restore ONLINE → the hook resends by itself → lost → the card's alert + focused 'Try again' (the pads hold nothing); 'Try again' lands the verdict with ONE key", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountPads();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    const firstKey = answerCalls()[0].clientEventId;
    expect(sync(), "before the restore the pads own the offline loss").toBeNull();
    expect(padsRetry()).toBeTruthy();

    // Tab restore, back ONLINE: the hook resends the remembered attempt at once, and that send is lost too.
    setOnline(true);
    restart();
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountPads();
    await settle();
    await settle();
    expect(answerCalls(), "the hook's own resend of the restored attempt").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    const card = sync();
    expect(card, "the pads hold no snapshot after the restore, so the loss is the card's").toBeTruthy();
    expect(card!.dataset.attemptSync).toBe("failed");
    expect(card!.getAttribute("role")).toBe("alert");
    expect(card!.textContent).toContain(M.failedTitle);
    expect(card!.textContent).toContain(M.failedBody);
    expect(retryButton(), "a real retry control").toBeTruthy();
    expect(/min-h-\[44px\]/.test(retryButton()!.className)).toBe(true);
    expect(document.activeElement, "focus lands on the card's retry once per loss").toBe(retryButton());
    expect(padsRetry(), "no second 'Send it again' from the pads").toBeNull();
    expect(alerts(), "one alert").toHaveLength(1);
    expect(chipEl()?.dataset.state, "the header chip reads the honest 'Saved · syncing' (fix 6), never a plain 'Saved'").toBe("saving");
    expect(text()).toContain(SESSION.syncing);
    expect(card!.dataset.receiptId).toBeUndefined();
    expect(text()).not.toContain(M.savedBody);

    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, pads.id, PADS_FEEDBACK, PADS_HINT, padsIndex));
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].clientEventId).toBe(firstKey);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync, "saved from the receipt (wrong #1 is saved, not verified)").toBe("saved");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(alerts()).toHaveLength(0);
    expect(document.activeElement, "focus continuity (fix 6): the card, not the document start").toBe(sync());
    expect(chipEl()?.dataset.state).toBe("saved");
    expect(window.localStorage.getItem(RECORD_KEY)).toBeNull();
  });
});
