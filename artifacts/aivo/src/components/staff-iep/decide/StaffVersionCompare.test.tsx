// @vitest-environment jsdom
/**
 * W4 §7.5 — the compare screen renders TWO REAL version payloads side by
 * side: changed fields show both verbatim wire values, additions are
 * presence facts, and the "sections differ" headline is derived from the
 * computed diff — never asserted independently.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const listLearnerPlans = vi.fn();
const listPlanVersions = vi.fn();
const getVersion = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    listLearnerPlans: (...a: unknown[]) => listLearnerPlans(...a),
    listPlanVersions: (...a: unknown[]) => listPlanVersions(...a),
    getVersion: (...a: unknown[]) => getVersion(...a),
  };
});

import { StaffVersionCompare, diffSection } from "./StaffVersionCompare";

const PLAN = {
  id: "plan1",
  learnerId: "l1",
  lifecycleState: "team_review",
  activeVersionId: "v2",
  effectiveStart: null,
  effectiveEnd: null,
  annualReviewDue: null,
  reevaluationDue: null,
  rightsTransferredAt: null,
};

const summary = (id: string, versionNumber: number, state: string) => ({
  id,
  planId: "plan1",
  versionNumber,
  state,
  reason: "annual_review",
  effectiveStart: null,
  effectiveEnd: null,
  activatedAt: null,
  supersededAt: null,
  amendmentOfVersionId: null,
  contentHash: `hash-${id}`,
});

const V2_DETAIL = {
  ...summary("v2", 2, "active"),
  content: {
    goals: [
      { id: "g1", versionId: "v2", statement: "Reads 62 wcpm on grade-level passages.", domain: "reading", baselineStatement: "62 wcpm", targetStatement: "90 wcpm" },
    ],
    servicePrescriptions: [],
    transitionPlans: [],
  },
};

const V3_DETAIL = {
  ...summary("v3", 3, "draft"),
  content: {
    goals: [
      { id: "g1", versionId: "v3", statement: "Reads 105 wcpm on grade-level passages.", domain: "reading", baselineStatement: "62 wcpm", targetStatement: "105 wcpm" },
      { id: "g2", versionId: "v3", statement: "Uses a break card before escalation.", domain: "self_regulation", baselineStatement: "Not yet measured", targetStatement: "4 of 5 opportunities" },
    ],
    servicePrescriptions: [],
    transitionPlans: [],
  },
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  listLearnerPlans.mockResolvedValue({ status: "success", data: [PLAN] });
  listPlanVersions.mockResolvedValue({ status: "success", data: [summary("v3", 3, "draft"), summary("v2", 2, "active")] });
  getVersion.mockImplementation((id: string) =>
    Promise.resolve({ status: "success", data: id === "v2" ? V2_DETAIL : V3_DETAIL }),
  );
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
});

describe("StaffVersionCompare", () => {
  it("renders two real version payloads side by side with verbatim old/new values", async () => {
    await act(async () => {
      root.render(<StaffVersionCompare learnerId="l1" />);
    });
    // Both real payloads were fetched (active default → newest default).
    expect(getVersion).toHaveBeenCalledWith("v2");
    expect(getVersion).toHaveBeenCalledWith("v3");
    const text = container.textContent ?? "";
    // Changed goal: both wire values verbatim.
    expect(text).toContain("Reads 62 wcpm on grade-level passages.");
    expect(text).toContain("Reads 105 wcpm on grade-level passages.");
    // Added goal: presence fact with its wire content.
    expect(text).toContain("Added");
    expect(text).toContain("Uses a break card before escalation.");
    // The headline count is derived from the actual diff (one section differs).
    expect(text).toContain("v2 (active) → v3 (draft) · 1 sections differ");
  });

  it("diffSection computes field-level changes and presence facts only from the payloads", () => {
    const d = diffSection("goals", V2_DETAIL.content.goals, V3_DETAIL.content.goals);
    expect(d.fromCount).toBe(1);
    expect(d.toCount).toBe(2);
    const changed = d.rows.find((r) => r.id === "g1");
    expect(changed?.kind).toBe("changed");
    // Only CONTENT fields whose wire values differ are listed — the identical
    // baseline is not, and identity/scope columns (versionId) are excluded.
    expect(changed?.changes.map((c) => c.field).sort()).toEqual(["statement", "targetStatement"]);
    const added = d.rows.find((r) => r.id === "g2");
    expect(added?.kind).toBe("added");
  });
});
