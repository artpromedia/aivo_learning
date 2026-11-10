import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function SolidFigureScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="solid_figure" {...props} />;
}
