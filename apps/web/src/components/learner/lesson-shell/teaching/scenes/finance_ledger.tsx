import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";

export function FinanceLedgerScene(props: Omit<BatchTwoSceneProps, "kind">) {
  return <BatchTwoScene {...props} kind="finance_ledger" />;
}
