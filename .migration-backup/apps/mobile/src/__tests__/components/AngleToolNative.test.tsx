import { fireEvent } from "@testing-library/react-native";
import { bandScene, commonBandRendererTests } from "./band-native-test-utils";

const scene = bandScene("angle", { kind: "angle", start: 40 });
commonBandRendererTests({
  name: "angle tool", scene, control: "band-adjuster-angle",
  prepare: (api) => fireEvent.changeText(api.getByTestId("band-angle-input"), "75"),
  expected: { value: 75 }, adjuster: "band-adjuster-angle", max: 180, increments: 150,
});
