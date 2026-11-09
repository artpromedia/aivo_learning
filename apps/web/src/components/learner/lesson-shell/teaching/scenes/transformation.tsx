import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function TransformationScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="transformation" {...props} />;
}
