// @vitest-environment jsdom
/**
 * HomeworkWorkspace, the W3 one-problem workspace over the real session.
 * Locks:
 *  1. the help ladder renders the SHARED contract's steps (7 with real
 *     scaffolding, 6 without, the scaffold rung is dropped, never invented)
 *     and its top rung reviews with the tutor in chat;
 *  2. "Check my thinking" NEVER client-grades: the draft answer goes into
 *     the REAL chat as a structured message and no ok/retry verdict banner
 *     ever renders, only the neutral "sent" confirmation;
 *  3. real item events fire through the progress API on open and help
 *     (hintStep = max ladder step shown);
 *  4. completion sends REAL counts from the shared summarizeItems over what
 *     actually happened (attempted = tried, completed = done);
 *  5. a failed progress read degrades to fresh all-not_seen chips without
 *     fabricating prior work.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { getTutorShell, type HomeworkItemEvent, type HomeworkItemProgress, type TutorShellDefinition } from "@aivo/lesson-shell";
import type { HomeworkProblem, HomeworkSessionStart } from "@/lib/contracts/types";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

// Real-catalog next-intl mock (approved homeworkHelper copy pinned end to end).
vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useLocale: () => "en",
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      t.has = (key: string) => typeof resolve([...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      return t;
    },
  };
});

// Speech is a capability, not a given: the response bar renders dictation
// only where the browser really has recognition, so the mock reports both
// halves and the "no recognition" case is asserted separately below.
let recognitionSupported = true;
let speechPolicyAvailable = false;
let speechPolicyAllowed = false;
let speechResponseLanguage: string | null = null;
let speechOptions: {
  captureEnabled?: boolean;
  captureContext?: {
    kind: string;
    homeworkSessionId?: string;
    problemIndex?: number;
  };
} | null = null;
vi.mock("@/lib/useSpeech", () => ({
  useSpeech: () => ({ speak: vi.fn(), cancel: vi.fn(), speaking: false, supported: true }),
  useSpeechRecognition: (
    _callback: (text: string) => void,
    options?: typeof speechOptions,
  ) => {
    speechOptions = options ?? null;
    return {
      start: vi.fn(),
      stop: vi.fn(),
      listening: false,
      supported: recognitionSupported,
      eligible:
        recognitionSupported &&
        options?.captureEnabled === true &&
        speechPolicyAvailable &&
        speechPolicyAllowed &&
        !!speechResponseLanguage,
      policy:
        speechPolicyAvailable
          ? { allowed: speechPolicyAllowed, responseLanguage: speechResponseLanguage }
          : null,
      error: null,
      permissionDenied: false,
      noSpeechHeard: false,
    };
  },
}));

// Learner analytics: the closed-vocabulary transport is inert until a client
// boundary configures it, so the spy stands in for it and the assertions read
// the exact props a real batch would carry.
const track = vi.fn();
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (...args: unknown[]) => track(...args),
}));

// The REAL api boundary, mocked: the item-event mock applies the SHARED
// reducer (exactly what the server-authoritative route does), so the
// workspace's adopted rows behave like production.
vi.mock("@/lib/api", async () => {
  const { nextItemState } = await import("@aivo/lesson-shell");
  const rows = new Map<number, { itemIndex: number; state: string; hintStep: number; updatedAt: string }>();
  return {
    __rows: rows,
    listHomeworkItemProgress: vi.fn(async () => ({ status: "success", data: [...rows.values()] })),
    sendHomeworkItemEvent: vi.fn(
      async (_l: string, _a: string, itemIndex: number, event: { type: string }, hintStep?: number) => {
        const cur = rows.get(itemIndex) ?? { itemIndex, state: "not_seen", hintStep: 0, updatedAt: "" };
        const next = {
          itemIndex,
          state: nextItemState(cur.state as never, event as never) as string,
          hintStep: Math.max(cur.hintStep, hintStep ?? 0),
          updatedAt: new Date().toISOString(),
        };
        rows.set(itemIndex, next);
        return { status: "success", data: next };
      },
    ),
    sendHomeworkMessage: vi.fn(async () => ({ status: "success", data: { response: "Let us look at your thinking together." } })),
    completeHomeworkSession: vi.fn(async () => ({ status: "success", data: { status: "COMPLETED", xpEarned: 12 } })),
  };
});

import * as api from "@/lib/api";
import { HomeworkWorkspace, type HomeworkWorkspaceProps } from "./HomeworkWorkspace";

type ApiMock = typeof api & { __rows: Map<number, HomeworkItemProgress> };
const apiMock = api as ApiMock;
const eventMock = vi.mocked(api.sendHomeworkItemEvent);
const chatMock = vi.mocked(api.sendHomeworkMessage);
const completeMock = vi.mocked(api.completeHomeworkSession);
const listMock = vi.mocked(api.listHomeworkItemProgress);

const problems: HomeworkProblem[] = [
  {
    problem_number: 1,
    adapted: "Maya ate 2/8 of a pizza. Leo ate 1/4. Who ate more?",
    choices: ["Maya ate more", "Leo ate more", "They ate the same amount"],
    scaffolding: "Try renaming 1/4 in eighths.",
  },
  { problem_number: 2, adapted: "Draw a picture of 5/6." },
];

const session: HomeworkSessionStart = {
  sessionId: "sess_1",
  assignmentId: "hw_205",
  tutorSku: "ADDON_TUTOR_MATH",
  subject: "math",
  adaptedProblems: problems,
};

const nova = getTutorShell("nova") as TutorShellDefinition;

let root: Root | null = null;
let host: HTMLElement;

async function render(props: Partial<HomeworkWorkspaceProps> = {}) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const merged: HomeworkWorkspaceProps = {
    learnerId: "L1",
    assignmentId: "hw_205",
    session,
    captureEnabled: false,
    problems,
    profile: "standard",
    tutor: nova,
    ...props,
  };
  await act(async () => root!.render(<HomeworkWorkspace {...merged} />));
  await flush();
  return merged;
}

/** Settle hydration + fired events. */
async function flush() {
  await act(async () => {});
  await act(async () => {});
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
  await flush();
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.__rows.clear();
  recognitionSupported = true;
  speechPolicyAvailable = false;
  speechPolicyAllowed = false;
  speechResponseLanguage = null;
  speechOptions = null;
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const openedEvents = () =>
  eventMock.mock.calls.filter((c) => (c[3] as HomeworkItemEvent).type === "opened").map((c) => c[2]);

describe("HomeworkWorkspace", () => {
  it("fires a real 'opened' item event for the shown problem, and on navigation", async () => {
    await render();
    expect(openedEvents()).toEqual([0]);
    await click(button("Next question"));
    expect(openedEvents()).toEqual([0, 1]);
  });

  it("ladder renders the shared contract: 7 steps with real scaffolding, top rung reviews in chat", async () => {
    await render();
    await click(button("Help me start"));
    expect(host.textContent).toContain("HELP STEP 1 OF 7");
    expect(host.textContent).toContain("Read it together");
    // help_opened carried the max ladder step shown.
    const help = eventMock.mock.calls.find((c) => (c[3] as HomeworkItemEvent).type === "help_opened");
    expect(help?.[2]).toBe(0);
    expect(help?.[4]).toBe(1);

    for (let step = 2; step <= 6; step += 1) await click(button("Next help step"));
    // Step 6 = the problem's REAL scaffolding line, never invented.
    expect(host.textContent).toContain("HELP STEP 6 OF 7");
    expect(host.textContent).toContain("Try renaming 1/4 in eighths.");

    await click(button("Next help step"));
    expect(host.textContent).toContain("HELP STEP 7 OF 7");
    const top = button("That’s every hint, let’s review together");
    await click(top);
    // Top of the ladder opens the REAL chat, never an answer reveal.
    expect(host.querySelector('[data-testid="homework-chat-panel"]')).toBeTruthy();
    const laddersteps = eventMock.mock.calls
      .filter((c) => (c[3] as HomeworkItemEvent).type === "help_opened")
      .map((c) => c[4]);
    expect(Math.max(...(laddersteps as number[]))).toBe(7);
  });

  it("ladder drops the scaffold rung when the problem carries no scaffolding (6 steps)", async () => {
    await render();
    await click(button("Next question")); // → problem 2, no scaffolding
    await click(button("Help me start"));
    expect(host.textContent).toContain("HELP STEP 1 OF 6");
    for (let i = 0; i < 5; i += 1) await click(button("Next help step"));
    expect(host.textContent).toContain("HELP STEP 6 OF 6");
    // The scaffold rung's lead never appears, nothing was invented for it.
    expect(host.textContent).not.toContain("Here’s the helper that came with this problem:");
    expect(button("That’s every hint, let’s review together")).toBeTruthy();
  });

  it("check my thinking sends the draft into the REAL chat and never renders a verdict", async () => {
    await render();
    await click(button("They ate the same amount"));
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);

    // The structured review message went through the real guided chat.
    expect(chatMock).toHaveBeenCalledTimes(1);
    const sent = chatMock.mock.calls[0][1];
    expect(sent).toContain("My answer for question 1");
    expect(sent).toContain("They ate the same amount");
    expect(sent).toContain("check my thinking");
    // HW-03: the turn names the item the learner is on (server resolves its text).
    expect(chatMock.mock.calls[0][3]).toEqual({ currentProblemNumber: 1 });

    // The tutor's REAL reply is the feedback…
    expect(host.textContent).toContain("Let us look at your thinking together.");
    // …plus the neutral confirmation. NO client-side verdict, ever.
    expect(host.textContent).toContain("Sent to Nova, let’s look at it together in the chat.");
    expect(host.textContent).not.toContain("You found it");
    expect(host.textContent).not.toContain("Good try");
    expect(host.textContent).not.toContain("Correct");
    expect(host.textContent).not.toContain("Incorrect");

    // The try was recorded as a real 'checked' item event.
    expect(eventMock.mock.calls.some((c) => (c[3] as HomeworkItemEvent).type === "checked" && c[2] === 0)).toBe(true);
  });

  it("HW-06: an integrity-gated reply renders the deterministic fallback with a visible note", async () => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "Let’s work through it step by step.", integrityGated: true },
    } as Awaited<ReturnType<typeof api.sendHomeworkMessage>>);
    await render();
    await click(button("They ate the same amount"));
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);
    expect(host.textContent).toContain("Let’s work through it step by step.");
    expect(host.querySelector('[data-testid="homework-chat-integrity-note"]')?.textContent).toBe(
      "I swapped in a safer reply so the thinking stays yours.",
    );
    // A gated reply is never a verdict.
    expect(host.textContent).not.toContain("Correct");
  });

  it("an ungated reply carries no integrity note", async () => {
    await render();
    await click(button("They ate the same amount"));
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-chat-integrity-note"]')).toBeNull();
  });

  it("check with no draft answer nudges instead of grading or sending", async () => {
    await render();
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);
    expect(chatMock).not.toHaveBeenCalled();
    expect(host.querySelector('[data-testid="homework-check-nudge"]')?.textContent).toContain(
      "Pick or type an answer first",
    );
  });

  it("completion sends REAL summarizeItems counts and the summary shows only real numbers", async () => {
    await render();
    // Mark problem 1 done (a learner decision), leave problem 2 merely seen.
    await click(host.querySelector('[data-testid="homework-mark-done"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-all-done"]') as HTMLElement);

    expect(completeMock).toHaveBeenCalledTimes(1);
    // summarizeItems over what really happened: tried counts done rows too.
    expect(completeMock.mock.calls[0][1]).toEqual({ problemsAttempted: 1, problemsCompleted: 1 });

    const summary = host.querySelector('[data-testid="homework-summary"]');
    expect(summary).toBeTruthy();
    expect(summary!.textContent).toContain("Honest count, only what really happened");
    expect(summary!.textContent).toContain("Completed");
    expect(summary!.textContent).toContain("1 done");
    expect(summary!.textContent).toContain("1 tried");
    expect(summary!.textContent).toContain("0 saved for later");
    // XP only from the real response.
    expect(summary!.textContent).toContain("+12 XP");
  });

  it("a failed progress read degrades to fresh all-not_seen chips (no fabricated resume)", async () => {
    listMock.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } });
    await render();
    expect(host.textContent).not.toContain("Welcome back");
    const chip1 = host.querySelector('[data-testid="homework-item-chip-1"]');
    expect(chip1?.textContent).toContain("Not seen");
    // Events still fire (and succeed), the learner is never blocked.
    expect(openedEvents()).toEqual([0]);
  });

  it("§10 non_verbal renders only the first two choices", async () => {
    await render({ profile: "non_verbal" });
    const group = host.querySelector('[data-testid="homework-choices"]');
    expect(group?.querySelectorAll("button")).toHaveLength(2);
    expect(group?.textContent).not.toContain("They ate the same amount");
  });

  it("§10 pre_symbolic: caregiver note + giant picture choices, no check/help/ask bar", async () => {
    const twoChoice: typeof problems = [
      { problem_number: 1, adapted: "Who ate more pizza?", choices: ["Maya", "Leo"] },
    ];
    await render({ profile: "pre_symbolic", problems: twoChoice });
    expect(host.textContent).toContain("Caregiver-guided");
    // A pick is a real try, recorded as a checked event, spoken, never graded.
    await click(button("Maya"));
    expect(eventMock.mock.calls.some((c) => (c[3] as HomeworkItemEvent).type === "checked")).toBe(true);
    expect(host.querySelector('[data-testid="homework-check"]')).toBeNull();
    expect(host.textContent).not.toContain("Help me start");
    expect(host.textContent).not.toContain("Ask Nova");
    // Break + exit remain reachable.
    expect(button("Break")).toBeTruthy();
    expect(host.querySelector('[data-testid="homework-exit-btn"]')).toBeTruthy();
  });

  it("does not show dictation when no policy response is available", async () => {
    speechPolicyAvailable = false;
    await render({ captureEnabled: true });
    expect(host.querySelector('[data-testid="homework-response-bar"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="homework-say-it"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-scratchpad"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="homework-read-to-me"]')).toBeTruthy();
  });

  it("does not show dictation when the policy denies capture", async () => {
    speechPolicyAvailable = true;
    speechPolicyAllowed = false;
    speechResponseLanguage = "en-US";
    await render({ captureEnabled: true });
    expect(host.querySelector('[data-testid="homework-say-it"]')).toBeNull();
  });

  it("does not show dictation when capture is disabled", async () => {
    speechPolicyAvailable = true;
    speechPolicyAllowed = true;
    speechResponseLanguage = "en-US";
    await render({ captureEnabled: false });
    expect(host.querySelector('[data-testid="homework-say-it"]')).toBeNull();
  });

  it("does not show dictation when recognition or the response language is missing", async () => {
    speechPolicyAvailable = true;
    speechPolicyAllowed = true;
    speechResponseLanguage = "en-US";
    recognitionSupported = false;
    await render({ captureEnabled: true });
    expect(host.querySelector('[data-testid="homework-say-it"]')).toBeNull();

    act(() => root?.unmount());
    host.remove();
    recognitionSupported = true;
    speechResponseLanguage = null;
    await render({ captureEnabled: true });
    expect(host.querySelector('[data-testid="homework-say-it"]')).toBeNull();
  });

  it("shows dictation only for supported recognition with enabled, allowed policy and response language", async () => {
    speechPolicyAvailable = true;
    speechPolicyAllowed = true;
    speechResponseLanguage = "en-US";
    await render({ captureEnabled: true });

    expect(host.querySelector('[data-testid="homework-say-it"]')).toBeTruthy();
    expect(speechOptions).toEqual({
      captureEnabled: true,
      captureContext: {
        kind: "homework",
        homeworkSessionId: session.sessionId,
        problemIndex: 0,
      },
    });
  });

  it("D10 trust note is real text on the page, never aria-hidden", async () => {
    await render();
    const note = host.querySelector('[data-testid="homework-trust-note"]');
    expect(note).toBeTruthy();
    expect(note!.getAttribute("aria-hidden")).toBeNull();
    expect((note!.textContent ?? "").trim().length).toBeGreaterThan(0);
  });

  it("hint_rung_shown names the SHARED contract's rung kind, never hint prose", async () => {
    await render();
    await click(button("Help me start"));
    const rungs = track.mock.calls.filter((c) => c[0] === "hint_rung_shown");
    expect(rungs).toHaveLength(1);
    expect(rungs[0][1]).toEqual({ kind: "reread", rung: 1, total: 7 });

    await click(button("Next help step"));
    const second = track.mock.calls.filter((c) => c[0] === "hint_rung_shown")[1];
    expect(second[1]).toEqual({ kind: "prompt", rung: 2, total: 7 });

    // Every rung kind that was reported is one of the closed four, and no
    // event ever carries the rung's words.
    for (const [, props] of track.mock.calls.filter((c) => c[0] === "hint_rung_shown")) {
      expect(["reread", "prompt", "scaffold", "review_chat"]).toContain(
        (props as { kind: string }).kind,
      );
      expect(Object.keys(props as object).sort()).toEqual(["kind", "rung", "total"]);
    }
  });

  it("homework_practice_completed carries real counts and no score", async () => {
    await render();
    await click(host.querySelector('[data-testid="homework-mark-done"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-all-done"]') as HTMLElement);
    const done = track.mock.calls.filter((c) => c[0] === "homework_practice_completed");
    expect(done).toHaveLength(1);
    expect(done[0][1]).toEqual({ count: 1, total: 2 });
  });

  it("rehydrates real prior rows on resume and lands on the in-flight item", async () => {
    apiMock.__rows.set(0, { itemIndex: 0, state: "done", hintStep: 0, updatedAt: "2026-08-25T01:00:00Z" });
    apiMock.__rows.set(1, { itemIndex: 1, state: "tried", hintStep: 2, updatedAt: "2026-08-25T02:00:00Z" });
    await render();
    expect(host.textContent).toContain("Welcome back");
    // Landed on the in-flight item (index 1), its opened event fired.
    expect(openedEvents()).toEqual([1]);
    expect(host.querySelector('[data-testid="homework-item-chip-0"]')?.textContent).toContain("Done");
  });
});
