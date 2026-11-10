import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function ProofStepsScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="proof_steps" {...props} />;
}
