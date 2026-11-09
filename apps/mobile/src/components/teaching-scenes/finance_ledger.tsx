import * as React from "react";
import type { BatchTwoNativeSceneProps } from "./types";
import { BatchTwoSceneNative } from "./BatchTwoSceneNative";

export function FinanceLedgerSceneNative(props: Omit<BatchTwoNativeSceneProps, "kind">) {
  return <BatchTwoSceneNative {...props} kind="finance_ledger" />;
}
