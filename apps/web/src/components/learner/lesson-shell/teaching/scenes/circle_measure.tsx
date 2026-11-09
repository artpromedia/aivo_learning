import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function CircleMeasureScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="circle_measure" />; }
