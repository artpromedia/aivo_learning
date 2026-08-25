// @vitest-environment jsdom
/**
 * TeachPanel — the words-of-the-day chips. Sage's whole subject is decoding
 * words a learner has not met, so a chip you cannot hear is the wrong
 * affordance. Locks:
 *  1. with `onSpeak` the chips are real buttons, 44px tall, with an
 *     accessible name that says what tapping does (and still contains the
 *     visible chip text — WCAG 2.5.3 label-in-name);
 *  2. tapping one speaks the WHOLE authored entry, term and meaning both —
 *     "patient — waiting calmly" is what a learner needs, not "patient";
 *  3. without `onSpeak` they stay non-interactive spans: no speech, no dead
 *     controls.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { getTutorShell, type Step } from "@aivo/lesson-shell";
import { TeachPanel, type TeachPanelProps } from "./TeachPanel";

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

const tutor = getTutorShell("sage")!;

const VOCAB = ["patient — waiting calmly, even when the waiting is long", "because — the word that points to a reason"];

const step: Step = {
  id: "s3",
  stage: "learn",
  kind: "teach",
  prompt: "Authors leave the reason right in the sentence.",
  title: "The reason hides in the story",
  vocab: VOCAB,
  chunks: ["The biggest signal word is because."],
  hints: [],
};

let root: Root | null = null;
let host: HTMLElement;

function render(props: Partial<TeachPanelProps>) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const base: TeachPanelProps = {
    step,
    tutor,
    chunking: false,
    largeText: false,
    awaitingNext: false,
    onDone: vi.fn(),
  };
  const merged = { ...base, ...props };
  act(() => root!.render(<TeachPanel {...merged} />));
  return merged;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

/** The chip controls, i.e. every button that is not the step's advance CTA. */
const vocabButtons = () =>
  Array.from(host.querySelectorAll("button")).filter((b) => VOCAB.some((v) => b.textContent?.includes(v)));

describe("TeachPanel words-of-the-day chips", () => {
  it("with onSpeak: one real button per entry, 44px tall, named for what tapping does", () => {
    render({ onSpeak: vi.fn() });
    const chips = vocabButtons();
    expect(chips).toHaveLength(VOCAB.length);
    for (const [i, chip] of chips.entries()) {
      expect(chip.getAttribute("type")).toBe("button");
      expect(chip.className).toContain("min-h-11");
      expect(chip.className).toContain("focus-visible:ring-[3px]");
      const name = chip.getAttribute("aria-label") ?? "";
      // Says what tapping does…
      expect(name).toContain("Hear");
      // …and still contains the visible label (WCAG 2.5.3).
      expect(name).toContain(VOCAB[i]);
    }
  });

  it("tapping a chip speaks the whole entry — the term AND its meaning", () => {
    const onSpeak = vi.fn();
    render({ onSpeak });
    act(() => vocabButtons()[0].click());
    expect(onSpeak).toHaveBeenCalledTimes(1);
    expect(onSpeak).toHaveBeenCalledWith(VOCAB[0]);
    // Not just the term before the dash.
    expect(onSpeak).not.toHaveBeenCalledWith("patient");
  });

  it("the focus ring paints in the tutor accent", () => {
    render({ onSpeak: vi.fn() });
    expect(vocabButtons()[0].style.getPropertyValue("--tw-ring-color")).toBe(tutor.color);
  });

  it("without onSpeak: chips stay non-interactive spans — no dead controls", () => {
    render({});
    expect(vocabButtons()).toHaveLength(0);
    const spans = Array.from(host.querySelectorAll("span")).filter((s) => VOCAB.includes(s.textContent ?? ""));
    expect(spans).toHaveLength(VOCAB.length);
    for (const span of spans) {
      expect(span.getAttribute("role")).toBeNull();
      expect(span.getAttribute("tabindex")).toBeNull();
      expect(span.getAttribute("aria-label")).toBeNull();
    }
    // The only button left is the step's own advance CTA.
    expect(host.querySelectorAll("button")).toHaveLength(1);
  });

  it("chip label clears WCAG AA 4.5:1 on the tutor tint (12.5px extrabold is small text)", async () => {
    const { contrastRatio } = await import("@aivo/brand");
    render({ onSpeak: vi.fn() });
    const ink = vocabButtons()[0].style.color;
    const [r, g, b] = ink.match(/\d+/g)!.map(Number);
    const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
    expect(contrastRatio(hex, tutor.tint)!).toBeGreaterThanOrEqual(4.5);
  });
});
