import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function VectorPlaneSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="vector_plane" {...props} />;
}
