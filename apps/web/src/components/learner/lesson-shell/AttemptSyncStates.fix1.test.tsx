// @vitest-environment jsdom
/**
 * D01 §1 — lesson evidence sync, fix round 1 (verify-0 F1 / F2 / F3 / F5),
 * rendered by the REAL `LessonShellClient` over the REAL `useLessonSession`
 * hook, with only the transport (`@/lib/api/lesson-shell`) mocked to answer
 * exactly what the two answer runtimes answer (learning-svc through the BFF:
 * `SVC_<status>` + `details`; web-local: the `{status:"error"}` envelope
 * verbatim, `retryable` on the error itself).
 *
 * Pins:
 *   F1  a DEFINITIVE refusal (404 session gone / 403 authority ended, in
 *       both wire shapes) is "unavailable": role=alert once, NO same-key
 *       "Try again", the focus lands on a ≥44px "Back to my lessons" that
 *       runs the shell's save-and-leave path; a 409 key refusal keeps a
 *       retry with its own honest copy and the retry goes out under a
 *       FRESH key (C04 rebind), nothing counted twice;
 *   F3  a correct pass the server classified `practice: "guided"` (C03)
 *       reads "Saved · practice", never "Verified · counts toward mastery";
 *   F5  awaiting without a device record does not claim "Saved on this
 *       device";
 *   F2  a Stage (manipulate) step gets the same card: an ONLINE lost
 *       response is the card's alert + focused "Try again" (the Stage's own
 *       overlay is a short status without a second retry), the retry
 *       resends the SAME key and the Stage renders the verdict it lands;
 *       OFFLINE the Stage keeps its own overlay + "Send it again" and the
 *       reconnect resend lands on the board too; "Change my answer" forgets
 *       the resend.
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

/** A real Stage step (choice scene) projected for the wire, in the guided step's slot. */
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
const LOCAL_403 = {
  status: "error" as const,
  error: { code: "FORBIDDEN", message: "No access to this learner", ref: "AIVO-LESSON-FORBIDDEN" },
};
/** web-local 409 attempt_key_collision: `retryable` sits on the error itself. */
const LOCAL_COLLISION = (attemptKey: string) => ({
  status: "error" as const,
  error: {
    code: "attempt_key_collision",
    message: `attempt key ${attemptKey} collides with an existing event row; use a fresh key`,
    ref: "AIVO-409-attempt_key_collision",
    retryable: false,
    attemptKey,
    stepId: guided.id,
  },
});
/** learning-svc 409 attempt_key_collision via the BFF. */
const BFF_COLLISION = (attemptKey: string) => ({
  status: "error" as const,
  error: {
    code: "SVC_409",
    message: "attempt_key_collision",
    ref: "AIVO-LESSON-409",
    details: { error: "attempt_key_collision", retryable: false, attemptKey, stepId: guided.id },
  },
});

function receiptFor(attemptKey: string, eventType: string, stepId = guided.id) {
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

function verdict(
  result: "correct" | "incorrect",
  attemptKey: string,
  opts: { replayed?: boolean; practice?: "guided" | "independent" | null; stepId?: string; feedback?: string } = {},
) {
  return ok({
    result,
    feedback: opts.feedback ?? (result === "correct" ? "Yes — 3 shaded pieces is more than 2." : "Count the shaded pieces again."),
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
    receipt: receiptFor(attemptKey, result === "correct" ? "answer_correct" : "answer_incorrect", opts.stepId),
    ...(opts.replayed ? { replayed: true } : {}),
    ...(opts.practice !== undefined ? { practice: opts.practice } : {}),
  });
}

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown> };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);

let host: HTMLDivElement;
let root: Root;
let onLine = true;
let originalLocalStorage: PropertyDescriptor | undefined;

beforeEach(() => {
  onLine = true;
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => onLine });
  originalLocalStorage = Object.getOwnPropertyDescriptor(window, "localStorage");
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
  api.prepareLessonShell.mockResolvedValue(
    ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: guidedIndex, renderProfile: rp }),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (originalLocalStorage) Object.defineProperty(window, "localStorage", originalLocalStorage);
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

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
}

const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const leaveButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-leave"]');
const M = enMessages.learner.lesson.attemptSync;
const S = enMessages.learner.lesson.stage;
const text = () => host.textContent ?? "";

async function expectUnavailable() {
  const el = sync()!;
  expect(el, "the card renders the definitive refusal").toBeTruthy();
  expect(el.dataset.attemptSync).toBe("unavailable");
  expect(el.getAttribute("role")).toBe("alert");
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  expect(el.textContent).toContain(M.unavailableTitle);
  expect(el.textContent).toContain(M.unavailableBody);
  // Never the retryable copy, never a same-key loop, never a success (the
  // header's resting "✓ Saved" session chip is the durable event log's
  // truth, not this attempt's — the card's own text is what is asserted).
  expect(text()).not.toContain(M.failedTitle);
  expect(text()).not.toContain(M.failedBody);
  expect(el.textContent).not.toContain(M.savedLabel);
  expect(text()).not.toContain(M.savedBody);
  expect(text()).not.toContain(M.verifiedLabel);
  expect(text()).not.toContain(enMessages.learner.lesson.session.error.answer);
  expect(retryButton()).toBeNull();
  const leave = leaveButton()!;
  expect(leave, "the exit is the recovery").toBeTruthy();
  expect(leave.textContent).toContain(M.leave);
  expect(leave.className).toContain("min-h-[44px]");
  expect(leave.className).toContain("min-w-[44px]");
  expect(document.activeElement).toBe(leave);
  // The glyph carries the meaning beside the word (never colour alone).
  expect(el.querySelector("[aria-hidden]")?.textContent).toBe("✕");
  // Nothing was resent by itself.
  expect(answerCalls()).toHaveLength(1);
  // The exit runs the shell's save-and-leave path (pause, then the router).
  await act(async () => {
    leave.click();
  });
  await settle();
  expect(api.pauseLessonShellSession).toHaveBeenCalledTimes(1);
  expect(api.pauseLessonShellSession).toHaveBeenCalledWith("sess-1");
  expect(answerCalls()).toHaveLength(1);
}

describe("F1 — a definitive server refusal is unavailable, not a retryable sync failure", () => {
  it("404 session gone (learning-svc via the BFF, SVC_404): alert once, no 'Try again', focus on the ≥44px exit that saves and leaves", async () => {
    api.answerLessonShellStep.mockResolvedValue(BFF_404);
    await mount();
    await pick(CORRECT_CHOICE);
    await expectUnavailable();
  });

  it("403 authority ended (BFF, SVC_403): the same honest state", async () => {
    api.answerLessonShellStep.mockResolvedValue(BFF_403);
    await mount();
    await pick(CORRECT_CHOICE);
    await expectUnavailable();
  });

  it("web-local envelope NOT_FOUND / FORBIDDEN (no status prefix): classified definitive from the runtime's own reason code", async () => {
    api.answerLessonShellStep.mockResolvedValue(LOCAL_404);
    await mount();
    await pick(CORRECT_CHOICE);
    await expectUnavailable();
    act(() => root.unmount());
    host.remove();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    api.answerLessonShellStep.mockReset();
    api.pauseLessonShellSession.mockClear();
    api.answerLessonShellStep.mockResolvedValue(LOCAL_403);
    await mount();
    await pick(CORRECT_CHOICE);
    await expectUnavailable();
  });

  it("409 attempt_key_collision (web-local envelope, retryable on the error itself): its own copy, a retry that goes out under a FRESH key, nothing counted twice", async () => {
    api.answerLessonShellStep
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => LOCAL_COLLISION(input.clientEventId))
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId));
    await mount();
    await pick(CORRECT_CHOICE);
    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("failed");
    expect(el.getAttribute("role")).toBe("alert");
    expect(el.textContent).toContain(M.keyRefusedTitle);
    expect(el.textContent).toContain(M.keyRefusedBody);
    expect(el.textContent).not.toContain(M.failedTitle);
    expect(leaveButton()).toBeNull();
    const retry = retryButton()!;
    expect(retry).toBeTruthy();
    expect(document.activeElement).toBe(retry);
    await act(async () => {
      retry.click();
    });
    await settle();
    const keys = answerCalls().map((c) => c.clientEventId);
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
    expect(answerCalls()[1].response).toEqual(answerCalls()[0].response);
    expect(sync()?.dataset.attemptSync).toBe("verified");
  });

  it("409 attempt_key_collision through the BFF (SVC_409 + details.retryable=false): the same fresh-key recovery", async () => {
    api.answerLessonShellStep
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => BFF_COLLISION(input.clientEventId))
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("incorrect", input.clientEventId));
    await mount();
    await pick(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(sync()?.textContent).toContain(M.keyRefusedTitle);
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    const keys = answerCalls().map((c) => c.clientEventId);
    expect(new Set(keys).size).toBe(2);
    expect(sync()?.dataset.attemptSync).toBe("saved");
  });
});

describe("F3 — a guided-practice pass is never 'counts toward mastery'", () => {
  it("the narrated step's correct verdict (practice='guided', masteryDelta>0, answer_correct receipt) reads 'Saved · practice'", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) =>
      verdict("correct", input.clientEventId, { practice: "guided" }),
    );
    await mount();
    await pick(CORRECT_CHOICE);
    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("saved");
    expect(el.getAttribute("role")).toBe("status");
    expect(el.textContent).toContain(M.savedPracticeLabel);
    expect(el.textContent).toContain(M.savedPracticeBody.replace("{tutor}", "Nova"));
    expect(text()).not.toContain(M.verifiedLabel);
    expect(text()).not.toContain(M.verifiedBody.replace("{tutor}", "Nova"));
    expect(host.querySelector('[data-testid="attempt-sync-pulse"]')).toBeNull();
    expect(el.dataset.receiptId).toBe(`row-${answerCalls()[0].clientEventId}`);
  });

  it("the same verdict WITHOUT the classification (independent) is still verified — the server's field decides, nothing else", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) =>
      verdict("correct", input.clientEventId, { practice: null }),
    );
    await mount();
    await pick(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("verified");
  });

  it("a replayed guided pass says it was already saved and nothing was counted twice, under the practice label", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId, { practice: "guided", replayed: true }));
    await mount();
    await pick(CORRECT_CHOICE);
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("saved");
    expect(el.dataset.replayed).toBe("true");
    expect(el.textContent).toContain(M.savedPracticeLabel);
    expect(el.textContent).toContain(M.savedReplayedBody);
    expect(text()).not.toContain(M.verifiedLabel);
  });
});

describe("F5 — awaiting never claims a device save it cannot vouch for", () => {
  it("offline with no device record (no localStorage): 'Not checked yet…' instead of 'Saved on this device'", async () => {
    Object.defineProperty(window, "localStorage", { configurable: true, value: undefined });
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mount();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await pick(CORRECT_CHOICE);
    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("awaiting");
    expect(el.getAttribute("role")).toBe("status");
    expect(el.textContent).toContain(M.awaitingLabel);
    expect(el.textContent).toContain(M.awaitingMemoryBody);
    expect(el.textContent).not.toContain(M.awaitingBody);
    expect(retryButton()).toBeNull();
  });

  it("offline WITH the device record read back: 'Saved on this device…' (unchanged)", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mount();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await pick(CORRECT_CHOICE);
    expect(sync()?.textContent).toContain(M.awaitingBody);
    expect(sync()?.textContent).not.toContain(M.awaitingMemoryBody);
  });
});

// ---------------------------------------------------------------- Stage steps (F2)

async function mountStage() {
  api.prepareLessonShell.mockResolvedValue(
    ok({ status: "ready", sessionId: "sess-1", lesson: stageLesson, stepIndex: guidedIndex, renderProfile: rp }),
  );
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  // The Stage's load beat (1.1 s) → instruction → "Let's go" → working.
  await waitFor(() => {
    expect([...host.querySelectorAll<HTMLButtonElement>("button")].some((b) => b.textContent?.includes(S.letsGo)), "the Stage reached its instruction beat").toBe(true);
  }, { timeout: 10000 });
  const letsGo = [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(S.letsGo))!;
  expect(letsGo, "the Stage reached its instruction beat").toBeTruthy();
  await act(async () => {
    letsGo.click();
  });
  await settle();
}

function chip(text: string): HTMLButtonElement {
  const group = host.querySelector(`[role="group"][aria-label="${SCENE_QUESTION}"]`)!;
  expect(group, "the Stage's answer dock").toBeTruthy();
  return [...group.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text)!;
}

async function checkAnswer(value: string) {
  await act(async () => {
    chip(value).click();
  });
  const check = [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === S.check)!;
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

describe("F2 — Stage (manipulate) steps carry the same evidence-sync states", () => {
  it("a credited verdict on a Stage step renders 'Verified · counts toward mastery' from the receipt, like every other step", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) =>
      verdict("correct", input.clientEventId, { stepId: "stage-1", feedback: SCENE_WIN }),
    );
    await mountStage();
    await checkAnswer("5");
    const el = sync()!;
    expect(el).toBeTruthy();
    expect(el.dataset.attemptSync).toBe("verified");
    expect(el.dataset.receiptId).toBe(`row-${answerCalls()[0].clientEventId}`);
    expect(answerCalls()[0].response).toEqual({ sceneResponse: expect.objectContaining({ value: 5 }) });
    // The Stage rendered the server's verdict (its celebration line is the verdict's feedback).
    expect(text()).toContain(SCENE_WIN);
  });

  it("an ONLINE lost response on a Stage step: the card's alert + focused 'Try again' (one retry per tap), the Stage's overlay is a short status; the retry resends the SAME key and the Stage renders the verdict it lands", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) =>
        verdict("correct", input.clientEventId, { stepId: "stage-1", feedback: SCENE_WIN, replayed: true }),
      );
    await mountStage();
    await checkAnswer("5");

    // The card: the single alert + the single retry.
    const el = sync()!;
    expect(el, "the card renders on a Stage step").toBeTruthy();
    expect(el.dataset.attemptSync).toBe("failed");
    expect(el.getAttribute("role")).toBe("alert");
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(el.textContent).toContain(M.failedTitle);
    const retry = retryButton()!;
    expect(retry).toBeTruthy();
    expect(retry.className).toContain("min-h-[44px]");
    expect(document.activeElement).toBe(retry);
    // The Stage: a short polite status, no "back online" claim, no second retry.
    const overlay = stageAwaiting()!;
    expect(overlay).toBeTruthy();
    expect(overlay.dataset.stageAwaiting).toBe("unverified-online");
    expect(overlay.textContent).toContain(S.unverifiedOnline);
    expect(overlay.textContent).not.toContain(S.unverified);
    expect(stageButton(S.retrySend)).toBeNull();
    expect(stageButton(S.editAnswer)).toBeTruthy();
    expect(text()).not.toContain(SCENE_WIN);

    await act(async () => {
      retry.click();
    });
    await settle();
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(calls[1].response).toEqual(calls[0].response);
    // The verdict the host's retry landed is on the board AND on the card.
    expect(stageAwaiting()).toBeNull();
    expect(text()).toContain(SCENE_WIN);
    const after = sync()!;
    expect(after.dataset.attemptSync).toBe("verified");
    expect(after.dataset.replayed).toBe("true");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("OFFLINE on a Stage step: the Stage keeps its own overlay + 'Send it again' (no card), and the reconnect resend of the SAME key lands on the board", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementation(async (_s: string, input: AnswerInput) =>
        verdict("correct", input.clientEventId, { stepId: "stage-1", feedback: SCENE_WIN }),
      );
    await mountStage();
    await act(async () => {
      setOnline(false);
    });
    await settle();
    await checkAnswer("5");

    expect(sync(), "the Stage owns the offline awaiting state — no second message").toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    const overlay = stageAwaiting()!;
    expect(overlay.dataset.stageAwaiting).toBe("unverified-offline");
    expect(overlay.textContent).toContain(S.unverified);
    expect(stageButton(S.retrySend)).toBeTruthy();
    expect(stageButton(S.editAnswer)).toBeTruthy();
    expect(answerCalls()).toHaveLength(1);

    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(stageAwaiting()).toBeNull();
    expect(text()).toContain(SCENE_WIN);
    expect(sync()?.dataset.attemptSync).toBe("verified");
  });

  it("'Change my answer' forgets the resend: the card clears and the reconnect sends nothing the learner walked away from", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mountStage();
    await checkAnswer("5");
    expect(sync()?.dataset.attemptSync).toBe("failed");
    await act(async () => {
      stageButton(S.editAnswer)!.click();
    });
    await settle();
    expect(stageAwaiting()).toBeNull();
    expect(sync()).toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    // The board is back to work: the answer dock is interactive again.
    expect(chip("4")).toBeTruthy();
    await act(async () => {
      setOnline(false);
    });
    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    expect(answerCalls()).toHaveLength(1);
  });

  it("a definitive refusal on a Stage step is the card's 'unavailable' with the exit, never the Stage's resend", async () => {
    api.answerLessonShellStep.mockResolvedValue(BFF_404);
    await mountStage();
    await checkAnswer("5");
    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("unavailable");
    expect(leaveButton()).toBeTruthy();
    expect(retryButton()).toBeNull();
    expect(stageButton(S.retrySend)).toBeNull();
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });
});
