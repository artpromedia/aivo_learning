import { fireEvent, render, waitFor } from "@testing-library/react-native";
import {
  evaluateSceneAnswer,
  projectSceneForClient,
  P5_SCIENCE_SCENES,
  SCIENCE_GALLERY_FIXTURES,
} from "@aivo/content-pack";
import type { ClientSceneSpec } from "@aivo/content-pack";
import { correctSceneResponse, type AnswerResponse } from "@aivo/lesson-shell";
import { ScienceActivityNative } from "../../components/stage/band/science/ScienceActivityNative";
import { tutor } from "./band-native-test-utils";

const renderScience = (
  scene: ClientSceneSpec,
  onAnswer = jest.fn(
    async () =>
      ({
        result: "correct",
        feedback: "Server says correct",
      }) as unknown as AnswerResponse,
  ),
) => {
  const result = render(
    <ScienceActivityNative
      scene={scene}
      tutor={tutor}
      awaitingNext={false}
      onAnswer={onAnswer as never}
    />,
  );
  return { ...result, onAnswer };
};

it.each(
  SCIENCE_GALLERY_FIXTURES.map(({ cardId, scene }) => [cardId, scene] as const),
)(
  "%s exposes a live description and submits through the server answer contract",
  async (_cardId, stored) => {
    const api = renderScience(projectSceneForClient(stored));
    expect(
      api.getByTestId("science-description").props.accessibilityLiveRegion,
    ).toBe("polite");
    if (_cardId === "sci-genetics-codon") return;
    fireEvent.press(api.getByTestId("science-check"));
    await waitFor(() => expect(api.onAnswer).toHaveBeenCalledTimes(1));
    expect(api.onAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ sceneResponse: expect.any(Object) }),
      "tap",
      { hintsUsed: 0 },
    );
  },
);

it("keeps a switch-accessible step control and uses bounded native tokens", () => {
  const stored = SCIENCE_GALLERY_FIXTURES.find(
    ({ cardId }) => cardId === "sci-scilab",
  )!.scene;
  const api = renderScience(projectSceneForClient(stored));
  const step = api.getByTestId("workbench-sim-step");
  expect(step.props.accessibilityRole).toBe("button");
  expect(step.props.accessibilityState.disabled).toBe(false);
  expect(api.getByTestId("science-description")).toBeTruthy();
});

it("submits learner-entered vector components rather than authored-force totals", async () => {
  const stored = SCIENCE_GALLERY_FIXTURES.find(
    ({ cardId }) => cardId === "sci-vectors",
  )!.scene;
  const scene = projectSceneForClient({
    ...stored,
    scienceActivity: {
      ...stored.scienceActivity!,
      kind: "vectors",
      mode: "free-body",
      mass: 2,
      forces: [{ label: "push", magnitude: 50, angleDeg: 0 }],
    },
  } as never);
  const api = renderScience(scene);
  fireEvent.press(api.getByTestId("science-check"));
  await waitFor(() =>
    expect(api.onAnswer).toHaveBeenCalledWith(
      { sceneResponse: { values: { netX: 0, netY: 0 } } },
      "tap",
      { hintsUsed: 0 },
    ),
  );
});

it("builds the codon response through DNA, mRNA, chart, and amino-acid picks", async () => {
  const scene = P5_SCIENCE_SCENES.find(
    (item) => item.sceneId === "p5-biology-codon-chain",
  )!;
  const api = renderScience(projectSceneForClient(scene));
  for (const [index, base] of ["A", "U", "G", "A", "A", "A"].entries()) {
    fireEvent.press(api.getByTestId(`mrna-${index}-${base}`));
  }
  const description = api.getByTestId("science-description").props.children;
  expect(description).toContain("AUG AAA");
  expect(description).toContain("AUGAAA");
  expect(api.getAllByText("Methionine").length).toBeGreaterThan(0);
  expect(api.getAllByText("Lysine").length).toBeGreaterThan(0);
  fireEvent.press(api.getByTestId("amino-0-Methionine"));
  fireEvent.press(api.getByTestId("amino-1-Lysine"));
  fireEvent.press(api.getByTestId("science-check"));
  await waitFor(() => expect(api.onAnswer).toHaveBeenCalledTimes(1));
  const response = api.onAnswer.mock.calls[0]?.[0].sceneResponse;
  expect(response).toEqual(correctSceneResponse(scene));
  expect(evaluateSceneAnswer(scene, response ?? {})).toBe("correct");
});
