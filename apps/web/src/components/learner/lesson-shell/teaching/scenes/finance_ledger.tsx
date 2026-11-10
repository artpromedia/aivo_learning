import { SceneGeometryView } from "./SceneGeometryView";
import type { BatchTwoSceneProps } from "./sceneTypes";

export function FinanceLedgerScene(props: BatchTwoSceneProps) {
  return <SceneGeometryView kind="finance_ledger" {...props} />;
}
