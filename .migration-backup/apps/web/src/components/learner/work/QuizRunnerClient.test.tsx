// @vitest-environment jsdom
/**
 * The quiz runner (design handoff D10, board 4d).
 *
 * What this locks:
 *  1. ANSWERS AND FLAGS SURVIVE A RELOAD. A fresh mount restores from the
 *     real attempt row (GET /api/quiz-sessions/:quizId), and every change is
 *     written back through the real save;
 *  2. FLAGGING IS ANNOUNCED. "Come back to this one" changes state that a
 *     sighted learner can see and a screen-reader learner is told about;
 *  3. NO TIME LIMIT, STATED. There is no timer in the surface and the header
 *     says so;
 *  4. NO HARDCODED ENGLISH. Every string the runner renders comes from the
 *     catalog: the component source carries no learner-facing literals, and
 *     the raw "true"/"false" wire values render through the catalog too;
 *  5. NOTHING IS CLAIMED THAT DID NOT HAPPEN. "Saved" appears only after a
 *     save really landed, and a failed submit says so instead of scoring.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

/** The D10 EN source for the runner keys, until the i18n merge lands them. */
const D10_EN_SOURCE = {
  learner: {
    quizzes: {
      runner: {
        backToList: "Back to my quizzes",
        questionOf: "Question {n} of {total}",
        noTimeLimit: "No time limit",
        noTimeLimitNote: "There is no timer. Take as long as you need.",
        breakCta: "Break",
        breakTitle: "Taking a break",
        breakBody: "Your quiz waits right here. Come back whenever you are ready.",
        breakBack: "I’m ready to go back",
        finishLater: "Finish later",
        finishLaterTitle: "Saved for later",
        finishLaterBody: "Your answers and marks are saved. You can pick this quiz back up any time.",
        finishLaterUnsaved: "Your answers are on this screen only. Keep this tab open, or try saving again.",
        resumed: "Welcome back, your answers are just as you left them.",
        flag: "Come back to this one",
        unflag: "Take the mark off",
        flagged: "Marked to come back to",
        flagAnnounced: "Question {n} is marked to come back to.",
        unflagAnnounced: "Question {n} is not marked any more.",
        prev: "Back",
        next: "Next",
        reviewCta: "Review before I finish",
        reviewTitle: "Before you finish",
        reviewBody: "Nothing is sent until you choose to finish.",
        reviewAnswered: "{count} answered",
        reviewUnanswered: "{count} with no answer yet",
        reviewFlagged: "{count} you marked",
        reviewGoBack: "Keep working",
        goToQuestion: "Go to question {n}",
        trueLabel: "True",
        falseLabel: "False",
        savedNote: "Saved as you go.",
        notSavedNote: "Not saved yet. Your answers are on this screen only.",
        readAloud: "Read this question to me",
        unavailableTitle: "This quiz is not open right now",
        unavailableBody: "Try again in a moment, or go back to your quizzes.",
        resultTitle: "Your score",
        resultPoints: "{score} of {max} points",
      },
    },
  },
} as Record<string, unknown>;

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const walk = (tree: Record<string, unknown>, parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], tree);
  const resolve = (parts: string[]): unknown => walk(messages, parts) ?? walk(D10_EN_SOURCE, parts);
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) {
          // Minimal ICU plural support, enough for the en catalog's one/other messages.
          s = s.replace(
            /\{(\w+), plural,\s*one\s*\{([^{}]*)\}\s*other\s*\{([^{}]*)\}\}/g,
            (_m, arg: string, one: string, other: string) => {
              const n = Number(vals[arg]);
              return (n === 1 ? one : other).replaceAll("#", String(n));
            },
          );
          for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        }
        return s;
      };
      t.has = (key: string) =>
        typeof resolve([...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      t.raw = (key: string) => key;
      return t;
    },
  };
});

vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: true }),
}));

const track = vi.fn();
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (...a: unknown[]) => track(...a),
  configureLearnerAnalytics: vi.fn(),
  flushLearnerAnalytics: vi.fn(),
  _resetLearnerAnalytics: vi.fn(),
}));

const getQuizForTaking = vi.fn();
const submitQuiz = vi.fn();
vi.mock("@/lib/api", () => ({
  getQuizForTaking: (...a: unknown[]) => getQuizForTaking(...a),
  submitQuiz: (...a: unknown[]) => submitQuiz(...a),
}));

/** The real attempt store, standing in for the web-local ledger route. */
let stored: { answers: Record<string, string>; flaggedQuestionIds: string[]; status: string } | null = null;
let saveFails = false;
const saveCalls: unknown[] = [];
vi.mock("@/lib/api/learner-home", () => ({
  getQuizSession: async () => ({
    status: "success",
    data: {
      session: stored
        ? { quizId: "q1", ...stored, updatedAt: "2026-08-29T00:00:00.000Z" }
        : null,
    },
  }),
  saveQuizSession: async (_quizId: string, input: Record<string, unknown>) => {
    saveCalls.push(input);
    if (saveFails) return { status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } };
    stored = {
      answers: input.answers as Record<string, string>,
      flaggedQuestionIds: input.flaggedQuestionIds as string[],
      status: (input.status as string) ?? "in_progress",
    };
    return { status: "success", data: { quizId: "q1", ...stored, updatedAt: "2026-08-29T00:00:00.000Z" } };
  },
}));

import { QuizRunnerClient } from "./QuizRunnerClient";

const QUIZ = {
  quiz: { id: "q1", title: "States of matter", subject: "science" },
  questions: [
    {
      id: "Q1",
      type: "multiple_choice",
      prompt: "Water turning into steam is called…",
      options: ["Melting", "Evaporation", "Freezing", "Condensation"],
      points: 1,
    },
    { id: "Q2", type: "true_false", prompt: "Ice is a solid.", points: 1 },
    { id: "Q3", type: "short_answer", prompt: "Name one gas.", points: 1 },
  ],
};

/** The runner's own source, for the no-timer and no-hardcoded-copy locks. */
async function readRunnerSource(): Promise<string> {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  return nodeFs.readFileSync(
    nodePath.join(process.cwd(), "src", "components", "learner", "work", "QuizRunnerClient.tsx"),
    "utf8",
  );
}

let root: Root | null = null;
let host: HTMLElement;

async function render(learnerId: string | null = "L1") {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<QuizRunnerClient quizId="q1" learnerId={learnerId} />));
  await settle();
}

async function settle() {
  await act(async () => {});
  await act(async () => {});
}

/** The runner debounces its save by 600ms; this drains that timer. */
async function drainSave() {
  await act(async () => {
    vi.advanceTimersByTime(700);
  });
  await settle();
}

function button(label: string): HTMLButtonElement {
  const found = Array.from(host.querySelectorAll("button")).find((b) =>
    (b.textContent ?? "").includes(label),
  );
  if (!found) throw new Error(`button not found: ${label}`);
  return found as HTMLButtonElement;
}

async function click(el: HTMLElement) {
  await act(async () => el.click());
  await settle();
}

function unmount() {
  act(() => root?.unmount());
  host?.remove();
  root = null;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
  stored = null;
  saveFails = false;
  saveCalls.length = 0;
  getQuizForTaking.mockResolvedValue({ status: "success", data: QUIZ });
  submitQuiz.mockResolvedValue({
    status: "success",
    data: { submissionId: "s1", score: 2, maxScore: 3, pctCorrect: 67, results: [] },
  });
});

afterEach(() => {
  unmount();
  vi.useRealTimers();
});

describe("QuizRunnerClient", () => {
  it("states that there is no time limit, and runs no timer", async () => {
    await render();
    expect(host.querySelector('[data-testid="quiz-no-time-limit"]')?.textContent).toBe("No time limit");
    expect(host.textContent).toContain("There is no timer");
    // Nothing counts down: the source carries no interval and no deadline.
    const source = await readRunnerSource();
    expect(source).not.toMatch(/setInterval|Date\.now\(\)\s*[-+]|remainingSeconds/);
  });

  it("answers and flags survive a reload", async () => {
    await render();
    await click(button("Evaporation"));
    await click(host.querySelector('[data-testid="quiz-flag-btn"]') as HTMLElement);
    await drainSave();

    expect(stored).toEqual({ answers: { Q1: "Evaporation" }, flaggedQuestionIds: ["Q1"], status: "in_progress" });

    // A reload is a fresh mount reading the same real row.
    unmount();
    await render();
    expect(host.querySelector('[data-testid="quiz-resumed"]')).toBeTruthy();
    const selected = Array.from(host.querySelectorAll('[role="radio"]')).find(
      (el) => el.getAttribute("aria-checked") === "true",
    );
    expect(selected?.textContent).toBe("Evaporation");
    expect(host.querySelector('[data-testid="quiz-flagged-chip"]')).toBeTruthy();
  });

  it("announces a flag going on and coming off", async () => {
    await render();
    await click(host.querySelector('[data-testid="quiz-flag-btn"]') as HTMLElement);
    const announcer = host.querySelector('[data-testid="quiz-announcer"]')!;
    expect(announcer.getAttribute("aria-live")).toBe("polite");
    expect(announcer.textContent).toBe("Question 1 is marked to come back to.");
    expect(track.mock.calls.filter((c) => c[0] === "quiz_flagged")[0][1]).toEqual({ state: "on" });

    await click(host.querySelector('[data-testid="quiz-flag-btn"]') as HTMLElement);
    expect(announcer.textContent).toBe("Question 1 is not marked any more.");
    expect(track.mock.calls.filter((c) => c[0] === "quiz_flagged")[1][1]).toEqual({ state: "off" });
  });

  it("offers a review pass before anything is submitted, and lists what was marked", async () => {
    await render();
    await click(host.querySelector('[data-testid="quiz-flag-btn"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-next"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-next"]') as HTMLElement);
    // Last question: the CTA becomes the review pass, never a blind submit.
    await click(host.querySelector('[data-testid="quiz-review-btn"]') as HTMLElement);

    const review = host.querySelector('[data-testid="quiz-review"]')!;
    expect(review.textContent).toContain("Before you finish");
    expect(review.textContent).toContain("1 question you marked");
    expect(review.textContent).toContain("3 questions with no answer yet");
    expect(submitQuiz).not.toHaveBeenCalled();

    // A marked question is one tap away from the review list.
    await click(host.querySelector('[data-testid="quiz-review-row-0"]') as HTMLElement);
    expect(host.querySelector('[data-testid="quiz-position"]')?.textContent).toBe("Question 1 of 3");
  });

  it("takes a break and comes back with everything intact", async () => {
    await render();
    await click(button("Evaporation"));
    await click(host.querySelector('[data-testid="quiz-break-btn"]') as HTMLElement);
    expect(host.querySelector('[data-testid="quiz-break"]')).toBeTruthy();
    // A break is not an exit and not a timer: the answer is still there.
    await click(button("I’m ready to go back"));
    const selected = Array.from(host.querySelectorAll('[role="radio"]')).find(
      (el) => el.getAttribute("aria-checked") === "true",
    );
    expect(selected?.textContent).toBe("Evaporation");
  });

  it("says 'saved for later' only when the save really landed", async () => {
    saveFails = true;
    await render();
    await click(button("Evaporation"));
    await click(host.querySelector('[data-testid="quiz-finish-later-btn"]') as HTMLElement);
    const panel = host.querySelector('[data-testid="quiz-finish-later"]')!;
    expect(panel.textContent).toContain("on this screen only");
    expect(panel.textContent).not.toContain("Saved for later");
  });

  it("submits once through the real grading write and shows the server's score", async () => {
    await render();
    await click(host.querySelector('[data-testid="quiz-next"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-next"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-review-btn"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-take-submit"]') as HTMLElement);

    expect(submitQuiz).toHaveBeenCalledTimes(1);
    expect(submitQuiz.mock.calls[0][1]).toEqual({
      answers: [
        { questionId: "Q1", response: null },
        { questionId: "Q2", response: null },
        { questionId: "Q3", response: null },
      ],
    });
    expect(host.querySelector('[data-testid="quiz-result"]')?.textContent).toContain("2 of 3 points");
    expect(track.mock.calls.filter((c) => c[0] === "quiz_submitted")[0][1]).toEqual({ count: 3 });
    // The local attempt is marked finished; it never carries the score.
    expect(saveCalls.some((c) => (c as { status?: string }).status === "submitted")).toBe(true);
  });

  it("a failed submission says so and never renders a score", async () => {
    submitQuiz.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "down" } });
    await render();
    await click(host.querySelector('[data-testid="quiz-next"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-next"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-review-btn"]') as HTMLElement);
    await click(host.querySelector('[data-testid="quiz-take-submit"]') as HTMLElement);
    expect(host.querySelector('[data-testid="quiz-submit-error"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="quiz-result"]')).toBeNull();
  });

  it("renders true/false through the catalog, never the raw wire values", async () => {
    await render();
    await click(host.querySelector('[data-testid="quiz-next"]') as HTMLElement);
    const labels = Array.from(host.querySelectorAll('[role="radio"]')).map((el) => el.textContent);
    expect(labels).toEqual(["True", "False"]);
    // The stored answer is still the wire's own value.
    await click(button("True"));
    await drainSave();
    expect(stored?.answers).toEqual({ Q2: "true" });
  });

  it("writes nothing when the viewer is not the learner taking the quiz", async () => {
    await render(null);
    await click(button("Evaporation"));
    await drainSave();
    expect(saveCalls).toHaveLength(0);
    expect(host.querySelector('[data-testid="quiz-save-state"]')).toBeNull();
  });

  it("carries no hardcoded learner-facing English", async () => {
    const source = await readRunnerSource();
    // Every literal the old runner rendered is gone from the source.
    for (const literal of [
      "Submit quiz",
      "Your answer",
      "Your score",
      "Back to my quizzes",
      "Quiz unavailable",
      "Try again",
      "Submitting",
      "points",
    ]) {
      expect(source.includes(`"${literal}`), `hardcoded copy: ${literal}`).toBe(false);
      expect(source.includes(`>${literal}`), `hardcoded copy: ${literal}`).toBe(false);
    }
  });
});
