// @vitest-environment jsdom
/**
 * D03 — class-sync overview truth rules:
 *   • the planned-focus block renders BOTH chips: "scheduled this week" AND
 *     "covered in class: not yet evidenced" — scheduling is never presented
 *     as evidence of teaching;
 *   • every match state is symbol + word (✓/≈/⚠ + label), never color alone;
 *   • provider "none" renders the direct-upload chip as an equivalent
 *     journey (reviewed copy, no error state);
 *   • all user-visible text is reviewed i18n copy — raw backend vocabulary
 *     like "UNRESOLVED"/"needs_look" never renders.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { ClassSyncOverviewData } from "@/lib/api/class-sync";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      return fn;
    },
    useFormatter: () => ({
      dateTime: (d: Date) => d.toISOString().slice(0, 10),
    }),
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

import { ClassSyncOverview } from "./ClassSyncOverview";

let root: Root | null = null;
let host: HTMLElement | null = null;

function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(el));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
  try {
    window.localStorage.clear();
  } catch {
    // jsdom storage may be unavailable; the component tolerates that too.
  }
});

function overview(partial: Partial<ClassSyncOverviewData> = {}): ClassSyncOverviewData {
  return {
    classroom: { id: "class-1", name: "Math 4A", subject: "math" },
    syllabus: { versionId: "v-1", title: "Math 4 Syllabus", subject: "math" },
    provider: {
      provider: "google_classroom",
      connectionId: "conn-1",
      courseName: "Math 4 (GC)",
      lastSyncAt: new Date().toISOString(),
      freshness: "fresh",
    },
    focus: {
      unitId: "unit-1",
      unitTitle: "Equivalent fractions",
      objectiveText: "Recognize and generate equivalent fractions",
      week: 3,
      basis: "planned",
    },
    upcoming: [
      { itemId: "i-1", alignmentId: "a-1", title: "Fractions worksheet", itemKind: "ASSIGNMENT", dueAt: null, match: "auto" },
      { itemId: "i-2", alignmentId: "a-2", title: "Corrected lab", itemKind: "ASSIGNMENT", dueAt: null, match: "matched" },
      { itemId: "i-3", alignmentId: "a-3", title: "Mystery packet", itemKind: "ASSIGNMENT", dueAt: null, match: "needs_look" },
    ],
    exceptions: [
      { alignmentId: "a-3", itemId: "i-3", title: "Mystery packet", rationale: null, machineState: "UNRESOLVED" },
    ],
    counts: { aligned: 2, needsLook: 1 },
    ...partial,
  };
}

describe("ClassSyncOverview", () => {
  it("keeps scheduled and evidenced-taught SEPARATE, both as symbol+word chips", () => {
    render(<ClassSyncOverview overview={overview()} />);
    const text = host!.textContent!;
    expect(text).toContain("This week the class is working on");
    expect(text).toContain("Equivalent fractions");
    expect(text).toContain("Scheduled this week (week 3)");
    expect(text).toContain("Covered in class: not yet evidenced");
    const scheduled = Array.from(host!.querySelectorAll("span")).find((span) =>
      span.textContent?.includes("Scheduled this week (week 3)"),
    );
    expect(scheduled?.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(text).toContain("○");
  });

  it("renders every match with its reviewed word and matching Lucide icon", () => {
    render(<ClassSyncOverview overview={overview()} />);
    const text = host!.textContent!;
    const chips = Array.from(host!.querySelectorAll("span")).filter((span) => span.querySelector("svg"));
    const matched = chips.find((span) => span.textContent?.includes("Matched") && !span.textContent.includes("automatically"));
    const auto = chips.find((span) => span.textContent?.includes("Matched automatically"));
    const needsLook = chips.find((span) => span.textContent?.includes("Needs a look"));
    expect(matched?.textContent).toContain("Matched");
    expect(matched?.querySelector("svg.lucide-check")).not.toBeNull();
    expect(auto?.textContent).toContain("Matched automatically");
    expect(auto?.querySelector("svg.lucide-sparkles")).not.toBeNull();
    expect(needsLook?.textContent).toContain("Needs a look");
    expect(needsLook?.querySelector("svg.lucide-triangle-alert")).not.toBeNull();
    expect(text).not.toContain("needs_look");
    expect(text).not.toContain("UNRESOLVED");
    expect(text).not.toContain("ALIGNED");
  });

  it("summarizes changes with reviewed copy and counts", () => {
    render(<ClassSyncOverview overview={overview()} />);
    expect(host!.textContent).toContain("2 matched automatically · 1 needs a look.");
    expect(host!.textContent).toContain("Future practice already reflects the changes.");
  });

  it("provider 'none' is the direct-upload journey, not an error", () => {
    render(
      <ClassSyncOverview
        overview={overview({ provider: "none", upcoming: [], exceptions: [], counts: { aligned: 0, needsLook: 0 } })}
      />,
    );
    const text = host!.textContent!;
    expect(text).toContain("Direct upload");
    expect(text.toLowerCase()).not.toContain("error");
  });
});
