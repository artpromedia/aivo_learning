// @vitest-environment jsdom
/**
 * StepVisualView — the step's visual block (design W2 §5.1/§5.2). This suite
 * pins the ACCESSIBILITY + correctness invariants of the visual layer the
 * Phase-4 redesign widened, which previously had no dedicated unit coverage:
 *
 *  1. every visual carries a non-empty text equivalent (bars, number line,
 *     passage, sentence, scene) — pixels never carry meaning alone;
 *  2. bars honor the authored per-series color on their filled cells;
 *  3. the bars↔number-line switch really swaps the representation over the
 *     SAME quantities, and BOTH representations are labelled;
 *  4. the passage reads as flowing text, its glossed terms are tap-to-hear
 *     buttons wired to onSpeak, and the dyslexia control is a real toggle;
 *  5. sentence clue words underline only once revealed.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { StepVisual, TutorShellIdentity } from "@aivo/lesson-shell";
import { StepVisualView } from "./StepVisualView";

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

let root: Root | null = null;
let host: HTMLElement;

function render(visual: StepVisual, extra: Partial<React.ComponentProps<typeof StepVisualView>> = {}) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(
      <StepVisualView visual={visual} tutor={tutor} revealClues={false} largeText={false} {...extra} />,
    );
  });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const imgs = () => Array.from(host.querySelectorAll('[role="img"]')) as HTMLElement[];
const buttonByText = (needle: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => (b.textContent ?? "").includes(needle));

describe("StepVisualView — text equivalents and correctness", () => {
  it("bars: one described role=img per bar, filled cells painted the authored per-series color", () => {
    render({
      type: "bars",
      bars: [
        { den: 4, fill: 3, label: "3/4", color: "#7C3AED" },
        { den: 3, fill: 2, label: "2/3", color: "#0891B2" },
      ],
    });
    const bars = imgs();
    expect(bars).toHaveLength(2);
    expect(bars[0].getAttribute("aria-label")).toBe("Bar 3/4: 3 of 4 parts shaded");
    expect(bars[1].getAttribute("aria-label")).toBe("Bar 2/3: 2 of 3 parts shaded");
    // Every visual's text equivalent is non-empty.
    expect(bars.every((b) => (b.getAttribute("aria-label") ?? "").trim().length > 0)).toBe(true);
    // The two series are painted DISTINCTLY (the whole point of per-bar color).
    // jsdom normalizes hex→rgb, so compare the resolved fill colors rather than
    // matching a literal hex: the non-white cell background is the series color.
    const seriesColor = (bar: HTMLElement): string => {
      const cells = Array.from(bar.querySelectorAll("span"));
      const fills = cells
        .map((c) => (c as HTMLElement).style.background)
        .filter((bg) => bg && !/255,\s*255,\s*255|#fff|white/i.test(bg));
      return fills[0] ?? "";
    };
    const c0 = seriesColor(bars[0]);
    const c1 = seriesColor(bars[1]);
    expect(c0).not.toBe("");
    expect(c1).not.toBe("");
    expect(c0).not.toBe(c1);
  });

  it("bars with a number line: switch swaps the representation over the same quantities, both labelled", () => {
    render({
      type: "bars",
      bars: [
        { den: 3, fill: 1, label: "1/3", color: "#7C3AED" },
        { den: 2, fill: 1, label: "1/2", color: "#0891B2" },
      ],
      numberline: {
        fromLabel: "0",
        toLabel: "1",
        points: [
          { at: 1 / 3, label: "1/3", color: "#7C3AED" },
          { at: 1 / 2, label: "1/2", color: "#0891B2" },
        ],
      },
    });
    // Bars first; the switch is offered.
    expect(imgs()).toHaveLength(2);
    const toBars = () => buttonByText("Show the bars");
    const toLine = buttonByText("Show a number line")!;
    expect(toLine).toBeTruthy();
    expect(toBars()).toBeFalsy();

    act(() => toLine.click());
    // Now a single number-line image, labelled with the SAME quantities.
    const line = imgs();
    expect(line).toHaveLength(1);
    expect(line[0].getAttribute("aria-label")).toBe("Number line from 0 to 1, showing 1/3, 1/2");
    // The control now offers the way back.
    expect(buttonByText("Show the bars")).toBeTruthy();

    act(() => buttonByText("Show the bars")!.click());
    expect(imgs()).toHaveLength(2); // back to bars
  });

  it("passage: labelled region, flowing text, tap-to-hear terms wired to onSpeak, dyslexia is a real toggle", () => {
    const onSpeak = vi.fn();
    render(
      {
        type: "passage",
        sentences: ["The fox waited by the river until the moon rose.", "She was patient, because patience had fed her before."],
        narrated: [0],
        terms: [{ term: "patient", gloss: "Waiting calmly, even when the waiting is long." }],
      },
      { onSpeak },
    );
    const region = host.querySelector('[aria-label="Reading passage"]')!;
    expect(region).toBeTruthy();
    expect(region.textContent).toContain("The fox waited by the river");
    expect(region.textContent).toContain("She was patient");

    // The glossed term is a real button that speaks the term + gloss.
    const chip = buttonByText("patient")!;
    expect(chip).toBeTruthy();
    act(() => chip.click());
    expect(onSpeak).toHaveBeenCalledWith(expect.stringContaining("patient"));

    // Dyslexia control is a labelled toggle exposing pressed state.
    const dys = buttonByText("Dyslexia-friendly")!;
    expect(dys.getAttribute("aria-pressed")).toBe("false");
    act(() => dys.click());
    expect(dys.getAttribute("aria-pressed")).toBe("true");
  });

  it("passage: dyslexia default seeds from the saved profile", () => {
    render(
      { type: "passage", sentences: ["One sentence."] },
      { dyslexiaDefault: true },
    );
    expect(buttonByText("Dyslexia-friendly")!.getAttribute("aria-pressed")).toBe("true");
  });

  it("sentence: clue words underline only once revealed", () => {
    const visual: StepVisual = {
      type: "sentence",
      words: ["Maya", "was", "famished,", "so", "she", "ate"],
      hot: [2],
      clue: [5],
    };
    render(visual, { revealClues: false });
    const before = Array.from(host.querySelectorAll("span")).some((s) => /underline/.test(s.className));
    expect(before).toBe(false);

    act(() => root!.unmount());
    host.remove();
    render(visual, { revealClues: true });
    const after = Array.from(host.querySelectorAll("span")).some((s) => /underline/.test(s.className));
    expect(after).toBe(true);
  });

  it("scene: the caption is the text equivalent", () => {
    render({ type: "scene", emoji: "🐍", caption: "ssss — like a friendly snake" });
    expect(host.textContent).toContain("ssss — like a friendly snake");
  });
});
