// @vitest-environment jsdom
/**
 * DomainSurfaceSlot — agent-presented work surface (design: AIVO Learner
 * Shell spec §2). Locks the honesty + a11y contract:
 *
 *  1. frame-first: the tutor-themed frame (shellName as the region's
 *     aria-label, tutor avatar) paints IMMEDIATELY, with a shaped themed
 *     skeleton — never a spinner — while the surface mounts;
 *  2. the surface mounts through the SAME existing renderer path
 *     (TutorSurfaceRenderer), the ready line announces exactly ONCE
 *     ("Your {name} is ready", real en.json copy), and focus moves to the
 *     surface's first control;
 *  3. the "Back to my step" control is ≥48px and returns to the lesson step;
 *  4. a surface the renderer refuses (or that throws while rendering)
 *     becomes the truthful UnavailableCard with the step as the alternate —
 *     alternate-first CTA "Back to my step" — and no ready announcement;
 *  5. no provider/model text anywhere in the DOM.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell";

// Real-catalog next-intl mock: the learner copy asserted below is the REAL
// en.json copy, so the approved strings are pinned end to end.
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
      t.raw = (key: string) => key;
      return t;
    },
  };
});

// Boundary probe: delegate to the REAL renderer, except a magic prompt that
// throws during render — the only way to exercise the error boundary with
// the real component path intact.
vi.mock("@/components/learner/TutorSurfaceRenderer", async (importOriginal) => {
  const actual = (await importOriginal()) as typeof import("@/components/learner/TutorSurfaceRenderer");
  const Wrapped: typeof actual.TutorSurfaceRenderer = (props) => {
    if (props.beat.surface.prompt === "__THROW__") throw new Error("render exploded");
    return React.createElement(actual.TutorSurfaceRenderer, props);
  };
  return { ...actual, TutorSurfaceRenderer: Wrapped };
});

import { DomainSurfaceSlot } from "./DomainSurfaceSlot";

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};

const choiceSurface = {
  surfaceType: "choice_grid",
  spec: {
    prompt: "Pick the bigger fraction",
    choices: [
      { id: "a", label: "2/4" },
      { id: "b", label: "3/4" },
    ],
  },
};

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.clearAllMocks();
});

function render(ui: React.ReactElement) {
  act(() => root.render(ui));
}

function settle() {
  // Two passes: the mount timer flips state, whose effect schedules the
  // focus timer — the second pass runs it.
  act(() => {
    vi.runAllTimers();
  });
  act(() => {
    vi.runAllTimers();
  });
}

const countOf = (text: string) => host.innerHTML.split(text).length - 1;

describe("DomainSurfaceSlot", () => {
  it("paints the themed subject frame immediately with a shaped skeleton, then the surface", () => {
    render(<DomainSurfaceSlot surface={choiceSurface} tutor={tutor} onDismiss={vi.fn()} />);

    // Frame-first: region named by the registry shellName, at once.
    const region = host.querySelector('section[aria-label="Math workspace"]');
    expect(region).toBeTruthy();
    expect(host.textContent).toContain("Math workspace");
    // D12: the frame carries the subject, never a tutor's picture.
    expect(host.querySelector('img[src="/assets/tutors/nova.png"]')).toBeNull();
    // Shaped skeleton while mounting — a block, not a spinner.
    expect(host.querySelector('[data-testid="domain-surface-skeleton"]')).toBeTruthy();
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    // Nothing announced yet — the surface has not mounted.
    expect(host.textContent).not.toContain("is ready");

    settle();

    // The surface mounted through the real renderer path; skeleton gone.
    expect(host.querySelector('[data-testid="domain-surface-skeleton"]')).toBeNull();
    const choiceButtons = Array.from(host.querySelectorAll("button")).filter((b) =>
      ["2/4", "3/4"].includes(b.textContent?.trim() ?? ""),
    );
    expect(choiceButtons).toHaveLength(2);
  });

  it("announces 'Your Math workspace is ready' exactly once and moves focus to the surface's first control", () => {
    render(<DomainSurfaceSlot surface={choiceSurface} tutor={tutor} onDismiss={vi.fn()} />);
    settle();

    expect(countOf("Your Math workspace is ready")).toBe(1);
    // Focus is on the FIRST surface control (the first choice), not the
    // frame's close control.
    const active = document.activeElement as HTMLElement | null;
    expect(active?.tagName).toBe("BUTTON");
    expect(active?.textContent).toContain("2/4");

    // Re-render with the same props: announced once, never again.
    render(<DomainSurfaceSlot surface={choiceSurface} tutor={tutor} onDismiss={vi.fn()} />);
    settle();
    expect(countOf("Your Math workspace is ready")).toBe(1);
  });

  it("captured work flows through the surface's own onCapture path", () => {
    const onCapture = vi.fn();
    render(
      <DomainSurfaceSlot surface={choiceSurface} tutor={tutor} onDismiss={vi.fn()} onCapture={onCapture} />,
    );
    settle();
    const choice = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.includes("3/4"))!;
    act(() => choice.click());
    expect(onCapture).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "choice", choiceId: "b", label: "3/4" }),
    );
  });

  it("the 'Back to my step' control is ≥48px and returns to the lesson step", () => {
    const onDismiss = vi.fn();
    render(<DomainSurfaceSlot surface={choiceSurface} tutor={tutor} onDismiss={onDismiss} />);
    settle();

    const back = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Back to my step"),
    )!;
    expect(back).toBeTruthy();
    expect(back.className).toContain("min-h-[48px]");
    expect(back.className).toContain("min-w-[48px]");
    act(() => back.click());
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("a surface the adapter refuses renders the truthful UnavailableCard — alternate CTA first, no ready line", () => {
    const onDismiss = vi.fn();
    render(
      <DomainSurfaceSlot
        surface={{ surfaceType: "hologram_projector", spec: { prompt: "Look at this" } }}
        tutor={tutor}
        onDismiss={onDismiss}
      />,
    );
    settle();

    // Truthful copy names the thing, not the system; never the ready line.
    expect(host.textContent).toContain("That workspace isn't ready right now");
    expect(host.textContent).not.toContain("is ready");
    // Alternate-first: the card's FIRST button is "Back to my step" → the step.
    const card = host.querySelector('[role="group"]')!;
    const firstButton = card.querySelector("button")!;
    expect(firstButton.textContent).toContain("Back to my step");
    act(() => firstButton.click());
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("a surface that throws while rendering falls to the same UnavailableCard (never a blank frame)", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      render(
        <DomainSurfaceSlot
          surface={{
            surfaceType: "choice_grid",
            spec: { ...choiceSurface.spec, prompt: "__THROW__" },
          }}
          tutor={tutor}
          onDismiss={vi.fn()}
        />,
      );
      settle();
      expect(host.textContent).toContain("That workspace isn't ready right now");
      expect(host.textContent).not.toContain("__THROW__");
    } finally {
      spy.mockRestore();
    }
  });

  it("never renders provider/model text", () => {
    render(<DomainSurfaceSlot surface={choiceSurface} tutor={tutor} onDismiss={vi.fn()} />);
    settle();
    expect(host.textContent).not.toMatch(/openai|anthropic|claude|gpt|gemini|llama|deepseek/i);
  });
});
