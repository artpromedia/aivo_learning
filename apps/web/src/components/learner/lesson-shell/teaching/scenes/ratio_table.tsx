import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function RatioTableScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="ratio_table" />; }
