// @vitest-environment jsdom
/**
 * RecommendationDecisionFamily — W5 §6.6 over the real wire: the canonical
 * plane exposes no family-authorized recommendation read or decide call, so
 * the screen renders the honest state, the REAL pending-consent facts from
 * the guardian-authorized overview read, and never a dead agree/decline
 * control. Decline-weight equality is preserved in the copy.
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

import { RecommendationDecisionFamily } from "./RecommendationDecisionFamily";

const baseOverview = {
  learnerId: "l1",
  learnerName: "Jordan Mills",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-08", effectiveEnd: null },
  goals: [],
  consentsPending: [] as { id: string; kind: string; requestedAt: string }[],
  notices: [],
  meetings: [],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getCanonicalFamilyOverview.mockReset();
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

describe("RecommendationDecisionFamily — honest no-family-endpoint state", () => {
  it("renders the honest absence plus decline-weight-equality copy, and no dead decide controls", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: baseOverview });
    await render(<RecommendationDecisionFamily learnerId="l1" />);

    expect(text()).toContain("Recommendations aren't shown here yet");
    expect(text()).toContain("nothing in your child's plan changes without you");
    // Decline weight equality preserved verbatim.
    expect(text()).toContain("carries exactly the same weight as saying yes");
    // No fake agree/decline recommendation controls.
    const buttons = [...container!.querySelectorAll("button")].map((b) => b.textContent ?? "");
    expect(buttons.some((b) => /sounds good|proceed|agree|approve|not right now/i.test(b))).toBe(false);
    // The real ask path is present, bound to the real active version.
    expect(container!.querySelector('[data-testid="ask-agent"]')?.getAttribute("data-base")).toBe("v3");
  });

  it("shows the REAL pending-consent count from the overview read, with the real consent-center link", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({
      status: "success",
      data: {
        ...baseOverview,
        consentsPending: [
          { id: "c1", kind: "amendment", requestedAt: "2026-08-20T00:00:00Z" },
          { id: "c2", kind: "initial_services", requestedAt: "2026-08-21T00:00:00Z" },
        ],
      },
    });
    await render(<RecommendationDecisionFamily learnerId="l1" />);
    expect(text()).toContain("2 consent requests are waiting for your decision.");
    const cta = [...container!.querySelectorAll("a")].find((a) => (a.textContent ?? "").includes("Go to consent requests"));
    expect(cta?.getAttribute("href")).toBe("/family/l1/iep");
  });

  it("with no pending consents, says so honestly instead of inventing work", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: baseOverview });
    await render(<RecommendationDecisionFamily learnerId="l1" />);
    expect(text()).toContain("No consent requests are waiting for you right now.");
    const cta = [...container!.querySelectorAll("a")].find((a) => (a.textContent ?? "").includes("Go to consent requests"));
    expect(cta).toBeUndefined();
  });
});
