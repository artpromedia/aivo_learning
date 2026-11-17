// @vitest-environment jsdom
/**
 * D01 §1 verifier probe (round 3) — the self-retrying scene renderers versus
 * the hook's IN-FLIGHT reconnect resend (fix 3 gave them the `hostVerdict`
 * seam; these cases hunt the windows where the seam is bypassed).
 *
 * Real `LessonShellClient` over the real `useLessonSession` hook, only the
 * transport (`@/lib/api/lesson-shell`) mocked to the C04 wire shapes.
 *
 *  1. Band interface, race: a lost response is held by the ladder; the
 *     reconnect resend is ON THE WIRE; the learner picks a different tick and
 *     taps Check. `landed()` releases the held response and the hook refuses
 *     the new one as busy ("dropped") — nothing re-holds the old one. When the
 *     hook's resend lands its verdict, the ladder has nothing held, so the
 *     verdict is NOT applied: the rail still reads "Not checked yet … Send it
 *     again" beside a card that says "Saved", and the stale tap resends the
 *     SAME response under a FRESH key (one lived attempt scored twice).
 *     Expected RED until fixed.
 *  2. Code grid: the learner edits the plan while the hook's resend of it is
 *     on the wire. `discardUnverified` → `discardAttempt()` is a no-op while
 *     the hook's state is `pending`, so when that resend fails the hook still
 *     holds the abandoned plan and the NEXT reconnect resends it — the server
 *     scores work the learner walked away from. Expected RED until fixed.
 *  3. Control (GREEN): the reconnect resend landing a CREDITED verdict on the
 *     pads renders "Verified" on the card, the win line on the pads, no stale
 *     "Send it again", one key.
 *  4. A11y on a scene-owned online loss (band): the renderer's own "Send it
 *     again" IS the retry control for this state (the card renders nothing),
 *     yet it is 40px tall (`h-10`) and receives no focus — the handoff row
 *     says ≥44px with focus landing on it. Expected RED (minor).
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
import { waitFor } from "@testing-library/react";
import type { ClientLesson, Lesson, RenderProfile, Step } from "@aivo/lesson-shell";
import { STAGE_MOTION } from "@aivo/brand";
import { ALL_TUTORS_SCENES, BAND_SCENES } from "@aivo/content-pack/scenes";
import { CADENCE_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/cadence.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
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

// ---------------------------------------------------------------- fixtures

const template = CADENCE_TEMPLATES.find((tpl) => tpl.lesson.steps.some((s) => s.kind === "pads" && s.scene?.answer.kind === "echo"))!;
const padsIndex = template.lesson.steps.findIndex((s) => s.kind === "pads" && s.scene?.answer.kind === "echo");
const padsLesson: ClientLesson = projectLessonForClient(template.lesson);
const pads = padsLesson.steps[padsIndex]!;
const PATTERN = (pads.scene!.answer as { kind: "echo"; pattern: number[] }).pattern;

const CODE_SCENE = ALL_TUTORS_SCENES.find((s) => s.sceneId === "pixel-program-the-robot")!;
const BAND_SCENE = BAND_SCENES.find((s) => s.sceneId === "band-fracline")!;
function lessonWith(step: Step): ClientLesson {
  const raw: Lesson = { ...template.lesson, steps: template.lesson.steps.map((s, i) => (i === padsIndex ? step : s)) };
  return projectLessonForClient(raw);
}
const codeLesson = lessonWith(sceneToStep(CODE_SCENE, { id: "code-1", stage: "practice" }));
const bandLesson = lessonWith(sceneToStep(BAND_SCENE, { id: "band-1", stage: "practice" }));
const codeStep = codeLesson.steps[padsIndex]!;
const bandStep = bandLesson.steps[padsIndex]!;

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

function receiptFor(attemptKey: string, stepId: string, eventType: string) {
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

function wrongVerdict(attemptKey: string, stepId: string, feedback: string, revealHint: string) {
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
    nextStepIndex: padsIndex,
    replacementSteps: null,
    completed: false,
    receipt: receiptFor(attemptKey, stepId, "answer_incorrect"),
  });
}

function creditedVerdict(attemptKey: string, stepId: string, feedback: string) {
  return ok({
    result: "correct",
    feedback,
    revealHint: null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: 4,
    starsDelta: 1,
    masteryEst: 60,
    stars: 1,
    advance: true,
    nextStepIndex: padsIndex + 1,
    replacementSteps: null,
    completed: false,
    practice: null,
    receipt: receiptFor(attemptKey, stepId, "answer_correct"),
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

async function wait(ms: number) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
  await settle();
}

const S = enMessages.learner.lesson.stage.band;
const M = enMessages.learner.lesson.attemptSync;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const buttonByText = (label: string) => buttons().find((b) => b.textContent === label) ?? null;
const buttonByLabel = (label: string) => buttons().find((b) => b.getAttribute("aria-label") === label) ?? null;
const sendAgainButton = () => buttonByText(S.retrySend);

async function mount(lesson: ClientLesson, tutorSlug = "cadence") {
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: padsIndex, renderProfile: rp }));
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug={tutorSlug} />);
  });
  await settle();
  await settle();
}

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
}

/** The connectivity flip that makes the hook resend the SAME key (fix 2, R1). */
async function reconnect() {
  await act(async () => {
    setOnline(false);
  });
  await settle();
  await act(async () => {
    setOnline(true);
  });
  await settle();
  await settle();
}

// ---------------------------------------------------------------- band race

const BAND_FEEDBACK = "Not quite — that tick is 2/4.";
const BAND_HINT = "Count the hops: 1/4… 2/4… 3/4. Stop there!";

async function checkTick(label: string) {
  await act(async () => {
    buttonByLabel(label)!.click();
  });
  await act(async () => {
    buttonByText(S.check)!.click();
  });
  await settle();
  await settle();
}

describe("D01 verify-3 probe — band interface: a new answer while the hook's resend is in flight", () => {
  it("(expected RED) the held response is released, the host verdict is never applied, the stale 'Send it again' survives beside 'Saved' and resends the same response under a SECOND key", async () => {
    let release: (() => void) | null = null;
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(
        (_s: string, input: AnswerInput) =>
          new Promise((resolve) => {
            release = () => resolve(wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
          }),
      )
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
    await mount(bandLesson, "nova");
    expect(buttonByLabel("Tick 2 of 4"), "the fraction line is on stage").toBeTruthy();
    await checkTick("Tick 2 of 4");
    expect(answerCalls()).toHaveLength(1);
    expect(answerCalls()[0].response).toEqual({ sceneResponse: { value: 2 } });
    expect(sync()).toBeNull();
    expect(sendAgainButton(), "the ladder holds the lost response with its own resend").toBeTruthy();

    // The flip fires the hook's resend of the SAME key; it stays on the wire.
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(answerCalls()[0].clientEventId);
    expect(release).toBeTruthy();

    // The learner changes their mind while the resend is in flight: a different tick, Check.
    // Fix 4 (disclosed intermediate update): the interface IS locked while the host's resend is on
    // the wire (`hostPending` folded into `ladder.pending`), so the tick and Check are disabled — the
    // defect's mechanics ("not locked because the hook's send is not the ladder's") no longer hold.
    // The taps below are therefore no-ops; the finding-bearing assertions are unchanged.
    expect(buttonByLabel("Tick 3 of 4")!.disabled).toBe(true);
    await checkTick("Tick 3 of 4");
    // The hook refused it as busy ("dropped"): nothing new was sent …
    expect(answerCalls()).toHaveLength(2);

    // … and now the hook's resend lands wrong #1 for {value: 2}.
    await act(async () => {
      release!();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.textContent).toContain(M.savedRetryBody);

    // Honest outcome: the verdict the host landed for the response the ladder was holding is
    // rendered (miss #1: hint card, miss label) and no stale "Send it again" remains.
    expect(text(), "the rail still reads 'Not checked yet … Send it again' beside a card that says the answer was saved").not.toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    expect(sendAgainButton(), "a stale 'Send it again' survives the host verdict").toBeNull();
    expect(text()).toContain(BAND_HINT);
  });

  it("(expected RED) the stale tap after that race sends {value: 2} a THIRD time under a FRESH key", async () => {
    let release: (() => void) | null = null;
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(
        (_s: string, input: AnswerInput) =>
          new Promise((resolve) => {
            release = () => resolve(wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
          }),
      )
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
    await mount(bandLesson, "nova");
    await checkTick("Tick 2 of 4");
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    await checkTick("Tick 3 of 4");
    expect(answerCalls()).toHaveLength(2);
    await act(async () => {
      release!();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("saved");

    const stale = sendAgainButton();
    if (!stale) return; // fixed: nothing stale to tap
    await act(async () => {
      stale.click();
    });
    await settle();
    await settle();
    const calls = answerCalls();
    const keys = calls.map((c) => c.clientEventId);
    expect(calls[calls.length - 1].response, "the stale tap resent the very same response").toEqual({ sceneResponse: { value: 2 } });
    expect(
      new Set(keys).size,
      `one lived attempt was sent under ${new Set(keys).size} attempt keys (${keys.join(", ")}): the server scores it twice`,
    ).toBe(1);
  });
});

// ---------------------------------------------------------------- code grid: discard during the in-flight resend

const CODE_FEEDBACK = "Robo stopped one square short.";
const CODE_HINT = "Robo needs to go up and to the right. Count the squares.";
const ROBOT_WALK_MS = STAGE_MOTION.robotStepMs * 6 + 100;

async function buildAndRun(plan: Array<"up" | "down" | "left" | "right">) {
  await waitFor(() => expect(buttonByLabel("Add up step")).toBeTruthy(), { timeout: 10000 });
  for (const dir of plan) {
    await act(async () => {
      buttonByLabel(`Add ${dir} step`)!.click();
    });
  }
  await act(async () => {
    buttons().find((b) => (b.textContent ?? "").includes(S.go))!.click();
  });
}

describe("D01 verify-3 probe — code grid: 'change my answer' while the hook's resend is in flight", () => {
  it("(expected RED) discardAttempt() is ignored while the hook is `pending`; when that resend fails, the next reconnect resends the plan the learner walked away from", async () => {
    let release: (() => void) | null = null;
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = () => resolve(NETWORK);
          }),
      )
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, codeStep.id, CODE_FEEDBACK, CODE_HINT));
    await mount(codeLesson, "pixel");
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);
    expect(answerCalls()[0].response).toEqual({ sceneResponse: { plan: ["u", "r"] } });
    expect(text()).toContain(S.unverifiedOnline);

    // The flip fires the hook's resend (held on the wire) …
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(release).toBeTruthy();

    // … while the learner edits the plan: "change my answer" → discardUnverified → hook discardAttempt().
    await act(async () => {
      buttonByLabel("Add up step")!.click();
    });
    await settle();
    expect(text(), "the grid forgot the unverified plan").not.toContain(S.unverifiedOnline);

    // The in-flight resend fails.
    await act(async () => {
      release!();
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);

    // A later reconnect must NOT resend the abandoned plan: the learner discarded it.
    await reconnect();
    const calls = answerCalls();
    const extra = calls.slice(2).map((c) => `${c.clientEventId}:${JSON.stringify(c.response)}`);
    expect(
      calls.length,
      `the reconnect resent work the learner had already walked away from: ${extra.join(" | ")} (the board now holds [u, r, u])`,
    ).toBe(2);
  });
});

// ---------------------------------------------------------------- control: credited verdict via the reconnect on the pads

const padButtons = () => buttons().filter((b) => (b.getAttribute("aria-label") ?? "").endsWith(" pad"));
const PADS_WIN = "That's the beat! Boom, clap, boom.";

async function echoPattern() {
  await waitFor(() => expect(padButtons().length).toBeGreaterThan(0), { timeout: 10000 });
  for (const pad of PATTERN) {
    await act(async () => {
      padButtons()[pad]!.click();
    });
  }
  await settle();
  await settle();
}

describe("D01 verify-3 probe — control: the reconnect resend lands a CREDITED verdict on the pads", () => {
  it("(GREEN) 'Verified · counts toward mastery' on the card, the win line on the pads, no stale 'Send it again', one key", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => creditedVerdict(input.clientEventId, pads.id, PADS_WIN));
    await mount(padsLesson);
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    expect(sendAgainButton()).toBeTruthy();
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("verified");
    expect(sync()?.textContent).toContain(M.verifiedLabel);
    expect(host.querySelector('[data-testid="attempt-sync-pulse"]')?.getAttribute("aria-hidden")).toBe("true");
    expect(sendAgainButton()).toBeNull();
    expect(text()).not.toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    expect(text()).toContain(PADS_WIN);
  });
});

// ---------------------------------------------------------------- a11y of the renderer-owned retry (band)

describe("D01 verify-3 probe — a11y of the renderer-owned retry on a scene-owned online loss (band rail)", () => {
  it("(expected RED, minor) the band rail's 'Send it again' is the retry control for this state, but it is 40px tall and receives no focus", async () => {
    api.answerLessonShellStep.mockResolvedValue(NETWORK);
    await mount(bandLesson, "nova");
    await checkTick("Tick 2 of 4");
    expect(sync(), "the card renders nothing for a scene-owned loss").toBeNull();
    const retry = sendAgainButton();
    expect(retry).toBeTruthy();
    const cls = retry!.className;
    expect(
      /\b(h-11|h-12|min-h-\[44px\]|min-h-11)\b/.test(cls),
      `the retry control must be ≥44px (class list: ${cls})`,
    ).toBe(true);
    expect(document.activeElement, "focus lands on the retry control once per failure").toBe(retry);
  });
});
