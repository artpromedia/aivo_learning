import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function RateOfChangeScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="rate_of_change" {...props} />;
}
