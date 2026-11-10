import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function UnitCircleSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="unit_circle" {...props} />;
}
