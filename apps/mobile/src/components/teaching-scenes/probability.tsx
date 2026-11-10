import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function ProbabilitySceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="probability" {...props} />;
}
