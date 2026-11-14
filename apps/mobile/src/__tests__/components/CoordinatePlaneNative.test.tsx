import { fireEvent, waitFor } from "@testing-library/react-native";
import { bandScene, commonBandRendererTests, renderBand } from "./band-native-test-utils";

const scene = bandScene("coordplot", { kind: "coordplot", given: [[-2.5, -1.25], [1.5, -1.25], [1.5, 3.5]] });
commonBandRendererTests({
  name: "coordinate plane", scene, control: "band-adjuster-coordinate-x",
  prepare: (api) => {
    expect(api.getByTestId("band-coordinate-x-input").props.keyboardType).toBe("numbers-and-punctuation");
    fireEvent.changeText(api.getByTestId("band-coordinate-x-input"), "-0.7");
    fireEvent.changeText(api.getByTestId("band-coordinate-y-input"), "0.5");
    fireEvent.changeText(api.getByTestId("band-coordinate-area-input"), "6");
  },
  expected: { values: { x: -0.7, y: 0.5, area: 6 } }, adjuster: "band-adjuster-coordinate-x", max: 1.5, increments: 50,
});

// The lesson walk (.maestro/helpers/submit-lesson-band.yaml) arms this card by
// TYPING the area: exact-release 43492141321 stalled on every device lane
// because steppers alone never arm Check. Pin the contract the walk relies on.
describe("coordinate plane: what arms Check for the lesson walk", () => {
  const walkScene = bandScene("coordplot", { kind: "coordplot", given: [[2, 1], [6, 1], [6, 4]] });

  it("keeps Check disabled however far the steppers go, until an area is typed", () => {
    const api = renderBand(walkScene);
    const disabled = () => api.getByTestId("band-check").props.accessibilityState.disabled;
    expect(disabled()).toBe(true);
    for (let i = 0; i < 12; i++) {
      fireEvent.press(api.getByTestId("band-adjuster-coordinate-x-increment"));
      fireEvent.press(api.getByTestId("band-adjuster-coordinate-y-increment"));
    }
    expect(disabled()).toBe(true);
    fireEvent.changeText(api.getByTestId("band-coordinate-area-input"), "1");
    expect(disabled()).toBe(false);
    fireEvent.changeText(api.getByTestId("band-coordinate-area-input"), "");
    expect(disabled()).toBe(true);
  });

  it("submits the typed area with the stepped point for the server to score", async () => {
    const api = renderBand(walkScene);
    fireEvent.press(api.getByTestId("band-adjuster-coordinate-x-increment"));
    fireEvent.changeText(api.getByTestId("band-coordinate-area-input"), "1");
    fireEvent.press(api.getByTestId("band-check"));
    await waitFor(() => expect(api.onAnswer).toHaveBeenCalledTimes(1));
    expect(api.onAnswer).toHaveBeenCalledWith({ sceneResponse: { values: { x: 3, y: 1, area: 1 } } }, "tap", { hintsUsed: 0 });
  });

  it("labels the area field with a plain, addressable label that is not a touch target", () => {
    const api = renderBand(walkScene);
    const label = api.getByTestId("band-coordinate-area-label");
    expect(label.props.children).toBe(api.getByTestId("band-coordinate-area-input").props.accessibilityLabel);
    // The walk taps it to dismiss the decimal pad on iOS: a tap the lesson
    // column takes (keyboardShouldPersistTaps="handled") blurs the field.
    expect(label.props.onPress).toBeUndefined();
    expect(label.props.accessibilityRole).toBeUndefined();
    expect(api.getByTestId("band-coordinate-area-input").props.keyboardType).toBe("decimal-pad");
  });
});
