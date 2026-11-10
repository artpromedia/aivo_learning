import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function ExpressionSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="expression" {...props} />;
}
