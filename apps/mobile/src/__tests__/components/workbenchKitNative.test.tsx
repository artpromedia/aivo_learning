import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import {
  DataTableChartNative,
  InteractiveCanvasNative,
  LocaleNumberInputNative,
  ScanSliderNative,
  SequencerNative,
  SimControlsNative,
  SortBinsNative,
  StepperNative,
  WorkbenchFrameNative,
} from "@mobile/components/stage/kit";

it("uses register targets in the frame and interactive canvas", () => {
  const { getByTestId } = render(
    <WorkbenchFrameNative register="prek2">
      <InteractiveCanvasNative register="prek2" rows={1} columns={2} />
    </WorkbenchFrameNative>,
  );
  expect(getByTestId("workbench-frame-native")).toBeTruthy();
  expect(getByTestId("workbench-canvas-cell-0-0").props.style.minHeight).toBe(
    NATIVE_TOKENS.register.prek2.target,
  );
});

it("supports native stepper and scan-slider value changes", () => {
  const onStepperChange = jest.fn();
  const onSliderChange = jest.fn();
  const { getByTestId } = render(
    <>
      <StepperNative register="g35" value={1} min={0} max={3} onChange={onStepperChange} />
      <ScanSliderNative register="g35" value={2} min={0} max={5} onChange={onSliderChange} />
    </>,
  );
  fireEvent.press(getByTestId("workbench-stepper-increment"));
  fireEvent.press(getByTestId("workbench-slider-increment"));
  expect(onStepperChange).toHaveBeenCalledWith(2);
  expect(onSliderChange).toHaveBeenCalledWith(3);
  expect(getByTestId("workbench-stepper-increment").props.style.minHeight).toBe(
    NATIVE_TOKENS.register.g35.target,
  );
});

it("parses locale-number input and displays chart descriptions", () => {
  const { getByTestId, getByText } = render(
    <>
      <LocaleNumberInputNative register="g35" value="bad" locale="de" onChange={jest.fn()} />
      <DataTableChartNative register="g35" rows={[{ label: "A", value: 2 }]} />
    </>,
  );
  expect(getByTestId("workbench-number-input").props.accessibilityHint).toBeTruthy();
  expect(getByTestId("workbench-chart-description")).toBeTruthy();
  expect(getByText("Enter a number in this format.")).toBeTruthy();
});

it("keeps reduced-motion simulation step-only", () => {
  const onStep = jest.fn();
  const { getByTestId } = render(
    <SimControlsNative register="g35" totalSteps={3} reducedMotion onStep={onStep} />,
  );
  expect(getByTestId("workbench-sim-play").props.accessibilityState.disabled).toBe(true);
  fireEvent.press(getByTestId("workbench-sim-step"));
  expect(onStep).toHaveBeenCalledWith(1);
  expect(getByTestId("workbench-sim-state").props.children).toContain("Reduced motion");
});

it("uses tap-then-place sorting without losing an incorrect assignment", () => {
  const onCheck = jest.fn();
  const { getByTestId, getAllByText } = render(
    <SortBinsNative
      register="prek2"
      items={[{ id: "apple", label: "Apple" }]}
      bins={[{ id: "fruit", label: "Fruit" }]}
      acceptedAssignments={[{ apple: "another-bin" }]}
      onCheck={onCheck}
    />,
  );
  fireEvent.press(getByTestId("workbench-sort-item-apple"));
  fireEvent.press(getByTestId("workbench-sort-bin-fruit"));
  fireEvent.press(getByTestId("workbench-sort-check"));
  expect(onCheck).toHaveBeenCalledWith(false, { apple: "fruit" });
  expect(getAllByText("Apple", { exact: true })).toHaveLength(2);
});

it("places sequence items with two taps and checks accepted order", () => {
  const onOrderChange = jest.fn();
  const onCheck = jest.fn();
  function ControlledSequencer() {
    const [order, setOrder] = React.useState(["a", "b"]);
    return (
      <SequencerNative
        register="g35"
        items={[{ id: "a", label: "First" }, { id: "b", label: "Second" }]}
        order={order}
        acceptedOrders={[["b", "a"]]}
        onOrderChange={(next) => {
          onOrderChange(next);
          setOrder([...next]);
        }}
        onCheck={onCheck}
      />
    );
  }
  const { getByTestId } = render(<ControlledSequencer />);
  fireEvent.press(getByTestId("workbench-sequence-item-a"));
  fireEvent.press(getByTestId("workbench-sequence-item-b"));
  expect(onOrderChange).toHaveBeenCalledWith(["b", "a"]);
  fireEvent.press(getByTestId("workbench-sequence-check"));
  expect(onCheck).toHaveBeenCalledWith(true);
});
