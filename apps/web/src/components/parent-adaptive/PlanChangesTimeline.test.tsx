// @vitest-environment jsdom
/**
 * PlanChangesTimelineView (PARENT-TIMELINE-04) — the timeline renders
 * honestly from the catalog:
 *   • every row shows what changed, why (with REAL params interpolated),
 *     its evidence date, and the explicit "Stayed the same" line;
 *   • support restoration reads as the system working — never deficit or
 *     pass/fail language;
 *   • no rows renders the honest empty state (words, not zeros);
 *   • a failed read renders the calm unavailable state, never an invented
 *     history.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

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
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

import { PlanChangesTimelineView } from "./PlanChangesTimeline";
import type { SourceEnvelope } from "@aivo/adaptive-states";
import type { PlanChangesVM } from "@/server/services/adaptive-family/types";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

const liveEnvelope: SourceEnvelope<PlanChangesVM> = {
  state: "live",
  asOf: "2026-08-27T12:00:00.000Z",
  data: {
    learnerFirstName: "Maya",
    asOf: "2026-08-27T12:00:00.000Z",
    rows: [
      {
        id: "restored:1",
        kind: "supportRestored",
        whyParams: { subject: "Science", days: 3 },
        atISO: "2026-08-26T12:00:00.000Z",
        unchangedKey: "curriculumTarget",
      },
      {
        id: "verified:2",
        kind: "reviewVerified",
        whyParams: { subject: "Science", days: 15 },
        atISO: "2026-08-25T12:00:00.000Z",
        unchangedKey: "goalsAndSupports",
      },
      {
        id: "chosen:3",
        kind: "choiceApplied",
        whyParams: { tutor: "Nova" },
        atISO: "2026-08-26T11:00:00.000Z",
        unchangedKey: "curriculumTarget",
      },
    ],
  },
};

describe("PlanChangesTimelineView", () => {
  it("renders what changed, why with real params, and the Stayed-the-same line for every row", () => {
    render(<PlanChangesTimelineView envelope={liveEnvelope} />);
    const text = document.body.textContent ?? "";
    expect(text).toContain("Why AIVO changed the plan");
    // Support restored — as the system working, with the real 3-day look.
    expect(text).toContain("Support restored");
    expect(text).toContain("the next look moved closer (3 days)");
    expect(text).toContain("the system working, not a setback");
    // Verified — the real measured 15-day delay.
    expect(text).toContain("Review verified");
    expect(text).toContain("held up on its own 15 days later");
    // Choice — the registry tutor name, goal unchanged.
    expect(text).toContain("Nova");
    expect(text).toContain("never the goal");
    // The explicit unchanged line, per row.
    expect(text).toContain("Stayed the same:");
    expect(text).toContain("the grade-level goal never moved");
    // No pass/fail language on any review row.
    expect(text.toLowerCase()).not.toContain("fail");
    expect(text.toLowerCase()).not.toContain("diagnos");
  });

  it("no rows renders the honest empty state — words, never zeros", () => {
    render(
      <PlanChangesTimelineView
        envelope={{
          state: "not-enough-evidence",
          data: { learnerFirstName: "Maya", rows: [], asOf: "2026-08-27T12:00:00.000Z" },
        }}
      />,
    );
    const text = document.body.textContent ?? "";
    expect(text).toContain("No plan changes recorded yet");
    expect(text).toContain("Nothing is shown until it really happens");
    expect(text).not.toContain("0 ");
  });

  it("a failed read renders the calm unavailable state, never an invented history", () => {
    render(
      <PlanChangesTimelineView envelope={{ state: "unavailable", data: null, reason: "network" }} />,
    );
    expect(document.body.querySelector('[data-testid="plan-changes-unavailable"]')).toBeTruthy();
    const text = document.body.textContent ?? "";
    expect(text).toContain("we show nothing rather than a made-up number");
  });
});
