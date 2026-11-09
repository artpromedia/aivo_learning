import { describe, expect, it } from "vitest";
import { PartnerAssistedScanController } from "../PartnerAssistedScanController.js";
import type { AACEvent, SymbolItem } from "../types.js";

function items(): SymbolItem[] {
  return [
    { id: "a", label: "A", imageUrl: "", boardId: "b", position: { row: 0, col: 0 } },
    { id: "b", label: "B", imageUrl: "", boardId: "b", position: { row: 0, col: 1 } },
    { id: "c", label: "C", imageUrl: "", boardId: "b", position: { row: 0, col: 2 } },
  ];
}

describe("PartnerAssistedScanController", () => {
  it("steps the highlight forward on partner next()", () => {
    const ctrl = new PartnerAssistedScanController(items());
    const seen: string[] = [];
    ctrl.onHighlight((it) => seen.push(it?.id ?? ""));
    ctrl.next();
    ctrl.next();
    expect(ctrl.getHighlightedItem()?.id).toBe("c");
    expect(seen).toEqual(["b", "c"]);
  });

  it("wraps forward and backward by default", () => {
    const ctrl = new PartnerAssistedScanController(items());
    ctrl.previous(); // from index 0 wraps to last
    expect(ctrl.getHighlightedItem()?.id).toBe("c");
    ctrl.next(); // wraps back to first
    expect(ctrl.getHighlightedItem()?.id).toBe("a");
  });

  it("does not wrap when wrap:false", () => {
    const ctrl = new PartnerAssistedScanController(items(), { wrap: false });
    ctrl.previous();
    expect(ctrl.getHighlightedItem()?.id).toBe("a"); // clamped at first
  });

  it("emits a partner_assisted AACEvent on select()", () => {
    const ctrl = new PartnerAssistedScanController(items());
    const events: AACEvent[] = [];
    ctrl.onActivate((e) => events.push(e));
    ctrl.next(); // highlight "b"
    const ev = ctrl.select();
    expect(ev?.method).toBe("partner_assisted");
    expect(ev?.targetId).toBe("b");
    expect(events).toHaveLength(1);
    expect(events[0].scanStep).toBe(1);
  });

  it("selectAt jumps and selects a specific item directly", () => {
    const ctrl = new PartnerAssistedScanController(items());
    const ev = ctrl.selectAt(2);
    expect(ev?.targetId).toBe("c");
    expect(ctrl.getIndex()).toBe(2);
  });

  it("selectAt out of range returns null", () => {
    const ctrl = new PartnerAssistedScanController(items());
    expect(ctrl.selectAt(9)).toBeNull();
  });

  it("setItems resets the cursor and re-notifies", () => {
    const ctrl = new PartnerAssistedScanController(items());
    ctrl.next();
    ctrl.setItems([{ id: "x", label: "X", imageUrl: "", boardId: "b2", position: { row: 0, col: 0 } }]);
    expect(ctrl.getIndex()).toBe(0);
    expect(ctrl.getHighlightedItem()?.id).toBe("x");
  });
});
