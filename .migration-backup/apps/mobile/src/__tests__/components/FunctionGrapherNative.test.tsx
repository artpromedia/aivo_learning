import { fireEvent } from "@testing-library/react-native";
import { bandScene, commonBandRendererTests } from "./band-native-test-utils";

const scene = bandScene("funcgraph", { kind: "funcgraph", points: [[1, 1], [3, 5]] });
commonBandRendererTests({
  name: "function grapher", scene, control: "band-adjuster-function-slope",
  prepare: (api) => {
    expect(api.getByTestId("band-function-slope-input").props.keyboardType).toBe("numbers-and-punctuation");
    fireEvent.changeText(api.getByTestId("band-function-slope-input"), "2");
    fireEvent.changeText(api.getByTestId("band-function-intercept-input"), "1");
  },
  expected: { values: { m: 2, b: 1 } }, adjuster: "band-adjuster-function-slope", max: 9,
});
