// @vitest-environment jsdom
/**
 * FX09 show-me honesty: a correct answer the server credited as guided
 * practice (`practice: "guided"`, e.g. after show-me) reads "We worked this
 * one together", never the independent "on your own" title.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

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
      t.has = () => true;
      t.raw = (key: string) => key;
      return t;
    },
  };
});

import { FeedbackBanner } from "./FeedbackBanner";

let root: Root | null = null;
let host: HTMLElement;

async function render(workedTogether: boolean) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<FeedbackBanner phase="right" text="That's it." workedTogether={workedTogether} />));
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe("FeedbackBanner FX09", () => {
  it("a guided pass reads as worked together", async () => {
    await render(true);
    expect(host.querySelector('[data-testid="feedback-worked-together"]')?.textContent).toBe("We worked this one together");
    expect(host.textContent).toContain("That's it.");
  });

  it("an independent pass keeps the normal title", async () => {
    await render(false);
    expect(host.querySelector('[data-testid="feedback-worked-together"]')).toBeNull();
    expect(host.textContent).not.toContain("We worked this one together");
  });
});
