import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function RatioTableSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="ratio_table" {...props} />;
}
