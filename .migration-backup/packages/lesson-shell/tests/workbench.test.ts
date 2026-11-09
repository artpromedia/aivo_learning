import { describe, expect, it } from "vitest";
import {
  createCanvasCursor,
  createSimControlsState,
  createSortBinsState,
  createSequencerState,
  dataTableToSeries,
  describeCanvasState,
  describeChart,
  describeSimState,
  formatLocaleNumber,
  moveCanvasCursor,
  numericAnswerCorrect,
  parseLocaleNumber,
  sequenceAnswerCorrect,
  simControlsReducer,
  sortBinsAnswerCorrect,
  sortBinsReducer,
  stepperReducer,
  stepperSwitchScanOrder,
  sequencerReducer,
} from "../src/workbench/index.js";

describe("workbench locale numbers", () => {
  it("parses locale decimals, Arabic-Indic digits, and rejects invalid input", () => {
    expect(parseLocaleNumber("0.5", "en")).toEqual({ ok: true, value: 0.5 });
    for (const locale of ["de", "fr", "es", "pt"]) {
      expect(parseLocaleNumber("0,5", locale)).toEqual({ ok: true, value: 0.5 });
      expect(numericAnswerCorrect("0,5", { accepted: [0.5], locale })).toBe(true);
    }
    expect(parseLocaleNumber("١٫٥", "ar")).toEqual({ ok: true, value: 1.5 });
    expect(parseLocaleNumber("  ", "en")).toEqual({ ok: false, reason: "empty" });
    expect(parseLocaleNumber("nope", "en")).toEqual({ ok: false, reason: "invalid" });
  });

  it("accepts equivalent authored values with a deterministic tolerance", () => {
    const accepted = [0.5, 1 / 2, 2 / 4, 3 / 6];
    for (const value of ["0.5", "0,5", "١٫٥"]) {
      expect(
        numericAnswerCorrect(value, {
          accepted: value === "١٫٥" ? [1.5] : accepted,
          locale: value === "0,5" ? "fr" : value === "١٫٥" ? "ar" : "en",
        }),
      ).toBe(true);
    }
    expect(numericAnswerCorrect("0.51", { accepted: [0.5], tolerance: 0.02 })).toBe(true);
    expect(numericAnswerCorrect("0.6", { accepted: [0.5], tolerance: 0.02 })).toBe(false);
    expect(formatLocaleNumber(0.5, "de")).toBe("0,5");
  });
});

describe("workbench controls and descriptions", () => {
  it("bounds stepper changes and provides a stable switch scan order", () => {
    const initial = { value: 0.5, min: 0, max: 1, step: 0.25 };
    expect(stepperReducer(initial, { type: "increment" }).value).toBe(0.75);
    expect(stepperReducer({ ...initial, value: 1 }, { type: "increment" }).value).toBe(1);
    expect(stepperReducer(initial, { type: "decrement" }).value).toBe(0.25);
    expect(stepperSwitchScanOrder()).toEqual(["decrement", "increment"]);
  });

  it("keeps simulation movement learner-driven and step-only for reduced motion", () => {
    const state = createSimControlsState(3, true);
    const afterPlay = simControlsReducer(state, { type: "play" });
    expect(afterPlay.playing).toBe(false);
    const stepped = simControlsReducer(afterPlay, { type: "step" });
    expect(stepped.step).toBe(1);
    expect(describeSimState(stepped)).toBe("Step 2 of 3");
    expect(simControlsReducer(stepped, { type: "reset" }).step).toBe(0);
  });

  it("moves a bounded canvas cursor and describes its current position", () => {
    const cursor = moveCanvasCursor(
      moveCanvasCursor(createCanvasCursor(3, 4), "ArrowRight"),
      "ArrowDown",
    );
    expect(cursor).toMatchObject({ row: 1, column: 1 });
    expect(describeCanvasState(cursor)).toBe("Grid position: row 2, column 2");
    expect(moveCanvasCursor(cursor, "End").column).toBe(3);
  });

  it("converts table rows into a chart series and a text description", () => {
    const rows = [
      { label: "A", value: 2 },
      { label: "B", value: 5 },
    ];
    expect(dataTableToSeries(rows)).toEqual({ labels: ["A", "B"], values: [2, 5] });
    expect(describeChart(rows, "Chart")).toBe("Chart: A, 2; B, 5");
  });
});

describe("workbench sort and sequence models", () => {
  it("supports tap-tap select and placement without discarding other assignments", () => {
    const initial = createSortBinsState({ x: "left" });
    const selected = sortBinsReducer(initial, { type: "select", itemId: "y" });
    const placed = sortBinsReducer(selected, { type: "place", binId: "right" });
    expect(placed).toEqual({
      assignments: { x: "left", y: "right" },
      selectedItemId: null,
    });
    expect(sortBinsReducer(placed, { type: "select", itemId: "x" }).selectedItemId).toBe("x");
  });

  it("accepts every listed valid sort assignment and rejects a partial match", () => {
    const accepted = [
      { a: "first", b: "second" },
      { a: "second", b: "first" },
    ];
    for (const answer of accepted) expect(sortBinsAnswerCorrect(answer, accepted)).toBe(true);
    expect(sortBinsAnswerCorrect({ a: "first" }, accepted)).toBe(false);
  });

  it("supports tap-tap placement, arrow reordering, and every accepted sequence", () => {
    const selected = sequencerReducer(createSequencerState(["a", "b", "c"]), {
      type: "select",
      itemId: "c",
    });
    const moved = sequencerReducer(selected, { type: "move-up" });
    expect(moved.order).toEqual(["a", "c", "b"]);
    const placed = sequencerReducer(moved, { type: "place", index: 0 });
    expect(placed.order).toEqual(["c", "a", "b"]);
    const accepted = [
      ["c", "a", "b"],
      ["b", "c", "a"],
    ];
    for (const answer of accepted) expect(sequenceAnswerCorrect(answer, accepted)).toBe(true);
    expect(sequenceAnswerCorrect(["a", "b", "c"], accepted)).toBe(false);
  });
});
