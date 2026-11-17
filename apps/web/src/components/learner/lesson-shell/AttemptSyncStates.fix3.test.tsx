// @vitest-environment jsdom
/**
 * D01 §1 — lesson evidence sync, fix round 3 (verify-2 F1): the self-retrying
 * scene renderers (rhythm pads, code grid, band interfaces —
 * `sceneOwnsFailure === true`) now get the seam the Stage received in fix 1,
 * rendered by the REAL `LessonShellClient` over the REAL `useLessonSession`
 * hook, with only the transport (`@/lib/api/lesson-shell`) mocked to answer
 * the C04 wire shapes.
 *
 * Pins:
 *   - copy: an ONLINE loss reads "we couldn't sync it … when you're ready"
 *     (`stage.band.unverifiedOnline`), an OFFLINE loss "when you're back
 *     online" (`stage.band.unverified`); a DEFINITIVE refusal shows the
 *     card's "unavailable" + exit and the renderer offers NO "Send it again"
 *     into the same refusal (its line becomes "Not checked yet. Your work is
 *     still here.");
 *   - the hook's reconnect resend (fix 2, R1) lands a verdict the renderer
 *     RENDERS (`hostVerdict`): the stale "Not checked yet … Send it again"
 *     is gone, the verdict copy is on the coach line / feedback rail, and
 *     the whole recovery sent ONE attempt key — on the pads, the code grid
 *     and a band interface;
 *   - the code grid's rerun of an unverified plan that overlaps the hook's
 *     resend (the robot walk) does not submit a second time.
 *
 * The verifier's `d01-learning-probe-scene-owned-reconnect.test.tsx` stays
 * the regression test for the pads; this file adds the variants it named.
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

/** The Cadence lesson with a rhythm-pads (echo) step; the same slot hosts the code / band variants. */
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
/** learning-svc via the BFF: a definitive 404 (session gone). */
const BFF_404 = {
  status: "error" as const,
  error: { code: "SVC_404", message: "Session not found", ref: "AIVO-LESSON-404", details: { error: "Session not found" } },
};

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

/** A wrong #1 verdict the server committed: no advance, receipt present, the server's nudge revealed. */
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
const STAGE = enMessages.learner.lesson.stage;
const M = enMessages.learner.lesson.attemptSync;
const text = () => host.textContent ?? "";
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const buttons = () => [...host.querySelectorAll<HTMLButtonElement>("button")];
const buttonByText = (label: string) => buttons().find((b) => b.textContent === label) ?? null;
const buttonByLabel = (label: string) => buttons().find((b) => b.getAttribute("aria-label") === label) ?? null;
const sendAgainButton = () => buttonByText(S.retrySend);
const leaveButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-leave"]');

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

// ---------------------------------------------------------------- rhythm pads

const padButtons = () => buttons().filter((b) => (b.getAttribute("aria-label") ?? "").endsWith(" pad"));
const PADS_FEEDBACK = "Almost — listen for boom on 1 and clap on 3.";
const PADS_HINT = "Start with the drum on count 1.";

async function echoPattern() {
  for (const pad of PATTERN) {
    await act(async () => {
      padButtons()[pad]!.click();
    });
  }
  await settle();
  await settle();
}

describe("fix 3 — rhythm pads: honest copy per cause, no resend into a definitive refusal", () => {
  it("an ONLINE loss reads 'we couldn't sync it … when you're ready'; an OFFLINE loss reads 'back online', and the reconnect resend's verdict lands on the pads with ONE key", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, pads.id, PADS_FEEDBACK, PADS_HINT));
    await mount(padsLesson);
    expect(padButtons().length).toBeGreaterThanOrEqual(Math.max(...PATTERN) + 1);
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    // Online loss: the renderer owns it (card null), and its copy is the online copy.
    expect(sync()).toBeNull();
    expect(text()).toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    expect(sendAgainButton()).toBeTruthy();
    // The device goes offline: the same held echo now reads the offline copy (no button needed offline
    // is still the renderer's choice — the copy is what changes).
    await act(async () => {
      setOnline(false);
    });
    await settle();
    expect(text()).toContain(S.unverified);
    expect(text()).not.toContain(S.unverifiedOnline);
    // Back online: the hook resends the SAME key, the pads render the verdict, nothing stale remains.
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(text()).not.toContain(S.unverified);
    expect(text()).not.toContain(S.unverifiedOnline);
    expect(sendAgainButton()).toBeNull();
    // The pads' coach line carries the verdict (the scene's oops line for a wrong #1) and the pads are open again.
    expect(text()).toContain(pads.scene!.oops ?? PADS_HINT);
    expect(padButtons().every((b) => !b.disabled)).toBe(true);
  });

  it("a DEFINITIVE refusal (404) is the card's 'unavailable' + exit; the pads offer NO 'Send it again' and read 'Not checked yet. Your work is still here.'", async () => {
    api.answerLessonShellStep.mockResolvedValue(BFF_404);
    await mount(padsLesson);
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    expect(sync()?.dataset.attemptSync).toBe("unavailable");
    expect(text()).toContain(M.unavailableTitle);
    expect(leaveButton()).toBeTruthy();
    expect(sendAgainButton(), "no renderer resend into the same refusal").toBeNull();
    expect(text()).toContain(STAGE.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    expect(text()).not.toContain(S.unverifiedOnline);
    // Only one alert on the page: the card's.
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });
});

// ---------------------------------------------------------------- code grid

const CODE_FEEDBACK = "Robo stopped one square short.";
const CODE_HINT = "Robo needs to go up and to the right. Count the squares.";
const ROBOT_WALK_MS = STAGE_MOTION.robotStepMs * 6 + 100;

async function buildAndRun(plan: Array<"up" | "down" | "left" | "right">) {
  for (const dir of plan) {
    await act(async () => {
      buttonByLabel(`Add ${dir} step`)!.click();
    });
  }
  await act(async () => {
    buttons().find((b) => (b.textContent ?? "").includes(S.go))!.click();
  });
}

describe("fix 3 — code grid: the reconnect resend's verdict lands on the grid with ONE key", () => {
  it("online loss → 'we couldn't sync it', reconnect → the hook resends the same key and the grid renders the verdict (no stale 'not checked yet')", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, codeStep.id, CODE_FEEDBACK, CODE_HINT));
    await mount(codeLesson, "pixel");
    await waitFor(() => expect(buttonByLabel("Add up step"), "the code grid is on stage").toBeTruthy(), { timeout: 10000 });
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);
    expect(answerCalls()[0].response).toEqual({ sceneResponse: { plan: ["u", "r"] } });
    expect(sync()).toBeNull();
    expect(text()).toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);

    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(text()).not.toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    // The grid's coach line carries the verdict (bug framing: the scene's oops line, never "you failed").
    expect(text()).toContain(codeStep.scene!.oops ?? CODE_HINT);
    // The plan stays for editing and "Go" is open: a NEW run is the learner's own next attempt.
    expect(buttons().find((b) => (b.textContent ?? "").includes(S.go))!.disabled).toBe(false);
  });

  it("a rerun of the unverified plan that overlaps the hook's resend (the robot walk) submits NOTHING more: one key, two sends, the verdict rendered", async () => {
    let release: (() => void) | null = null;
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(
        (_s: string, input: AnswerInput) =>
          new Promise((resolve) => {
            release = () => resolve(wrongVerdict(input.clientEventId, codeStep.id, CODE_FEEDBACK, CODE_HINT));
          }),
      )
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, codeStep.id, CODE_FEEDBACK, CODE_HINT));
    await mount(codeLesson, "pixel");
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);
    expect(text()).toContain(S.unverifiedOnline);

    // The connectivity flip fires the hook's resend (held on the wire) …
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(release).toBeTruthy();
    // … while the learner presses Go again on the same plan: the robot starts walking.
    await act(async () => {
      buttons().find((b) => (b.textContent ?? "").includes(S.go))!.click();
    });
    // The hook's resend lands mid-walk: the verdict is rendered by the host seam.
    await act(async () => {
      release!();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("saved");
    // The walk ends: the rerun must not send the same plan under a fresh key.
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
    expect(text()).toContain(codeStep.scene!.oops ?? CODE_HINT);
    expect(text()).not.toContain(S.unverifiedOnline);
  });
});

// ---------------------------------------------------------------- band interface (fraction line)

const BAND_FEEDBACK = "Not quite — that tick is 2/4.";
const BAND_HINT = "Count the hops: 1/4… 2/4… 3/4. Stop there!";

describe("fix 3 — band interface: the reconnect resend's verdict runs through the ladder with ONE key", () => {
  it("online loss → rail 'Not checked yet' + 'Send it again' with the online copy; reconnect → same key, miss #1 rendered (hint card, no stale retry)", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
    await mount(bandLesson, "nova");
    const tick = buttonByLabel("Tick 2 of 4");
    expect(tick, "the fraction line is on stage").toBeTruthy();
    await act(async () => {
      tick!.click();
    });
    await act(async () => {
      buttonByText(S.check)!.click();
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(1);
    expect(answerCalls()[0].response).toEqual({ sceneResponse: { value: 2 } });
    expect(sync()).toBeNull();
    // Both the rail's banner and the interface's status carry the ONLINE copy; the retry is offered.
    expect(text()).toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    expect(sendAgainButton()).toBeTruthy();

    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    // The ladder ran the verdict: miss #1 → the server's nudge as a hint card, the retry is gone,
    // nothing reads "not checked yet" any more.
    expect(sendAgainButton()).toBeNull();
    expect(text()).not.toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.unverified);
    expect(text()).toContain(BAND_HINT);
    expect(text()).toContain(S.missLabel);
    // The interface's own status line shows the miss copy (the scene's oops line).
    expect(text()).toContain(bandStep.scene!.oops ?? S.notYet);
    // A second Check is a NEW attempt only after the learner changes the answer; the same tick stays selectable.
    expect(buttonByLabel("Tick 3 of 4")!.disabled).toBe(false);
  });

  it("a DEFINITIVE refusal on a band step: the card's exit, and the rail's unverified banner offers no 'Send it again'", async () => {
    api.answerLessonShellStep.mockResolvedValue(BFF_404);
    await mount(bandLesson, "nova");
    await act(async () => {
      buttonByLabel("Tick 2 of 4")!.click();
    });
    await act(async () => {
      buttonByText(S.check)!.click();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("unavailable");
    expect(leaveButton()).toBeTruthy();
    expect(sendAgainButton()).toBeNull();
    expect(text()).toContain(STAGE.unverifiedOnline);
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });
});
