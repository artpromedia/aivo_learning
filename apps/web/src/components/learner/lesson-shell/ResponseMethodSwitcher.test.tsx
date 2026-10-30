// @vitest-environment jsdom
/**
 * ResponseMethodSwitcher (board 2c). Locks:
 *  1. every step ships ALL eight ways to answer, in the board's order, and
 *     none of them is ever hidden, disabled or gated;
 *  2. choosing one is instant and unconditional: one press, one onChoose, no
 *     confirmation step and no waiting on the network;
 *  3. a method an adult set up is never silently removed. The switch still
 *     happens for this session, and making it permanent routes to the adult
 *     accommodation-change workflow, said out loud;
 *  4. persistence is reported honestly: nothing is claimed as saved unless it
 *     saved, and the "not saved for next time" line appears only when that is
 *     genuinely true;
 *  5. it is a real modal dialog: named, aria-modal, focus moves inside and
 *     Escape closes it.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { RESPONSE_METHODS, type ResponseMethod } from "@aivo/lesson-shell";
import { compatibleRepresentationMethods, ResponseMethodSwitcher, type ResponseMethodSwitcherProps } from "./ResponseMethodSwitcher";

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

let root: Root | null = null;
let host: HTMLElement;

function render(props: Partial<ResponseMethodSwitcherProps> = {}) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const merged: ResponseMethodSwitcherProps = {
    open: true,
    onClose: vi.fn(),
    current: null,
    onChoose: vi.fn(),
    ...props,
  };
  act(() => root!.render(<ResponseMethodSwitcher {...merged} />));
  return merged;
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

const methodButtons = () => Array.from(host.querySelectorAll<HTMLButtonElement>("button[data-method]"));
const methodIds = () => methodButtons().map((b) => b.getAttribute("data-method"));
const press = (method: ResponseMethod) =>
  act(() => host.querySelector<HTMLButtonElement>(`[data-method="${method}"]`)!.click());

describe("ResponseMethodSwitcher", () => {
  it("uses compatible offers only while offers are usable", () => {
    const offers = { responseMethods: [{ method: "tap", compatible: true }, { method: "voice", compatible: false }] } as import("@/lib/api/lesson-representations").RepresentationOffers;
    expect(compatibleRepresentationMethods({ status: "idle", offers })).toEqual(["tap"]);
    expect(compatibleRepresentationMethods({ status: "unavailable", offers })).toBeUndefined();
    expect(compatibleRepresentationMethods({ status: "unauthorized", offers })).toBeUndefined();
    expect(compatibleRepresentationMethods({ status: "idle", offers: null })).toBeUndefined();
  });
  it("filters to server-compatible methods when supplied, including an empty list", () => {
    render({ compatibleMethods: ["voice", "tap"] });
    expect(methodIds()).toEqual(["tap", "voice"]);
    act(() => root!.unmount()); host.remove();
    render({ compatibleMethods: [] });
    expect(methodIds()).toEqual([]);
  });
  it("lists all eight response methods, in the board's order, none disabled", () => {
    render({});
    expect(methodIds()).toEqual(["tap", "voice", "type", "move", "aac", "switch", "partner", "look"]);
    // The wire enum and the sheet agree on the set, so the picker can never
    // offer a value a backend would refuse, nor withhold one it accepts.
    expect([...methodIds()].sort()).toEqual([...RESPONSE_METHODS].sort());
    for (const button of methodButtons()) expect(button.disabled).toBe(false);
  });

  it("every method carries a readable name, never an icon on its own", () => {
    render({});
    for (const button of methodButtons()) {
      expect((button.textContent ?? "").replace(/[^A-Za-z]/g, "").length).toBeGreaterThan(0);
    }
  });

  it("choosing a method is one press: instant, unconditional, no confirmation", () => {
    const props = render({ current: "tap" });
    press("switch");
    expect(props.onChoose).toHaveBeenCalledTimes(1);
    expect(props.onChoose).toHaveBeenCalledWith("switch");
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("marks the method in force without disabling the others", () => {
    render({ current: "aac" });
    expect(host.querySelector('[data-method="aac"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector('[data-method="tap"]')!.getAttribute("aria-pressed")).toBe("false");
  });

  it("moving off an adult-configured method still switches, and routes the permanent change to an adult", () => {
    const props = render({ current: "aac", adultRequired: ["aac"], changeRequestHref: "/learner/setup" });
    // No adult note until the learner actually does something.
    expect(host.querySelector("a")).toBeNull();
    press("type");
    // Rule 1: the session switch is NOT withheld pending an adult.
    expect(props.onChoose).toHaveBeenCalledWith("type");
    // Rule 2: and the learner is told, honestly, who changes it for good.
    const link = host.querySelector<HTMLAnchorElement>("a")!;
    expect(link).toBeTruthy();
    expect(link.getAttribute("href")).toBe("/learner/setup");
    expect(host.textContent).toContain("Ask a grown-up to change it");
  });

  it("switching between methods an adult did not configure says nothing about adults", () => {
    render({ current: "tap", adultRequired: ["aac"] });
    press("type");
    expect(host.querySelector("a")).toBeNull();
  });

  it("says nothing about saving unless a write really did not land", () => {
    render({ current: "tap" });
    expect(host.textContent).not.toContain("did not save");
    act(() => root!.unmount());
    host.remove();

    render({ current: "tap", notSaved: true });
    const status = host.querySelector('[role="status"]')!;
    expect(status.textContent).toContain("It did not save for next time.");
  });

  it("is a named modal dialog with focus inside, and Escape closes it", () => {
    const props = render({});
    const dialog = host.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-labelledby")).toBeTruthy();
    expect(dialog.contains(document.activeElement)).toBe(true);
    act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(props.onClose).toHaveBeenCalled();
  });

  it("renders nothing at all when closed", () => {
    render({ open: false });
    expect(host.innerHTML).toBe("");
  });
});
