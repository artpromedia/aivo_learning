import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function SolidFigureSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="solid_figure" {...props} />;
}
