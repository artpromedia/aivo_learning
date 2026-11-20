// @vitest-environment jsdom
/**
 * BH-10 — a P8 domain-task answer refused by the web-local runtime,
 * rendered by the REAL `LessonShellClient` over the REAL `useLessonSession`
 * hook, with only the transport (`@/lib/api/lesson-shell`) mocked to answer
 * exactly what the web-local answer route answers for a domain task: the
 * `{status:"error"}` envelope verbatim, `409 domain_task_requires_learning_svc`,
 * `retryable: false` on the error itself.
 *
 * Pins:
 *   - the P8 surface (VIG-BODY@v1, a gallery fixture step) sends its
 *     response as `domainResponse {schema, value}` with an empty `response`;
 *   - the refusal renders as the sync card's calm "Not checked here" status
 *     (role=status, the awaiting tone, static glyph): NO `role="alert"`
 *     anywhere, NO "Try again", NO "Back to my lessons", NO wrong-answer
 *     feedback, NO "Saved"/"Verified" claim, NO legacy "did not save" line;
 *   - the learner's work is kept: the surface stays on stage with its
 *     choice and its Save control, the step never advances;
 *   - saving again (the same work keeps its C04-bound key; the card itself
 *     never loops) is refused the same calm way, and a committed ordinary
 *     verdict on the same shell still reads "Saved".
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
import { WHOLE_LEARNER_GALLERY_FIXTURES } from "@aivo/content-pack/gallery";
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

const base: Lesson = NOVA_TEMPLATES[0].lesson;
const guided = base.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = base.steps.indexOf(guided);

/** A real P8 surface step (the VIG-BODY@v1 gallery fixture) in the guided step's slot. */
const FIXTURE = WHOLE_LEARNER_GALLERY_FIXTURES.find((f) => f.schema === "VIG-BODY@v1")!;
const domainStep = { ...FIXTURE.step, id: guided.id, stage: guided.stage } as unknown as Step;
const lesson: Lesson = { ...base, steps: base.steps.map((s, i) => (i === guidedIndex ? domainStep : s)) };
const SCHEMA = "VIG-BODY@v1";
const CODE = "domain_task_requires_learning_svc";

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
/** The web-local answer route's envelope for a domain task, verbatim. */
const LOCAL_DOMAIN_REFUSAL = (attemptKey: string) => ({
  status: "error" as const,
  error: {
    code: CODE,
    message: "This runtime does not score domain tasks; the answer was not recorded. Submit it through learning-svc.",
    ref: `AIVO-409-${CODE}`,
    retryable: false,
    attemptKey,
    stepId: guided.id,
    schema: SCHEMA,
  },
});

type AnswerInput = { clientEventId: string; stepId: string; response: Record<string, unknown>; domainResponse?: { schema: string; value: unknown } };
const answerCalls = (): AnswerInput[] => api.answerLessonShellStep.mock.calls.map((c) => c[1] as AnswerInput);

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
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
  api.prepareLessonShell.mockResolvedValue(ok({ status: "ready", sessionId: "sess-1", lesson, stepIndex: guidedIndex, renderProfile: rp }));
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

const choice = () => host.querySelector<HTMLButtonElement>("[data-whole-choice]");
const save = () => host.querySelector<HTMLButtonElement>('[data-testid="whole-save"]');
const sync = () => host.querySelector<HTMLElement>('[data-testid="attempt-sync"]');
const retryButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-retry"]');
const leaveButton = () => host.querySelector<HTMLButtonElement>('[data-testid="attempt-sync-leave"]');
const M = enMessages.learner.lesson.attemptSync;
const text = () => host.textContent ?? "";

async function mount() {
  await act(async () => {
    root.render(<LessonShellClient learnerId="l1" tutorSlug="nova" />);
  });
  await settle();
  await settle();
  expect(choice(), "the P8 surface is on stage").toBeTruthy();
  expect(save(), "with its Save control").toBeTruthy();
}

async function click(el: HTMLElement | null) {
  expect(el).toBeTruthy();
  await act(async () => {
    el!.click();
  });
  await settle();
  await settle();
}

function expectNotCheckedHere() {
  const el = sync()!;
  expect(el, "the card renders the refusal").toBeTruthy();
  expect(el.dataset.attemptSync, "the calm awaiting tone, never 'unavailable' or 'failed'").toBe("awaiting");
  expect(el.getAttribute("role")).toBe("status");
  expect(el.textContent).toContain(M.unscoredHereLabel);
  expect(el.textContent).toContain(M.unscoredHereBody);
  // Never an alert, never a recovery control, never a claim.
  expect(host.querySelectorAll('[role="alert"]')).toHaveLength(0);
  expect(retryButton()).toBeNull();
  expect(leaveButton()).toBeNull();
  expect(text()).not.toContain(M.failedTitle);
  expect(text()).not.toContain(M.failedBody);
  expect(text()).not.toContain(M.keyRefusedTitle);
  expect(text()).not.toContain(M.unavailableTitle);
  expect(text()).not.toContain(M.unavailableBody);
  expect(text()).not.toContain(M.awaitingBody);
  expect(text()).not.toContain(M.awaitingMemoryBody);
  expect(el.textContent).not.toContain(M.savedLabel);
  expect(text()).not.toContain(M.verifiedLabel);
  expect(text()).not.toContain(enMessages.learner.lesson.session.error.answer);
  // The work is kept: the surface and its Save control are still on stage.
  expect(choice()).toBeTruthy();
  expect(save()).toBeTruthy();
}

describe("BH-10: a domain-task answer the web-local runtime refuses reads 'Not checked here'", () => {
  it("sends the P8 response as domainResponse, renders the calm status (no alert, no retry, no exit, no verdict), keeps the work, and every later save is refused the same calm way", async () => {
    api.answerLessonShellStep.mockImplementation(async (_id: string, input: AnswerInput) => LOCAL_DOMAIN_REFUSAL(input.clientEventId));
    await mount();

    await click(choice());
    await click(save());

    // The wire: `{}` as the response, the surface's value under domainResponse.
    expect(answerCalls()).toHaveLength(1);
    const first = answerCalls()[0];
    expect(first.stepId).toBe(guided.id);
    expect(first.response).toEqual({});
    expect(first.domainResponse?.schema).toBe(SCHEMA);
    expect(first.domainResponse?.value).toMatchObject({ regionId: expect.any(String) });

    expectNotCheckedHere();

    // C04 binding: the SAME work resubmitted keeps its attempt key (the
    // server refuses it again, idempotently — nothing was spent, nothing is
    // looped by the card itself), and the state stays the calm status.
    await click(save());
    expect(answerCalls()).toHaveLength(2);
    expect(answerCalls()[1].clientEventId).toBe(first.clientEventId);
    expect(answerCalls()[1].domainResponse).toEqual(first.domainResponse);
    expectNotCheckedHere();

    // Changing the work and saving again is refused the same calm way: the
    // learner is never told anything other than "not checked here".
    const other = host.querySelectorAll<HTMLButtonElement>("[data-whole-choice]")[1];
    expect(other, "a second region to choose").toBeTruthy();
    await click(other);
    await click(save());
    expect(answerCalls()).toHaveLength(3);
    expect(answerCalls()[2].domainResponse?.schema).toBe(SCHEMA);
    expect(answerCalls()[2].domainResponse?.value).not.toEqual(first.domainResponse?.value);
    expectNotCheckedHere();
  });

  it("a committed ordinary verdict on the same shell still renders 'Saved' — the neutral state is only for the refusal code", async () => {
    api.answerLessonShellStep.mockImplementation(async (_id: string, input: AnswerInput) =>
      ok({
        result: "accepted",
        feedback: null,
        revealHint: null,
        revealAnotherWay: null,
        reveal: null,
        masteryDelta: 0,
        starsDelta: 0,
        masteryEst: 58,
        stars: 1,
        advance: false,
        nextStepIndex: guidedIndex,
        replacementSteps: null,
        completed: false,
        receipt: {
          kind: "lesson_shell_step",
          receiptId: `row-${input.clientEventId}`,
          lessonSessionId: "sess-1",
          stepId: guided.id,
          attemptKey: input.clientEventId,
          clientEventId: `${input.clientEventId}:verdict`,
          eventType: "response_submitted",
          recordedAt: "2026-09-22T00:00:00.000Z",
        },
      }),
    );
    await mount();
    await click(choice());
    await click(save());
    const el = sync()!;
    expect(el).toBeTruthy();
    expect(el.dataset.attemptSync).toBe("saved");
    expect(el.textContent).toContain(M.savedLabel);
    expect(text()).not.toContain(M.unscoredHereLabel);
  });
});
