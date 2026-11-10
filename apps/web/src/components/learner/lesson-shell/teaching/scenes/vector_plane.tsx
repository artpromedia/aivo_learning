import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function VectorPlaneScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="vector_plane" {...props} />;
}
