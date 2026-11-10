import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function CircleMeasureScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="circle_measure" {...props} />;
}
