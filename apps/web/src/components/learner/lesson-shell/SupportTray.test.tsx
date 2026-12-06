// @vitest-environment jsdom
/**
 * SupportTray, the W2 §4.7 consolidated Support control (boards 2a/2b). Locks:
 *  1. closed → ONE labeled FAB (aria-expanded=false), nothing else;
 *  2. open → the tray lists every support in the prototype's fixed order plus
 *     the pinned emergency row, and NO profile or mode ever removes one
 *     (rule 6): the contract's `supportRepresentation` changes how an item is
 *     DRAWN, never whether it exists;
 *  3. representation semantics: full = label + sub, compact = label only (the
 *     WHOLE localized label, not its first word), iconic = label on a bigger
 *     target. A label is never emoji-only in any of them;
 *  4. no mode can produce a tray missing a support-floor id;
 *  5. Escape closes the tray and returns focus to the FAB, on both the wide
 *     panel (an aside) and the narrow sheet (a real modal dialog);
 *  6. the hint box renders ONLY when the server has revealed hints, walks via
 *     onHint, and the FINAL rung reviews with the tutor (onAskTutor), never a
 *     reveal;
 *  7. every action fires its real callback.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { getTutorShell } from "@aivo/lesson-shell";
import {
  lessonShellPresentation,
  LEARNER_PRESENTATION_MODES,
  SUPPORT_FLOOR,
} from "@/components/home/contract";
import {
  SupportTray,
  SUPPORT_TRAY_ORDER,
  EMERGENCY_TRAY_ID,
  FLOOR_TO_TRAY_ID,
  type SupportTrayProps,
} from "./SupportTray";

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

function baseProps(): SupportTrayProps {
  return {
    tutor,
    presentation: lessonShellPresentation("standard", "g35", { sideNavCapable: true }),
    open: true,
    onOpenChange: vi.fn(),
    wide: true,
    revealedHints: [],
    hintsTotal: 4,
    supportPending: null,
    supportNotice: null,
    onReadAloud: vi.fn(),
    onAnotherWay: vi.fn(),
    onHint: vi.fn(),
    onScratchpad: vi.fn(),
    onAskTutor: vi.fn(),
    onBreak: vi.fn(),
    onRepeat: vi.fn(),
    onAacInput: vi.fn(),
    onSaveExit: vi.fn(),
    onEmergencyAssist: vi.fn(),
  };
}

function render(props: Partial<SupportTrayProps>) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const merged = { ...baseProps(), ...props };
  act(() => root!.render(<SupportTray {...merged} />));
  return merged;
}

/**
 * The tray as the shell really drives it: `open` is owned by a parent, so
 * onOpenChange(false) genuinely unmounts the surface and focus restoration is
 * observable instead of theoretical.
 */
function renderControlled(props: Partial<SupportTrayProps> = {}) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  function Harness() {
    const [open, setOpen] = React.useState(true);
    return <SupportTray {...baseProps()} {...props} open={open} onOpenChange={setOpen} />;
  }
  act(() => root!.render(<Harness />));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

const trayButtons = () =>
  Array.from(host.querySelectorAll<HTMLButtonElement>("button[data-tray-id]"));
const trayIds = () => trayButtons().map((b) => b.getAttribute("data-tray-id"));
const buttonLabels = () =>
  Array.from(host.querySelectorAll("button")).map((b) => b.textContent?.trim() ?? "");
const fab = () =>
  Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
    (b) => b.getAttribute("aria-expanded") !== null,
  )!;
const pressEscape = () =>
  act(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });

describe("SupportTray", () => {
  it("closed: one labeled FAB with aria-expanded=false", () => {
    render({ open: false });
    const trigger = host.querySelector("button")!;
    expect(trigger.textContent).toContain("Support");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelectorAll("button")).toHaveLength(1);
  });

  it("open (standard): every support in the prototype's fixed order, emergency pinned last", () => {
    render({});
    expect(trayIds()).toEqual([...SUPPORT_TRAY_ORDER, EMERGENCY_TRAY_ID]);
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
    // Full representation keeps the sub-lines on screen.
    expect(host.textContent).toContain("Hear the question");
  });

  it("rule 6: non_verbal SHOWS every support, drawn iconically instead of removed", () => {
    render({ presentation: lessonShellPresentation("non_verbal", "g35", { sideNavCapable: true }) });
    // Non-Verbal used to DROP show-differently, scratchpad and ask-tutor.
    // They are re-presented now, never taken away.
    expect(trayIds()).toEqual([...SUPPORT_TRAY_ORDER, EMERGENCY_TRAY_ID]);
    for (const id of ["show_differently", "scratchpad", "ask_tutor"]) {
      const row = host.querySelector<HTMLElement>(`[data-tray-id="${id}"]`)!;
      expect(row).toBeTruthy();
      expect(row.getAttribute("data-representation")).toBe("iconic");
      // Icon-first, but the label is still rendered: never emoji-only.
      expect(row.textContent?.replace(/[^A-Za-z]/g, "").length).toBeGreaterThan(0);
    }
    // Iconic takes a BIGGER target than the 52px floor, never a smaller one.
    for (const row of trayButtons()) {
      expect(Number.parseFloat(row.style.minHeight)).toBeGreaterThanOrEqual(52);
    }
  });

  it("safe_unknown keeps every support at full representation", () => {
    render({ presentation: lessonShellPresentation("safe_unknown", "g35", { sideNavCapable: true }) });
    expect(trayIds()).toEqual([...SUPPORT_TRAY_ORDER, EMERGENCY_TRAY_ID]);
    for (const row of trayButtons()) {
      if (row.getAttribute("data-tray-id") === EMERGENCY_TRAY_ID) continue;
      expect(row.getAttribute("data-representation")).toBe("full");
      // safe_unknown asks for 72px targets and the tray honors that floor.
      expect(Number.parseFloat(row.style.minHeight)).toBeGreaterThanOrEqual(72);
    }
    expect(host.textContent).toContain("Hear the question");
  });

  it("low_verbal compacts by dropping the sub-line, NOT by chopping the label", () => {
    render({ presentation: lessonShellPresentation("low_verbal", "g35", { sideNavCapable: true }) });
    const readAloud = host.querySelector<HTMLElement>('[data-tray-id="read_aloud"]')!;
    expect(readAloud.getAttribute("data-representation")).toBe("compact");
    // The WHOLE localized label survives. The old first-word split produced
    // "Read", which is not a word for this control in any locale.
    expect(readAloud.textContent).toContain("Read aloud");
    expect(host.textContent).not.toContain("Hear the question");
  });

  it("no mode can produce a tray missing a support-floor item", () => {
    for (const mode of LEARNER_PRESENTATION_MODES) {
      const props = render({
        presentation: lessonShellPresentation(mode, "g35", { sideNavCapable: true }),
      });
      const rendered = new Set(trayIds());
      for (const floorId of SUPPORT_FLOOR) {
        expect(
          rendered.has(FLOOR_TO_TRAY_ID[floorId]),
          `${mode} is missing floor support ${floorId}`,
        ).toBe(true);
      }
      expect(props.presentation.supportRepresentation).toBeTruthy();
      act(() => root!.unmount());
      host.remove();
      root = null;
    }
  });

  it("Escape closes the wide panel and returns focus to the FAB, which keeps its aside semantics", () => {
    renderControlled({ wide: true });
    expect(host.querySelector("aside")).toBeTruthy();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    pressEscape();
    expect(host.querySelector("aside")).toBeNull();
    expect(document.activeElement).toBe(fab());
    expect(fab().getAttribute("aria-expanded")).toBe("false");
  });

  it("the narrow sheet is a real modal dialog: focus moves in, Escape returns it to the FAB", () => {
    renderControlled({ wide: false });
    const sheet = host.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(sheet).toBeTruthy();
    expect(sheet.getAttribute("aria-modal")).toBe("true");
    expect(sheet.getAttribute("aria-label")).toBe("Support");
    expect(sheet.contains(document.activeElement)).toBe(true);
    pressEscape();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(fab());
  });

  it("the FAB stays mounted while open and toggles back closed", () => {
    renderControlled({ wide: true });
    expect(fab().getAttribute("aria-expanded")).toBe("true");
    act(() => fab().click());
    expect(fab().getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("aside")).toBeNull();
  });

  it("every row fires its own callback, including repeat and emergency help", () => {
    const props = render({});
    const click = (id: string) =>
      act(() => host.querySelector<HTMLButtonElement>(`[data-tray-id="${id}"]`)!.click());
    click("read_aloud");
    click("show_differently");
    click("hint");
    click("scratchpad");
    click("ask_tutor");
    click("break");
    click("repeat");
    click("aac_input");
    click("save_exit");
    click(EMERGENCY_TRAY_ID);
    expect(props.onReadAloud).toHaveBeenCalled();
    expect(props.onAnotherWay).toHaveBeenCalled();
    expect(props.onHint).toHaveBeenCalled();
    expect(props.onScratchpad).toHaveBeenCalled();
    expect(props.onAskTutor).toHaveBeenCalled();
    expect(props.onBreak).toHaveBeenCalled();
    expect(props.onRepeat).toHaveBeenCalled();
    expect(props.onAacInput).toHaveBeenCalled();
    expect(props.onSaveExit).toHaveBeenCalled();
    expect(props.onEmergencyAssist).toHaveBeenCalled();
  });

  it("marks live-support rows busy, ignores presses, and renders the current notice", () => {
    const onHint = vi.fn();
    const onAnotherWay = vi.fn();
    render({
      supportPending: "hint",
      supportNotice: { control: "hint", kind: "failed" },
      onHint,
      onAnotherWay,
    });
    const hint = host.querySelector<HTMLButtonElement>('[data-tray-id="hint"]')!;
    const anotherWay = host.querySelector<HTMLButtonElement>('[data-tray-id="show_differently"]')!;
    expect(hint.getAttribute("aria-disabled")).toBe("true");
    expect(hint.getAttribute("aria-busy")).toBe("true");
    expect(anotherWay.getAttribute("aria-disabled")).toBe("true");
    expect(anotherWay.getAttribute("aria-busy")).toBe("true");
    act(() => {
      hint.click();
      anotherWay.click();
    });
    expect(onHint).not.toHaveBeenCalled();
    expect(onAnotherWay).not.toHaveBeenCalled();
    expect(host.querySelector('[data-testid="lesson-support-notice"]')?.getAttribute("role")).toBe("status");
  });

  it("the scratchpad row exists on its own, not because a caller wired a prop", () => {
    // It is a floor support: the type system now requires the handler, so the
    // row can never quietly disappear the way it did when the prop was
    // optional and a caller forgot it.
    render({});
    expect(host.querySelector('[data-tray-id="scratchpad"]')).toBeTruthy();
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

describe("task-support@v1 readAloud: not_permitted", () => {
  it("offers no read-aloud when the host passes none (a reading construct), and keeps it otherwise", () => {
    render({ onReadAloud: undefined });
    expect(host!.querySelector('[data-testid="lesson-support-read-aloud"]')).toBeNull();
    act(() => root!.unmount());
    host!.remove();
    render({});
    expect(host!.querySelector('[data-testid="lesson-support-read-aloud"]')).not.toBeNull();
  });
});

describe("AG4 lesson support quick alerts (too_hard / too_loud)", () => {
  it("sends too_hard and too_loud and shows who was told in plain words", async () => {
    const onAdultAlert = vi.fn(async (reason: "too_hard" | "too_loud") => ({
      delivery: "sent" as const,
      requestId: `req-${reason}`,
      deliveredTo: [{ role: "teacher" as const, name: "Ms. Alvarez" }],
      pending: 0,
      offline: false,
    }));
    render({ learnerId: "l-1", onAdultAlert });

    const tooHard = host.querySelector<HTMLButtonElement>('[data-testid="support-alert-too_hard"]')!;
    const tooLoud = host.querySelector<HTMLButtonElement>('[data-testid="support-alert-too_loud"]')!;
    expect(tooHard).toBeTruthy();
    expect(tooLoud).toBeTruthy();

    await act(async () => {
      tooHard.click();
      await Promise.resolve();
    });
    expect(onAdultAlert).toHaveBeenCalledWith("too_hard");
    expect(host.querySelector('[data-testid="support-alert-status"]')?.textContent).toContain(
      "We told Ms. Alvarez (your teacher).",
    );

    await act(async () => {
      tooLoud.click();
      await Promise.resolve();
    });
    expect(onAdultAlert).toHaveBeenCalledWith("too_loud");
  });
});
