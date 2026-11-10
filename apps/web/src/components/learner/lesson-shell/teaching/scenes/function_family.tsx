import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function FunctionFamilyScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="function_family" {...props} />;
}
