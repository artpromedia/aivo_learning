import * as React from "react";
import type { BatchTwoNativeSceneProps } from "./types";
import { BatchTwoSceneNative } from "./BatchTwoSceneNative";

export function LogicGraphSceneNative(props: Omit<BatchTwoNativeSceneProps, "kind">) {
  return <BatchTwoSceneNative {...props} kind="logic_graph" />;
}
