import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function TransformationScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="transformation" />; }
