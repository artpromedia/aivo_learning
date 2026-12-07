// @vitest-environment jsdom
/**
 * AdaptiveBaselineRunner (non-proctor / learner / parent) regression tests:
 *  - 503 access_context_unavailable recoverable retry state (never offline/dead-end)
 *  - r.data.accessContext: last_authorized_snapshot banner + expiresAt, independent
 *    reducedMotion & reducedAudio flags
 *  - child theme picker + plain/neutral option before and during Discovery
 *  - on-demand "Take a break" button + persistent breather until "I'm ready to continue"
 *  - non-proctor "Finish later" calling pauseAdaptiveBaseline(..., "finish_later")
 *  - equivalent inputs (aac, switch), non-penalizing voice fallback, and
 *    "Can't access this item" neutral skip never marked wrong
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/test/render-with-intl";

const pushSpy = vi.fn();
const replaceSpy = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushSpy,
    replace: replaceSpy,
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams("learnerId=lrn-1&name=Leo"),
}));

// The runner now opens through the generated-discovery gate; these suites pin
// the legacy server-scored runner, so the discovery service reports the
// legacy pathway (the fetch stubs below only know the baseline API).
vi.mock("@/components/discovery/player/service", () => {
  const legacy = async () => ({ status: "legacy" });
  return {
    browserDiscoveryClient: () => ({
      state: legacy,
      start: legacy,
      answer: legacy,
      pause: legacy,
      report: legacy,
      approve: legacy,
      correct: legacy,
    }),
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

function makeItem(n: number) {
  return {
    servedActivityId: `act-${n}`,
    servedItemId: `item-${n}`,
    area: "fractions",
    section: "math",
    prompt: `Question ${n}`,
    choices: [
      { id: "a", label: "Choice A" },
      { id: "b", label: "Choice B" },
    ],
  };
}

describe("AdaptiveBaselineRunner — Discovery gaps", () => {
  beforeEach(() => {
    pushSpy.mockReset();
    replaceSpy.mockReset();
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("handles 503 access_context_unavailable with a recoverable retry state in learner mode", async () => {
    let startCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.endsWith("/start")) {
          startCalls += 1;
          if (startCalls === 1) {
            return new Response(
              JSON.stringify({ error: "access_context_unavailable", code: "access_context_unavailable" }),
              { status: 503, headers: { "content-type": "application/json" } },
            );
          }
          return new Response(
            JSON.stringify({ sessionId: "sess-1", done: false, item: makeItem(1) }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
      }),
    );

    const view = await renderWithIntl(<AdaptiveBaselineRunner context="learner" exitHref="/learner/home" />);
    await flush();

    // Intro -> Assent -> Access -> Start
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-mode-touch"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      const startBtn = [...view.container.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Let's start"),
      ) as HTMLButtonElement;
      startBtn.click();
    });
    await flush();

    const card = view.container.querySelector('[data-testid="baseline-access-context-unavailable"]');
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain("Your learning supports couldn't be loaded right now");
    expect(card?.textContent).toContain("nothing was marked wrong");

    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-access-context-retry"]') as HTMLButtonElement).click();
    });
    await flush();

    expect(startCalls).toBe(2);
    expect(view.container.textContent).toContain("Question 1");
    view.unmount();
  });

  it("renders snapshot banner, applies independent sensory flags, themes, AAC/switch, voice fallback, Take a break breather, neutral skip, and Finish later pause", async () => {
    const pauseBodies: Array<Record<string, unknown>> = [];
    const respondBodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/start")) {
          return new Response(
            JSON.stringify({
              sessionId: "sess-42",
              done: false,
              item: makeItem(1),
              accessContext: {
                availability: {
                  state: "last_authorized_snapshot",
                  expiresAt: "2026-12-15T00:00:00.000Z",
                },
                sensory: {
                  reducedMotion: true,
                  reducedAudio: true,
                },
              },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/respond")) {
          respondBodies.push(JSON.parse(String(init?.body)));
          return new Response(
            JSON.stringify({ itemsAnswered: 0, done: false, item: makeItem(2) }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/pause")) {
          pauseBodies.push(JSON.parse(String(init?.body)));
          return new Response(JSON.stringify({ paused: true }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
      }),
    );

    const view = await renderWithIntl(<AdaptiveBaselineRunner context="learner" exitHref="/learner/home" />);
    await flush();

    // Navigate Intro -> Assent -> Access
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });

    // AAC and Switch modes exist alongside Touch/Keyboard/Voice/Helper
    expect(view.container.querySelector('[data-testid="baseline-mode-aac"]')).toBeTruthy();
    expect(view.container.querySelector('[data-testid="baseline-mode-switch"]')).toBeTruthy();

    // Voice unavailable shows non-penalizing fallback switch to touch/keyboard
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-mode-speech"]') as HTMLButtonElement).click();
    });
    await flush();
    const voiceFallback = view.container.querySelector('[data-testid="baseline-voice-fallback"]');
    expect(voiceFallback).toBeTruthy();
    expect(voiceFallback?.textContent).toContain("Use touch or keyboard instead — not counted as wrong");

    // Pick Space theme before starting, then switch to Switch mode
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-theme-space"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-fallback-keyboard"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      const startBtn = [...view.container.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Let's start"),
      ) as HTMLButtonElement;
      startBtn.click();
    });
    await flush();

    // Independent sensory attributes + theme + snapshot banner with expiresAt
    const rootEl = view.container.firstElementChild as HTMLElement;
    expect(rootEl.getAttribute("data-reduced-motion")).toBe("true");
    expect(rootEl.getAttribute("data-reduced-audio")).toBe("true");
    expect(rootEl.getAttribute("data-discovery-theme")).toBe("space");

    const snapshotBanner = view.container.querySelector('[data-testid="baseline-snapshot-banner"]');
    expect(snapshotBanner).toBeTruthy();
    expect(snapshotBanner?.textContent).toContain("Using your saved learning supports");
    expect(snapshotBanner?.textContent).toContain(new Date("2026-12-15T00:00:00.000Z").toLocaleDateString());

    // Switch theme to Plain during Discovery
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-item-theme-toggle"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-item-theme-plain"]') as HTMLButtonElement).click();
    });
    expect(rootEl.getAttribute("data-discovery-theme")).toBe("plain");

    // On-demand "Take a break" opens break modal; breather stays open until "I'm ready to continue"
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-take-break"]') as HTMLButtonElement).click();
    });
    const breakDialog = view.container.querySelector('[role="dialog"][aria-label="Break time"]')!;
    expect(breakDialog).toBeTruthy();
    await act(async () => {
      const breatherBtn = [...breakDialog.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Take a breather"),
      ) as HTMLButtonElement;
      breatherBtn.click();
    });
    const breatherView = view.container.querySelector('[data-testid="baseline-breather-view"]');
    expect(breatherView).toBeTruthy();
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-breather-continue"]') as HTMLButtonElement).click();
    });
    expect(view.container.querySelector('[data-testid="baseline-breather-view"]')).toBeNull();

    // Explicit "Can't access this item" neutral skip never marks wrong
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-cant-access-skip"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(respondBodies).toHaveLength(1);
    // LJ WS3 / C-A5: sent as an access barrier, never as the learner's own skip.
    expect(respondBodies[0]?.skipped).toBeUndefined();
    expect((respondBodies[0]?.accessBarrier as { kind?: string } | undefined)?.kind).toBe("input-method-unavailable");
    expect(view.container.textContent).toContain("Skipped, not counted as wrong");

    // Non-proctor "Finish later" calls pauseAdaptiveBaseline(..., "finish_later") before navigating away
    await act(async () => {
      (view.container.querySelector('[data-testid="baseline-finish-later"]') as HTMLButtonElement).click();
    });
    await flush();
    expect(pauseBodies).toEqual([{ sessionId: "sess-42", reason: "finish_later" }]);
    expect(pushSpy).toHaveBeenCalledWith("/learner/home");

    view.unmount();
  });

  it("AG5 (AT2): sends valid 'keyboard' on baseline start for switch access while scanning choices and Confirm/Skip controls", async () => {
    const VALID_SERVER_MODES = new Set(["touch", "keyboard", "speech", "partner", "aac"]);
    const startBodies: Array<Record<string, unknown>> = [];
    const respondBodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/start")) {
          startBodies.push(JSON.parse(String(init?.body ?? "{}")));
          return new Response(
            JSON.stringify({ sessionId: "sess-sw", done: false, item: makeItem(1) }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/respond")) {
          respondBodies.push(JSON.parse(String(init?.body ?? "{}")));
          return new Response(
            JSON.stringify({ done: false, nextItem: makeItem(2) }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
      }),
    );

    const view = await renderWithIntl(<AdaptiveBaselineRunner context="learner" exitHref="/learner/home" />);
    await flush();
    // Intro -> Assent -> Access
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    const switchBtn = view.container.querySelector<HTMLButtonElement>('[data-testid="baseline-mode-switch"]');
    expect(switchBtn).toBeTruthy();
    await act(async () => {
      switchBtn!.click();
    });
    await flush();
    await act(async () => {
      const startBtn = [...view.container.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Let's start"),
      ) as HTMLButtonElement;
      startBtn.click();
    });
    await flush();

    // Finding 1: start request uses server-accepted "keyboard" enum value.
    expect(startBodies.length).toBeGreaterThanOrEqual(1);
    const prefs = startBodies[0]?.accessPreferences as { responseMode?: string } | undefined;
    expect(prefs?.responseMode).toBe("keyboard");
    expect(VALID_SERVER_MODES.has(prefs?.responseMode ?? "")).toBe(true);

    // Finding 2: choices AND Confirm/Skip/Can't access are all inside the switch scanner.
    // Activate the first highlighted choice via Space, then step with ArrowRight to Confirm and press Space.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    // Step through remaining targets until Confirm button is highlighted.
    for (let i = 0; i < 8; i++) {
      const highlighted = view.container.querySelector('[data-aac-highlighted="true"]');
      if (highlighted?.textContent?.includes("That's my answer")) break;
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      });
    }
    const confirmHighlighted = view.container.querySelector('[data-aac-highlighted="true"]');
    expect(confirmHighlighted?.textContent).toContain("That's my answer");
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    await flush();
    expect(respondBodies.length).toBe(1);
    view.unmount();
  });

  it("AG5 (AT2): renders learner's AAC board in board locale, selects via AAC, and clears symbol sequence on next item", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown) => {
        const url = String(input);
        if (url.includes("/aac-board")) {
          return new Response(
            JSON.stringify({ locale: "es", symbols: [{ id: "si", label: "sí" }] }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/start")) {
          return new Response(
            JSON.stringify({
              sessionId: "sess-aac",
              done: false,
              item: makeItem(1),
              accessContext: { requiresAAC: true },
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url.endsWith("/respond")) {
          return new Response(
            JSON.stringify({ done: false, nextItem: makeItem(2) }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response(JSON.stringify({}), { status: 200, headers: { "content-type": "application/json" } });
      }),
    );

    const view = await renderWithIntl(<AdaptiveBaselineRunner context="learner" exitHref="/learner/home" />);
    await flush();
    // Intro -> Assent -> Access
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    await act(async () => {
      (view.container.querySelector("button") as HTMLButtonElement).click();
    });
    const aacBtn = view.container.querySelector<HTMLButtonElement>('[data-testid="baseline-mode-aac"]');
    expect(aacBtn).toBeTruthy();
    await act(async () => {
      aacBtn!.click();
    });
    await flush();
    await act(async () => {
      const startBtn = [...view.container.querySelectorAll("button")].find((b) =>
        b.textContent?.includes("Let's start"),
      ) as HTMLButtonElement;
      startBtn.click();
    });
    await flush();

    const boardWrap = view.container.querySelector('[data-testid="baseline-aac-board"]');
    expect(boardWrap).toBeTruthy();
    expect(boardWrap?.querySelector('[data-aac-board-locale="es"]')).toBeTruthy();
    const choiceSymbol = boardWrap?.querySelector<HTMLButtonElement>('[data-aac-symbol-id="choice:b"]');
    expect(choiceSymbol).toBeTruthy();
    await act(async () => {
      choiceSymbol!.click();
    });
    const choiceB = view.container.querySelector('[data-testid="baseline-choice-b"]');
    expect(choiceB?.getAttribute("aria-pressed") ?? choiceB?.getAttribute("aria-checked")).toBe("true");

    // Submit item 1 and confirm symbol sequence is cleared for item 2.
    const confirmBtn = [...view.container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("That's my answer"),
    ) as HTMLButtonElement;
    await act(async () => {
      confirmBtn.click();
    });
    await flush();
    const nextBoard = view.container.querySelector('[data-testid="baseline-aac-board"]');
    expect(nextBoard?.querySelector("output")?.textContent?.trim() ?? "").toBe("");
    view.unmount();
  });
});
