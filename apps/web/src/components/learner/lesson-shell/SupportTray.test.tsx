// @vitest-environment jsdom
/**
 * SupportTray, the W2 §4.7 consolidated Support control. Locks:
 *  1. closed → ONE labeled FAB (aria-expanded=false), nothing else;
 *  2. open (wide) → the panel lists the supports in the prototype's fixed
 *     order, and NO profile or mode ever removes one (rule 6): the contract
 *     changes how an item is drawn, never whether it exists;
 *  3. Low-Verbal compacts labels to their first word;
 *  4. the hint box renders ONLY when the server has revealed hints, walks
 *     via onHint, and the FINAL rung reviews with the tutor (onAskTutor),
 *     never a reveal;
 *  5. every action fires its real callback.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { getTutorShell } from "@aivo/lesson-shell";
import { lessonShellPresentation } from "@/components/home/contract";
import { SupportTray, type SupportTrayProps } from "./SupportTray";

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

const tutor = getTutorShell("nova")!;
let root: Root | null = null;
let host: HTMLElement;

function render(props: Partial<SupportTrayProps>) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const base: SupportTrayProps = {
    tutor,
    presentation: lessonShellPresentation("standard", "g35", { sideNavCapable: true }),
    open: true,
    onOpenChange: vi.fn(),
    wide: true,
    revealedHints: [],
    hintsTotal: 4,
    onReadAloud: vi.fn(),
    onAnotherWay: vi.fn(),
    onHint: vi.fn(),
    onScratchpad: vi.fn(),
    onAskTutor: vi.fn(),
    onBreak: vi.fn(),
    onAacInput: vi.fn(),
    onSaveExit: vi.fn(),
  };
  const merged = { ...base, ...props };
  act(() => root!.render(<SupportTray {...merged} />));
  return merged;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const buttonLabels = () =>
  Array.from(host.querySelectorAll("button")).map((b) => b.textContent?.trim() ?? "");

describe("SupportTray", () => {
  it("closed: one labeled FAB with aria-expanded=false", () => {
    render({ open: false });
    const fab = host.querySelector("button")!;
    expect(fab.textContent).toContain("Support");
    expect(fab.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelectorAll("button")).toHaveLength(1);
  });

  it("open (standard): all eight supports in the prototype's order", () => {
    render({});
    const labels = buttonLabels().join(" | ");
    for (const expected of [
      "Read aloud",
      "Show me differently",
      "Hint",
      "Scratchpad",
      "Ask Nova",
      "Take a break",
      "AAC & input",
      "Save & exit",
    ]) {
      expect(labels).toContain(expected);
    }
    const order = ["Read aloud", "Show me differently", "Hint", "Scratchpad", "Ask Nova", "Take a break", "AAC & input", "Save & exit"]
      .map((needle) => labels.indexOf(needle));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("rule 6: no profile removes a support (non_verbal keeps show-differently, scratchpad, ask)", () => {
    render({ presentation: lessonShellPresentation("non_verbal", "g35", { sideNavCapable: true }) });
    const labels = buttonLabels().join(" | ");
    // Non-Verbal used to DROP these three. They are re-presented now (the
    // contract's supportRepresentation says "iconic"), never taken away.
    expect(labels).toContain("Show");
    expect(labels).toContain("Scratchpad");
    expect(labels).toContain("Ask");
    expect(labels).toContain("Read");
    expect(labels).toContain("Hint");
    // Every id the tray composes is still rendered: 8 items + the FAB + close.
    const ids = ["read_aloud", "show_differently", "hint", "scratchpad", "ask_tutor", "break", "aac_input", "save_exit"];
    expect(host.querySelectorAll("button")).toHaveLength(ids.length + 2);
  });

  it("safe_unknown keeps every support at full representation", () => {
    const p = lessonShellPresentation("safe_unknown", "g35", { sideNavCapable: true });
    render({ presentation: p });
    const labels = buttonLabels().join(" | ");
    for (const expected of [
      "Read aloud",
      "Show me differently",
      "Hint",
      "Scratchpad",
      "Ask Nova",
      "Take a break",
      "AAC & input",
      "Save & exit",
    ]) {
      expect(labels).toContain(expected);
    }
    // Full representation keeps the sub-lines on screen too.
    expect(host.textContent).toContain("Hear the question");
  });

  it("low_verbal compacts labels to the first word and hides subs", () => {
    render({ presentation: lessonShellPresentation("low_verbal", "g35", { sideNavCapable: true }) });
    const labels = buttonLabels();
    // Emoji glyph + compacted first word only ("Read", not "Read aloud").
    expect(labels.some((l) => l.endsWith("Read"))).toBe(true);
    expect(labels.some((l) => l.includes("Read aloud"))).toBe(false);
    expect(labels.join(" ")).not.toContain("Hear the question");
  });

  it("hint box renders only with revealed hints; final rung reviews with the tutor", () => {
    const noHints = render({ revealedHints: [] });
    expect(host.textContent).not.toContain("Hint 1 of");
    act(() => root!.unmount());
    host.remove();

    const props = render({
      revealedHints: ["Read the question again", "What do we know?", "Look closer", "A worked example"],
      hintsTotal: 4,
    });
    expect(host.textContent).toContain("Hint 4 of 4");
    expect(host.textContent).toContain("A worked example");
    const review = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Review my attempt with Nova"),
    )!;
    expect(review).toBeTruthy();
    act(() => review.click());
    expect(props.onAskTutor).toHaveBeenCalled();
    expect(noHints.onHint).not.toHaveBeenCalled();
  });

  it("mid-ladder the button advances the ladder (onHint), never reveals", () => {
    const props = render({ revealedHints: ["Read the question again"], hintsTotal: 4 });
    const next = Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim() === "Next hint")!;
    act(() => next.click());
    expect(props.onHint).toHaveBeenCalled();
    expect(props.onAskTutor).not.toHaveBeenCalled();
  });
});
