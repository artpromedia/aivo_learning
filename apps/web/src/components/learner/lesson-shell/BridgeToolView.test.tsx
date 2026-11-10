// @vitest-environment jsdom
/**
 * BridgeToolView — the cross-domain bridge tools are real, unscored try-its:
 * the learner acts, "Check my thinking" shows the reviewed model answer, and
 * nothing is sent anywhere.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { BridgeToolView } from "./BridgeToolView";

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

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We take math one small step at a time.",
  shell: "Math workspace",
  shellName: "Math workspace",
};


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

describe("BridgeToolView", () => {
  it("evidence highlighter: pick sentences, check, see the proof marked and the explanation", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch" as never);
    await mount(<BridgeToolView tutor={tutor} largeText={false} tool={{ kind: "evidence_highlighter", instruction: "Tap the sentences that prove the claim.", claim: "Plants need light.", sentences: ["The plant by the window grew.", "The pot was blue.", "The plant in the closet wilted."], supportingIndexes: [0, 2], explanation: "Both plants show what light did." }} />);
    await click(button("The pot was blue."));
    expect(button("The pot was blue.").getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector('[data-testid="bridge-explanation"]')).toBeNull();
    await click(button("Check my thinking"));
    expect(host.querySelector('[data-testid="bridge-explanation"]')!.textContent).toBe("Both plants show what light did.");
    expect(host.querySelectorAll('[data-proof="true"]')).toHaveLength(2);
    await click(button("Try again"));
    expect(host.querySelectorAll('[aria-pressed="true"]')).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("given/unknown sorter: each statement gets a role; the model roles appear after checking", async () => {
    await mount(<BridgeToolView tutor={tutor} largeText={false} tool={{ kind: "given_unknown_sorter", instruction: "Sort each part of the story.", statements: [{ text: "There are 4 bags.", role: "given" }, { text: "How many apples in all?", role: "asked" }, { text: "The bags are red.", role: "extra" }], explanation: "We know 4 bags; we are asked the total." }} />);
    const groups = host.querySelectorAll('[role="group"]');
    expect(groups).toHaveLength(3);
    await click(groups[0]!.querySelector("button")!);
    expect(groups[0]!.querySelector('[aria-pressed="true"]')!.textContent).toBe("What we know");
    await click(button("Check my thinking"));
    expect(host.querySelectorAll('[data-model="true"]')).toHaveLength(3);
  });
  it("observation table: the target's own variables and units, one row chosen", async () => {
    await mount(<BridgeToolView tutor={tutor} largeText={false} tool={{ kind: "observation_table", instruction: "Choose the row that supports the claim.", claim: "Light helps plants grow taller.", columns: ["Plant", "Light", "Height after 7 days (cm)"], rows: [["A", "yes", "9"], ["B", "no", "3"]], supportingRowIndex: 0, explanation: "Plant A had light and grew to 9 cm." }} />);
    expect(Array.from(host.querySelectorAll("th")).map((th) => th.textContent)).toContain("Height after 7 days (cm)");
    const choose = Array.from(host.querySelectorAll("tbody button")) as HTMLButtonElement[];
    await click(choose[1]!);
    await click(choose[0]!);
    expect(host.querySelectorAll('tbody [aria-pressed="true"]')).toHaveLength(1);
    await click(button("Check my thinking"));
    expect(host.querySelector('tr[data-proof="true"]')!.textContent).toContain("9");
  });
});
