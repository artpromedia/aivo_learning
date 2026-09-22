// @vitest-environment jsdom
/**
 * D01 §1 — verify-5 probe (kept as a regression test): the "never
 * double-counts" rule across a REMOUNT of the shell while an attempt is
 * awaiting verification. Real `LessonShellClient` + real `useLessonSession`,
 * transport mocked to the C04 shapes, real device record (localStorage).
 *
 * Offline tap → "Awaiting check" → the tab is restored (a fresh hook instance
 * on the same device) → the C04 device record (which since fix 6 also
 * carries the input mode + hints used) re-presents the attempt as "Awaiting
 * check" and, once the device is back online, the hook resends the SAME key
 * by itself — the learner taps nothing; the server replays/commits ONE
 * attempt and the card ends "verified" with one distinct key. (Fix 6 —
 * D01-learning-fix-6.md — closed the limit this probe originally documented
 * and did not assert: the new instance now re-presents the awaiting card and
 * auto-resends on reconnect. The probe's second half was updated by the fix
 * agent to the fixed behaviour, disclosed there; every finding-bearing
 * assertion — one distinct key, verified with role=status, the original
 * receipt id, never a second alert — is verbatim.)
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

function correctVerdict(attemptKey: string) {
  return ok({
    result: "correct",
    feedback: "Yes! Halves are bigger pieces than thirds.",
    revealHint: null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 10,
    starsDelta: 1,
    masteryEst: 60,
    stars: 1,
    advance: true,
    nextStepIndex: mcqIndex + 1,
    replacementSteps: null,
    completed: false,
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
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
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

describe("verify-5 probe — an awaiting attempt survives a remount as ONE attempt key", () => {
  it("offline tap → awaiting → tab restore → still 'Awaiting check' → back online the hook resends the SAME key itself and ends verified; one distinct key, never a second alert", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountMcq();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await act(async () => {
      choiceButton(CORRECT_CHOICE)!.click();
    });
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("awaiting");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(text()).toContain(M.awaitingBody);
    expect(alerts()).toHaveLength(0);
    const firstKey = answerCalls()[0].clientEventId;

    // Tab restore: a fresh hook instance on the same device (the C04 record survives in localStorage).
    await act(async () => {
      root.unmount();
    });
    root = createRoot(host);
    // Fix 6: the verdict the resend will land is queued BEFORE the restore —
    // the hook itself resends once the device is back online.
    api.answerLessonShellStep.mockImplementationOnce(async (_s: string, input: AnswerInput) => correctVerdict(input.clientEventId));
    await mountMcq();
    // Still offline after the restore: the attempt is re-presented as awaiting
    // (nothing claimed, nothing announced, nothing sent) and the work is on stage.
    expect(sync()?.dataset.attemptSync, "fix 6: the remembered attempt is re-presented as awaiting").toBe("awaiting");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(text()).toContain(M.awaitingBody);
    expect(answerCalls()).toHaveLength(1);
    expect(choiceButton(CORRECT_CHOICE)).toBeTruthy();
    expect(alerts()).toHaveLength(0);
    expect(text()).not.toContain(M.verifiedLabel);

    // Back online → the hook resends the SAME attempt key by itself (no tap) → one attempt, verified.
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls(), "the reconnect resend, not a re-tap").toHaveLength(2);
    expect(answerCalls().at(-1)!.clientEventId).toBe(firstKey);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.getAttribute("role")).toBe("status");
    expect(sync()?.getAttribute("aria-live")).toBe("polite");
    expect(sync()?.dataset.receiptId).toBe(`row-${firstKey}`);
    expect(alerts()).toHaveLength(0);
  });
});
