import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function FunctionFamilySceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="function_family" {...props} />;
}
