import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function ProbabilityScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="probability" {...props} />;
}
