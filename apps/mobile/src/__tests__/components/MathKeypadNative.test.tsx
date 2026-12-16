import * as React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import {
  applyMathKeypadKey,
  MATH_KEYPAD_KEYS,
  type MathKeypadKeyId,
} from "@aivo/learner-ui/math-keypad";
import { MathKeypadNative } from "@mobile/components/MathKeypadNative";
import { TutorSurfaceRenderer } from "@mobile/components/TutorSurfaceRenderer";
import { normalizeStageBeats } from "@/lib/tutor-stage/beatAdapter";
import type { TutorStageBeat } from "@/lib/contracts/types";

describe("MathKeypadNative (AG2-2 / S10 / M7)", () => {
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
    fireEvent.press(ui.getByTestId("math-keypad-divide"));
    fireEvent.press(ui.getByTestId("math-keypad-4"));
    fireEvent.press(ui.getByTestId("math-keypad-delete"));
    expect(pressed).toEqual(["fraction", "3", "/", "4", "backspace"]);

    // Verify prek2 raises floor to 72pt
    ui.rerender(<MathKeypadNative audience="learner" register="prek2" onKey={jest.fn()} />);
    const prekBtn = StyleSheet.flatten(ui.getByTestId("math-keypad-1").props.style);
    expect(prekBtn.minHeight).toBeGreaterThanOrEqual(72);

    // Verify adult uses 44pt floor
    ui.rerender(<MathKeypadNative audience="adult" onKey={jest.fn()} />);
    const adultBtn = StyleSheet.flatten(ui.getByTestId("math-keypad-1").props.style);
    expect(adultBtn.minHeight).toBeGreaterThanOrEqual(44);
  });

  it("keeps caret in numerator until / is pressed (S10) and builds multi-character fractions", () => {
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
    fireEvent.press(ui.getByTestId("probe-fraction"));
    fireEvent.press(ui.getByTestId("probe-1"));
    fireEvent.press(ui.getByTestId("probe-2"));
    expect(ui.getByTestId("math-keypad-native").props.accessibilityLabel).toBe("value:12/□");
    fireEvent.press(ui.getByTestId("probe-divide"));
    fireEvent.press(ui.getByTestId("probe-5"));
    expect(ui.getByTestId("math-keypad-native").props.accessibilityLabel).toBe("value:12/5");
  });

  it("omits fraction and parenthesis keys when capabilities disallow them (M7)", () => {
    const ui = render(
      <MathKeypadNative
        audience="learner"
        capabilities={{ fractions: false, parentheses: false }}
        onKey={jest.fn()}
      />,
    );
    expect(ui.queryByTestId("math-keypad-fraction")).toBeNull();
    expect(ui.queryByTestId("math-keypad-divide")).toBeNull();
    expect(ui.queryByTestId("math-keypad-open-paren")).toBeNull();
    expect(ui.queryByTestId("math-keypad-close-paren")).toBeNull();
    expect(ui.getByTestId("math-keypad-decimal")).toBeTruthy();
    expect(ui.getByTestId("math-keypad-minus")).toBeTruthy();
  });

  it("blocks submitting unfinished fractions on mobile TutorSurfaceRenderer math_expression (M7)", () => {
    const onCapture = jest.fn();
    const [beat] = normalizeStageBeats([
      {
        id: "mobile-math-m7",
        type: "math_expression",
        narration: "Enter a fraction.",
        prompt: "What is 12 divided by 5?",
      } as TutorStageBeat,
    ]);
    const ui = render(<TutorSurfaceRenderer beat={beat} onCapture={onCapture} />);

    fireEvent.press(ui.getByTestId("tutor-math-key-fraction"));
    fireEvent.press(ui.getByTestId("tutor-math-key-1"));
    fireEvent.press(ui.getByTestId("tutor-math-key-2"));
    expect(ui.getByTestId("tutor-math-input").props.value).toBe("12/□");
    expect(ui.getByTestId("tutor-math-submit").props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(ui.getByTestId("tutor-math-submit"));
    expect(onCapture).not.toHaveBeenCalled();

    fireEvent.press(ui.getByTestId("tutor-math-key-divide"));
    expect(ui.getByTestId("tutor-math-input").props.value).toBe("12/");
    expect(ui.getByTestId("tutor-math-submit").props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(ui.getByTestId("tutor-math-submit"));
    expect(onCapture).not.toHaveBeenCalled();

    fireEvent.press(ui.getByTestId("tutor-math-key-5"));
    expect(ui.getByTestId("tutor-math-input").props.value).toBe("12/5");
    expect(ui.getByTestId("tutor-math-submit").props.accessibilityState?.disabled).toBe(false);
    fireEvent.press(ui.getByTestId("tutor-math-submit"));
    expect(onCapture).toHaveBeenCalledWith({ kind: "math", value: "12/5" });
  });
});
