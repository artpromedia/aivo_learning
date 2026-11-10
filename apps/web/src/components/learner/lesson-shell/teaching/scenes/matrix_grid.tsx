import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function MatrixGridScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="matrix_grid" {...props} />;
}
