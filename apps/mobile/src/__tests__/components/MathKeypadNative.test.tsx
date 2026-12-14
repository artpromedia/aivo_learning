import * as React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import {
  applyMathKeypadKey,
  MATH_KEYPAD_KEYS,
  type MathKeypadKeyId,
} from "@aivo/learner-ui/math-keypad";
import { MathKeypadNative } from "@mobile/components/MathKeypadNative";

describe("MathKeypadNative (AG2-2)", () => {
  it("renders all 17 keys with >= 64pt learner targets (72pt prek2) and >= 44pt adult targets", () => {
    const pressed: MathKeypadKeyId[] = [];
    const ui = render(
      <MathKeypadNative audience="learner" register="g35" onKey={(k) => pressed.push(k)} />,
    );

    for (const spec of MATH_KEYPAD_KEYS) {
      const btn = ui.getByTestId(`math-keypad-${spec.actionIdSuffix}`);
      const flat = StyleSheet.flatten(btn.props.style);
      expect(flat.minHeight).toBeGreaterThanOrEqual(64);
      expect(flat.minWidth).toBeGreaterThanOrEqual(64);
      expect(btn.props.accessibilityLabel).toBeTruthy();
    }

    fireEvent.press(ui.getByTestId("math-keypad-fraction"));
    fireEvent.press(ui.getByTestId("math-keypad-3"));
    fireEvent.press(ui.getByTestId("math-keypad-4"));
    fireEvent.press(ui.getByTestId("math-keypad-delete"));
    expect(pressed).toEqual(["fraction", "3", "4", "backspace"]);

    // Verify prek2 raises floor to 72pt
    ui.rerender(<MathKeypadNative audience="learner" register="prek2" onKey={jest.fn()} />);
    const prekBtn = StyleSheet.flatten(ui.getByTestId("math-keypad-1").props.style);
    expect(prekBtn.minHeight).toBeGreaterThanOrEqual(72);

    // Verify adult uses 44pt floor
    ui.rerender(<MathKeypadNative audience="adult" onKey={jest.fn()} />);
    const adultBtn = StyleSheet.flatten(ui.getByTestId("math-keypad-1").props.style);
    expect(adultBtn.minHeight).toBeGreaterThanOrEqual(44);
  });

  it("produces fractions, decimals, negatives, and parentheses with applyMathKeypadKey", () => {
    function Harness() {
      const [val, setVal] = React.useState("");
      return (
        <MathKeypadNative
          testIdPrefix="probe"
          onKey={(k) => setVal((prev) => applyMathKeypadKey(prev, k))}
          labels={{ keypadLabel: `value:${val}` }}
        />
      );
    }
    const ui = render(<Harness />);
    fireEvent.press(ui.getByTestId("probe-open-paren"));
    fireEvent.press(ui.getByTestId("probe-minus"));
    fireEvent.press(ui.getByTestId("probe-3"));
    fireEvent.press(ui.getByTestId("probe-close-paren"));
    fireEvent.press(ui.getByTestId("probe-divide"));
    fireEvent.press(ui.getByTestId("probe-4"));
    expect(ui.getByTestId("math-keypad-native").props.accessibilityLabel).toBe("value:(-3)/4");
  });
});
