import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function RightTriangleScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="right_triangle" {...props} />;
}
