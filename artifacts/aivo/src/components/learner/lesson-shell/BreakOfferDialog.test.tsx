// @vitest-environment jsdom
/**
 * BreakOfferDialog (design: AIVO Learner Shell spec §2 — confirmed agent
 * actions). Locks the confirm-first interaction contract:
 *
 *  1. two real buttons (≥48px), approved copy, dialog semantics;
 *  2. focus lands on "Keep going" (declining must be the effortless path);
 *  3. Left/Right/Tab cycle between the two buttons — focus is trapped;
 *  4. Enter selects the focused button; Escape ALWAYS means keep going;
 *  5. accept fires onAccept exactly once, decline fires onDecline exactly
 *     once — the dialog itself never starts a break or re-offers.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BreakOfferDialog } from "./BreakOfferDialog";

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
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replace(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function keyDown(key: string, opts: { shiftKey?: boolean } = {}) {
  const dialog = document.querySelector('[role="dialog"]')!;
  act(() => {
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...opts }));
  });
}

function buttons(): HTMLButtonElement[] {
  return Array.from(document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'));
}

describe("BreakOfferDialog", () => {
  it("renders the approved offer with two ≥48px buttons and dialog semantics", () => {
    render(<BreakOfferDialog onAccept={() => {}} onDecline={() => {}} />);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-describedby")).toBe("break-offer-body");
    expect(dialog.textContent).toContain("Want a quick break?");
    expect(dialog.textContent).toContain("A break is always your choice.");
    const [yes, keep] = buttons();
    expect(yes.textContent).toBe("Yes, break");
    expect(keep.textContent).toBe("Keep going");
    for (const b of [yes, keep]) expect(b.className).toContain("min-h-[48px]");
  });

  it("moves initial focus to Keep going (never opt-in by accident)", () => {
    render(<BreakOfferDialog onAccept={() => {}} onDecline={() => {}} />);
    expect(document.activeElement?.textContent).toBe("Keep going");
  });

  it("Left/Right/Tab cycle between the two buttons — focus never escapes", () => {
    render(<BreakOfferDialog onAccept={() => {}} onDecline={() => {}} />);
    const [yes, keep] = buttons();
    expect(document.activeElement).toBe(keep);
    keyDown("ArrowLeft");
    expect(document.activeElement).toBe(yes);
    keyDown("ArrowRight");
    expect(document.activeElement).toBe(keep);
    keyDown("Tab");
    expect(document.activeElement).toBe(yes);
    keyDown("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(keep);
    keyDown("Tab");
    expect(document.activeElement).toBe(yes);
    keyDown("Tab");
    expect(document.activeElement).toBe(keep); // wrapped — trapped inside
  });

  it("Enter selects the focused button (default = decline)", () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    render(<BreakOfferDialog onAccept={onAccept} onDecline={onDecline} />);
    keyDown("Enter");
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(onAccept).not.toHaveBeenCalled();
  });

  it("Enter after ArrowLeft accepts (the learner explicitly chose the break)", () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    render(<BreakOfferDialog onAccept={onAccept} onDecline={onDecline} />);
    keyDown("ArrowLeft");
    keyDown("Enter");
    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onDecline).not.toHaveBeenCalled();
  });

  it("Escape always means keep going", () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    render(<BreakOfferDialog onAccept={onAccept} onDecline={onDecline} />);
    keyDown("Escape");
    expect(onDecline).toHaveBeenCalledTimes(1);
    expect(onAccept).not.toHaveBeenCalled();
  });

  it("clicking the buttons fires each callback exactly once", () => {
    const onAccept = vi.fn();
    const onDecline = vi.fn();
    render(<BreakOfferDialog onAccept={onAccept} onDecline={onDecline} />);
    const [yes, keep] = buttons();
    act(() => keep.click());
    expect(onDecline).toHaveBeenCalledTimes(1);
    act(() => yes.click());
    expect(onAccept).toHaveBeenCalledTimes(1);
  });
});
