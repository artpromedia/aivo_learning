import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function UnitCircleScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="unit_circle" />; }
