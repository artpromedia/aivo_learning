// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  HomeworkSolutionRevealBlock,
  HomeworkSolutionRevealReply,
} from "@/lib/contracts/types";

const { revealHomeworkSolution } = vi.hoisted(() => ({ revealHomeworkSolution: vi.fn() }));
vi.mock("@/lib/api", () => ({ revealHomeworkSolution }));
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8"));
  return {
    useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) => {
      let value = messages[namespace]?.[key] ?? key;
      if (values) for (const [name, replacement] of Object.entries(values)) value = value.replaceAll(`{${name}}`, String(replacement));
      return value;
    },
  };
});

import { HomeworkSolutionReveal } from "./HomeworkSolutionReveal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const revealed: NonNullable<HomeworkSolutionRevealReply["revealed"]> = {
  revealId: "reveal-1",
  sessionId: "session-1",
  itemNumber: "2",
  itemId: "question-2",
  questionRevision: 4,
  revealedAt: "2026-01-05T00:00:00.000Z",
  answerKind: "single_answer" as const,
  steps: [{ say: "First, combine the terms.", work: "2 + 3 = 5" }],
  finalAnswer: "5",
  stepsBasis: "worked",
  verification: "key_match",
  basis: "server_key",
  checked: true,
  statement: { code: "checked_against_answer_key", text: "Server text" },
  credit: { xp: 0, demonstration: "none" },
  visibleToAdults: true,
  solutionDigest: null,
};
const available: HomeworkSolutionRevealReply = {
  contract: "homework-solution-reveal/1",
  itemNumber: "2",
  itemId: "question-2",
  questionRevision: 4,
  state: "available",
  available: true,
};
const block = (item: HomeworkSolutionRevealReply): HomeworkSolutionRevealBlock => ({
  contract: "homework-solution-reveal/1",
  items: { [item.itemNumber]: item },
});

let root: Root | null = null;
let host: HTMLDivElement;
async function render(props: Partial<React.ComponentProps<typeof HomeworkSolutionReveal>> = {}) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(
    <HomeworkSolutionReveal
      sessionId="session-1"
      locale="en"
      itemNumber="2"
      questionRevision={4}
      questionId="question-2"
      initialBlock={block(available)}
      onDiscoveryGate={vi.fn()}
      {...props}
    />,
  ));
}
async function click(label: string) {
  const button = Array.from(host.querySelectorAll("button")).find((candidate) => candidate.textContent?.includes(label));
  if (!button) throw new Error(`Missing button ${label}`);
  await act(async () => {
    button.click();
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  revealHomeworkSolution.mockReset();
  revealHomeworkSolution.mockResolvedValue({
    status: "success",
    data: {
      solutionReveal: {
        ...available,
        state: "revealed",
        available: false,
        replayed: false,
        revealed,
      },
    },
  });
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  host?.remove();
});

describe("HomeworkSolutionReveal", () => {
  it("keeps the control and any explanation hidden while the server says keep_going", async () => {
    await render({ initialBlock: block({ ...available, state: "keep_going", available: false }) });
    expect(host.querySelector('[data-testid="homework-solution-reveal"]')).toBeNull();
    expect(host.textContent).not.toContain("solution");
  });

  it("asks for confirmation and posts the exact item, revision, id and locale", async () => {
    await render();
    await click("Show the full solution");
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain(
      "You'll see the full solution for question 2. It won't count toward your progress, and your grown-up can see that you looked.",
    );
    await click("Show solution");
    await act(async () => {});
    expect(revealHomeworkSolution).toHaveBeenCalledWith("session-1", {
      itemNumber: "2",
      questionRevision: 4,
      questionId: "question-2",
      locale: "en",
    });
    expect(host.textContent).toContain("First, combine the terms.");
    expect(host.textContent).toContain("Checked against an answer key");
    expect(host.textContent).not.toContain("You looked at the solution for this question");
  });

  it("keeps the solution hidden when the learner chooses to keep working", async () => {
    await render();
    await click("Show the full solution");
    await click("Keep working");
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(revealHomeworkSolution).not.toHaveBeenCalled();
  });

  it.each([
    ["checked_against_answer_key", "Checked against an answer key"],
    ["checked_by_solver", "Checked by a calculator"],
    ["cross_checked", "Two separate checks agreed"],
    ["not_checked", "Not checked — compare it with your own work"],
    ["example_approach", "One way to approach it — there's more than one good answer"],
    ["future_code", "Server's reviewed-safe text"],
  ])("shows the correct verification statement for %s", async (code, text) => {
    const item: HomeworkSolutionRevealReply = {
      ...available,
      state: "revealed",
      available: false,
      revealed: { ...revealed, statement: { code: code as never, text: "Server's reviewed-safe text" } },
    };
    await render({ initialBlock: block(item) });
    await click("You looked at the solution");
    expect(host.textContent).toContain(text);
  });

  it("offers only one retry for a solution that is still in progress", async () => {
    revealHomeworkSolution
      .mockResolvedValueOnce({ status: "error", error: { code: "solution_reveal_in_progress" } })
      .mockResolvedValueOnce({ status: "error", error: { code: "solution_reveal_in_progress" } });
    await render();
    await click("Show the full solution");
    await click("Show solution");
    await act(async () => {});
    expect(host.textContent).toContain("Getting the solution ready…");
    expect(Array.from(host.querySelectorAll("button")).some((button) => button.textContent === "Try again")).toBe(true);
    expect(Array.from(host.querySelectorAll("button")).some((button) => button.textContent === "Show the full solution")).toBe(false);
    await click("Try again");
    await act(async () => {});
    expect(revealHomeworkSolution).toHaveBeenCalledTimes(2);
    expect(Array.from(host.querySelectorAll("button")).some((button) => button.textContent === "Try again")).toBe(false);
  });

  it("resumes collapsed and never displays a revealed solution for another revision", async () => {
    const shown: HomeworkSolutionRevealReply = { ...available, state: "revealed", available: false, revealed };
    await render({ initialBlock: block(shown) });
    expect(host.textContent).not.toContain("First, combine the terms.");
    await click("You looked at the solution");
    expect(host.textContent).toContain("First, combine the terms.");

    await act(async () => root!.render(
      <HomeworkSolutionReveal
        sessionId="session-1" locale="en" itemNumber="2" questionRevision={5}
        initialBlock={block(shown)} onDiscoveryGate={vi.fn()}
      />,
    ));
    expect(host.textContent).toContain("This question changed. Try the new version first.");
    expect(host.textContent).not.toContain("First, combine the terms.");
    expect(host.textContent).not.toContain("5");
  });

  it("preserves reveal state across a replayed reply and keeps it outside XP/progress UI", async () => {
    const shown: HomeworkSolutionRevealReply = { ...available, state: "revealed", available: false, revealed };
    await render({
      initialBlock: block(shown),
      reply: { ...available, state: "keep_going", available: false },
    });
    expect(host.textContent).toContain("You looked at the solution for this question");
    expect(host.textContent).not.toContain("XP");
    expect(host.textContent).not.toContain("progress");
  });

  it("uses the same read-aloud support for a revealed solution", async () => {
    const onReadAloud = vi.fn();
    const shown: HomeworkSolutionRevealReply = { ...available, state: "revealed", available: false, revealed };
    await render({ initialBlock: block(shown), onReadAloud });
    await click("You looked at the solution");
    await click("Read aloud");
    expect(onReadAloud).toHaveBeenCalledWith(expect.stringContaining("First, combine the terms."));
    expect(onReadAloud).toHaveBeenCalledWith(expect.stringContaining("Answer: 5"));
  });

  it.each(["solution_reveal_not_eligible", "unconfirmed_question", "session_already_completed", "assignment_cancelled"])(
    "hides the action after %s",
    async (code) => {
      revealHomeworkSolution.mockResolvedValue({ status: "error", error: { code } });
      await render();
      await click("Show the full solution");
      await click("Show solution");
      await act(async () => {});
      expect(host.querySelector('[data-testid="homework-solution-reveal"]')).toBeNull();
    },
  );

  it("preserves the last revealed state when a replayed helper reply omits it", async () => {
    const shown: HomeworkSolutionRevealReply = { ...available, state: "revealed", available: false, revealed };
    await render({
      initialBlock: block(shown),
      reply: { ...available, state: "keep_going", available: false },
    });
    expect(host.textContent).toContain("You looked at the solution for this question");
  });

  it.each([
    ["solution_reveal_in_progress", "Getting the solution ready…"],
    ["solution_reveal_verification_required", "A checked solution isn't ready yet. Try again later."],
    ["solution_reveal_unavailable", "We couldn't get the solution right now. Try again in a moment."],
  ])("renders the reviewed recovery copy for %s", async (code, text) => {
    revealHomeworkSolution.mockResolvedValue({ status: "error", error: { code } });
    await render();
    await click("Show the full solution");
    await click("Show solution");
    await act(async () => {});
    expect(host.textContent).toContain(text);
  });

  it("uses the safe server error for a blocked solution and hides an ineligible control", async () => {
    revealHomeworkSolution.mockResolvedValue({
      status: "error", error: { code: "solution_reveal_blocked", details: { body: { error: "This solution needs review." } } },
    });
    await render();
    await click("Show the full solution");
    await click("Show solution");
    await act(async () => {});
    expect(host.textContent).toContain("This solution needs review.");
    expect(host.textContent).not.toContain("Show the full solution");

    revealHomeworkSolution.mockResolvedValue({ status: "error", error: { code: "solution_reveal_not_eligible" } });
    await act(async () => root!.render(
      <HomeworkSolutionReveal key="not-eligible" sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
        initialBlock={block(available)} onDiscoveryGate={vi.fn()} />,
    ));
    await click("Show the full solution");
    await click("Show solution");
    await act(async () => {});
    expect(host.textContent).not.toContain("Show the full solution");
  });

  it("routes a Discovery hold from the reveal request to the shared hold screen", async () => {
    const onDiscoveryGate = vi.fn();
    revealHomeworkSolution.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
    });
    await render({ onDiscoveryGate });
    await click("Show the full solution");
    await click("Show solution");
    await act(async () => {});
    expect(onDiscoveryGate).toHaveBeenCalledWith("hold", expect.any(Function));
  });
});
