// @vitest-environment jsdom
/**
 * HintLadderCard (design handoff D10, board 4a restyle).
 *
 * The restyle changed how the rung looks. This suite locks what it must NOT
 * change:
 *  1. the kind vocabulary stays CLOSED. The card renders the four kinds the
 *     shared contract publishes (reread, prompt, scaffold, review_chat) and
 *     has no branch for anything else, so a fifth kind renders no hint body
 *     rather than inventing one;
 *  2. the ladder never contains the answer. A reread rung re-presents the
 *     problem verbatim, a scaffold rung renders the assignment's OWN
 *     scaffolding line, and prompts come from the catalog, never from the
 *     component;
 *  3. the rung header and the kind label are both visible, and the region
 *     announces how far up the ladder the learner is.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { HOMEWORK_HINT_LADDER, ladderForProblem, type HomeworkHintStepSpec } from "@aivo/lesson-shell";

// Real-catalog next-intl mock: the approved ladder copy is pinned end to end.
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
      t.has = (key: string) =>
        typeof resolve([...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      t.raw = (key: string) => key;
      return t;
    },
  };
});

import { HintLadderCard } from "./HintLadderCard";

let root: Root | null = null;
let host: HTMLElement;

const PROBLEM = "Maya ate 2/8 of a pizza. Leo ate 1/4. Who ate more?";
const SCAFFOLD = "Try renaming 1/4 in eighths.";

async function renderStep(step: number, steps: readonly HomeworkHintStepSpec[] = HOMEWORK_HINT_LADDER) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root!.render(
      <HintLadderCard
        steps={steps}
        step={step}
        problemText={PROBLEM}
        scaffolding={SCAFFOLD}
        onReadAloud={null}
        onNext={() => {}}
        onReview={() => {}}
        onTryNow={() => {}}
      />,
    ),
  );
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe("HintLadderCard", () => {
  it("renders only the shared contract's four kinds", () => {
    // The contract itself is the guardrail the card renders against.
    expect(new Set(HOMEWORK_HINT_LADDER.map((s) => s.kind))).toEqual(
      new Set(["reread", "prompt", "scaffold", "review_chat"]),
    );
  });

  it("shows the rung header and the kind label, and announces the rung count", async () => {
    await renderStep(2);
    const region = host.querySelector("section")!;
    expect(region.getAttribute("aria-label")).toContain("HELP STEP 2 OF 7");
    expect(host.querySelector('[data-testid="homework-hint-rung"]')?.textContent).toContain(
      "HELP STEP 2 OF 7",
    );
    // The kind label is the rung's own name from the catalog.
    expect(host.querySelector('[data-testid="homework-hint-kind"]')?.textContent).toBe(
      "What do we know?",
    );
    expect(region.getAttribute("data-hint-kind")).toBe("prompt");
  });

  it("the reread rung re-presents the problem verbatim, and nothing else", async () => {
    await renderStep(1);
    expect(host.querySelector("section")?.getAttribute("data-hint-kind")).toBe("reread");
    expect(host.textContent).toContain(PROBLEM);
  });

  it("the scaffold rung renders the assignment's own scaffolding line", async () => {
    // Step 6 of the full ladder is the scaffold rung.
    await renderStep(6);
    expect(host.querySelector("section")?.getAttribute("data-hint-kind")).toBe("scaffold");
    expect(host.textContent).toContain(SCAFFOLD);
  });

  it("a problem with no scaffolding never reaches a scaffold rung", async () => {
    const steps = ladderForProblem(false);
    expect(steps.some((s) => s.kind === "scaffold")).toBe(false);
    await renderStep(steps.length, steps);
    expect(host.querySelector("section")?.getAttribute("data-hint-kind")).toBe("review_chat");
    expect(host.textContent).not.toContain(SCAFFOLD);
  });

  it("has no branch for a kind outside the closed set: no hint body is invented", async () => {
    const rogue = [{ step: 1, key: "readTogether", kind: "answer" }] as unknown as HomeworkHintStepSpec[];
    await renderStep(1, rogue);
    // The header still renders (it is structural), the hint body does not.
    expect(host.querySelector('[data-testid="homework-hint-rung"]')).toBeTruthy();
    expect(host.textContent).not.toContain(PROBLEM);
    expect(host.textContent).not.toContain(SCAFFOLD);
  });
});

describe("HintLadderCard: FX09 says what each rung does", () => {
  const DOES: Record<HomeworkHintStepSpec["kind"], string> = {
    reread: "Read it again",
    prompt: "A hint to think with",
    scaffold: "One like it",
    review_chat: "Check your thinking together",
  };

  it.each(HOMEWORK_HINT_LADDER.map((s) => [s.step, s.kind] as const))(
    "rung %i (%s) carries its plain-language label",
    async (step, kind) => {
      await renderStep(step);
      expect(host.querySelector('[data-testid="homework-hint-does"]')?.textContent).toBe(DOES[kind]);
    },
  );

  it("labels the worked example as a parallel problem, never this one", async () => {
    await renderStep(6);
    expect(host.querySelector('[data-testid="homework-hint-parallel"]')?.textContent).toMatch(
      /^Here's one like it\. It's a different problem/,
    );
    expect(host.textContent).toContain(SCAFFOLD);
  });

  it("no parallel-problem label on a rung that is not the scaffold", async () => {
    await renderStep(2);
    expect(host.querySelector('[data-testid="homework-hint-parallel"]')).toBeNull();
  });
});
