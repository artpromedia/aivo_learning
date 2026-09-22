// @vitest-environment jsdom
/**
 * D01 §1 verifier probe (round 2) — the hook's reconnect resend versus a
 * scene renderer that OWNS its own retry.
 *
 * Fix 1 gave the Stage (`sceneOwnsFailure === "offline"`) a `hostVerdict`
 * seam so a verdict the HOST lands (the card's "Try again", the reconnect
 * resend) is rendered on the board and the Stage's own "Send it again"
 * disappears. The other scene renderers — rhythm pads, code grid, band
 * interfaces (`sceneOwnsFailure === true`) — have no such seam: the shell
 * card renders nothing for their lost response, they keep their own
 * "Not checked yet … Send it again" state, and since fix 2 (R1) the hook
 * resends a retryable loss by itself when connectivity flips back.
 *
 * Hunt (expected RED until fixed): rhythm pads, echo sent ONLINE, response
 * lost → the pads show "Not checked yet … Send it again". The device goes
 * offline and back online → the hook resends the SAME key → the server
 * scores it (wrong #1, no advance) → the card reads "Saved · have another
 * go" and the shell's feedback banner shows the verdict, but the pads still
 * read "Not checked yet … Send it again" with the button live. The learner
 * taps it → the pads resend the SAME echo → the hook minted a FRESH key on
 * the earlier success → the server scores the same lived attempt a second
 * time (wrong #2 → an unearned solve-together, two wrong rows for one echo).
 * The handoff rule is "never double-counts an attempt".
 *
 * Control (GREEN): the pads' OWN "Send it again" (no reconnect) resends the
 * same key, renders the verdict and drops the retry — the renderer-owned
 * recovery path is sound on its own.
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
import type { ClientLesson, RenderProfile } from "@aivo/lesson-shell";
import { CADENCE_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/cadence.js";
import { projectLessonForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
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

/** The Cadence lesson with a rhythm-pads (echo) step, projected for the wire and opened on that step. */
const template = CADENCE_TEMPLATES.find((tpl) => tpl.lesson.steps.some((s) => s.kind === "pads" && s.scene?.answer.kind === "echo"))!;
const lesson: ClientLesson = projectLessonForClient(template.lesson);
const padsIndex = lesson.steps.findIndex((s) => s.kind === "pads" && s.scene?.answer.kind === "echo");
const pads = lesson.steps[padsIndex]!;
const PATTERN = (pads.scene!.answer as { kind: "echo"; pattern: number[] }).pattern;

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
const WRONG_FEEDBACK = "Almost — listen for boom on 1 and clap on 3.";

function receiptFor(attemptKey: string, eventType: string) {
  return {
    kind: "lesson_shell_step" as const,
    receiptId: `row-${attemptKey}`,
    lessonSessionId: "sess-1",
    stepId: pads.id,
    attemptKey,
    clientEventId: `${attemptKey}:verdict`,
    eventType,
    recordedAt: "2026-09-22T00:00:00.000Z",
  };
}

/** A wrong #1 verdict the server committed for this echo: no advance, receipt present. */
function wrongVerdict(attemptKey: string) {
  return ok({
    result: "incorrect",
    feedback: WRONG_FEEDBACK,
    revealHint: "Start with the drum on count 1.",
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 0,
    starsDelta: 0,
    masteryEst: 50,
    stars: 0,
    advance: false,
    nextStepIndex: padsIndex,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, "answer_incorrect"),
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
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  api.answerLessonShellStep.mockReset();
  api.listLessonShellTutors.mockResolvedValue(ok({ tutors: [], homework: null }));
  api.sendLessonShellEventDurable.mockResolvedValue(ok({}));
  api.flushLessonShellEventOutbox.mockResolvedValue(undefined);
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: padsIndex, renderProfile: rp }));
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

const S = enMessages.learner.lesson.stage.band;
const M = enMessages.learner.lesson.attemptSync;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const padButtons = () => [...host.querySelectorAll<HTMLButtonElement>("button")].filter((b) => (b.getAttribute("aria-label") ?? "").endsWith(" pad"));
const sendAgainButton = () => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === S.retrySend) ?? null;

async function mount() {
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="cadence" />);
  });
  await settle();
  await settle();
  expect(padButtons().length, "the rhythm pads are on stage").toBeGreaterThanOrEqual(Math.max(...PATTERN) + 1);
}

/** Echo the beat back in order — the last tap submits the raw echo (C03: the server grades). */
async function echoPattern() {
  for (const pad of PATTERN) {
    await act(async () => {
      padButtons()[pad]!.click();
    });
  }
  await settle();
  await settle();
}

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
}

describe("D01 learning probe — scene-owned retry vs the hook's reconnect resend (rhythm pads)", () => {
  it("control (GREEN): the pads' own 'Send it again' resends the SAME key, renders the verdict and drops its retry", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId));
    await mount();
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    // The renderer owns the loss: its own unverified state + resend; the shell card renders nothing.
    // Fix 3: an ONLINE loss reads the online copy ("we couldn't sync it … when you're ready"), never
    // "when you're back online" (this assertion was updated from `S.unverified`, disclosed in fix-3).
    expect(text()).toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    expect(sendAgainButton()).toBeTruthy();
    expect(sync()).toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();

    await act(async () => {
      sendAgainButton()!.click();
    });
    await settle();
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(calls[1].response).toEqual(calls[0].response);
    // The pads rendered the verdict the resend landed and the retry is gone.
    expect(sendAgainButton()).toBeNull();
    expect(text()).not.toContain(S.unverified);
    expect(text()).not.toContain(S.unverifiedOnline);
    expect(sync()?.dataset.attemptSync).toBe("saved");
  });

  /** Online loss on the pads, then the connectivity flip that makes the hook resend the SAME key (fix 2, R1). */
  async function loseThenReconnect() {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId));
    await mount();
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    expect(sendAgainButton()).toBeTruthy();
    expect(sync()).toBeNull();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    const afterReconnect = answerCalls();
    expect(afterReconnect, "the reconnect resent the lost echo").toHaveLength(2);
    expect(afterReconnect[1].clientEventId).toBe(afterReconnect[0].clientEventId);
    // The card and the shell's feedback banner now carry the server's verdict.
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.textContent).toContain(M.savedRetryBody);
    expect(text()).toContain(WRONG_FEEDBACK);
  }

  it("reconnect (expected RED, copy): the hook's resend lands wrong #1 and the card says saved, but the pads still read 'Not checked yet … Send it again' with the button live", async () => {
    await loseThenReconnect();
    // The renderer that owns the failure never learned the verdict landed: it must not still claim the
    // echo is unchecked, nor keep offering a resend of work the server already scored.
    expect(
      text(),
      "the pads still read 'Not checked yet … Send it again' next to a card that says the answer was saved",
    ).not.toContain(S.unverified);
    expect(text()).not.toContain(S.unverifiedOnline);
    expect(sendAgainButton(), "the pads' 'Send it again' is still live after the verdict landed").toBeNull();
  });

  it("reconnect (expected RED, double count): a tap on the stale 'Send it again' scores the SAME echo under a SECOND attempt key", async () => {
    await loseThenReconnect();
    const stale = sendAgainButton();
    if (!stale) return; // fixed: nothing stale to tap
    await act(async () => {
      stale.click();
    });
    await settle();
    await settle();
    const calls = answerCalls();
    const keys = calls.map((c) => c.clientEventId);
    expect(calls[calls.length - 1].response, "the tap resent the very same echo").toEqual(calls[0].response);
    expect(
      new Set(keys).size,
      `one lived attempt was sent under ${new Set(keys).size} attempt keys (${keys.join(", ")}): the server scores it twice`,
    ).toBe(1);
  });
});
