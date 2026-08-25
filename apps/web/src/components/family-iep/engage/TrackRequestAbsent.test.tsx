// @vitest-environment jsdom
/**
 * TrackRequestAbsent — W5 §6.5 renders the HONEST absent state: no server
 * entity backs a request id (nothing can be filed from the site), so no
 * invented status timeline ever renders; the only stated fact is the
 * on-device draft, when one exists.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

const lookup = (path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = lookup(full);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
    return raw.replace(/\{(\w+)\}/g, (_m, name: string) => String(vals?.[name] ?? `{${name}}`));
  },
  useLocale: () => "en",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { TrackRequestAbsent } from "./TrackRequestAbsent";
import { saveRequestDraft } from "./drafts";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";

describe("TrackRequestAbsent — honest absent state", () => {
  it("says plainly that nothing is trackable and why — never a fabricated status", async () => {
    await render(<TrackRequestAbsent learnerId="l1" />);
    expect(text()).toContain("There's nothing to track here yet");
    expect(text()).toContain("we won't invent one");
    // No invented request-tracking timeline stages.
    expect(text()).not.toMatch(/Team reviewing|Response posted|Resolved/);
    // Real navigation only: prepare a request + back to the plan.
    const hrefs = [...container!.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/family/l1/request");
    expect(hrefs).toContain("/family/l1/iep");
  });

  it("surfaces the one true fact available — an on-device draft — only when it exists", async () => {
    await render(<TrackRequestAbsent learnerId="l1" />);
    expect(text()).not.toContain("You have a request draft saved on this device.");

    saveRequestDraft("l1", { topic: "goal", concern: "Concern text", evidence: "" });
    await render(<TrackRequestAbsent learnerId="l1" />);
    expect(text()).toContain("You have a request draft saved on this device.");
    expect(text()).toContain("Open my draft");
  });
});
