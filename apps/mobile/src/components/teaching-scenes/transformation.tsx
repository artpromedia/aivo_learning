import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function TransformationSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="transformation" {...props} />;
}
