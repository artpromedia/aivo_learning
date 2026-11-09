// @vitest-environment jsdom
/**
 * D01 §1 — lesson evidence sync, fix round 6 (verify-5 F1 / F2 / F3),
 * rendered by the REAL `LessonShellClient` over the REAL `useLessonSession`
 * hook with only the transport (`@/lib/api/lesson-shell`) mocked to the C04
 * wire shapes and the real device record (localStorage).
 *
 *   F1  focus continuity after a recovery: when the focused "Try again"
 *       leaves the DOM because the resend landed, keyboard / switch focus
 *       moves onto the card (script-focusable, never a Tab stop) from which
 *       Tab reaches "Next" — never to the document start. Only when focus
 *       really was dropped: a learner who moved elsewhere is not pulled
 *       back, and a passive flow (an offline tap confirmed on reconnect)
 *       moves nothing.
 *   F2  the header session chip never reads a plain "✓ Saved" beside an
 *       attempt the server has not confirmed: while the attempt is awaiting,
 *       a retryable loss, or its resend on the wire, the chip is the honest
 *       "✓ Saved · syncing"; a landed receipt returns it to "✓ Saved"; a
 *       definitive refusal is not "syncing" (the card's alert carries it).
 *   F3  a tab restored ONLINE resends the remembered attempt at once (the
 *       verifier's probe covers the offline restore + reconnect): a verdict
 *       the server had already committed replays as "already saved", one
 *       key, zero alerts, chip back to "✓ Saved".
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
import type { Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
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
const mcq = novaLesson.steps.find((s): s is Step => s.kind === "mcq" && s.stage === "practice")!;
const mcqIndex = novaLesson.steps.indexOf(mcq);
const CORRECT_CHOICE = mcq.choices!.findIndex((c) => c.correct);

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
// learning-svc through the BFF: the session is gone for good (definitive).
const BFF_404 = {
  status: "error" as const,
  error: { code: "SVC_404", message: "Not found", ref: "AIVO-LESSON-404", details: { error: "session_not_found" } },
};

/** A correct, credited verdict; `replayed` = the server re-served the receipt it had already committed (no fresh credit). */
function correctVerdict(attemptKey: string, replayed = false) {
  return ok({
    result: "correct",
    feedback: "Yes! Halves are bigger pieces than thirds.",
    revealHint: null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: replayed ? 0 : 10,
    starsDelta: 1,
    masteryEst: 60,
    stars: 1,
    advance: true,
    nextStepIndex: mcqIndex + 1,
    replacementSteps: null,
    completed: false,
    replayed,
    receipt: {
      kind: "lesson_shell_step" as const,
      receiptId: `row-${attemptKey}`,
      lessonSessionId: "sess-1",
      stepId: mcq.id,
      attemptKey,
      clientEventId: `${attemptKey}:verdict`,
      eventType: "answer_correct",
      recordedAt: "2026-09-22T00:00:00.000Z",
    },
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

const M = enMessages.learner.lesson.attemptSync;
const SESSION = enMessages.learner.lesson.session;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const nextButton = () => host.querySelector<HTMLButtonElement>('[data-testid="lesson-next"]');
/** The W2 §8 header session chip (`@aivo/learner-ui` SessionChip: `span[role=status][data-state]`). */
const chip = () => host.querySelector<HTMLElement>('span[role="status"][data-state]');
const alerts = () => [...host.querySelectorAll<HTMLElement>('[role="alert"]')];
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const choiceButton = (index: number) => buttons().find((b) => (b.textContent ?? "").includes(mcq.choices![index].t)) ?? null;

async function mountMcq() {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson: novaLesson, stepIndex: mcqIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choiceButton(CORRECT_CHOICE), "the mcq step is on stage").toBeTruthy();
}

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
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

/** Keyboard activation: focus lands on the control before it is activated. */
async function pressChoice(index: number) {
  await act(async () => {
    const button = choiceButton(index)!;
    button.focus();
    button.click();
  });
  await settle();
}

// ---------------------------------------------------------------- F1: focus continuity after a recovery

describe("fix 6 / F1 — focus after a recovery lands on the card, never on the document start", () => {
  it("'Try again' lands the verdict → the focused retry unmounts → focus moves to the card (script-focusable, not a Tab stop) and Tab reaches 'Next'", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(async (_s: string, input: AnswerInput) => correctVerdict(input.clientEventId));
    await mountMcq();
    await pressChoice(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(document.activeElement, "the failure focuses its retry (unchanged)").toBe(retryButton());

    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(alerts()).toHaveLength(0);
    expect(distinctKeys()).toBe(1);
    // The recovery's focus did not fall to the document start: it is on the card.
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(sync());
    expect(sync()!.tabIndex, "focusable by script only — never a Tab stop of its own").toBe(-1);
    // From the card, Tab reaches the shell's Next control (it follows the card in the DOM).
    const next = nextButton();
    expect(next, "the verdict advanced the shell to 'Next'").toBeTruthy();
    expect(next!.disabled).toBe(false);
    expect(sync()!.compareDocumentPosition(next!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("a passive flow moves nothing: an offline tap confirmed on reconnect keeps focus where the learner left it", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(async (_s: string, input: AnswerInput) => correctVerdict(input.clientEventId));
    await mountMcq();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await pressChoice(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("awaiting");
    const whereTheLearnerWas = document.activeElement;
    expect(whereTheLearnerWas).toBe(choiceButton(CORRECT_CHOICE));

    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(distinctKeys()).toBe(1);
    // No recovery control ever held focus: the card does not take it.
    expect(document.activeElement).not.toBe(sync());
    expect(document.activeElement).toBe(whereTheLearnerWas);
  });

  it("a learner who moved on before the verdict landed is not pulled back to the card", async () => {
    const held = heldAnswer((input) => correctVerdict(input.clientEventId));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountMcq();
    await pressChoice(CORRECT_CHOICE);
    expect(document.activeElement).toBe(retryButton());

    // The retry goes out (a pointer click leaves focus where it is), and the
    // learner tabs on to another control while the send is on the wire.
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    expect(sync(), "pending renders nothing").toBeNull();
    const elsewhere = buttons().find((b) => !b.disabled && b !== retryButton())!;
    await act(async () => {
      elsewhere.focus();
    });
    expect(document.activeElement).toBe(elsewhere);

    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(document.activeElement, "focus was not dropped, so it is not moved").toBe(elsewhere);
  });
});

// ---------------------------------------------------------------- F2: the header chip beside an unsynced attempt

describe("fix 6 / F2 — the header session chip never reads a plain '✓ Saved' beside an unsynced attempt", () => {
  it("reads '✓ Saved · syncing' while the attempt is a retryable loss and while its resend is on the wire, and '✓ Saved' again once the receipt lands", async () => {
    const held = heldAnswer((input) => correctVerdict(input.clientEventId));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountMcq();
    expect(chip()?.dataset.state).toBe("saved");
    expect(chip()?.textContent).toBe(SESSION.saved);

    await pressChoice(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(text()).toContain(M.failedTitle);
    // Both on one screen: the card says "we couldn't sync it", the chip agrees.
    expect(chip()?.dataset.state, "the honest 'saving' treatment").toBe("saving");
    expect(chip()?.textContent).toBe(SESSION.syncing);
    expect(chip()?.textContent).not.toBe(SESSION.saved);

    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    expect(sync(), "pending renders nothing").toBeNull();
    expect(chip()?.dataset.state, "the resend on the wire is still unsynced work").toBe("saving");
    expect(chip()?.textContent).toBe(SESSION.syncing);

    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(chip()?.dataset.state).toBe("saved");
    expect(chip()?.textContent).toBe(SESSION.saved);
    expect(distinctKeys()).toBe(1);
  });

  it("offline wins the chip as before; back online the awaiting attempt's resend keeps the chip 'syncing' until the receipt lands", async () => {
    const held = heldAnswer((input) => correctVerdict(input.clientEventId));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountMcq();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await pressChoice(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("awaiting");
    expect(chip()?.dataset.state).toBe("offline");

    await act(async () => {
      setOnline(true);
    });
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(sync(), "the reconnect resend is on the wire").toBeNull();
    expect(chip()?.dataset.state).toBe("saving");
    expect(chip()?.textContent).toBe(SESSION.syncing);

    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(chip()?.dataset.state).toBe("saved");
  });

  it("a definitive refusal is not 'syncing': the chip keeps the durable-log truth beside the unavailable card's alert", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(BFF_404);
    await mountMcq();
    await pressChoice(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("unavailable");
    expect(alerts()).toHaveLength(1);
    expect(retryButton()).toBeNull();
    expect(chip()?.dataset.state).toBe("saved");
    expect(chip()?.textContent).toBe(SESSION.saved);
  });
});

// ---------------------------------------------------------------- F3: a tab restored online

describe("fix 6 / F3 — a tab restored ONLINE resends the remembered attempt at once", () => {
  it("offline tap → awaiting → restore while online → the hook resends the SAME key without a tap; the server's replay reads 'already saved', zero alerts, chip '✓ Saved'", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountMcq();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await pressChoice(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("awaiting");
    const firstKey = answerCalls()[0].clientEventId;

    // The tab is closed and restored later, with the network back (no
    // `online` event fires — the fresh instance simply mounts online).
    await act(async () => {
      root.unmount();
    });
    root = createRoot(host);
    onLine = true;
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) => correctVerdict(input.clientEventId, true));
    await mountMcq();
    await settle();
    expect(answerCalls(), "the remembered attempt was resent by the hook itself").toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(firstKey);
    expect(answerCalls()[1].response).toEqual(answerCalls()[0].response);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.replayed).toBe("true");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(text()).toContain(M.savedReplayedBody);
    expect(alerts()).toHaveLength(0);
    expect(chip()?.dataset.state).toBe("saved");
    expect(window.localStorage.getItem(pendingAttemptStorageKey("l1")), "the record is spent").toBeNull();
  });
});
