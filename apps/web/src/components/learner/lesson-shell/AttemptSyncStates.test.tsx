// @vitest-environment jsdom
/**
 * D01 §1 — lesson evidence sync states (contract C04), rendered by the REAL
 * `LessonShellClient` over the REAL `useLessonSession` hook, with only the
 * transport (`@/lib/api/lesson-shell`) mocked to answer exactly what the C04
 * answer route answers: `AnswerResponse` with `receipt` + `replayed`, a
 * `NETWORK` transport loss, an honest `500 answer_not_saved`.
 *
 * Pins, per state:
 *   received/saved      renders only from `receipt.receiptId` (role=status,
 *                       polite, glyph + word); a verdict without a receipt
 *                       claims nothing;
 *   awaiting            offline + no verdict → role=status "Awaiting check",
 *                       static glyph, never "Verified"; reconnect resends the
 *                       SAME attempt key;
 *   retryable failure   online + lost response → role=alert once, focus on a
 *                       ≥44px "Try again" that resends the SAME key; the
 *                       server's replay renders as "already saved", nothing
 *                       counted twice;
 *   verified            `result="correct"` + `eventType="answer_correct"` +
 *                       `masteryDelta>0` + receipt → "Verified · counts
 *                       toward mastery" with a decorative aria-hidden pulse
 *                       that stays still under calm motion;
 *   diagnostic          mounted only when the server page says the viewer is
 *                       SUPPORT / PLATFORM_ADMIN; never by default;
 *   pending             a click renders nothing until the server answers.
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
import { ALL_TUTORS_SCENES } from "@aivo/content-pack/scenes";
import {
  getAllTemplates,
  projectSceneForClient,
  sceneToStep,
  TUTOR_SHELLS,
  type ClientLesson,
  type ClientStep,
  type Lesson,
  type RenderProfile,
  type SceneSpec,
  type Step,
} from "@aivo/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import enMessages from "../../../../messages/en.json";
import { canSeeInfrastructureDiagnostics } from "@/lib/lesson-shell/attemptSync";

/** Long-translation pseudo-locale: every string stretched ~3× (German/Finnish-length labels). */
const LONG = { on: false };
const stretch = (s: string) => (LONG.on ? `${s} ${s.replace(/\s+/g, "-")} ${s}` : s);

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
        return stretch(raw).replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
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
const WRONG_CHOICE = guided.choices!.findIndex((c) => !c.correct);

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
const NOT_SAVED = (attemptKey: string) => ({
  status: "error" as const,
  error: {
    code: "SVC_500",
    message: "answer_not_saved",
    ref: "AIVO-LESSON-500",
    details: { error: "answer_not_saved", retryable: true, attemptKey, stepId: guided.id },
  },
});

/** The C04 receipt the route returns for an attempt key. */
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

/** A route answer: the verdict the server committed, with (or without) its receipt. */
function verdict(
  result: "correct" | "incorrect",
  attemptKey: string,
  opts: { receipt?: boolean; replayed?: boolean; masteryDelta?: number } = {},
) {
  const withReceipt = opts.receipt !== false;
  return ok({
    result,
    feedback: result === "correct" ? "Yes — 3 shaded pieces is more than 2." : "Count the shaded pieces again.",
    revealHint: result === "incorrect" ? "The pieces are the same size, so count how many are shaded." : null,
    revealAnotherWay: null,
    reveal: null,
    masteryDelta: opts.masteryDelta ?? (result === "correct" ? 8 : 0),
    starsDelta: result === "correct" ? 1 : 0,
    masteryEst: 58,
    stars: 1,
    advance: result === "correct",
    nextStepIndex: result === "correct" ? guidedIndex + 1 : guidedIndex,
    replacementSteps: null,
    completed: false,
    ...(withReceipt ? { receipt: receiptFor(attemptKey, result === "correct" ? "answer_correct" : "answer_incorrect") } : {}),
    ...(opts.replayed ? { replayed: true } : {}),
  });
}

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown> };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);

let host: HTMLDivElement;
let root: Root;
let onLine = true;

beforeEach(() => {
  LONG.on = false;
  onLine = true;
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => onLine });
  window.localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  // Each case scripts the transport from scratch: no `Once` answer leaks across tests.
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

async function mount(props: Partial<React.ComponentProps<typeof LessonShellClient>> = {}) {
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" {...props} />);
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
const diagnostic = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync-diagnostic"]');
const M = enMessages.learner.lesson.attemptSync;
const text = () => host.textContent ?? "";

function setOnline(next: boolean) {
  onLine = next;
  window.dispatchEvent(new Event(next ? "online" : "offline"));
}

describe("LessonShellClient numeric StageScene interpretation verdict", () => {
  it.each([
    { name: "invalid interpretation", status: "invalid" as const },
    { name: "valid but incorrect", status: "valid" as const },
  ])("clears the keypad checking overlay under StrictMode for $name", async ({ status }) => {
    const numberScene: SceneSpec = {
      ...ALL_TUTORS_SCENES[0],
      answer: { kind: "range", target: 5, tolerance: 0 },
    };
    const numberStep = {
      ...sceneToStep(numberScene, { id: "qa-step-1" }),
      scene: projectSceneForClient(numberScene),
    } as unknown as ClientStep;
    const speakStep: ClientStep = {
      id: "qa-step-2",
      stage: "practice",
      kind: "speak",
      prompt: "Say a word about your day.",
      micSeed: "hello",
      hintCount: 1,
    };
    const numberLesson: ClientLesson = {
      ...structuredClone(getAllTemplates()[0].lesson),
      title: "Number practice",
      steps: [numberStep, speakStep],
    };
    api.prepareLessonShell.mockResolvedValue(
      ok({
        status: "ready",
        sessionId: "qa-session-number",
        lesson: numberLesson,
        stepIndex: 0,
        tutor: TUTOR_SHELLS.nova,
        renderProfile: { ...rp, visualsFirst: true, reducedMotion: true, brainLine: "" },
      }),
    );

    let resolveAnswer: (result: unknown) => void = () => {};
    api.answerLessonShellStep.mockImplementation(
      () => new Promise((resolve) => (resolveAnswer = resolve)),
    );

    await act(async () => {
      root.render(
        <React.StrictMode>
          <LessonShellClient learnerId="liam" tutorSlug="nova" />
        </React.StrictMode>,
      );
    });
    await settle();
    await settle();

    await waitFor(() => {
      expect([...host.querySelectorAll<HTMLButtonElement>("button")].some((button) => button.textContent?.trim() === "Let's go")).toBe(true);
    }, { timeout: 10000 });
    const letsGo = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.trim() === "Let's go",
    );
    expect(letsGo).toBeTruthy();
    await act(async () => letsGo!.click());

    const oneKey = host.querySelector<HTMLButtonElement>('button[aria-label="1"]');
    expect(oneKey).toBeTruthy();
    await act(async () => oneKey!.click());
    const check = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.trim().startsWith("Check"),
    );
    expect(check).toBeTruthy();
    await act(async () => check!.click());
    await settle();

    expect(api.answerLessonShellStep).toHaveBeenCalledWith(
      "qa-session-number",
      expect.objectContaining({
        stepId: "qa-step-1",
        response: { sceneResponse: { value: 1, placements: [-1, -1, -1, -1, -1] } },
        hintsUsed: 0,
        inputMode: "tap",
      }),
    );
    expect(host.querySelector('[data-testid="stage-awaiting"]')?.getAttribute("data-stage-awaiting")).toBe("checking");

    await act(async () => {
      resolveAnswer(
        ok({
          scoringVersion: "response-validity/v1",
          responseInterpretation: {
            version: "numeric-interpretation/v1",
            raw: "1",
            grammar: { version: "numeric/v1", decimal: "." },
            status,
            reason: status === "invalid" ? "fixture_raw_reason_code" : "parsed",
            value: status === "valid" ? 1 : null,
            unit: null,
          },
          result: "incorrect",
          feedback: "Try again.",
          revealHint: "FIXTURE HINT: look closely.",
          revealAnotherWay: null,
          masteryDelta: 0,
          starsDelta: 0,
          masteryEst: 50,
          stars: 0,
          advance: false,
          nextStepIndex: null,
          replacementSteps: null,
          completed: false,
        }),
      );
    });
    await settle();

    expect(host.querySelector('[data-testid="stage-awaiting"]')).toBeNull();
    expect(sync()).toBeNull();
    if (status === "invalid") {
      expect(text()).toContain("I couldn't read that number. Can you write it again?");
      expect(text()).not.toContain("Try again.");
      expect(text()).not.toContain("FIXTURE HINT");
      expect(text()).not.toContain("fixture_raw_reason_code");
    } else {
      expect(text()).toContain("FIXTURE HINT: look closely.");
      expect(text()).not.toContain("I couldn't read that number.");
    }
  });
});

describe("lesson evidence sync — received / saved (receipt present)", () => {
  it("renders 'Saved' only from the server's receipt: role=status, polite, glyph + word, receipt id on the element", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) => verdict("incorrect", input.clientEventId));
    await mount();
    await pick(WRONG_CHOICE);

    const el = sync()!;
    expect(el).toBeTruthy();
    expect(el.getAttribute("role")).toBe("status");
    expect(el.getAttribute("aria-live")).toBe("polite");
    expect(el.dataset.attemptSync).toBe("saved");
    expect(el.dataset.receiptId).toBe(`row-${answerCalls()[0].clientEventId}`);
    expect(el.textContent).toContain(M.savedLabel);
    // An incorrect verdict may not advance: the body says so, never "keep going".
    expect(el.textContent).toContain(M.savedRetryBody);
    expect(el.textContent).not.toContain(M.verifiedLabel);
    // Meaning is not colour alone: a glyph beside the word, hidden from readers.
    const glyph = el.querySelector("[aria-hidden]");
    expect(glyph?.textContent).toBe("✓");
    // The verdict card (server feedback) still renders beside it.
    expect(text()).toContain("Count the shaded pieces again.");
    // No retry control, no alert.
    expect(retryButton()).toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("claims nothing when the runtime returned a verdict WITHOUT a receipt (older runtime)", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) =>
      verdict("correct", input.clientEventId, { receipt: false }),
    );
    await mount();
    await pick(CORRECT_CHOICE);
    expect(sync()).toBeNull();
    // (The header's resting "✓ Saved" session chip is the durable event log's
    // truth, not this attempt's; the attempt card's own copy must be absent.)
    expect(text()).not.toContain(M.savedBody);
    expect(text()).not.toContain(M.verifiedLabel);
    // The verdict itself still shows (the server's feedback).
    expect(text()).toContain("Yes — 3 shaded pieces is more than 2.");
  });

  it("renders nothing for a click while the request is still on the wire (pending is never a claim)", async () => {
    let resolve: ((v: unknown) => void) | null = null;
    api.answerLessonShellStep.mockImplementation(() => new Promise((r) => (resolve = r)));
    await mount();
    await pick(CORRECT_CHOICE);
    expect(sync()).toBeNull();
    expect(text()).not.toContain(M.savedBody);
    expect(text()).not.toContain(M.verifiedLabel);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    await act(async () => {
      resolve!(verdict("correct", answerCalls()[0].clientEventId));
    });
    await settle();
    expect(sync()?.dataset.attemptSync).toBe("verified");
  });
});

describe("lesson evidence sync — verified learning evidence", () => {
  it("renders 'Verified · counts toward mastery' only from result=correct + eventType=answer_correct + masteryDelta>0 + receipt", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId));
    await mount();
    await pick(CORRECT_CHOICE);

    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("verified");
    expect(el.getAttribute("role")).toBe("status");
    expect(el.textContent).toContain(M.verifiedLabel);
    expect(el.textContent).toContain("Checked and confirmed by Nova.");
    // The pulse dot is decorative and animated only under motion-safe.
    const pulse = el.querySelector<HTMLElement>('[data-testid="attempt-sync-pulse"]')!;
    expect(pulse.getAttribute("aria-hidden")).toBe("true");
    expect(pulse.className).toContain("motion-safe:animate-pulse");
  });

  it("does not credit mastery when the server's masteryDelta is 0, even on a correct verdict with a receipt", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) =>
      verdict("correct", input.clientEventId, { masteryDelta: 0 }),
    );
    await mount();
    await pick(CORRECT_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("saved");
    expect(text()).not.toContain(M.verifiedLabel);
  });

  it("keeps the pulse dot still under the learner's calm-motion preference (renderProfile.reducedMotion)", async () => {
    api.prepareLessonShell.mockResolvedValue(
      ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: guidedIndex, renderProfile: { ...rp, reducedMotion: true } }),
    );
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId));
    await mount();
    await pick(CORRECT_CHOICE);
    const pulse = sync()!.querySelector<HTMLElement>('[data-testid="attempt-sync-pulse"]')!;
    expect(pulse.getAttribute("aria-hidden")).toBe("true");
    expect(pulse.className).not.toContain("animate-pulse");
    // The whole shell is also under the reduced-motion class (the CSS kill switch).
    expect(host.querySelector(".shell-reduced-motion")).toBeTruthy();
  });
});

describe("lesson evidence sync — retryable sync failure (lost response, online)", () => {
  it("announces once (role=alert), focuses a ≥44px 'Try again', and the retry resends the SAME attempt key; the server's replay reads as 'already saved'", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId, { replayed: true }));
    await mount();
    await pick(CORRECT_CHOICE);

    const el = sync()!;
    expect(el.getAttribute("role")).toBe("alert");
    expect(el.dataset.attemptSync).toBe("failed");
    expect(el.textContent).toContain(M.failedTitle);
    expect(el.textContent).toContain(M.failedBody);
    // Exactly one alert: the legacy "That did not save" line does not double up.
    expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(text()).not.toContain(enMessages.learner.lesson.session.error.answer);
    // Calm, blame-free: no transport prose.
    expect(text()).not.toContain("Network error");
    // The learner's work stays on screen: the choices are still there.
    expect(choiceButton(CORRECT_CHOICE)).toBeTruthy();
    // No success of any kind on the attempt card.
    expect(el.textContent).not.toContain(M.savedLabel);
    expect(text()).not.toContain(M.savedBody);
    expect(text()).not.toContain(M.verifiedLabel);

    const retry = retryButton()!;
    expect(retry).toBeTruthy();
    expect(retry.textContent).toContain(M.retry);
    expect(retry.className).toContain("min-h-[44px]");
    expect(retry.className).toContain("min-w-[44px]");
    expect(document.activeElement).toBe(retry);

    await act(async () => {
      retry.click();
    });
    await settle();

    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(calls[1].response).toEqual(calls[0].response);
    const after = sync()!;
    expect(after.getAttribute("role")).toBe("status");
    expect(after.dataset.replayed).toBe("true");
    expect(after.dataset.receiptId).toBe(`row-${calls[0].clientEventId}`);
    // A replayed CORRECT verdict is still the server's verified evidence.
    expect(after.dataset.attemptSync).toBe("verified");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("an honest 500 answer_not_saved is the same recovery path: same key on retry, then the commit that never landed", async () => {
    api.answerLessonShellStep
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => NOT_SAVED(input.clientEventId))
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => verdict("incorrect", input.clientEventId));
    await mount();
    await pick(WRONG_CHOICE);
    expect(sync()?.dataset.attemptSync).toBe("failed");
    expect(document.activeElement).toBe(retryButton());
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    const el = sync()!;
    expect(el.dataset.attemptSync).toBe("saved");
    expect(el.dataset.replayed).toBeUndefined();
    expect(el.textContent).toContain(M.savedRetryBody);
  });

  it("a replayed non-credited verdict says the answer was already saved and nothing was counted twice", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => verdict("incorrect", input.clientEventId, { replayed: true }));
    await mount();
    await pick(WRONG_CHOICE);
    await act(async () => {
      retryButton()!.click();
    });
    await settle();
    expect(sync()!.textContent).toContain(M.savedReplayedBody);
    expect(answerCalls().map((c) => c.clientEventId)).toEqual([answerCalls()[0].clientEventId, answerCalls()[0].clientEventId]);
  });

  it("long translations wrap: the retry button and label never truncate or clip", async () => {
    LONG.on = true;
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mount();
    await pick(CORRECT_CHOICE);
    const retry = retryButton()!;
    expect(retry.textContent).toContain(stretch(M.retry));
    expect(retry.className).toContain("whitespace-normal");
    expect(retry.className).not.toContain("whitespace-nowrap");
    expect(retry.className).not.toContain("truncate");
    const card = sync()!;
    expect(card.className).toContain("flex-wrap");
    expect(card.className).not.toContain("overflow-hidden");
    const label = card.querySelector(".break-words")!;
    expect(label).toBeTruthy();
    expect(label.textContent).toContain(stretch(M.failedTitle));
  });
});

describe("lesson evidence sync — awaiting verification (offline)", () => {
  it("offline + no verdict → role=status 'Awaiting check' with a static glyph, never verified; reconnect resends the SAME key", async () => {
    api.answerLessonShellStep
      .mockResolvedValueOnce(NETWORK)
      .mockImplementationOnce(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId));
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
    expect(el.textContent).toContain(M.awaitingBody);
    expect(el.textContent).not.toContain(M.verifiedLabel);
    expect(el.textContent).not.toContain(M.savedBody);
    expect(el.dataset.receiptId).toBeUndefined();
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(retryButton()).toBeNull();
    // Static glyph: nothing spins while the learner waits.
    const glyph = el.querySelector("[aria-hidden]")!;
    expect(glyph.textContent).toBe("◔");
    expect(el.innerHTML).not.toContain("animate-spin");
    expect(el.innerHTML).not.toContain("animate-pulse");
    expect(answerCalls()).toHaveLength(1);

    await act(async () => {
      setOnline(true);
    });
    await settle();
    await settle();
    const calls = answerCalls();
    expect(calls).toHaveLength(2);
    expect(calls[1].clientEventId).toBe(calls[0].clientEventId);
    expect(sync()?.dataset.attemptSync).toBe("verified");
  });
});

describe("lesson evidence sync — infrastructure diagnostic (operator only)", () => {
  it("is never rendered by default (learner / family session)", async () => {
    api.answerLessonShellStep.mockImplementation(async (_s: string, input: AnswerInput) => verdict("correct", input.clientEventId));
    await mount();
    await pick(CORRECT_CHOICE);
    expect(diagnostic()).toBeNull();
    expect(text()).not.toContain(M.diagnosticTitle);
    expect(text()).not.toContain("sess-1");
  });

  it("renders the identifiers line when the server page granted it (SUPPORT / PLATFORM_ADMIN)", async () => {
    api.answerLessonShellStep.mockResolvedValueOnce(NETWORK);
    await mount({ infrastructureDiagnostics: true });
    await pick(CORRECT_CHOICE);
    const d = diagnostic()!;
    expect(d).toBeTruthy();
    expect(d.textContent).toContain(M.diagnosticTitle);
    const key = answerCalls()[0].clientEventId;
    expect(d.textContent).toContain(`session=sess-1`);
    expect(d.textContent).toContain(`attempt=${key}`);
    expect(d.textContent).toContain("state=failed");
    expect(d.textContent).toContain("last=NETWORK");
    expect(d.querySelector("code")).toBeTruthy();
  });

  it("the role gate: only SUPPORT / PLATFORM_ADMIN (raw or web-mapped, or the impersonating admin) pass", () => {
    for (const role of ["learner", "parent", "caregiver", "teacher", "therapist", "district_admin", "school_admin", "sped_lead", "SALES", "", null, undefined]) {
      expect(canSeeInfrastructureDiagnostics({ role }), String(role)).toBe(false);
    }
    expect(canSeeInfrastructureDiagnostics({ role: "platform_admin" })).toBe(true);
    expect(canSeeInfrastructureDiagnostics({ rawRole: "PLATFORM_ADMIN" })).toBe(true);
    expect(canSeeInfrastructureDiagnostics({ rawRole: "SUPPORT" })).toBe(true);
    expect(canSeeInfrastructureDiagnostics({ role: "learner", impersonatorRole: "platform_admin" })).toBe(true);
    expect(canSeeInfrastructureDiagnostics({ role: "learner", impersonatorRole: "parent" })).toBe(false);
  });
});
