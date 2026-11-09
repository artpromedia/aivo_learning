import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function RatioTableScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="ratio_table" {...props} />;
}
