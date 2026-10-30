import { fireEvent, waitFor } from "@testing-library/react-native";
import { bandScene, commonBandRendererTests, renderBand } from "./band-native-test-utils";

const scene = bandScene("fracline", { kind: "fracline", denominator: 8, numerator: 3 });
commonBandRendererTests({
  name: "fraction line", scene, control: "band-adjuster-fracline",
  prepare: (api) => fireEvent.press(api.getByTestId("band-adjuster-fracline-increment")),
  expected: { value: 1 }, adjuster: "band-adjuster-fracline", max: 8,
});

it("restores a host verdict", async () => {
  const api = renderBand(scene, jest.fn(async () => null), {
    hostVerdict: {
      attemptKey: "restored-attempt",
      restored: true,
      verdict: { result: "correct", feedback: "Restored server feedback" },
    },
  });
  await waitFor(() => expect(api.getAllByText("Restored server feedback").length).toBeGreaterThan(0));
});

it("serves the server's I'm-stuck rung", async () => {
  const onStuck = jest.fn(async () => ({ kind: "hint", text: "Server hint" }));
  const api = renderBand(scene, jest.fn(), { onStuck });
  fireEvent.press(api.getByTestId("band-stuck"));
  await waitFor(() => expect(api.getAllByText(/Server hint/).length).toBeGreaterThan(0));
  expect(onStuck).toHaveBeenCalledTimes(1);
});
