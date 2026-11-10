import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function RightTriangleSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="right_triangle" {...props} />;
}
