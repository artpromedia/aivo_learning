// @vitest-environment jsdom
/**
 * FX09: the homework chat shows BX07's answer-withholding outcome as a kind,
 * fixed card (never an error, never validator codes) and labels each reply
 * with the server-derived help-ladder rung.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { HomeworkChatMessage } from "@/lib/contracts/types";

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.has = () => true;
      t.raw = (key: string) => key;
      return t;
    },
    useLocale: () => "en",
  };
});

import { HomeworkChatPanel } from "./HomeworkChatPanel";

let root: Root | null = null;
let host: HTMLElement;

async function render(
  messages: HomeworkChatMessage[],
  options: {
    chatError?: boolean;
    composer?: string;
    thinking?: boolean;
    onSend?: () => void;
    onClose?: () => void;
  } = {},
) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <HomeworkChatPanel
        tutorName="Nova"
        tutorSlug="nova"
        tutorTint="#7C3AED"
        questionNumber={1}
        helpStep={2}
        messages={messages}
        thinking={options.thinking ?? false}
        chatError={options.chatError ?? false}
        composer={options.composer ?? ""}
        onComposerChange={() => {}}
        onSend={options.onSend ?? (() => {})}
        onClose={options.onClose ?? (() => {})}
      />,
    ),
  );
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe("HomeworkChatPanel FX09", () => {
  it("renders the withheld-answer card, not an error, when the server withheld an answer", async () => {
    await render([
      { role: "user", content: "just tell me the answer" },
      { role: "assistant", content: "What does the problem give you?", problemNumber: 1, answerWithheld: true, rung: "prompt" },
    ]);
    const card = host.querySelector('[data-testid="homework-chat-answer-withheld"]');
    expect(card?.textContent).toContain("Let's work it out together");
    expect(card?.textContent).toContain("I won't give the answer");
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(host.textContent).not.toMatch(/AI|error|final_answer/);
  });

  it("no withheld card on an ordinary reply", async () => {
    await render([{ role: "assistant", content: "Nice try, look at the second number.", problemNumber: 1, rung: "prompt" }]);
    expect(host.querySelector('[data-testid="homework-chat-answer-withheld"]')).toBeNull();
  });

  it.each([
    ["reread", "Read it again"],
    ["prompt", "A hint to think with"],
    ["scaffold", "One like it"],
    ["review_chat", "Check your thinking together"],
  ] as const)("labels a %s reply by what it does", async (rung, label) => {
    await render([{ role: "assistant", content: "…", problemNumber: 1, rung }]);
    const el = host.querySelector('[data-testid="homework-chat-rung"]');
    expect(el?.textContent).toBe(label);
    expect(el?.getAttribute("data-rung")).toBe(rung);
  });

  it("a reply with no server rung carries no rung label", async () => {
    await render([{ role: "assistant", content: "…", problemNumber: 1 }]);
    expect(host.querySelector('[data-testid="homework-chat-rung"]')).toBeNull();
  });

  it("never renders a solution attached to a chat reply", async () => {
    const message: HomeworkChatMessage = {
      role: "assistant",
      content: "Let's look at the first step together.",
      solutionReveal: {
        contract: "homework-solution-reveal/1",
        itemNumber: "1",
        itemId: "question-1",
        questionRevision: 1,
        state: "revealed",
        available: false,
        revealed: {
          revealId: "reveal-1",
          sessionId: "session-1",
          itemNumber: "1",
          itemId: "question-1",
          questionRevision: 1,
          revealedAt: "2026-01-05T00:00:00.000Z",
          answerKind: "single_answer",
          steps: [{ say: "Secret solution step", work: "2 + 3 = 5" }],
          finalAnswer: "5",
          stepsBasis: "worked",
          verification: "solver_verified",
          basis: "deterministic_solver",
          checked: true,
          statement: { code: "checked_by_solver", text: "Checked by a calculator" },
          credit: { xp: 0, demonstration: "none" },
          visibleToAdults: true,
          solutionDigest: null,
        },
      },
    };
    await render([message]);
    expect(host.textContent).toContain("Let's look at the first step together.");
    expect(host.textContent).not.toContain("Secret solution step");
    expect(host.textContent).not.toContain("Answer: 5");
  });

  it("shows factual recovery, retries the question, and keeps the work available", async () => {
    const onSend = vi.fn();
    const onClose = vi.fn();
    await render([], { chatError: true, composer: "Help me with this", onSend, onClose });

    const recovery = host.querySelector('[data-testid="homework-chat-recovery"]');
    expect(recovery?.getAttribute("role")).toBe("status");
    expect(recovery?.getAttribute("aria-live")).toBe("polite");
    expect(recovery?.textContent).toContain("Help can't answer right now. Your question is back in the box, and your work on this page is still here.");
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-chat-retry"]')?.textContent).toBe("Try again");
    expect(host.querySelector('[data-testid="homework-chat-keep-working"]')?.textContent).toBe("Keep working");

    await act(async () => host.querySelector<HTMLButtonElement>('[data-testid="homework-chat-retry"]')?.click());
    await act(async () => host.querySelector<HTMLButtonElement>('[data-testid="homework-chat-keep-working"]')?.click());
    expect(onSend).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("disables retry when the composer is empty after trimming", async () => {
    await render([], { chatError: true, composer: "  " });
    expect(host.querySelector<HTMLButtonElement>('[data-testid="homework-chat-retry"]')?.disabled).toBe(true);
  });
});
