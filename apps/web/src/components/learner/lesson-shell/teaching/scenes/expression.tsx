import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function ExpressionScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="expression" />; }
