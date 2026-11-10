import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function CircleMeasureSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="circle_measure" {...props} />;
}
