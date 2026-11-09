import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";

export function LogicGraphScene(props: Omit<BatchTwoSceneProps, "kind">) {
  return <BatchTwoScene {...props} kind="logic_graph" />;
}
