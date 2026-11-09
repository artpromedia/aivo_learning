import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function ExpressionScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="expression" {...props} />;
}
