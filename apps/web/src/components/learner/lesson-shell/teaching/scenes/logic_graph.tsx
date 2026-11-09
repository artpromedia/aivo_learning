import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function LogicGraphScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="logic_graph" {...props} />;
}
