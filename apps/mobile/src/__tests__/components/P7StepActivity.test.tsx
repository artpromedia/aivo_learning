import * as React from "react";
import { render } from "@testing-library/react-native";
import { P7_SCENES, SEED_SCENES } from "@aivo/content-pack";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { tutor } from "./band-native-test-utils";

const P7_KINDS = ["timeline", "casefile", "classify", "mapgrid", "datachart", "flow", "program", "algoviz"];

function renderScene(scene: ReturnType<typeof projectSceneForClient>) {
  const props = {
    step: { id: `p7-${scene.sceneId}`, kind: "manipulate", scene },
    lesson: {},
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    onStuck: jest.fn(),
    online: true,
  } as unknown as StepActivityProps;
  return { ...render(<StepActivity {...props} />), props };
}

it("covers every P7 band activity kind", () => {
  const kinds = new Set(P7_SCENES.map((scene) => scene.bandActivity?.kind));
  expect([...kinds].sort()).toEqual([...P7_KINDS].sort());
});

it.each(P7_SCENES.map((scene) => [scene.sceneId, scene] as const))(
  "%s plays through StepActivity on its native P7 surface",
  (_id, scene) => {
    const { getByTestId, queryByTestId, props } = renderScene(projectSceneForClient(scene));
    expect(getByTestId("p7-surface")).toBeTruthy();
    expect(queryByTestId("lesson-scene-attest")).toBeNull();
    expect(props.onAnswer).not.toHaveBeenCalled();
  },
);

it("no seed scene reaches the scene fallback card on mobile", () => {
  const fallback: string[] = [];
  for (const scene of SEED_SCENES) {
    const client = projectSceneForClient(scene);
    if (client.answer.kind === "none") continue;
    const view = renderScene(client);
    if (view.queryByTestId("lesson-scene-save-exit") || view.queryByTestId("lesson-scene-choice-0")) fallback.push(scene.sceneId);
    view.unmount();
  }
  expect(fallback).toEqual([]);
});
