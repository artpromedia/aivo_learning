// @vitest-environment jsdom
/**
 * W5 §6.2 goal explanation — renders REAL fields only (statement, domain,
 * server-worded progress); the prototype's baseline/measurement narrative
 * rows have no family wire source and must be absent, replaced by the honest
 * "not shown here yet" panel; an unknown goal id gets a truthful not-found
 * state, never a fabricated goal.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { CanonicalFamilyOverview } from "@/lib/api/iepCanonical";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
    useLocale: () => "en",
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & Record<string, unknown>) => (
    <a href={href} {...(rest as object)}>
      {children}
    </a>
  ),
}));

const api = vi.hoisted(() => ({ getCanonicalFamilyOverview: vi.fn() }));

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getCanonicalFamilyOverview: api.getCanonicalFamilyOverview,
    listConsents: vi.fn(async () => ({ status: "success", data: [] })),
    createAgentSession: vi.fn(async () => ({ status: "error", error: { code: "TEST", message: "not under test" } })),
    createAgentTurn: vi.fn(async () => ({ status: "error", error: { code: "TEST", message: "not under test" } })),
  };
});

import { FamilyGoalExplanation } from "./FamilyGoalExplanation";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.clearAllMocks();
});
async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
  });
}
const text = () => container!.textContent ?? "";
const ok = <T,>(data: T) => ({ status: "success" as const, data });

const overview: CanonicalFamilyOverview = {
  learnerId: "l1",
  learnerName: "Jordan Mills",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-08", effectiveEnd: null },
  goals: [{ id: "g1", statement: "Read grade-level text with fluency", domain: "reading", progress: "on track" }],
  consentsPending: [],
  notices: [],
  meetings: [],
};

describe("FamilyGoalExplanation — real fields only", () => {
  it("renders the goal statement, domain and the server-worded progress verbatim", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    await render(<FamilyGoalExplanation learnerId="l1" goalId="g1" />);
    expect(text()).toContain("This goal, in plain words");
    expect(text()).toContain("Read grade-level text with fluency");
    expect(text()).toContain("reading");
    expect(text()).toContain("on track");
  });

  it("ships NO invented explanation rows — no baseline, measurement or cadence claims; the honest absence panel renders instead", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    await render(<FamilyGoalExplanation learnerId="l1" goalId="g1" />);
    // Prototype rows with no wire source on the family plane:
    expect(text()).not.toContain("Starting point");
    expect(text()).not.toContain("How it's measured");
    expect(text()).not.toContain("How often you'll hear");
    expect(text()).not.toContain("What the team does next");
    // The honest replacement:
    expect(text()).toContain("What this view doesn't show yet:");
    // The real ask-the-team path is present (active version exists).
    expect(text()).toContain("Ask about this plan");
  });

  it("unknown goal id → truthful not-found state linking back to the plan home", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    await render(<FamilyGoalExplanation learnerId="l1" goalId="nope" />);
    expect(text()).toContain("We can't find this goal");
    const back = Array.from(container!.querySelectorAll("a")).find((a) => a.textContent === "Back to the plan");
    expect(back?.getAttribute("href")).toBe("/family/l1");
  });

  it("overview error → truthful ErrorState with retry", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue({
      status: "error",
      error: { code: "SVC_500", message: "boom", ref: "AIVO-IEP-CANONICAL-500" },
    });
    await render(<FamilyGoalExplanation learnerId="l1" goalId="g1" />);
    expect(text()).toContain("We couldn't load the plan");
    expect(container!.querySelector('[role="alert"]')).toBeTruthy();
  });

  it("renders lapsed banner and snapshot freshness metadata for the goal", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(
      ok({
        ...overview,
        planStatus: "lapsed",
        goals: [
          {
            id: "g1",
            statement: "Read grade-level text with fluency",
            domain: "reading",
            progress: "on track",
            snapshotAsOf: "2026-09-05T00:00:00Z",
            latestObservationAt: "2026-09-18T00:00:00Z",
            snapshotStale: true,
          },
        ],
      }),
    );
    await render(<FamilyGoalExplanation learnerId="l1" goalId="g1" />);
    expect(text()).toContain("Plan lapsed / expired");
    expect(container!.querySelector('[data-snapshot-stale="true"]')).toBeTruthy();
    expect(container!.querySelector('[data-snapshot-as-of="2026-09-05T00:00:00Z"]')).toBeTruthy();
  });
});
