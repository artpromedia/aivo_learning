// @vitest-environment jsdom
/**
 * LJ WS3 (discovery a child would enjoy), the web discovery runner at
 * /onboarding/baseline-adaptive, through the real component and the real
 * API client (fetch is the only stub):
 *
 *   - C-A1: with read-aloud on, the question AND every answer choice are
 *     spoken without a tap; each choice has its own speaker button;
 *   - C-A4: no engineering provenance text ("reviewed_bank", "frozen item")
 *     on the learner or parent surface; the school-proctor view keeps it;
 *   - C-A5: "Can't access this item" is sent as an access barrier, not a skip,
 *     and the server's skipWarning is shown before a second skip ends the run.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams("learnerId=lrn-1&name=Leo"),
}));

// The legacy server-scored runner (same stub as AdaptiveBaselineRunner.test.tsx).
vi.mock("@/components/discovery/player/service", () => {
  const legacy = async () => ({ status: "legacy" });
  return {
    browserDiscoveryClient: () => ({ state: legacy, start: legacy, answer: legacy, pause: legacy, report: legacy, approve: legacy, correct: legacy }),
  };
});

import AdaptiveBaselineRunner from "../AdaptiveBaselineRunner";

const flush = async () => {
  for (let i = 0; i < 8; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
};

function item(n: number) {
  return {
    servedActivityId: `act-${n}`,
    servedItemId: `item-${n}`,
    area: "fractions",
    section: "math",
    prompt: `Which picture shows ${n} apples?`,
    choices: [
      { id: "a", label: `${n} red apples` },
      { id: "b", label: `${n + 1} green apples` },
    ],
    sourceMode: "reviewed_bank",
    servedSequence: 3,
  };
}

const spoken: string[] = [];

function stubSpeech() {
  spoken.length = 0;
  class Utterance {
    text: string;
    constructor(text: string) {
      this.text = text;
    }
  }
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  Object.defineProperty(window, "speechSynthesis", {
    configurable: true,
    value: { cancel: vi.fn(), speak: (u: { text: string }) => spoken.push(u.text) },
  });
}

function stubFetch(respond: (body: Record<string, unknown>) => Record<string, unknown>) {
  const bodies: Array<Record<string, unknown>> = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
      if (url.includes("/api/compliance/consent")) return json({ status: "success", data: { learnerId: "lrn-1", active: true, thirdPartyAi: false } });
      if (url.endsWith("/start")) return json({ sessionId: "sess-ws3", done: false, item: item(1) });
      if (url.endsWith("/respond")) {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        bodies.push(body);
        return json(respond(body));
      }
      return json({});
    }),
  );
  return bodies;
}

async function startRun(
  context: "learner" | "parent",
  opts: { readAloud?: "always" | "onRequest" } = {},
) {
  const view = await renderWithIntl(<AdaptiveBaselineRunner context={context} exitHref="/learner/home" />);
  await flush();
  // Intro, consent or assent beats differ by context: step through them until
  // the access step (response modes) is on screen.
  for (let i = 0; i < 6 && !view.container.querySelector('[data-testid="baseline-mode-touch"]'); i += 1) {
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    await flush();
  }
  const touch = view.container.querySelector('[data-testid="baseline-mode-touch"]') as HTMLButtonElement;
  await act(async () => {
    touch.click();
  });
  if (opts.readAloud === "always") {
    await act(async () => {
      const yes = [...view.container.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Yes, always") as HTMLButtonElement;
      yes.click();
    });
  }
  await act(async () => {
    const start = [...view.container.querySelectorAll("button")].find((b) => b.textContent?.includes("Let's start")) as HTMLButtonElement;
    start.click();
  });
  await flush();
  return view;
}

describe("LJ WS3: the discovery runner a child uses", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    stubSpeech();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("C-A1: with read-aloud on, the question and every choice are spoken without a tap", async () => {
    stubFetch(() => ({ itemsAnswered: 1, done: false, item: item(2) }));
    const view = await startRun("learner", { readAloud: "always" });
    expect(view.container.textContent).toContain("Which picture shows 1 apples?");
    expect(spoken).toEqual(["Which picture shows 1 apples?", "1 red apples", "2 green apples"]);
    view.unmount();
  });

  it("C-A1: each choice has its own speaker button that reads that choice", async () => {
    stubFetch(() => ({ itemsAnswered: 1, done: false, item: item(2) }));
    const view = await startRun("learner");
    expect(spoken).toEqual([]);
    const speakB = view.container.querySelector('[data-testid="baseline-choice-speak-b"]') as HTMLButtonElement;
    expect(speakB).toBeTruthy();
    expect(speakB.getAttribute("aria-label")).toBe("Hear the answer 2 green apples");
    await act(async () => {
      speakB.click();
    });
    expect(spoken).toEqual(["2 green apples"]);
    // The speaker is a sibling of the tile, so hearing a choice never selects it.
    const tile = view.container.querySelector('[data-testid="baseline-choice-b"]');
    expect(tile?.getAttribute("role")).toBe("radio");
    expect(tile?.getAttribute("aria-checked")).toBe("false");
    view.unmount();
  });

  it("C-A4: the learner and parent surfaces show no provenance text", async () => {
    for (const context of ["learner", "parent"] as const) {
      stubFetch(() => ({ itemsAnswered: 1, done: false, item: item(2) }));
      const view = await startRun(context);
      const text = view.container.textContent ?? "";
      expect(text, context).toContain("Which picture shows 1 apples?");
      expect(text, context).not.toContain("reviewed_bank");
      expect(text, context).not.toContain("frozen item");
      view.unmount();
      document.body.innerHTML = "";
    }
  });

  it("C-A5: Can't access is sent as an access barrier, and the skip warning shows before a run would end", async () => {
    const bodies = stubFetch((body) =>
      body.skipped === true
        ? { itemsAnswered: 0, done: false, item: item(3), skipped: true, skipWarning: { skipsInARow: 1, endsRunAfter: 1 } }
        : { itemsAnswered: 0, done: false, item: item(2), skipWarning: null },
    );
    const view = await startRun("learner");

    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-cant-access-skip"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]?.skipped).toBeUndefined();
    expect(bodies[0]?.accessBarrier).toEqual({ kind: "input-method-unavailable", responseMode: "touch" });
    expect(view.container.textContent).toContain("Skipped, not counted as wrong");
    expect(view.container.querySelector('[data-testid="baseline-skip-warning"]')).toBeNull();

    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-skip"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(bodies[1]?.skipped).toBe(true);
    const warning = view.container.querySelector('[data-testid="baseline-skip-warning"]');
    expect(warning?.textContent).toBe("If you skip the next one too, this part ends there. That is okay.");
    expect(view.container.textContent).toContain("Which picture shows 3 apples?");
    view.unmount();
  });
});
