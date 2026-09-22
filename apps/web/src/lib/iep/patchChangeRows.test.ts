/**
 * D01 §3 / A08 — `patchChangeRows` is the ONE pure rule that turns a bound
 * recommendation's own `patches` into from → to rows, imported by the web
 * card, the staff picker and the mobile consent row through this path.
 */
import { describe, it, expect } from "vitest";
import type { IepPatch } from "@aivo/iep-contracts";
import { patchChangeRows } from "./patchChangeRows";
import { patchChangeRows as reExported } from "@/components/iep-canonical/AmendmentChangeCard";

describe("patchChangeRows (shared module)", () => {
  it("pairs each to.* field with the patch's OWN from.* value — the exact change, never a re-derived guess", () => {
    const patch = {
      kind: "update_goal_target",
      goalId: "90000000-0000-4000-8000-000000000001",
      from: { targetStatement: "15 min" },
      to: { targetStatement: "20 min" },
    } as IepPatch;
    expect(patchChangeRows(patch)).toEqual([{ label: "Target statement", from: "15 min", to: "20 min" }]);
  });

  it("reports an add_* patch as new values (no prior value to strike through)", () => {
    const patch = {
      kind: "add_accommodation",
      accommodation: { name: "Preferential seating", description: "Seat near the front of the room.", context: ["instruction"], settings: ["general education classroom"], evidence: [] },
    } as unknown as IepPatch;
    for (const row of patchChangeRows(patch)) expect(row.from).toBeNull();
    expect(patchChangeRows(patch).map((r) => r.to)).toContain("Preferential seating");
  });

  it("is the same function the card re-exports for its existing importers", () => {
    expect(reExported).toBe(patchChangeRows);
  });
});
