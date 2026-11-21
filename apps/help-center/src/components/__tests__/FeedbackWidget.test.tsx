// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeedbackWidget } from "../FeedbackWidget";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLDivElement;

beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("feedback confirmation", () => {
  it("starts with labelled voting controls and no confirmation", () => {
    act(() => root.render(<FeedbackWidget slug="add-a-learner" />));
    expect([...host.querySelectorAll("button")].map(button => button.textContent?.trim())).toEqual(["yes", "no"]);
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it.each([false, true])("announces best-effort feedback with an icon even when request fails: %s", async fails => {
    vi.stubGlobal("fetch", fails ? vi.fn().mockRejectedValue(new Error("offline")) : vi.fn().mockResolvedValue({ ok: true }));
    act(() => root.render(<FeedbackWidget slug="add-a-learner" />));
    await act(async () => host.querySelector("button")!.click());
    const confirmation = host.querySelector('[role="status"]');
    expect(confirmation?.getAttribute("aria-live")).toBe("polite");
    expect(confirmation?.textContent?.trim()).toBe("thanks");
    expect(confirmation?.querySelector("svg")).not.toBeNull();
  });
});
