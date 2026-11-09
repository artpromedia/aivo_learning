import { fireEvent } from "@testing-library/react-native";
import { bandScene, commonBandRendererTests } from "./band-native-test-utils";

const scene = bandScene("balance", { kind: "balance", leftUnits: 3, rightUnits: 7 });
commonBandRendererTests({
  name: "balance algebra", scene, control: "band-adjuster-balance",
  prepare: (api) => {
    const button = api.getByTestId("band-adjuster-balance-increment");
    fireEvent.press(button); fireEvent.press(button); fireEvent.press(button);
  },
  expected: { values: { x: 4 } }, adjuster: "band-adjuster-balance", max: 3,
});
