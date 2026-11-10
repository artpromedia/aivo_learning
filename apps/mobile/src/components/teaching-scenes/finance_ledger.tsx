import { SceneGeometryNative } from "./SceneGeometryNative";
import type { BatchTwoNativeSceneProps } from "./types";

export function FinanceLedgerSceneNative(props: BatchTwoNativeSceneProps) {
  return <SceneGeometryNative kind="finance_ledger" {...props} />;
}
