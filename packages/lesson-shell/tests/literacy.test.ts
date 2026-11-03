import { describe, expect, it } from "vitest";
import {
  createSequenceTrayState,
  createSlotPlacementState,
  describeSequenceTrayState,
  describeSlotPlacementState,
  isRtlLang,
  normalizeReadingSettings,
  sequenceTrayReducer,
  singleSwitchScanOrder,
  slotPlacementReducer,
} from "../src/workbench/literacy.js";

describe("literacy workbench helpers", () => {
  it("places and moves items with per-slot capacity, return-to-tray, and clear", () => {
    let state = createSlotPlacementState();
    state = slotPlacementReducer(state, { type: "select", itemId: "card-a" });
    state = slotPlacementReducer(state, { type: "place", slotId: "slot-a" }, { "slot-a": 1 });
    expect(state.assignments).toEqual({ "card-a": "slot-a" });

    state = slotPlacementReducer(state, { type: "select", itemId: "card-b" });
    const fullSlot = slotPlacementReducer(
      state,
      { type: "place", slotId: "slot-a" },
      { "slot-a": 1 },
    );
    expect(fullSlot).toEqual(state);
    state = slotPlacementReducer(state, { type: "place", slotId: "slot-b" });
    state = slotPlacementReducer(state, { type: "select", itemId: "card-a" });
    state = slotPlacementReducer(state, { type: "place", slotId: "slot-b" }, { "slot-b": 2 });
    expect(state.assignments).toEqual({ "card-a": "slot-b", "card-b": "slot-b" });

    state = slotPlacementReducer(state, { type: "return", itemId: "card-b" });
    expect(state.assignments).toEqual({ "card-a": "slot-b" });
    expect(slotPlacementReducer(state, { type: "clear" })).toEqual({
      assignments: {},
      selectedItemId: null,
    });
  });

  it("appends, removes, and reorders a sequence with keyboard move actions", () => {
    let state = createSequenceTrayState(["a", "b", "c", "not-used"]);
    expect(state).toEqual({ availableIds: ["a", "b", "c", "not-used"], order: [], selectedId: null });
    state = sequenceTrayReducer(state, { type: "append", itemId: "a" });
    state = sequenceTrayReducer(state, { type: "append", itemId: "b" });
    state = sequenceTrayReducer(state, { type: "append", itemId: "c" });
    expect(sequenceTrayReducer(state, { type: "append", itemId: "a" })).toBe(state);

    state = sequenceTrayReducer(state, { type: "move-up", itemId: "c" });
    expect(state.order).toEqual(["a", "c", "b"]);
    state = sequenceTrayReducer(state, { type: "move-down", itemId: "c" });
    expect(state.order).toEqual(["a", "b", "c"]);
    state = sequenceTrayReducer(state, { type: "remove", itemId: "b" });
    expect(state.order).toEqual(["a", "c"]);
  });

  it("preserves a stable, unique single-switch scan order", () => {
    expect(singleSwitchScanOrder(["one", "two", "one", "three"])).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  it("detects right-to-left language prefixes without matching unrelated codes", () => {
    for (const lang of ["ar", "ar-EG", "he-IL", "fa", "ur-PK"]) expect(isRtlLang(lang)).toBe(true);
    for (const lang of ["en", "es-AR", "zh", undefined]) expect(isRtlLang(lang)).toBe(false);
  });

  it("normalizes reading settings with defaults and bounded values", () => {
    expect(normalizeReadingSettings(undefined)).toEqual({
      fontFamily: "sans",
      letterSpacing: 0,
      wordSpacing: 0,
      lineHeight: 1.6,
      lineFocus: false,
      readingRuler: false,
    });
    expect(
      normalizeReadingSettings({
        fontFamily: "dyslexia",
        letterSpacing: 8,
        wordSpacing: -1,
        lineHeight: 3,
        lineFocus: true,
        readingRuler: "yes",
      }),
    ).toEqual({
      fontFamily: "sans",
      letterSpacing: 0.2,
      wordSpacing: 0,
      lineHeight: 2.4,
      lineFocus: true,
      readingRuler: false,
    });
  });

  it("builds localized placement and sequence state descriptions", () => {
    const t = (key: string, values?: Record<string, string | number>) =>
      `${key}:${JSON.stringify(values ?? {})}`;
    const placement = createSlotPlacementState({ apple: "fruit" });
    expect(
      describeSlotPlacementState(placement, t, {
        items: { apple: "Apple" },
        slots: { fruit: "Fruit" },
      }),
    ).toContain("slotPlaced");
    expect(
      describeSlotPlacementState(
        slotPlacementReducer(placement, { type: "select", itemId: "apple" }),
        t,
        { items: { apple: "Apple" } },
      ),
    ).toContain("Apple");

    let sequence = createSequenceTrayState(["a", "b"]);
    sequence = sequenceTrayReducer(sequence, { type: "append", itemId: "a" });
    expect(describeSequenceTrayState(sequence, t, { a: "First" })).toContain("First");
  });
});
