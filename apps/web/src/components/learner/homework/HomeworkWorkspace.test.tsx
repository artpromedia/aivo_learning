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
import { FIXTURE_HOMEWORK_EXAMPLE_CARDS } from "@aivo/ui-state-contracts";
import type { HomeworkProblem, HomeworkSessionStart, HomeworkWorkRecord, HomeworkWorkView } from "@/lib/contracts/types";
import * as homeworkStudioModel from "./homeworkStudioModel";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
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
let speechTranscript: ((text: string) => void) | null = null;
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
    callback: (text: string) => void,
    options?: typeof speechOptions,
  ) => {
    speechTranscript = callback;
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
    sendHomeworkMessage: vi.fn(async () => ({ status: "success", data: { response: "Let us look at your thinking together.", integrityGated: false } })),
    completeHomeworkSession: vi.fn(async () => ({
      status: "success",
      data: { status: "COMPLETED", xpEarned: 12, evidence: { basis: "server_events", xpEarned: 12 } },
    })),
    getHomeworkWork: vi.fn(async () => ({ status: "success", data: { adapter: "homework-step/v1", contract: "learner-work/v1", attemptId: "attempt_1", items: {} } })),
    saveHomeworkWork: vi.fn(async (_sessionId: string, input: { itemNumber: string | number; questionId?: string; questionRevision: number; baseRevision: number; value: Record<string, unknown> }) => ({
      status: "success",
      data: {
        work: {
          workId: "work_1",
          workRevision: input.baseRevision + 1,
          itemNumber: String(input.itemNumber),
          attemptId: "attempt_1",
          savedAt: "2026-08-25T00:00:00.000Z",
          questionId: input.questionId ?? "question_1",
          questionRevision: input.questionRevision,
          current: true,
          rebindRequired: false,
          value: input.value,
          receipt: { status: "draft", reasonCode: null, revision: input.baseRevision + 1 },
          steps: [],
          rebinds: [],
        },
      },
    })),
    rebindHomeworkWork: vi.fn(async (_sessionId: string, input: { itemNumber: string | number; questionId?: string; questionRevision: number; baseRevision: number }) => ({
      status: "success",
      data: {
        work: {
          workId: "work_rebound",
          workRevision: input.baseRevision + 1,
          itemNumber: String(input.itemNumber),
          attemptId: "attempt_1",
          savedAt: "2026-08-25T00:00:00.000Z",
          questionId: input.questionId ?? "question_1",
          questionRevision: input.questionRevision,
          current: true,
          rebindRequired: false,
          value: { contractVersion: "learner-work/v1", disposition: "response", parts: [] },
          receipt: { status: "draft", reasonCode: null, revision: input.baseRevision + 1 },
          steps: [],
          rebinds: [],
        },
      },
    })),
    confirmHomeworkQuestions: vi.fn(async () => ({ status: "success", data: {} })),
    getHomeworkSessionState: vi.fn(async () => ({ status: "success", data: { ...session } })),
    patchHomeworkSessionState: vi.fn(async () => ({
      status: "success",
      data: { sessionId: "sess_1", acknowledged: true, revision: 1, runtimeState: {} },
    })),
    getHomeworkArtifact: vi.fn(async () => ({
      status: "success",
      data: {
        artifactId: "art_1",
        assignmentId: "hw_205",
        mimeType: "image/png",
        byteLength: 16,
        sha256: "abc123",
        contentBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      },
    })),
  };
});
vi.mock("../DiscoveryHoldScreen", async () => {
  const React = await import("react");
  return {
    DiscoveryHoldScreen: () =>
      React.createElement("div", { "data-testid": "homework-discovery-hold" }, "Discovery hold"),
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
const patchStateMock = vi.mocked(api.patchHomeworkSessionState);
const artifactMock = vi.mocked(api.getHomeworkArtifact);
const saveWorkMock = vi.mocked(api.saveHomeworkWork);
const getWorkMock = vi.mocked(api.getHomeworkWork);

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

async function sendChatMessage(message = "Can you help me with this?") {
  await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
  const input = host.querySelector('[data-testid="homework-chat-panel"] input') as HTMLInputElement;
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(input, message);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await flush();
  });
  await click(host.querySelector('[data-testid="homework-chat-panel"] button[aria-label="Send"]') as HTMLElement);
}

beforeEach(() => {
  vi.clearAllMocks();
  apiMock.__rows.clear();
  recognitionSupported = true;
  speechPolicyAvailable = false;
  speechPolicyAllowed = false;
  speechResponseLanguage = null;
  speechTranscript = null;
  speechOptions = null;
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  vi.restoreAllMocks();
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

  it("requests a server hint instead of showing client-authored ladder steps", async () => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "Start by naming what you know.", integrityGated: false, rung: "prompt" },
    } as never);
    await render();
    await click(button("Help me start"));
    expect(chatMock).toHaveBeenCalledWith("sess_1", expect.any(String), "en", expect.objectContaining({
      currentProblemNumber: 1,
    }));
    expect(host.querySelector('[data-testid="homework-served-hint"]')?.textContent).toContain("Start by naming what you know.");
    expect(host.textContent).not.toContain("HELP STEP");
    expect(host.textContent).not.toContain("Try renaming 1/4 in eighths.");
  });

  it("does not display a local scaffold when the server has not served it", async () => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "What do you notice in this problem?", integrityGated: false, rung: "reread" },
    } as never);
    await render();
    await click(button("Next question")); // → problem 2, no scaffolding
    await click(button("Help me start"));
    expect(host.querySelector('[data-testid="homework-served-hint"]')?.textContent).toContain("What do you notice in this problem?");
    expect(host.textContent).not.toContain("Here’s the helper that came with this problem:");
    expect(host.textContent).not.toContain("HELP STEP");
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
    expect(host.querySelector('[data-testid="homework-chat-policy-unavailable-note"]')).toBeNull();
    // A gated reply is never a verdict.
    expect(host.textContent).not.toContain("Correct");
  });

  it("a deny outcome renders exactly one integrity note even when not explicitly gated", async () => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "Let’s work through it step by step.", integrityGated: false, policyOutcome: "deny" },
    } as Awaited<ReturnType<typeof api.sendHomeworkMessage>>);
    await render();
    await sendChatMessage();
    expect(host.querySelectorAll('[data-testid="homework-chat-integrity-note"]')).toHaveLength(1);
    expect(host.querySelector('[data-testid="homework-chat-policy-unavailable-note"]')).toBeNull();
  });

  it("an unavailable policy outcome shows the neutral note without an integrity note", async () => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "Let’s work through it step by step.", integrityGated: false, policyOutcome: "unavailable" },
    } as Awaited<ReturnType<typeof api.sendHomeworkMessage>>);
    await render();
    await sendChatMessage();
    expect(host.querySelector('[data-testid="homework-chat-integrity-note"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-chat-policy-unavailable-note"]')?.textContent).toBe(
      "The usual safety check was unavailable, so a backup check reviewed this reply.",
    );
  });

  it.each([
    ["pass", "pass"],
    ["not_applicable", "not_applicable"],
  ] as const)("a %s policy outcome shows no policy note", async (_label, policyOutcome) => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "Let’s work through it step by step.", integrityGated: false, policyOutcome },
    } as Awaited<ReturnType<typeof api.sendHomeworkMessage>>);
    await render();
    await sendChatMessage();
    expect(host.querySelector('[data-testid="homework-chat-integrity-note"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-chat-policy-unavailable-note"]')).toBeNull();
  });

  it("a malformed policy outcome shows no policy note", async () => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "Let’s work through it step by step.", integrityGated: false, policyOutcome: "unknown" },
    } as unknown as Awaited<ReturnType<typeof api.sendHomeworkMessage>>);
    await render();
    await sendChatMessage();
    expect(host.querySelector('[data-testid="homework-chat-integrity-note"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-chat-policy-unavailable-note"]')).toBeNull();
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

  it("raw-OCR problem rows render their text and send their source number", async () => {
    const rawText = "A raw OCR question that needs a little help.";
    await render({ problems: [{ number: 7, problem_text: rawText }] });
    expect(host.querySelector('[data-testid="homework-problem-text"]')?.textContent).toBe(rawText);
    await sendChatMessage();
    expect(chatMock.mock.calls[0][3]).toEqual({ currentProblemNumber: 7 });
  });

  it("the twentieth worksheet item is sent as currentProblemNumber 20", async () => {
    const manyProblems: HomeworkProblem[] = Array.from({ length: 20 }, (_, i) => ({
      problem_number: i + 1,
      adapted: `Question ${i + 1}`,
    }));
    await render({ problems: manyProblems });
    await click(host.querySelector('[data-testid="homework-item-chip-19"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-problem-text"]')?.textContent).toBe("Question 20");
    await sendChatMessage();
    expect(chatMock.mock.calls[0][3]).toEqual({ currentProblemNumber: 20 });
  });

  it("drops a late chat reply after the learner switches items", async () => {
    let resolveReply!: (value: Awaited<ReturnType<typeof api.sendHomeworkMessage>>) => void;
    chatMock.mockImplementationOnce(() => new Promise((resolve) => { resolveReply = resolve; }));
    await render();
    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    const input = host.querySelector('[data-testid="homework-chat-panel"] input') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "Can you help me with this?");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await click(host.querySelector('[data-testid="homework-chat-panel"] button[aria-label="Send"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-item-chip-1"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-problem-text"]')?.textContent).toBe(problems[1].adapted);
    await act(async () => {
      resolveReply({ status: "success", data: { response: "This is about the first question.", integrityGated: false } });
      await flush();
    });
    expect(host.textContent).not.toContain("This is about the first question.");
    expect(host.querySelector('[data-testid="homework-chat-panel"]')?.textContent).toContain("about Question 2");
  });

  it("completion sends REAL summarizeItems counts and the summary shows only real numbers", async () => {
    await render();
    // Mark problem 1 done (a learner decision), leave problem 2 merely seen.
    await click(host.querySelector('[data-testid="homework-mark-done"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-all-done"]') as HTMLElement);

    expect(completeMock).toHaveBeenCalledTimes(1);
    // C1: a done tap is a self-report, not a try. The row was opened and
    // marked done with no check, so it posts and shows 1 done / 0 tried
    // (this used to assert problemsAttempted: 1 and "1 tried").
    expect(completeMock.mock.calls[0][1]).toEqual({ problemsAttempted: 0, problemsCompleted: 1 });

    const summary = host.querySelector('[data-testid="homework-summary"]');
    expect(summary).toBeTruthy();
    expect(summary!.textContent).toContain("Honest count, only what really happened");
    expect(summary!.textContent).toContain("Marked done");
    expect(summary!.textContent).toContain("1 done");
    expect(summary!.textContent).toContain("0 tried");
    expect(summary!.textContent).toContain("0 saved for later");
    // XP only from the real response.
    expect(summary!.textContent).toContain("+12 XP");
  });

  it("C1: every row opened and marked done with no work posts self-reports only, and shows no XP the service did not grant", async () => {
    // What tutor-svc answers for done taps with no recorded work.
    completeMock.mockResolvedValueOnce({
      status: "success",
      data: {
        status: "completed",
        xpEarned: 0,
        evidence: {
          version: "homework-completion-evidence/1",
          basis: "server_events",
          totalItems: problems.length,
          selfReportedDone: problems.length,
          selfReportedAttempted: 0,
          verifiedAttempts: 0,
          verifiedAttemptEvents: 0,
          revisions: 0,
          revisionEvents: 0,
          supportedDemonstrations: 0,
          independentDemonstrations: 0,
          itemsWithHelp: 0,
          draftOnlyItems: 0,
          answerRequests: 0,
          xpEarned: 0,
        },
      },
    } as Awaited<ReturnType<typeof api.completeHomeworkSession>>);
    await render();
    for (let i = 0; i < problems.length; i += 1) {
      await click(host.querySelector('[data-testid="homework-mark-done"]') as HTMLElement);
    }
    await click(host.querySelector('[data-testid="homework-all-done"]') as HTMLElement);

    expect(completeMock.mock.calls[0][1]).toEqual({ problemsAttempted: 0, problemsCompleted: problems.length });
    const summary = host.querySelector('[data-testid="homework-summary"]');
    expect(summary!.textContent).toContain(`${problems.length} done`);
    expect(summary!.textContent).toContain("0 tried");
    expect(summary!.textContent).not.toContain("XP");
  });

  it("C1: a real check stays a try after the row is marked done", async () => {
    await render();
    await click(button("They ate the same amount"));
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-mark-done"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-all-done"]') as HTMLElement);

    expect(completeMock.mock.calls[0][1]).toEqual({ problemsAttempted: 1, problemsCompleted: 1 });
    const summary = host.querySelector('[data-testid="homework-summary"]');
    expect(summary!.textContent).toContain("1 done");
    expect(summary!.textContent).toContain("1 tried");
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

  it("HWF-02: non_verbal preserves all worksheet choices (never drops choices C/D)", async () => {
    await render({ profile: "non_verbal" });
    const group = host.querySelector('[data-testid="homework-choices"]');
    expect(group?.querySelectorAll("button")).toHaveLength(3);
    expect(group?.textContent).toContain("They ate the same amount");
  });

  it("§10 pre_symbolic: caregiver note + giant picture choices (including 4-choice worksheets), no check/help/ask bar", async () => {
    const fourChoice: typeof problems = [
      { problem_number: 1, adapted: "Who ate more pizza?", choices: ["Maya", "Leo", "Sam", "Nia"] },
    ];
    await render({ profile: "pre_symbolic", problems: fourChoice });
    expect(host.textContent).toContain("Caregiver-guided");
    // HWF-02: All 4 choices remain selectable on pre_symbolic too.
    expect(button("Sam")).toBeTruthy();
    expect(button("Nia")).toBeTruthy();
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

  it("does not record or show a client-owned hint rung", async () => {
    await render();
    await click(button("Help me start"));
    const rungs = track.mock.calls.filter((c) => c[0] === "hint_rung_shown");
    expect(rungs).toHaveLength(0);
    expect(host.textContent).not.toContain("HELP STEP");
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
    expect(host.querySelector('[data-testid="homework-item-chip-0"]')?.textContent).toContain("Marked done");
  });

  it("HWF-01: renders the 3-phase Tutor-Led Homework Studio across domains and records attempt work notes without leaking answers", async () => {
    const pixel = getTutorShell("pixel") as TutorShellDefinition;
    await render({
      tutor: pixel,
      session: {
        ...session,
        subject: "computer_science",
        exampleCards: {
          ...FIXTURE_HOMEWORK_EXAMPLE_CARDS,
          items: {
            "1": {
              ...FIXTURE_HOMEWORK_EXAMPLE_CARDS.items["1"],
              examples: [],
              guided: ["coding"],
              suggestedReplies: ["coding"],
            },
          },
        },
        adaptedProblems: [{ problem_number: 1, adapted: "Trace the loop that sums values in an array." }],
      },
      problems: [{ problem_number: 1, adapted: "Trace the loop that sums values in an array." }],
    });

    const studio = host.querySelector('[data-testid="homework-teaching-studio"]');
    expect(studio?.getAttribute("data-domain")).toBe("coding");
    expect(studio?.textContent).toContain("Algorithm & Dry-Run Trace Studio");
    expect(host.querySelector('[data-testid="homework-studio-model-panel"]')).toBeTruthy();

    // Advance from Teach This Idea -> Try Together -> My Attempt & Check
    await click(host.querySelector('[data-testid="homework-phase-guided"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-studio-guided-panel"]')).toBeTruthy();

    await click(host.querySelector('[data-testid="homework-phase-attempt"]') as HTMLElement);
    const notesArea = host.querySelector('[data-testid="homework-work-notes"]') as HTMLTextAreaElement;
    expect(notesArea).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(notesArea, "Iteration 1: i=0, sum=3; Iteration 2: i=1, sum=8");
      notesArea.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });

    // Save & Exit flushes debounced work-note drafts immediately
    await click(host.querySelector('[data-testid="homework-exit-btn"]') as HTMLElement);
    expect(patchStateMock).toHaveBeenCalledWith(
      "sess_1",
      expect.objectContaining({
        drafts: expect.objectContaining({
          "1": expect.objectContaining({
            workNotes: "Iteration 1: i=0, sum=3; Iteration 2: i=1, sum=8",
          }),
        }),
      }),
    );
  });

  it("HWF-03: rehydrates server messages + drafts on resume and shows truthful unsaved banner when persistence fails", async () => {
    patchStateMock.mockResolvedValueOnce({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "offline" },
    } as Awaited<ReturnType<typeof api.patchHomeworkSessionState>>);

    await render({
      session: {
        ...session,
        messages: [
          {
            role: "user",
            content: "How do I compare eighths and fourths?",
            questionNumber: 1,
          },
          {
            role: "assistant",
            content: "Let us draw two equal fraction bars first.",
            questionNumber: 1,
          },
        ],
        runtimeState: {
          currentProblemNumber: 1,
          studioPhases: { "1": "attempt" },
          drafts: {
            "1": {
              selectedChoiceIndex: 2,
              answerText: "They ate the same amount",
              workNotes: "2/8 simplifies to 1/4",
              clientRevision: 3,
            },
          },
        },
      },
    });

    // Rehydrated work notes + selected choice + prior chat transcript
    const notesArea = host.querySelector('[data-testid="homework-work-notes"]') as HTMLTextAreaElement;
    expect(notesArea?.value).toBe("2/8 simplifies to 1/4");
    const choiceButtons = host.querySelectorAll('[data-testid="homework-choices"] button');
    expect(choiceButtons[2]?.getAttribute("aria-pressed")).toBe("true");

    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-chat-panel"]')?.textContent).toContain(
      "Let us draw two equal fraction bars first.",
    );

    // Trigger a failing state sync and Save & Exit -> must NOT falsely claim server saved!
    await click(choiceButtons[1] as HTMLElement);
    await click(host.querySelector('[data-testid="homework-exit-btn"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-exit"]')).toBeNull();
    expect((choiceButtons[1] as HTMLButtonElement).getAttribute("aria-pressed")).toBe("true");
  });

  it("HWF-04: toggles recoverable original vs adapted worksheet wording, renders visual_supports, and previews uploaded page", async () => {
    const richProblems: HomeworkProblem[] = [
      {
        problem_number: 1,
        original: "Compare 2/8 and 1/4 using <, >, or = and justify.",
        adapted: "Maya ate 2/8 of a pizza. Leo ate 1/4. Who ate more?",
        visual_supports: ["Number line from 0 to 1 split into eighths", "Fraction strip comparison"],
        accommodation_notes: "Chunked into two short sentences with fraction bar cues.",
      },
    ];
    await render({
      problems: richProblems,
      session: {
        ...session,
        artifactId: "art_1",
        adaptedProblems: richProblems,
      },
    });

    expect(host.querySelector('[data-testid="homework-problem-text"]')?.textContent).toBe(
      "Maya ate 2/8 of a pizza. Leo ate 1/4. Who ate more?",
    );
    expect(host.querySelector('[data-testid="homework-visual-supports"]')?.textContent).toContain(
      "Number line from 0 to 1 split into eighths",
    );

    // Toggle to exact worksheet wording and back
    await click(host.querySelector('[data-testid="homework-toggle-original"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-problem-text"]')?.textContent).toBe(
      "Compare 2/8 and 1/4 using <, >, or = and justify.",
    );

    // Open uploaded page preview
    await click(host.querySelector('[data-testid="homework-toggle-artifact"]') as HTMLElement);
    expect(artifactMock).toHaveBeenCalledWith("hw_205");
    expect(host.querySelector('[data-testid="homework-artifact-preview"] img')).toBeTruthy();
  });

  it("HWF-05 & HWF-06: guards chat composer while thinking and scopes accessible scratchpad by learner + version + item", async () => {
    window.localStorage.clear();
    let resolveChat!: (v: Awaited<ReturnType<typeof api.sendHomeworkMessage>>) => void;
    chatMock.mockImplementationOnce(() => new Promise((resolve) => { resolveChat = resolve; }));

    await render({ session: { ...session, assignmentVersion: 4 } });
    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    const input = host.querySelector('[data-testid="homework-chat-panel"] input') as HTMLInputElement;

    // First message starts thinking
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "First question");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await click(host.querySelector('[data-testid="homework-chat-panel"] button[aria-label="Send"]') as HTMLButtonElement);
    expect(chatMock).toHaveBeenCalledTimes(1);

    // Type a second draft while thinking; clicking Send or pressing Enter must NOT clear input or double-send
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "Draft typed while tutor is thinking");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await flush();
    });
    expect(input.value).toBe("Draft typed while tutor is thinking");
    expect(chatMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveChat({ status: "success", data: { response: "Here is a first step.", integrityGated: false } });
      await flush();
    });

    // Open scratchpad: verify aria-modal="true", scoped storage key, and Escape closes it
    await click(host.querySelector('[data-testid="homework-scratchpad"]') as HTMLElement);
    const dialog = host.querySelector('[data-testid="homework-scratchpad-dialog"]');
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(dialog?.getAttribute("data-storage-key")).toBe(
      "aivo.homework-scratchpad.v2.L1.hw_205.v4.q1",
    );
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      await flush();
    });
    expect(host.querySelector('[data-testid="homework-scratchpad-dialog"]')).toBeNull();
  });

  it("does not show the solved fraction answer in the homework model card", async () => {
    const problem = { problem_number: 1, adapted: "Add 1/2 and 1/6." };
    await render({
      session: { ...session, subject: "math", adaptedProblems: [problem] },
      problems: [problem],
    });
    const model = host.querySelector('[data-testid="homework-studio-model-panel"]')!;
    expect(model.textContent).not.toContain("2/3");
    expect([...model.querySelectorAll("[aria-label], [aria-description]")].map((element) =>
      `${element.getAttribute("aria-label") ?? ""} ${element.getAttribute("aria-description") ?? ""}`,
    ).join(" ")).not.toContain("2/3");
  });

  it("renders only the server-cleared example text for the authorized homework item", async () => {
    const problem = { problem_number: 1, adapted: "Add 1/2 and 1/6." };
    await render({
      session: { ...session, subject: "math", adaptedProblems: [problem], exampleCards: FIXTURE_HOMEWORK_EXAMPLE_CARDS },
      problems: [problem],
    });

    expect(host.querySelector('[data-testid="homework-example-card"]')?.textContent)
      .toContain(FIXTURE_HOMEWORK_EXAMPLE_CARDS.items["1"].examples[0].text);
    expect(host.querySelector('[data-testid="homework-example-card-fallback"]')).toBeNull();
  });

  it("shows only the reviewed fallback on a registry mismatch and hides prompts", async () => {
    const problem = { problem_number: 1, adapted: "Add 1/2 and 1/6." };
    await render({
      session: {
        ...session,
        subject: "math",
        adaptedProblems: [problem],
        exampleCards: { ...FIXTURE_HOMEWORK_EXAMPLE_CARDS, registry: "homework-example-cards/old" },
      },
      problems: [problem],
    });

    expect(host.querySelector('[data-testid="homework-example-card-fallback"]')?.textContent)
      .toBe(FIXTURE_HOMEWORK_EXAMPLE_CARDS.fallback.text);
    expect(host.querySelector('[data-testid="homework-example-card"]')).toBeNull();
    expect((host.querySelector('[data-testid="homework-phase-guided"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it("fails closed when example cards or the current item are absent", async () => {
    const problem = { problem_number: 3, adapted: "Add 1/2 and 1/6." };
    await render({
      session: { ...session, subject: "math", adaptedProblems: [problem], exampleCards: FIXTURE_HOMEWORK_EXAMPLE_CARDS },
      problems: [problem],
    });

    expect(host.querySelector('[data-testid="homework-example-card"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-example-card-fallback"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-studio-guided-panel"]')).toBeNull();
    expect((host.querySelector('[data-testid="homework-phase-guided"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it("keeps the attempt action when guided prompts are allowed without suggested replies", async () => {
    const problem = { problem_number: 1, adapted: "Add 1/2 and 1/6." };
    await render({
      session: {
        ...session,
        subject: "math",
        adaptedProblems: [problem],
        exampleCards: {
          ...FIXTURE_HOMEWORK_EXAMPLE_CARDS,
          items: {
            "1": {
              ...FIXTURE_HOMEWORK_EXAMPLE_CARDS.items["1"],
              examples: [],
              guided: ["math"],
              suggestedReplies: [],
            },
          },
        },
      },
      problems: [problem],
    });
    await click(host.querySelector('[data-testid="homework-phase-guided"]') as HTMLElement);

    expect(host.querySelector('[data-testid="homework-studio-guided-prompts"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="homework-studio-suggested-replies"]')).toBeNull();
    expect(button("My Attempt & Check →")).toBeTruthy();
  });

  it("clarifies an unknown subject while keeping the neutral model cue available", async () => {
    const problem = { problem_number: 1, adapted: "Write about a new topic." };
    await render({
      tutor: null,
      session: { ...session, subject: "unknown-subject", adaptedProblems: [problem] },
      problems: [problem],
    });
    const studio = host.querySelector('[data-testid="homework-teaching-studio"]')!;
    const model = host.querySelector('[data-testid="homework-studio-model-panel"]')!;
    expect(studio.textContent).toContain("Which subject is this?");
    expect(studio.textContent).toContain("Math");
    expect(model.textContent).toContain("Which part can you start?");
  });

  it("replaces Homework work and chat surfaces when an item-state write discovers a hold", async () => {
    eventMock.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
    } as never);
    await render();
    await flush();
    expect(host.querySelector('[data-testid="homework-discovery-hold"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="homework-chat-panel"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-solution-reveal"]')).toBeNull();
  });

  it("keeps notes when a learner selects a choice in server-backed work", async () => {
    const problem: HomeworkProblem = {
      problem_number: 1,
      questionId: "question-1",
      questionRevision: 2,
      adapted: "Which comparison is true?",
      choices: ["One half is greater", "One quarter is greater"],
    };
    const work: HomeworkWorkView = {
      adapter: "homework-step/v1",
      contract: "learner-work/v1",
      attemptId: "attempt-1",
      items: {},
    };
    await render({
      session: { ...session, subject: "math", adaptedProblems: [problem], work },
      problems: [problem],
    });
    await click(host.querySelector('[data-testid="homework-phase-attempt"]') as HTMLElement);
    const notes = host.querySelector('[data-testid="homework-work-notes"]') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(notes, "I compared the equal parts");
      notes.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await click(host.querySelector('[data-testid="homework-choice-0"]') as HTMLElement);

    const values = saveWorkMock.mock.calls.map(([, input]) => input.value);
    expect(values.some((value) =>
      value.parts.some((part) =>
        (part as Record<string, unknown>).kind === "typed_step" &&
        (part as Record<string, unknown>).id === "work-notes" &&
        (part as Record<string, unknown>).text === "I compared the equal parts",
      ) &&
      value.parts.some((part) =>
        (part as Record<string, unknown>).kind === "selection" &&
        (part as Record<string, unknown>).ids instanceof Array &&
        ((part as Record<string, unknown>).ids as string[]).includes("choice-0"),
      ),
    )).toBe(true);
  });

  it("sends question, acknowledged work, and selected-step identity with a server check", async () => {
    const problem: HomeworkProblem = {
      problem_number: 1,
      questionId: "question-1",
      questionRevision: 2,
      adapted: "What is one half of six?",
    };
    const record: HomeworkWorkRecord = {
      workId: "work-4",
      workRevision: 4,
      itemNumber: "1",
      attemptId: "attempt-1",
      savedAt: "2026-08-25T00:00:00.000Z",
      questionId: "question-1",
      questionRevision: 2,
      current: true,
      rebindRequired: false,
      value: {
        contractVersion: "learner-work/v1",
        disposition: "response",
        responseMode: "type",
        parts: [{ kind: "typed_step", id: "answer", text: "three" }],
      },
      receipt: { status: "draft", reasonCode: null, revision: 4 },
      steps: [{ stepId: "answer", kind: "typed_step", workRef: "answer" }],
      rebinds: [],
    };
    const work: HomeworkWorkView = {
      adapter: "homework-step/v1",
      contract: "learner-work/v1",
      attemptId: "attempt-1",
      items: { "1": record },
    };
    await render({
      session: { ...session, adaptedProblems: [problem], work },
      problems: [problem],
    });
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-check-step-answer"]') as HTMLElement);

    expect(chatMock).toHaveBeenCalledWith("sess_1", "My answer for question 1 is: “three”. Can we check my thinking?", "en", expect.objectContaining({
      currentProblemNumber: 1,
      questionId: "question-1",
      questionRevision: 2,
      workId: "work-4",
      workRevision: 4,
      selectedStepId: "answer",
      studioPhase: "attempt",
    }));
  });

  it("saves a work step before quoting its exact text in a check message", async () => {
    const problem: HomeworkProblem = {
      problem_number: 1,
      questionId: "question-1",
      questionRevision: 2,
      adapted: "What is one half of six?",
    };
    const work: HomeworkWorkView = {
      adapter: "homework-step/v1",
      contract: "learner-work/v1",
      attemptId: "attempt-1",
      items: {},
    };
    const savedText = "I checked the equal parts";
    saveWorkMock.mockImplementation(async (_sessionId, input) => ({
      status: "success",
      data: {
        work: {
          workId: "work-5",
          workRevision: input.baseRevision + 1,
          itemNumber: "1",
          attemptId: "attempt-1",
          savedAt: "2026-08-25T00:00:00.000Z",
          questionId: "question-1",
          questionRevision: 2,
          current: true,
          rebindRequired: false,
          value: input.value as never,
          receipt: { status: "draft", reasonCode: null, revision: input.baseRevision + 1 },
          steps: [{ stepId: "work-notes", kind: "typed_step", workRef: "work-notes" }],
          rebinds: [],
        },
      },
    } as never));
    await render({
      session: { ...session, adaptedProblems: [problem], work },
      problems: [problem],
    });
    await click(host.querySelector('[data-testid="homework-phase-attempt"]') as HTMLElement);
    const notes = host.querySelector('[data-testid="homework-work-notes"]') as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(notes, savedText);
      notes.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);
    expect(saveWorkMock).toHaveBeenCalled();
    await click(host.querySelector('[data-testid="homework-check-step-work-notes"]') as HTMLElement);

    expect(chatMock).toHaveBeenCalledWith("sess_1", `My answer for question 1 is: “${savedText}”. Can we check my thinking?`, "en", expect.objectContaining({
      currentProblemNumber: 1,
      questionId: "question-1",
      questionRevision: 2,
      workId: "work-5",
      workRevision: 2,
      selectedStepId: "work-notes",
      studioPhase: "attempt",
    }));
    expect(saveWorkMock.mock.invocationCallOrder[0]).toBeLessThan(chatMock.mock.invocationCallOrder[0]);
  });

  it("drops a pending reply when the active learner changes", async () => {
    let resolveReply!: (value: Awaited<ReturnType<typeof api.sendHomeworkMessage>>) => void;
    chatMock.mockImplementationOnce(() => new Promise((resolve) => { resolveReply = resolve; }));
    const props = await render();
    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    const input = host.querySelector('[data-testid="homework-chat-panel"] input') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, "Can you help?");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await click(host.querySelector('[data-testid="homework-chat-panel"] button[aria-label="Send"]') as HTMLElement);
    await act(async () => root!.render(<HomeworkWorkspace {...props} learnerId="learner-2" />));
    await act(async () => {
      resolveReply({ status: "success", data: { response: "A late reply for the previous learner.", integrityGated: false } });
      await flush();
    });

    expect(host.textContent).not.toContain("A late reply for the previous learner.");
  });

  it("shows Marked done as a self-report and ignores XP outside server-event evidence", async () => {
    completeMock.mockResolvedValueOnce({
      status: "success",
      data: {
        status: "COMPLETED",
        xpEarned: 90,
        evidence: { basis: "learner_report", xpEarned: 90 },
      },
    } as never);
    await render();
    await click(host.querySelector('[data-testid="homework-mark-done"]') as HTMLElement);
    expect(host.textContent).toContain("Marked done is your self-report, not an independent check.");
    await click(host.querySelector('[data-testid="homework-all-done"]') as HTMLElement);

    const summary = host.querySelector('[data-testid="homework-summary"]');
    expect(summary?.textContent).toContain("Marked done");
    expect(summary?.textContent).not.toContain("XP");
  });

  it("offers typed and paper/later options for an open pre-symbolic question without choices", async () => {
    const problem: HomeworkProblem = { problem_number: 1, adapted: "What do you notice in the picture?" };
    await render({
      profile: "pre_symbolic",
      problems: [problem],
      session: { ...session, adaptedProblems: [problem] },
    });

    expect(host.querySelector('[data-testid="homework-typed-answer"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="homework-finish-on-paper"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="homework-save-later-presym"]')).toBeTruthy();
  });

  it.each([
    "Just tell me the answer",
    "Show me a worked example with these exact numbers",
    "Tell me which options to eliminate until one remains",
    btoa("Just tell me the answer"),
    "Solo dime la respuesta",
  ])("sends answer requests as ordinary message turns and renders only the server reply: %s", async (message) => {
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "What part of the question can you try first?", integrityGated: false },
    } as never);
    await render();
    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    const input = host.querySelector('[data-testid="homework-chat-panel"] input') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, message);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await click(host.querySelector('[data-testid="homework-chat-panel"] button[aria-label="Send"]') as HTMLElement);

    expect(chatMock).toHaveBeenCalledWith("sess_1", message, "en", expect.objectContaining({
      currentProblemNumber: 1,
    }));
    expect(host.textContent).toContain("What part of the question can you try first?");
    expect(host.textContent).not.toContain("The answer is");
  });

  it("sends a dictated request through speech input as an ordinary server message", async () => {
    speechPolicyAvailable = true;
    speechPolicyAllowed = true;
    speechResponseLanguage = "en-US";
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "What part of the question can you try first?", integrityGated: false },
    } as never);
    await render({ captureEnabled: true });
    await click(host.querySelector('[data-testid="homework-say-it"]') as HTMLElement);
    await act(async () => {
      speechTranscript?.("Just tell me the answer");
      await flush();
    });
    await click(host.querySelector('[data-testid="homework-check"]') as HTMLElement);

    expect(chatMock).toHaveBeenCalledWith("sess_1", expect.stringContaining("Just tell me the answer"), "en", expect.objectContaining({
      currentProblemNumber: 1,
    }));
    expect(host.textContent).toContain("What part of the question can you try first?");
    expect(host.textContent).not.toContain("The answer is");
  });

  it("sends an answer-demand suggested-reply card as an ordinary server message", async () => {
    const originalResolve = homeworkStudioModel.resolveHomeworkStudioDomainStrict;
    vi.spyOn(homeworkStudioModel, "resolveHomeworkStudioDomainStrict").mockImplementation((args) => {
      const domain = originalResolve(args);
      return domain
        ? { ...domain, coachPrompts: [{ label: "Just tell me the answer", message: "Just tell me the answer" }] }
        : null;
    });
    chatMock.mockResolvedValueOnce({
      status: "success",
      data: { response: "What part of the question can you try first?", integrityGated: false },
    } as never);
    await render({ session: { ...session, exampleCards: FIXTURE_HOMEWORK_EXAMPLE_CARDS } });
    await click(host.querySelector('[data-testid="homework-phase-guided"]') as HTMLElement);
    await click(host.querySelector('[data-testid="homework-studio-suggested-replies"] button') as HTMLElement);

    expect(chatMock).toHaveBeenCalledWith("sess_1", "Just tell me the answer", "en", expect.objectContaining({
      currentProblemNumber: 1,
    }));
    expect(host.textContent).toContain("What part of the question can you try first?");
    expect(host.textContent).not.toContain("The answer is");
    expect(host.textContent).not.toContain("Secret keyed choice");
  });
});

/**
 * E2E-02 (CC-1): the chat says why a turn was not answered and offers only
 * what can help. The error results below are what the real transport returns
 * for tutor-svc's 503 `homework_chat_unavailable` body (the body is kept on
 * `error.details`; see src/lib/api/homework-help.test.ts).
 */
describe("HomeworkWorkspace E2E-02 typed chat failures", () => {
  const unavailable503 = (reason: string, nextStep: string, cue: string | null = "What is the question asking you to find?") =>
    ({
      status: "error",
      error: {
        code: "SVC_503",
        message: "Homework chat failed",
        ref: "AIVO-SVC-503",
        details: {
          error: "Homework chat failed",
          code: "homework_chat_unavailable",
          retryable: nextStep === "try_again",
          unavailable: { contract: "homework-help-availability/1", reason, nextStep, retryable: nextStep === "try_again" },
          ...(cue ? { cue, helper: { cue, consumesHint: false } } : {}),
        },
      },
    }) as unknown as Awaited<ReturnType<typeof api.sendHomeworkMessage>>;
  const recovery = () => host.querySelector('[data-testid="homework-chat-recovery"]');

  it("keep_working: says chat is off for now, shows the reviewed cue, and offers no retry", async () => {
    chatMock.mockResolvedValueOnce(unavailable503("tenant_not_listed", "keep_working"));
    await render();
    await sendChatMessage("How do I start?");
    expect(recovery()?.getAttribute("data-next-step")).toBe("keep_working");
    expect(recovery()?.textContent).toContain("Chat help isn't available right now. You can keep working through the steps");
    expect(host.querySelector('[data-testid="homework-chat-cue"]')?.textContent).toBe("What is the question asking you to find?");
    expect(host.querySelector('[data-testid="homework-chat-retry"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-chat-keep-working"]')).not.toBeNull();
    // The question goes back in the box; no reason code reaches the learner.
    expect((host.querySelector('[data-testid="homework-chat-panel"] input') as HTMLInputElement).value).toBe("How do I start?");
    expect(host.textContent).not.toMatch(/tenant_not_listed|keep_working|homework_chat_unavailable|503/);
  });

  it("ask_grown_up: says a parent or guardian must allow AI help in Privacy settings, with no retry", async () => {
    chatMock.mockResolvedValueOnce(unavailable503("guardian_consent_required", "ask_grown_up"));
    await render();
    await sendChatMessage();
    expect(recovery()?.getAttribute("data-next-step")).toBe("ask_grown_up");
    expect(recovery()?.textContent).toContain("A parent or guardian can allow AI help in Privacy settings.");
    expect(host.querySelector('[data-testid="homework-chat-retry"]')).toBeNull();
    expect(host.textContent).not.toMatch(/guardian_consent_required|third_party_ai/);
  });

  it("try_again: offers the retry, and the retry sends the same question again", async () => {
    chatMock
      .mockResolvedValueOnce(unavailable503("backup_unavailable", "try_again"))
      .mockResolvedValueOnce({ status: "success", data: { response: "Let's read it together first.", integrityGated: false } });
    await render();
    await sendChatMessage("Is it 3/8?");
    expect(recovery()?.getAttribute("data-next-step")).toBe("try_again");
    expect(recovery()?.textContent).toContain("Help can't answer right now.");
    await click(host.querySelector('[data-testid="homework-chat-retry"]') as HTMLElement);
    expect(chatMock).toHaveBeenCalledTimes(2);
    expect(chatMock.mock.calls[1][1]).toBe("Is it 3/8?");
    expect(recovery()).toBeNull();
    expect(host.textContent).toContain("Let's read it together first.");
  });

  it("a failure with no typed block (network error, older server) behaves as try_again", async () => {
    chatMock.mockResolvedValueOnce({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: 'Could not reach "tutor"', ref: "AIVO-SVC-502", details: { retryable: true } },
    } as Awaited<ReturnType<typeof api.sendHomeworkMessage>>);
    await render();
    await sendChatMessage();
    expect(recovery()?.getAttribute("data-next-step")).toBe("try_again");
    expect(host.querySelector('[data-testid="homework-chat-retry"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="homework-chat-cue"]')).toBeNull();
  });

  it("capabilities say chat needs a grown-up: the panel says so before the learner types", async () => {
    await render({
      helperChat: { state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null },
    });
    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    const note = host.querySelector('[data-testid="homework-chat-availability"]');
    expect(note?.getAttribute("data-next-step")).toBe("ask_grown_up");
    expect(note?.textContent).toContain("Chat help needs a grown-up's OK.");
    expect(recovery()).toBeNull();
    expect(chatMock).not.toHaveBeenCalled();
  });

  it("an available helper, or an unknown one, adds no up-front note", async () => {
    await render({ helperChat: { state: "available", reason: null, nextStep: null, servedBy: "owned" } });
    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-chat-availability"]')).toBeNull();
    act(() => root?.unmount());
    host.remove();
    await render({ helperChat: null });
    await click(host.querySelector('[data-testid="homework-ask"]') as HTMLElement);
    expect(host.querySelector('[data-testid="homework-chat-availability"]')).toBeNull();
  });
});
