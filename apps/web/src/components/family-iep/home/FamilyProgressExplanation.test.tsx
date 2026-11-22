// @vitest-environment jsdom
/**
 * W5 §6.3 progress explanation — every claim comes from the server-worded
 * goal-progress list; no chart or number is drawn (no numeric measurement
 * exists on the family plane); empty states are honest and specific.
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

import { FamilyProgressExplanation } from "./FamilyProgressExplanation";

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
  goals: [
    { id: "g1", statement: "Read grade-level text with fluency", domain: "reading", progress: "on track" },
    {
      id: "g2",
      statement: "Write a structured paragraph",
      domain: "written_expression",
      progress: "no progress data has been recorded yet",
    },
  ],
  consentsPending: [],
  notices: [],
  meetings: [],
};

describe("FamilyProgressExplanation — worded record only", () => {
  it("renders every goal with its server-worded progress verbatim, linking to each goal explanation", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    await render(<FamilyProgressExplanation learnerId="l1" />);
    expect(text()).toContain("How things are going");
    expect(text()).toContain("on track");
    expect(text()).toContain("no progress data has been recorded yet");
    const links = Array.from(container!.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(links).toContain("/family/l1/goals/g1");
    expect(links).toContain("/family/l1/goals/g2");
  });

  it("draws no chart and no numbers — the family wire carries none", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok(overview));
    await render(<FamilyProgressExplanation learnerId="l1" />);
    expect(container!.querySelector('[role="img"]')).toBeNull();
    expect(text()).not.toMatch(/words\s*\/?\s*min/i);
  });

  it("no active version → honest empty state", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok({ ...overview, version: null, goals: [] }));
    await render(<FamilyProgressExplanation learnerId="l1" />);
    expect(text()).toContain("No active plan yet");
  });

  it("active version but no goals → the other honest empty state", async () => {
    api.getCanonicalFamilyOverview.mockResolvedValue(ok({ ...overview, goals: [] }));
    await render(<FamilyProgressExplanation learnerId="l1" />);
    expect(text()).toContain("No goals recorded yet");
  });

  it("renders lapsed banner while keeping goals visible, and displays snapshot freshness and stale indicator", async () => {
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
            snapshotAsOf: "2026-09-01T00:00:00Z",
            latestObservationAt: "2026-09-20T00:00:00Z",
            snapshotStale: true,
          },
        ],
      }),
    );
    await render(<FamilyProgressExplanation learnerId="l1" />);
    expect(text()).toContain("Plan lapsed / expired");
    expect(container!.querySelector('[data-snapshot-stale="true"]')).toBeTruthy();
    expect(container!.querySelector('[data-snapshot-as-of="2026-09-01T00:00:00Z"]')).toBeTruthy();
    expect(container!.querySelector('[data-latest-observation-at="2026-09-20T00:00:00Z"]')).toBeTruthy();
  });
});
