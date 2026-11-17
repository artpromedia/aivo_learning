// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LearnerStageFrame } from "./LearnerStageFrame";
import { StageAction } from "./StageAction";
import type { StagePreferences } from "../../../../../../packages/stage-ui/src/learner-stage-types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const preferences: StagePreferences = { theme: "light", band: "early", reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "rtl" };
const host = document.createElement("div");
document.body.append(host);
let root = createRoot(host);
afterEach(async () => { await act(async () => root.unmount()); root = createRoot(host); });
vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });

describe("LearnerStageFrame", () => {
  it("keeps prompt, workspace, coach, exit and actions in semantic order", async () => {
    await act(async () => root.render(<LearnerStageFrame preferences={preferences} onEvent={vi.fn()}
      slots={{ prompt: "مرحبا", workspace: "Workspace", coach: "Coach", exit: <button>Exit</button>, actions: <button>Next</button> }} />));
    const frame = host.querySelector("section")!;
    expect(frame.dir).toBe("rtl");
    expect(frame.getAttribute("aria-labelledby")).toBe("learner-stage-prompt");
    expect(frame.querySelector("header button")!.textContent).toBe("Exit");
    expect(frame.querySelector("summary")!.textContent).toBe("مرحبا");
    expect(frame.querySelector("details")!.open).toBe(false);
    expect(frame.querySelector("aside")!.textContent).toBe("Coach");
    expect(frame.querySelector("footer")!.textContent).toBe("Next");
    expect(document.documentElement.style.overflow).toBe("hidden");
  });
  it("retains exit and actions with empty content and no coach", async () => {
    await act(async () => root.render(<LearnerStageFrame preferences={preferences} onEvent={vi.fn()}
      slots={{ prompt: "", workspace: null, exit: <button>Exit</button>, actions: <button>Retry</button> }} />));
    expect(host.querySelector("aside")).toBeNull();
    expect(host.querySelectorAll("button")).toHaveLength(2);
  });
  it("places progress in the same header and exposes the full prompt on disclosure", async () => {
    await act(async () => root.render(<LearnerStageFrame preferences={preferences} onEvent={vi.fn()}
      slots={{ prompt: "A complete long prompt", progress: "2 / 11", workspace: null, exit: <button>Exit</button>, actions: null }} />));
    expect(host.querySelector("header")!.textContent).toContain("2 / 11");
    const disclosure = host.querySelector("details")!;
    await act(async () => disclosure.querySelector("summary")!.click());
    expect(disclosure.open).toBe(true);
    expect(disclosure.querySelector("div")!.textContent).toBe("A complete long prompt");
    expect(host.querySelector("aside")).toBeNull();
  });
  it("ignores an identical in-flight activation without blocking exit", async () => {
    let resolve!: () => void;
    const press = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const exit = vi.fn();
    await act(async () => root.render(<><StageAction actionId="next" label="Next" onPress={press}>Next</StageAction><StageAction actionId="exit" label="Exit" onPress={exit}>Exit</StageAction></>));
    const [next, back] = host.querySelectorAll("button");
    await act(async () => { next.click(); next.click(); back.click(); });
    expect(press).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(next.getAttribute("aria-busy")).toBe("true");
    await act(async () => resolve());
    expect(next.getAttribute("aria-busy")).toBe("false");
  });
  it("permits retry after the command handles an error and preserves keyboard intent", async () => {
    const intents: string[] = [];
    const failed = vi.fn();
    await act(async () => root.render(<StageAction actionId="retry" label="Retry" onPress={async (intent) => {
      intents.push(intent.source);
      await Promise.reject(new Error("offline")).catch(failed);
    }}>Retry</StageAction>));
    const button = host.querySelector("button")!;
    await act(async () => { button.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); button.click(); });
    expect(intents).toEqual(["keyboard"]);
    expect(button.getAttribute("aria-busy")).toBe("false");
    await act(async () => button.click());
    expect(failed).toHaveBeenCalledTimes(2);
  });
});
