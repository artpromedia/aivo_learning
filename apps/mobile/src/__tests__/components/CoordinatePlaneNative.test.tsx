import { fireEvent } from "@testing-library/react-native";
import { bandScene, commonBandRendererTests } from "./band-native-test-utils";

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
