import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function MatrixGridSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="matrix_grid" {...props} />;
}
