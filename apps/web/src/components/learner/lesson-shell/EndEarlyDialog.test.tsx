// @vitest-environment jsdom
/**
 * EndEarlyDialog (design: AIVO Learner Shell spec §2 — confirmed agent
 * actions). Locks the wrap-up confirmation contract:
 *
 *  1. warm approved copy ("Finish for today?" + body), two ≥48px buttons;
 *  2. focus lands on "Keep going"; Escape ALWAYS means keep going — the
 *     agent can never end a session without the learner's explicit confirm;
 *  3. Left/Right/Tab cycle between the two buttons — focus is trapped;
 *  4. Enter selects the focused button; "Finish up" fires onFinish exactly
 *     once (the CALLER wires it into the existing exit flow + navigation).
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { EndEarlyDialog } from "./EndEarlyDialog";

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

describe("EndEarlyDialog", () => {
  it("renders the warm wrap-up copy with two ≥48px buttons and dialog semantics", () => {
    render(<EndEarlyDialog onFinish={() => {}} onKeepGoing={() => {}} />);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.textContent).toContain("Finish for today?");
    // The warm body line — real catalog copy, never blame or pressure.
    expect(dialog.textContent).toContain("everything you did today is safe");
    expect(dialog.textContent).toContain("It's okay to stop here; you can return when you're ready.");
    const [finish, keep] = buttons();
    expect(finish.textContent).toBe("Finish up");
    expect(keep.textContent).toBe("Keep going");
    for (const b of [finish, keep]) expect(b.className).toContain("min-h-[48px]");
  });

  it("shows the return point only when one is available", () => {
    render(<EndEarlyDialog onFinish={() => {}} onKeepGoing={() => {}} returnPoint={{ stepNumber: 3, totalSteps: 8 }} />);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("You can return at step 3 of 8.");
  });

  it("moves initial focus to Keep going — ending is never the accidental default", () => {
    render(<EndEarlyDialog onFinish={() => {}} onKeepGoing={() => {}} />);
    expect(document.activeElement?.textContent).toBe("Keep going");
  });

  it("Left/Right/Tab cycle between the two buttons — focus never escapes", () => {
    render(<EndEarlyDialog onFinish={() => {}} onKeepGoing={() => {}} />);
    const [finish, keep] = buttons();
    expect(document.activeElement).toBe(keep);
    keyDown("ArrowLeft");
    expect(document.activeElement).toBe(finish);
    keyDown("ArrowRight");
    expect(document.activeElement).toBe(keep);
    keyDown("Tab");
    expect(document.activeElement).toBe(finish);
    keyDown("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(keep);
  });

  it("Escape always means keep going, and Enter selects the focused (Keep going) default", () => {
    const onFinish = vi.fn();
    const onKeepGoing = vi.fn();
    render(<EndEarlyDialog onFinish={onFinish} onKeepGoing={onKeepGoing} />);
    keyDown("Escape");
    expect(onKeepGoing).toHaveBeenCalledTimes(1);
    keyDown("Enter");
    expect(onKeepGoing).toHaveBeenCalledTimes(2);
    expect(onFinish).not.toHaveBeenCalled();
  });

  it("confirming fires onFinish exactly once (the caller owns the real exit + navigation)", () => {
    const onFinish = vi.fn();
    const onKeepGoing = vi.fn();
    render(<EndEarlyDialog onFinish={onFinish} onKeepGoing={onKeepGoing} />);
    keyDown("ArrowLeft"); // move to "Finish up"
    keyDown("Enter");
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onKeepGoing).not.toHaveBeenCalled();
  });
});
