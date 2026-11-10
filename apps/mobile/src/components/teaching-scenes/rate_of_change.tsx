import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function RateOfChangeSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="rate_of_change" {...props} />;
}
