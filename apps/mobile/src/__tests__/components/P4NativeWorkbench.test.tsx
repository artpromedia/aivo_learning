import { fireEvent, waitFor } from "@testing-library/react-native";
import { P4_SCIENCE_SCENES } from "@aivo/content-pack";
import { bandScene, renderBand } from "./band-native-test-utils";

const kinds = ["fairtest", "particles", "atoms", "forces", "wave", "circuit", "linkdiagram", "labeldiagram", "design", "lever", "orbit", "punnett", "observe"];

describe.each(kinds)("P4 native %s", (kind) => {
  const source = P4_SCIENCE_SCENES.find((scene) => scene.bandActivity?.kind === kind)!;
  const scene = bandScene(kind, source.bandActivity);

  it("renders scene copy and submits derived values with the active band config", async () => {
    const api = renderBand(scene);
    expect(api.getByText(scene.prompt)).toBeTruthy();
    const buttons = api.getAllByRole("button");
    const interactive = buttons.find((item) => !item.props.accessibilityState?.disabled && item.props.testID !== "band-check");
    if (interactive) fireEvent.press(interactive);
    const check = api.getByTestId("band-check");
    expect(check.props.accessibilityLabel).toBeTruthy();
    expect(check.props.accessibilityRole).toBe("button");
    expect(check.props.accessibilityState).toBeTruthy();
    fireEvent.press(check);
    await waitFor(() => expect(api.onAnswer).toHaveBeenCalledTimes(1));
    const response = api.onAnswer.mock.calls[0][0] as { sceneResponse: { values: unknown; bandConfig: unknown } };
    expect(response.sceneResponse.bandConfig).toBeTruthy();
    expect(response.sceneResponse.values).toBeTruthy();
    expect(api.getByTestId("p4-summary").props.accessibilityLiveRegion).toBe("polite");
    expect(api.getByTestId("p4-summary").props.children).not.toMatch(/\b(fair|meets|best|filled)\b/i);
  });

  it("keeps play controls absent with reduced motion", () => {
    const api = renderBand(scene, undefined, { prefersReducedMotion: true });
    expect(api.queryByText(/play/i)).toBeNull();
  });
});
