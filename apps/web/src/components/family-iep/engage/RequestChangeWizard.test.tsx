// @vitest-environment jsdom
/**
 * RequestChangeWizard — W5 §6.4 as an honest prepare-and-bring surface:
 *   • the 3 steps compose (topic → your words → review) with real gating;
 *   • the review step NEVER fakes a submit — no "send to the team" control
 *     exists, the honest no-endpoint notice renders, and the only live
 *     "reach the team" path is the real FamilyAskAgent entry;
 *   • drafts persist to this device only (localStorage) with honest copy.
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
const formatIcu = (raw: string, vals?: Record<string, unknown>): string => {
  let out = raw.replace(/\{(\w+), plural,([^]*)\}/, (_m, name: string, branches: string) => {
    const n = Number(vals?.[name] ?? 0);
    let chosen: string | null = null;
    let other = "";
    const re = /(=\d+|one|other)\s*\{([^{}]*)\}/g;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(branches))) {
      if (mm[1] === "other") other = mm[2]!;
      if (mm[1] === "one" && n === 1) chosen = mm[2]!;
      if (mm[1] === `=${n}`) chosen = mm[2]!;
    }
    return (chosen ?? other).replace(/#/g, String(n));
  });
  out = out.replace(/\{(\w+)\}/g, (_m, name: string) => String(vals?.[name] ?? `{${name}}`));
  return out;
};

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = lookup(full);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
    return formatIcu(raw, vals);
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

const getCanonicalFamilyOverview = vi.fn();
vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return { ...actual, getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a) };
});

vi.mock("@/components/iep-canonical/FamilyAskAgent", () => ({
  FamilyAskAgent: ({ learnerId, baseVersionId }: { learnerId: string; baseVersionId: string | null }) => (
    <div data-testid="ask-agent" data-learner={learnerId} data-base={String(baseVersionId)} />
  ),
}));

import { RequestChangeWizard } from "./RequestChangeWizard";

const OVERVIEW = {
  learnerId: "l1",
  learnerName: "Jordan Mills",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-08", effectiveEnd: null },
  goals: [{ id: "g1", statement: "Read 105 words per minute", domain: "reading", progress: "climbing steadily" }],
  consentsPending: [],
  notices: [],
  meetings: [],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  window.localStorage.clear();
  getCanonicalFamilyOverview.mockReset().mockResolvedValue({ status: "success", data: OVERVIEW });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";
function button(label: RegExp): HTMLButtonElement {
  const found = [...container!.querySelectorAll("button")].find((b) => label.test(b.textContent ?? ""));
  if (!found) throw new Error(`No button matching ${label}`);
  return found as HTMLButtonElement;
}
function typeInto(el: HTMLTextAreaElement, value: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
    setter.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("RequestChangeWizard — 3-step composition", () => {
  it("walks topic → words → review, carrying the parent's own words into the review", async () => {
    await render(<RequestChangeWizard learnerId="l1" />);
    expect(text()).toContain("What would you like to discuss?");

    const topicBtn = button(/^🎯A goal$|A goal/);
    act(() => topicBtn.click());
    expect(topicBtn.getAttribute("aria-pressed")).toBe("true");

    act(() => button(/^Continue$/).click());
    expect(text()).toContain("Tell the team what's on your mind");
    // Honest on-device draft copy is visible while writing.
    expect(text()).toContain("Your draft is saved on this device only");

    const concern = container!.querySelector("textarea") as HTMLTextAreaElement;
    typeInto(concern, "Reading practice could include graphic novels.");
    act(() => button(/^Review my request$/).click());

    expect(text()).toContain("Review your request");
    expect(text()).toContain("Reading practice could include graphic novels.");
    expect(text()).toContain("A goal");
    expect(text()).toContain("About: Jordan Mills");
  });

  it("gates each step honestly: no topic → no advance; no words → no advance", async () => {
    await render(<RequestChangeWizard learnerId="l1" />);
    act(() => button(/^Continue$/).click());
    // Still on step 1, with a visible validation message.
    expect(text()).toContain("What would you like to discuss?");
    expect(container!.querySelector('[role="alert"]')).toBeTruthy();

    act(() => button(/A support or accommodation/).click());
    act(() => button(/^Continue$/).click());
    act(() => button(/^Review my request$/).click());
    expect(text()).toContain("Add a few words about your concern to continue.");
    expect(text()).toContain("Tell the team what's on your mind");
  });
});

describe("RequestChangeWizard — honest no-endpoint review step", () => {
  async function toReview() {
    await render(<RequestChangeWizard learnerId="l1" />);
    act(() => button(/A goal/).click());
    act(() => button(/^Continue$/).click());
    typeInto(container!.querySelector("textarea") as HTMLTextAreaElement, "My concern in my own words.");
    act(() => button(/^Review my request$/).click());
  }

  it("never fakes a submit: the no-endpoint notice renders and no send-to-team control exists", async () => {
    await toReview();
    expect(text()).toContain("Online sending isn't available yet");
    expect(text()).toContain("we won't pretend it did");
    const buttons = [...container!.querySelectorAll("button")].map((b) => b.textContent ?? "");
    expect(buttons.some((b) => /send to the team/i.test(b))).toBe(false);
    // The real reach-the-team path is the governed agent entry, bound to the real active version.
    const agent = container!.querySelector('[data-testid="ask-agent"]');
    expect(agent).toBeTruthy();
    expect(agent!.getAttribute("data-base")).toBe("v3");
    expect(agent!.getAttribute("data-learner")).toBe("l1");
  });

  it("keeps the draft on this device (localStorage) and clears it on request", async () => {
    await toReview();
    const stored = window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1");
    expect(stored).toBeTruthy();
    expect(JSON.parse(stored!)).toMatchObject({ topic: "goal", concern: "My concern in my own words." });

    act(() => button(/^Clear this draft$/).click());
    const after = window.localStorage.getItem("aivo.familyIep.engage.requestDraft.v1.l1");
    expect(after === null || !JSON.parse(after).concern).toBe(true);
    // Back on step 1 after clearing.
    expect(text()).toContain("What would you like to discuss?");
  });
});
