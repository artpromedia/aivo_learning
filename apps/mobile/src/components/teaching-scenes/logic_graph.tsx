import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function LogicGraphSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="logic_graph" {...props} />;
}
