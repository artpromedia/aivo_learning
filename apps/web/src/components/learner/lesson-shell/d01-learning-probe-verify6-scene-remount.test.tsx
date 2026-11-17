// @vitest-environment jsdom
/**
 * D01 §1 — design verification round 6 probe (verifier-authored; kept as a
 * regression test). Real `LessonShellClient` + real `useLessonSession`,
 * transport mocked to the C04 shapes, real device record (localStorage).
 *
 *  P1  A Stage (scene-owned "offline" ownership) step: offline check →
 *      the Stage's own overlay is the awaiting state → tab restore (still
 *      offline) → the hook re-presents the attempt as `awaiting` (fix 6)
 *      but the Stage holds no snapshot and the card yields to the scene —
 *      this case RECORDS what the learner can see, and PINS the invariants
 *      that must hold whatever is visible: nothing is sent while offline,
 *      nothing is claimed, no alert; back online the hook resends the SAME
 *      key by itself, ONE distinct key, the card ends "verified" only from
 *      the receipt.
 *  P1b (verify-6 F1, minor — RED until fix 7, GREEN since) after that restore
 *      the awaiting state must be VISIBLE somewhere (card or scene); before
 *      fix 7 the card yielded to the scene and the scene held no snapshot,
 *      so the learner saw a silent fresh board while the hook waited. Fix 7
 *      marks the hydrated attempt `restored` and the card presents it
 *      whatever the scene's ownership (no renderer can own a snapshot it
 *      never made); the assertion is unchanged, the card's copy is now
 *      asserted too (disclosed in D01-learning-fix-7.md).
 *  P2  Double activation of "Try again" (keyboard repeat / double tap):
 *      exactly ONE resend goes out (the hook's busy guard), same key.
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

function correctVerdict(attemptKey: string, stepId: string, feedback: string) {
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
    nextStepIndex: guidedIndex + 1,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, "answer_correct", stepId),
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
const alerts = () => [...host.querySelectorAll<HTMLElement>('[role="alert"]')];
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const choiceButton = (index: number) => buttons().find((b) => (b.textContent ?? "").includes(guided.choices![index].t)) ?? null;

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

async function mountMcq() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: guidedIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choiceButton(CORRECT_CHOICE), "the guided step is on stage").toBeTruthy();
}

describe("verify-6 probe — P1: a scene-owned (Stage) attempt across a tab restore", () => {
  it("offline check → Stage overlay awaiting → restore offline → nothing sent, nothing claimed, no alert; online → the hook resends the SAME key by itself; one key; verified only from the receipt", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountStage();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await checkAnswer("5");
    // Before the restore: the Stage's own overlay carries the awaiting state (card yields).
    expect(stageAwaiting()?.dataset.stageAwaiting).toBe("unverified-offline");
    expect(sync()).toBeNull();
    expect(alerts()).toHaveLength(0);
    const firstKey = answerCalls()[0].clientEventId;
    expect(answerCalls()).toHaveLength(1);

    // Tab restore, still offline: fresh hook instance, same device record.
    await act(async () => {
      root.unmount();
    });
    root = createRoot(host);
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) => correctVerdict(input.clientEventId, "stage-1", SCENE_WIN));
    await mountStage();
    await settle();
    // Invariants whatever is visible: nothing sent offline, nothing claimed, no alert.
    // (Fix 7: the card now presents the restored attempt as "Awaiting check — Saved on
    // this device…", the handoff's own awaiting copy, so "nothing claimed" is asserted
    // on the card's tone and the saved / verified claims themselves, not on the bare
    // word "Saved" — disclosed in D01-learning-fix-7.md.)
    expect(answerCalls(), "offline: nothing is sent by the restored instance").toHaveLength(1);
    expect(sync()?.dataset.attemptSync ?? null).not.toBe("saved");
    expect(sync()?.dataset.attemptSync ?? null).not.toBe("verified");
    expect(sync()?.dataset.receiptId).toBeUndefined();
    expect(text()).not.toContain(M.verifiedLabel);
    expect(text()).not.toContain(M.savedBody);
    expect(alerts()).toHaveLength(0);

    // Back online: the hook resends the SAME key by itself (no tap), one attempt, verified from the receipt.
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls(), "the hook's own resend of the remembered attempt").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(answerCalls()[1].response).toEqual(answerCalls()[0].response);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(alerts()).toHaveLength(0);
    expect(nextButton(), "the verdict advanced the shell to 'Next'").toBeTruthy();
    expect(window.localStorage.getItem(pendingAttemptStorageKey("l1")), "the record is spent").toBeNull();
  });
});

describe("verify-6 probe — P1b (verify-6 F1, minor; RED until fix 7): the awaiting state is VISIBLE after a restore on a scene-owned step", () => {
  it("restore (still offline) on a Stage step: the learner can see 'Awaiting check' / 'Saved on this device' somewhere — the card or the scene — not a silent fresh board", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountStage();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await checkAnswer("5");
    expect(stageAwaiting()?.dataset.stageAwaiting).toBe("unverified-offline");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(host);
    await mountStage();
    await settle();
    // The hook re-presents the attempt as `awaiting` (fix 6); before fix 7, on a
    // scene-owned step the card yielded to the scene (`sceneOwnsFailure`) while the
    // scene held no snapshot after a remount — so nothing on the page said the work
    // was waiting. The handoff's "Awaiting verification" row must be visible here.
    const cardTone = sync()?.dataset.attemptSync ?? null;
    const overlay = stageAwaiting()?.dataset.stageAwaiting ?? null;
    const awaitingCopyVisible = text().includes(M.awaitingLabel) || text().includes(S.unverified);
    expect(
      { cardTone, overlay, awaitingCopyVisible },
      "RED before fix 7: no awaiting indication after a scene-owned restore",
    ).toSatisfy((v: { cardTone: string | null; overlay: string | null; awaitingCopyVisible: boolean }) => v.cardTone === "awaiting" || v.overlay !== null || v.awaitingCopyVisible);
    // Fix 7: it is the CARD that presents the restored attempt (the scene holds nothing),
    // with the handoff's copy, as a polite status, no retry, no alert.
    expect(cardTone).toBe("awaiting");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(sync()?.textContent).toContain(M.awaitingLabel);
    expect(sync()?.textContent).toContain(M.awaitingBody);
    expect(retryButton()).toBeNull();
    expect(overlay).toBeNull();
    expect(answerCalls()).toHaveLength(1);
    expect(alerts()).toHaveLength(0);
  });
});

describe("verify-6 probe — P2: double activation of 'Try again' is ONE resend", () => {
  it("two activations in one tick → the busy guard refuses the second: exactly one resend, same key, then verified", async () => {
    let release: (() => void) | null = null;
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(
        (_s: string, input: AnswerInput) =>
          new Promise((resolve) => {
            release = () => resolve(correctVerdict(input.clientEventId, guided.id, "Yes!"));
          }),
      );
    await mountMcq();
    await act(async () => {
      choiceButton(CORRECT_CHOICE)!.click();
    });
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(document.activeElement).toBe(retryButton());
    expect(retryButton()!.getBoundingClientRect === undefined ? true : /min-h-\[44px\]/.test(retryButton()!.className)).toBe(true);
    const firstKey = answerCalls()[0].clientEventId;

    await act(async () => {
      retryButton()!.click();
      retryButton()!.click();
    });
    await settle();
    expect(answerCalls(), "one resend for two activations").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(sync(), "pending renders nothing").toBeNull();
    expect(alerts()).toHaveLength(0);

    await act(async () => {
      release!();
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(alerts()).toHaveLength(0);
  });
});
