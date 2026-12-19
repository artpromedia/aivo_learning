// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render as rtlRender, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it } from "vitest";
import en from "../../../../messages/en.json";
import {
  placeWallPiece,
  undoWallPiece,
  type FractionComparisonModel,
  type FractionWallConstructionState,
} from "@aivo/lesson-shell/client";
import { RelationalFractionModel } from "./RelationalFractionModel";

afterEach(cleanup);

/** The model's own copy comes from the real en catalog. */
const render = (ui: React.ReactElement) =>
  rtlRender(ui, {
    wrapper: ({ children }) => (
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={en as never}>
        {children}
      </NextIntlClientProvider>
    ),
  });

const WORKED_MODEL: FractionComparisonModel = {
  model: "fraction_comparison",
  objectiveId: "u.math.ccss.4-nf-a-2",
  left: { id: "a", label: "Pizza A", numerator: 3, denominator: 4, wholeSize: 1 },
  right: { id: "b", label: "Pizza B", numerator: 2, denominator: 3, wholeSize: 1 },
  representation: "area_circle",
};

describe("RelationalFractionModel", () => {
  it("switches from Original cuts (3/4 vs 2/3) to Equal parts (9/12 vs 8/12) with matching SVG & accessible labels", () => {
    render(<RelationalFractionModel model={WORKED_MODEL} allowRepresentationSwitch />);
    expect(screen.getByTestId("fraction-readout-a").textContent).toBe("3/4");
    expect(screen.getByTestId("fraction-readout-b").textContent).toBe("2/3");

    fireEvent.click(screen.getByRole("button", { name: "Equal parts" }));
    expect(screen.getByTestId("fraction-readout-a").textContent).toBe("9/12");
    expect(screen.getByTestId("fraction-readout-b").textContent).toBe("8/12");
    expect(screen.getByRole("img", { name: /9 of 12/ })).toBeTruthy();
    expect(screen.getByRole("img", { name: /8 of 12/ })).toBeTruthy();

    // Switching representation to Number line keeps exact same values accessible
    fireEvent.click(screen.getByRole("button", { name: "Number line" }));
    expect(screen.getByTestId("fraction-accessible-summary").textContent).toContain("9 of 12");
  });

  it("hides Equal parts toggle during independent check and rejects unequal wholes", () => {
    const checkModel: FractionComparisonModel = {
      ...WORKED_MODEL,
      independentCheck: true,
    };
    render(<RelationalFractionModel model={checkModel} />);
    expect(screen.queryByRole("button", { name: "Equal parts" })).toBeNull();
    cleanup();

    const invalidModel: FractionComparisonModel = {
      ...WORKED_MODEL,
      right: { ...WORKED_MODEL.right, wholeSize: 2 },
    };
    render(<RelationalFractionModel model={invalidModel} />);
    expect(screen.getByTestId("fraction-model-invalid")).toBeTruthy();
  });

  it("supports keyboard/button equal-length wall construction and undo without changing the objective", () => {
    function WallHarness() {
      const [wall, setWall] = React.useState<FractionWallConstructionState>({
        objectiveId: "u.math.ccss.4-nf-a-2",
        contextTheme: "brick_building",
        frameUnits: 12,
        left: { id: "a", label: "Wall A (3/4)", targetNumerator: 3, targetDenominator: 4, pieces: [] },
        right: { id: "b", label: "Wall B (2/3)", targetNumerator: 2, targetDenominator: 3, pieces: [] },
      });
      return (
        <RelationalFractionModel
          model={{ ...WORKED_MODEL, representation: "brick_wall" }}
          wallState={wall}
          availablePieces={[3, 4]}
          onPlacePiece={(side, piece) => setWall((prev) => placeWallPiece(prev, side, piece))}
          onUndoPiece={(side) => setWall((prev) => undoWallPiece(prev, side))}
        />
      );
    }

    render(<WallHarness />);
    const leftGroup = screen.getByRole("group", { name: "Add pieces to Wall A (3/4)" });
    const add3 = Array.from(leftGroup.querySelectorAll("button")).find((b) => b.textContent === "+3 units")!;
    const add4 = Array.from(leftGroup.querySelectorAll("button")).find((b) => b.textContent === "+4 units")!;
    const undo = Array.from(leftGroup.querySelectorAll("button")).find((b) => b.textContent === "Undo")!;

    fireEvent.click(add3);
    fireEvent.click(add4);
    expect(screen.getByTestId("wall-side-left").textContent).toContain("7 of 12 units filled");
    fireEvent.click(undo);
    fireEvent.click(add3);
    fireEvent.click(add3);
    expect(screen.getByTestId("wall-side-left").textContent).toContain("9 of 12 units filled");
  });
});
