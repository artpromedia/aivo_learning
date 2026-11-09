// @vitest-environment jsdom
/**
 * CrossDomainControlsPanel — the adult sees why support from other subjects
 * is on or off and can decline everything, one support or one bridge, and
 * undo; history stays visible.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const api = vi.hoisted(() => ({ getCrossDomain: vi.fn(), declineCrossDomain: vi.fn(), withdrawCrossDomainDecline: vi.fn() }));
vi.mock("@/lib/api/learning-experience/cross-domain", () => api);
import { CrossDomainControlsPanel } from "./CrossDomainControlsPanel";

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
      (t as any).has = (key: string) => typeof resolve([...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      return t;
    },
  };
});


let root: Root | null = null;
let host: HTMLElement;
async function mount(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});
const button = (label: string) => Array.from(host.querySelectorAll("button")).find((b) => b.textContent?.trim().startsWith(label)) as HTMLButtonElement;
const click = async (el: HTMLElement) => act(async () => el.click());

const view = (over: Record<string, unknown> = {}) => ({
  status: "success",
  data: {
    permitted: true,
    reason: "granted",
    controls: [],
    offerable: { relations: [{ id: "XD-1", kind: "reasoning_strategy", sourceSubject: "reading", targetSubject: "science", title: "Point to the proof", supports: [] }], presentationSupports: ["read_aloud", "chunking"] },
    note: "",
    ...over,
  },
});

describe("CrossDomainControlsPanel", () => {
  it("shows the state and reason, and declines a support", async () => {
    api.getCrossDomain.mockResolvedValue(view());
    api.declineCrossDomain.mockResolvedValue({ status: "success", data: {} });
    await mount(<CrossDomainControlsPanel learnerId="L1" learnerName="Sam" />);
    expect(host.querySelector('[data-testid="cross-domain-state"]')!.textContent).toContain("On for Sam");
    await click(button("Don't use: words read aloud"));
    expect(api.declineCrossDomain).toHaveBeenCalledWith("L1", { scope: "support", target: "read_aloud" });
    expect(host.textContent).toContain("Saved.");
  });
  it("explains a consent-based off state and offers undo on active decisions", async () => {
    api.getCrossDomain.mockResolvedValue(
      view({ permitted: false, reason: "declined_by_learner_or_adult", controls: [{ id: "c1", scope: "all", target: null, reason: null, decidedBy: "guardian", createdAt: "2026-11-09T00:00:00Z", revokedAt: null }] }),
    );
    api.withdrawCrossDomainDecline.mockResolvedValue({ status: "success", data: {} });
    await mount(<CrossDomainControlsPanel learnerId="L1" learnerName="Sam" />);
    expect(host.textContent).toContain("Off for Sam");
    expect(host.textContent).toContain("Turned off by a decision below.");
    expect(button("Turn off support from other subjects")).toBeUndefined();
    await click(button("Undo"));
    expect(api.withdrawCrossDomainDecline).toHaveBeenCalledWith("L1", "c1");
  });
  it("is honest when unavailable", async () => {
    api.getCrossDomain.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE" } });
    await mount(<CrossDomainControlsPanel learnerId="L1" learnerName="Sam" />);
    expect(host.querySelector('[data-testid="cross-domain-unavailable"]')).not.toBeNull();
  });
});
