// @vitest-environment jsdom
/**
 * D01 §1 verifier probe (lesson evidence sync, contract C04) — the REAL
 * `LessonShellClient` over the REAL `useLessonSession` hook with only the
 * transport (`@/lib/api/lesson-shell`) mocked to the C04 answer route's
 * shapes. Same harness as `AttemptSyncStates.test.tsx`.
 *
 * Hunts:
 *  F1 (expected RED until fixed) — a DEFINITIVE server refusal (404 session
 *     gone, 403 authority ended) is rendered as the "retryable sync failure"
 *     state: "Your work is safe — we couldn't sync it" + a "Try again" that
 *     resends the SAME key into the same refusal. The mapper computes
 *     `retryable` for exactly this distinction and the presentation ignores
 *     it; for the web-local envelope shape (`code: "NOT_FOUND"`, no status
 *     prefix) the mapper cannot even derive it.
 *  F3 (expected RED until fixed) — a guided-practice pass (C03: the step
 *     the explainer narrated as a worked example; `StepOutcome.practice =
 *     "guided"`, "scaffolded work: counted, never credited", no mastery
 *     fold) still answers `result: "correct"`, `masteryDelta > 0` and an
 *     `answer_correct` receipt (learning-svc `lesson-shell-worked-example-
 *     practice.test.ts` lines 179–185), and the AnswerResponse carries no
 *     practice / credited field — so the card says "Verified · counts
 *     toward mastery" for work the server classifies as NOT independent.
 *  G1..G3 (expected GREEN, kept as regression) — no double submission from
 *     a double activation of "Try again"; a second consecutive failure keeps
 *     the same key and re-focuses the retry with one alert; a spent key
 *     (409 idempotency_key_reused) is never resent — the next send is a
 *     fresh key (C04 rebind).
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
import type { Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import enMessages from "../../../../messages/en.json";
import { answerFailureRetryable, attemptSyncFromVerdict } from "@/lib/lesson-shell/attemptSync";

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
/** learning-svc via the BFF: bare `{error}` body → `SVC_<status>` + details. */
const BFF_404 = {
  status: "error" as const,
  error: { code: "SVC_404", message: "Session not found", ref: "AIVO-LESSON-404", details: { error: "Session not found" } },
};
const BFF_403 = {
  status: "error" as const,
  error: { code: "SVC_403", message: "forbidden", ref: "AIVO-LESSON-403", details: { error: "forbidden" } },
};
/** web-local runtime: the envelope is returned verbatim (no status prefix). */
const LOCAL_404 = {
  status: "error" as const,
  error: { code: "NOT_FOUND", message: "Session not found", ref: "AIVO-LESSON-NOT_FOUND" },
};
const REUSED = (attemptKey: string) => ({
  status: "error" as const,
  error: {
    code: "SVC_409",
    message: "idempotency_key_reused",
    ref: "AIVO-LESSON-409",
    details: { error: "idempotency_key_reused", attemptKey, stepId: guided.id },
  },
});

function receiptFor(attemptKey: string, eventType: string) {
  return {
    kind: "lesson_shell_step" as const,
    receiptId: `row-${attemptKey}`,
    lessonSessionId: "sess-1",
    stepId: guided.id,
    attemptKey,
    clientEventId: `${attemptKey}:verdict`,
    eventType,
    recordedAt: "2026-09-22T00:00:00.000Z",
  };
}

function verdict(result: "correct" | "incorrect", attemptKey: string, opts: { replayed?: boolean } = {}) {
  return ok({
    result,
    feedback: result === "correct" ? "Yes — 3 shaded pieces is more than 2." : "Count the shaded pieces again.",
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
    receipt: receiptFor(attemptKey, result === "correct" ? "answer_correct" : "answer_incorrect"),
    ...(opts.replayed ? { replayed: true } : {}),
  });
}

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown> };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.answerLessonShellStep.mockReset();
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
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

async function mount() {
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choiceButton(CORRECT_CHOICE), "the guided step is on stage").toBeTruthy();
}

function choiceButton(index: number): HTMLButtonElement | null {
  const label = guided.choices![index].t;
  return (
    ([...host.querySelectorAll("button")] as HTMLButtonElement[]).find((b) => (b.textContent ?? "").includes(label)) ?? null
  );
}

async function pick(index: number) {
  await act(async () => {
    choiceButton(index)!.click();
  });
  await settle();
}

const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const M = enMessages.learner.lesson.attemptSync;
const text = () => host.textContent ?? "";

describe("D01 learning probe — F1: a definitive refusal must not wear the retryable-failure state", () => {
  it("404 (session gone, BFF shape): no 'Your work is safe' + same-key 'Try again' into the same refusal", async () => {
    api.answerLessonShellStep.mockResolvedValue(BFF_404);
    await mount();
    await pick(CORRECT_CHOICE);
    // The mapper itself classifies this as NOT retryable …
    expect(answerFailureRetryable(BFF_404.error)).toBe(false);
    // … but the presentation renders the retryable state anyway.
    expect(sync()?.dataset.attemptSync, "F1: a 404 is presented as the retryable sync failure").not.toBe("failed");
    expect(text(), "F1: 'Your work is safe' claimed on a session the server no longer has").not.toContain(M.failedTitle);
    expect(retryButton(), "F1: a 'Try again' that resends the same key into the same 404").toBeNull();
  });

  it("403 (authority ended, BFF shape): the same — the learner is not offered an endless same-key retry", async () => {
    api.answerLessonShellStep.mockResolvedValue(BFF_403);
    await mount();
    await pick(CORRECT_CHOICE);
    expect(answerFailureRetryable(BFF_403.error)).toBe(false);
    expect(sync()?.dataset.attemptSync).not.toBe("failed");
    expect(retryButton()).toBeNull();
    // Evidence of the loop the current UI offers: if a retry IS rendered it goes out with the SAME key.
    if (retryButton()) {
      await act(async () => {
        retryButton()!.click();
      });
      await settle();
      const calls = answerCalls();
      expect(calls).toHaveLength(2);
      expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    }
  });

  it("web-local envelope 404 (`code: NOT_FOUND`): the mapper cannot even tell it is definitive", () => {
    expect(answerFailureRetryable(LOCAL_404.error), "F1: a web-local 4xx envelope reads as retryable").toBe(false);
  });
});

describe("D01 learning probe — G: no duplicate attempt from the recovery path", () => {
  it("G1: a double activation of 'Try again' sends ONE resend with the SAME key (busy guard)", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId, { replayed: true }));
    await mount();
    await pick(CORRECT_CHOICE);
    const retry = retryButton()!;
    expect(retry).toBeTruthy();
    await act(async () => {
      retry.click();
      retry.click();
    });
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.dataset.replayed).toBe("true");
  });

  it("G2: a second consecutive loss keeps the same key, re-focuses the retry, and there is still exactly one alert", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("incorrect", input.clientEventId));
    await mount();
    await pick(CORRECT_CHOICE);
    expect(document.activeElement).toBe(retryButton());
    // Move focus away, then retry: the second failure must bring focus back.
    (document.body as HTMLElement).focus();
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(document.activeElement).toBe(retryButton());
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    const keys = answerCalls().map((c) => c.clientEventId);
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.dataset.receiptId).toBe(`row-${keys[0]}`);
  });

  it("G3: a spent key (409 idempotency_key_reused) is never resent — the next send is a fresh key", async () => {
    api.answerLessonShellStep
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => REUSED(input.clientEventId))
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId));
    await mount();
    await pick(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("failed");
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    const keys = answerCalls().map((c) => c.clientEventId);
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
    expect(sync()?.dataset.attemptSync).toBe("verified");
  });
});

describe("D01 learning probe — F3: a guided-practice pass must not read 'counts toward mastery'", () => {
  it("the verdict of a narrated worked-example step (C03 practice='guided') is credited by the mapper because the wire carries no practice/credited field", () => {
    // Exactly what learning-svc returns for the narrated step: correct, masteryDelta>0, answer_correct receipt.
    const guidedPass = {
      result: "correct",
      masteryDelta: 8,
      advance: true,
      receipt: { receiptId: "row-1", stepId: "n5", attemptKey: "k-1", eventType: "answer_correct", recordedAt: "t" },
      // The server-side classification the summary/mastery fold honour — absent from AnswerResponse today.
      practice: "guided",
    };
    const state = attemptSyncFromVerdict(guidedPass as never, { attemptKey: "k-1", stepId: "n5", retries: 0 });
    expect(state?.phase).toBe("committed");
    expect(
      state && state.phase === "committed" ? state.credited : null,
      "F3: guided practice (never credited server-side) is presented as verified mastery",
    ).toBe(false);
  });
});
