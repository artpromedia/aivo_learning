import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function UnitCircleScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="unit_circle" {...props} />;
}
