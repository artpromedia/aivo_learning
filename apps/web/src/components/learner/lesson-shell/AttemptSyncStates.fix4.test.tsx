// @vitest-environment jsdom
/**
 * D01 §1 — lesson evidence sync, fix round 4 (verify-3 F1 / F2 / F3): the
 * self-retrying scene renderers versus the hook's IN-FLIGHT reconnect
 * resend, rendered by the REAL `LessonShellClient` over the REAL
 * `useLessonSession` hook with only the transport (`@/lib/api/lesson-shell`)
 * mocked to the C04 wire shapes. The verifier's
 * `d01-learning-probe-verify3-inflight.test.tsx` stays the regression test
 * for the finding-bearing flows; this file pins the mechanics it named:
 *
 *   F1  while the host's resend of the held response is on the wire
 *       (`hostPending`), the band interface, the rail's retry, the pads'
 *       "Send it again" and the code grid's "Go" are LOCKED — a different
 *       answer can never release the held response, and the verdict that
 *       resend lands is always applied (one attempt key for the whole
 *       recovery). Defensively (ladder level, no shell): a different
 *       response the host refuses as "busy" restores the previously held
 *       response and the interface's status line, so a host verdict still
 *       applies and nothing stays stuck on "Checking…".
 *   F2  "change my answer" during the in-flight resend — the code grid's
 *       edit and the Stage's "Change my answer" — is honoured by the hook
 *       even while `pending`: when that resend then fails, the state
 *       clears and the next reconnect sends NOTHING; when it lands, the
 *       attempt stays committed (the server scored it) and still nothing
 *       is resent.
 *   F3  on a scene-owned ONLINE loss the renderer's own retry IS the retry
 *       control: the band rail's is ≥44px (`min-h-11`) and, like the pads'
 *       "Send it again" and the code grid's "Go", receives focus once per
 *       loss; an OFFLINE loss (the reconnect resends by itself) moves no
 *       focus.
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
import { waitFor } from "@testing-library/react";
import { createRoot, type Root } from "react-dom/client";
import type { ClientLesson, ClientStep, Lesson, RenderProfile, Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { STAGE_MOTION } from "@aivo/brand";
import { ALL_TUTORS_SCENES, BAND_SCENES } from "@aivo/content-pack/scenes";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { type SceneResponse } from "@aivo/content-pack/scene-answer";
import { CADENCE_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/cadence.js";
import { sceneToStep } from "../../../../../../packages/lesson-shell/src/scene-steps.js";
import { projectLessonForClient, projectStepForClient } from "../../../../../../packages/lesson-shell/src/answer-key.js";
import enMessages from "../../../../messages/en.json";
import { answerNotSent } from "@/lib/lesson-shell/answerOutcome";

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
import { BandActivity, type BandSubmitResult } from "../stage/band";

// ---------------------------------------------------------------- fixtures

const template = CADENCE_TEMPLATES.find((tpl) => tpl.lesson.steps.some((s) => s.kind === "pads" && s.scene?.answer.kind === "echo"))!;
const padsIndex = template.lesson.steps.findIndex((s) => s.kind === "pads" && s.scene?.answer.kind === "echo");
const padsLesson: ClientLesson = projectLessonForClient(template.lesson);
const pads = padsLesson.steps[padsIndex]!;
const PATTERN = (pads.scene!.answer as { kind: "echo"; pattern: number[] }).pattern;

const CODE_SCENE = ALL_TUTORS_SCENES.find((s) => s.sceneId === "pixel-program-the-robot")!;
const BAND_SCENE = BAND_SCENES.find((s) => s.sceneId === "band-fracline")!;
/** A real Stage step (choice scene) projected for the wire. */
const STAGE_SCENE = ALL_TUTORS_SCENES.find((s) => s.answer.kind === "choice")!;
const SCENE_QUESTION = (STAGE_SCENE.answer as { question: string }).question;
function lessonWith(step: Step): ClientLesson {
  const raw: Lesson = { ...template.lesson, steps: template.lesson.steps.map((s, i) => (i === padsIndex ? step : s)) };
  return projectLessonForClient(raw);
}
const codeLesson = lessonWith(sceneToStep(CODE_SCENE, { id: "code-1", stage: "practice" }));
const bandLesson = lessonWith(sceneToStep(BAND_SCENE, { id: "band-1", stage: "practice" }));
const stageStep: ClientStep = projectStepForClient(sceneToStep(STAGE_SCENE, { id: "stage-1", stage: "show" }));
const stageLesson: ClientLesson = { ...padsLesson, steps: padsLesson.steps.map((s, i) => (i === padsIndex ? stageStep : s)) };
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
const railRetry = () => host.querySelector<HTMLButtonElement>('[data-testid="band-retry-send"]');
const padsRetry = () => host.querySelector<HTMLButtonElement>('[data-testid="pads-retry-send"]');
const goButton = () => host.querySelector<HTMLButtonElement>('[data-testid="code-grid-go"]');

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

// ---------------------------------------------------------------- band (fraction line)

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

describe("fix 4 / F1 — band interface: the host's in-flight resend locks the interface and the rail's retry", () => {
  it("while the reconnect resend is on the wire, ticks / Check / Hint / 'Send it again' are disabled and the status keeps the unverified copy; the landed verdict is applied with ONE key", async () => {
    const held = heldAnswer((input) => wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(held.impl)
      .mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
    await mount(bandLesson, "nova");
    await checkTick("Tick 2 of 4");
    expect(answerCalls()).toHaveLength(1);
    expect(railRetry()).toBeTruthy();
    expect(railRetry()!.disabled).toBe(false);
    expect(buttonByLabel("Tick 3 of 4")!.disabled).toBe(false);

    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(answerCalls()[0].clientEventId);
    // The host's send of this attempt is on the wire: nothing else can be sent (or dropped).
    expect(buttonByLabel("Tick 3 of 4")!.disabled).toBe(true);
    expect(buttonByText(S.check)!.disabled).toBe(true);
    expect(buttonByText(S.hint)!.disabled).toBe(true);
    expect(railRetry()!.disabled).toBe(true);
    // The interface's line still says why the work is unchecked — never a stuck "Checking…".
    expect(text()).toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.checking);

    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sync()?.textContent).toContain(M.savedRetryBody);
    // The verdict the host landed ran through the ladder: miss #1, hint card, retry open, no stale resend.
    expect(text()).toContain(BAND_HINT);
    expect(sendAgainButton()).toBeNull();
    expect(text()).not.toContain(S.unverifiedOnline);
    expect(text()).not.toContain(S.checking);
    expect(buttonByLabel("Tick 3 of 4")!.disabled).toBe(false);
    expect(distinctKeys()).toBe(1);

    // A NEW answer after the verdict is the learner's own next attempt (a new key is correct here).
    await checkTick("Tick 3 of 4");
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].response).toEqual({ sceneResponse: { value: 3 } });
  });
});

describe("fix 4 / F1 (defensive, ladder level) — a DIFFERENT response the host refuses as busy restores the held one", () => {
  const tutor: TutorShellIdentity = {
    slug: "nova",
    name: "Nova",
    emoji: "🚀",
    subject: "Math",
    color: "#7C3AED",
    tint: "#F5F3FF",
    border: "#DDD6FE",
    promise: "We figure it out together",
    shell: "default",
  };
  const wire = projectSceneForClient(BAND_SCENE);
  const WRONG: NonNullable<Exclude<BandSubmitResult, ReturnType<typeof answerNotSent>>> = {
    result: "incorrect",
    reveal: null,
    feedback: BAND_FEEDBACK,
    revealHint: BAND_HINT,
    revealAnotherWay: null,
  };

  it("the interface's status line goes back to the unverified copy (not 'Checking…'), the retry stays, and the host verdict for the held response is still applied", async () => {
    // First send: lost (no verdict). Second (a different tick, inside the window before the host's
    // pending state has rendered): refused as busy. No `hostPending` is passed, on purpose.
    const onSubmit = vi
      .fn<(r: { sceneResponse: SceneResponse }) => Promise<BandSubmitResult>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(answerNotSent("busy"));
    const render = (hostVerdict: { attemptKey: string; verdict: typeof WRONG } | null) =>
      act(() => {
        root.render(
          <BandActivity
            scene={wire}
            tutor={tutor}
            awaitingNext={false}
            sound={{ cue: vi.fn(), count: vi.fn(), note: vi.fn() }}
            onSubmit={onSubmit}
            online
            hostVerdict={hostVerdict}
          />,
        );
      });
    await render(null);
    await checkTick("Tick 2 of 4");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(text()).toContain(S.unverifiedOnline);
    expect(railRetry()).toBeTruthy();

    await checkTick("Tick 3 of 4");
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[1][0]).toEqual({ sceneResponse: { value: 3 } });
    // Dropped: nothing was checked, so nothing says "Checking…"; the held response is still held.
    expect(text()).not.toContain(S.checking);
    expect(text()).toContain(S.unverifiedOnline);
    expect(railRetry(), "the retry for the held response survives a dropped send").toBeTruthy();

    // The host's resend of {value: 2} lands wrong #1: applied through the ladder.
    await render({ attemptKey: "k-held", verdict: WRONG });
    await settle();
    expect(text()).toContain(BAND_HINT);
    expect(railRetry()).toBeNull();
    expect(text()).not.toContain(S.unverifiedOnline);
    // The ladder's own resend never fired: two sends total, the second the refused one.
    expect(onSubmit).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------- pads

const padButtons = () => buttons().filter((b) => (b.getAttribute("aria-label") ?? "").endsWith(" pad"));
const PADS_FEEDBACK = "Almost — listen for boom on 1 and clap on 3.";
const PADS_HINT = "Start with the drum on count 1.";

async function echoPattern() {
  await waitFor(() => expect(padButtons().length).toBeGreaterThan(Math.max(...PATTERN)), { timeout: 10000 });
  for (const pad of PATTERN) {
    await act(async () => {
      padButtons()[pad]!.click();
    });
  }
  await settle();
  await settle();
}

describe("fix 4 / F1 + F3 — rhythm pads", () => {
  it("an ONLINE loss focuses the pads' own 'Send it again' (the retry control for this state); the host's in-flight resend disables it; the landed verdict renders with ONE key", async () => {
    const held = heldAnswer((input) => wrongVerdict(input.clientEventId, pads.id, PADS_FEEDBACK, PADS_HINT));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mount(padsLesson);
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    expect(sync(), "the card renders nothing for a scene-owned loss").toBeNull();
    const retry = padsRetry()!;
    expect(retry).toBeTruthy();
    expect(/\b(h-11|h-12|min-h-11|min-h-\[44px\])\b/.test(retry.className), `≥44px: ${retry.className}`).toBe(true);
    expect(document.activeElement, "focus lands on the renderer's retry once per loss").toBe(retry);

    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(padsRetry()!.disabled, "the host's resend is on the wire: no second send from the pads").toBe(true);
    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(sendAgainButton()).toBeNull();
    expect(text()).toContain(PADS_HINT);
    expect(distinctKeys()).toBe(1);
  });

  it("an OFFLINE loss moves no focus: the reconnect resends by itself", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mount(padsLesson);
    await act(async () => {
      setOnline(false);
    });
    await settle();
    const before = document.activeElement;
    await echoPattern();
    expect(answerCalls()).toHaveLength(1);
    expect(padsRetry()).toBeTruthy();
    expect(text()).toContain(S.unverified);
    expect(document.activeElement).toBe(before);
    expect(document.activeElement).not.toBe(padsRetry());
  });
});

// ---------------------------------------------------------------- code grid

const CODE_FEEDBACK = "Robo stopped one square short.";
const CODE_HINT = "Robo needs to go up and to the right. Count the squares.";
const ROBOT_WALK_MS = STAGE_MOTION.robotStepMs * 6 + 100;

async function buildAndRun(plan: Array<"up" | "down" | "left" | "right">) {
  await waitFor(() => expect(goButton()).not.toBeNull(), { timeout: 10000 });
  for (const dir of plan) {
    await act(async () => {
      buttonByLabel(`Add ${dir} step`)!.click();
    });
  }
  await act(async () => {
    goButton()!.click();
  });
}

describe("fix 4 / F2 + F3 — code grid", () => {
  it("an ONLINE loss focuses 'Go' (the same run resends the held plan) and the host's in-flight resend closes it", async () => {
    const held = heldAnswer((input) => wrongVerdict(input.clientEventId, codeStep.id, CODE_FEEDBACK, CODE_HINT));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mount(codeLesson, "pixel");
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    expect(answerCalls()).toHaveLength(1);
    expect(text()).toContain(S.unverifiedOnline);
    expect(document.activeElement, "focus lands on Go once per loss").toBe(goButton());
    expect(goButton()!.disabled).toBe(false);

    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(goButton()!.disabled, "Go is closed while the host's resend is on the wire").toBe(true);
    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(goButton()!.disabled).toBe(false);
    expect(text()).toContain(codeStep.scene!.oops ?? CODE_HINT);
    expect(distinctKeys()).toBe(1);
  });

  it("an edit during the in-flight resend whose send then LANDS keeps the attempt committed (the server scored it) and still resends nothing", async () => {
    const held = heldAnswer((input) => wrongVerdict(input.clientEventId, codeStep.id, CODE_FEEDBACK, CODE_HINT));
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mount(codeLesson, "pixel");
    await buildAndRun(["up", "right"]);
    await wait(ROBOT_WALK_MS);
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    // Editing stays open during the host's resend: the edit is "change my answer".
    expect(buttonByLabel("Add up step")!.disabled).toBe(false);
    await act(async () => {
      buttonByLabel("Add up step")!.click();
    });
    await settle();
    expect(text()).not.toContain(S.unverifiedOnline);

    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    // Honest: the server scored the plan that was sent; the card says so (and the shell's own
    // hint panel may show the verdict's hint — that is the host's, not the grid's).
    expect(sync()?.dataset.attemptSync).toBe("saved");
    // The grid held nothing unverified any more, so the verdict is not painted over the edited
    // plan: its coach line (the first polite status on the page, above the card) is the prompt.
    const coach = host.querySelector<HTMLElement>('p[role="status"]:not([data-testid="lesson-engagement-status"])')!;
    expect(coach.textContent).toBe(codeStep.scene!.prompt);
    expect(coach.textContent).not.toContain(CODE_HINT);
    // And nothing is resent for the abandoned plan.
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
  });
});

// ---------------------------------------------------------------- Stage: "Change my answer" during the in-flight resend (F2 variant)

async function mountStage() {
  await mount(stageLesson, "nova");
  // The Stage's load beat (1.1 s) → instruction → "Let's go" → working.
  await waitFor(() => {
    expect([...host.querySelectorAll<HTMLButtonElement>("button")].some((b) => b.textContent?.includes(STAGE.letsGo)), "the Stage reached its instruction beat").toBe(true);
  }, { timeout: 10000 });
  const letsGo = buttons().find((b) => b.textContent?.includes(STAGE.letsGo))!;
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
  const check = buttonByText(STAGE.check)!;
  expect(check, "Check my answer").toBeTruthy();
  await act(async () => {
    check.click();
  });
  await settle();
  await settle();
}

const stageAwaiting = () => host.querySelector<HTMLElement>('[data-testid="stage-awaiting"]');
const stageButton = (label: string) =>
  stageAwaiting() ? [...stageAwaiting()!.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label) ?? null : null;

describe("fix 4 / F2 — Stage: 'Change my answer' while the hook's resend is in flight", () => {
  it("the discard is honoured while `pending`: when that resend fails the card clears and the next reconnect sends nothing", async () => {
    const held = heldAnswer(() => NETWORK);
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementationOnce(held.impl);
    await mountStage();
    await checkAnswer("5");
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(stageButton(STAGE.editAnswer)).toBeTruthy();

    // The flip fires the hook's resend (held on the wire); the card renders nothing while pending.
    await reconnect();
    expect(answerCalls()).toHaveLength(2);
    expect(sync()).toBeNull();
    // "Change my answer" during the in-flight resend.
    expect(stageButton(STAGE.editAnswer), "the Stage still offers 'Change my answer' while the resend is in flight").toBeTruthy();
    await act(async () => {
      stageButton(STAGE.editAnswer)!.click();
    });
    await settle();
    expect(stageAwaiting()).toBeNull();

    // The in-flight resend fails: nothing to show, nothing to resend.
    await act(async () => {
      held.release();
    });
    await settle();
    await settle();
    expect(sync(), "no failure card for work the learner walked away from").toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await reconnect();
    expect(answerCalls(), "the reconnect must not resend the abandoned snapshot").toHaveLength(2);
    // The board is back to work: a fresh answer is the learner's own next attempt.
    expect(chip("4")).toBeTruthy();
  });
});

// ---------------------------------------------------------------- band rail a11y (F3)

describe("fix 4 / F3 — band rail: the renderer-owned retry on a scene-owned ONLINE loss", () => {
  it("is ≥44px and receives focus once per loss; the rail stays one polite live region (no second alert)", async () => {
    api.answerLessonShellStep.mockResolvedValue(NETWORK);
    await mount(bandLesson, "nova");
    await checkTick("Tick 2 of 4");
    expect(sync()).toBeNull();
    const retry = railRetry()!;
    expect(retry).toBeTruthy();
    expect(retry.className).toContain("min-h-11");
    expect(retry.className).not.toMatch(/\bh-10\b/);
    expect(retry.className).not.toContain("whitespace-nowrap");
    expect(document.activeElement).toBe(retry);
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(0);
    expect(text()).toContain(S.unverifiedOnline);
  });

  it("an OFFLINE loss moves no focus (the reconnect resends the same key by itself)", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK).mockImplementation(async (_s: string, input: AnswerInput) => wrongVerdict(input.clientEventId, bandStep.id, BAND_FEEDBACK, BAND_HINT));
    await mount(bandLesson, "nova");
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await checkTick("Tick 2 of 4");
    expect(railRetry()).toBeTruthy();
    expect(text()).toContain(S.unverified);
    expect(document.activeElement).not.toBe(railRetry());
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(2);
    expect(distinctKeys()).toBe(1);
    expect(text()).toContain(BAND_HINT);
    expect(railRetry()).toBeNull();
  });
});
