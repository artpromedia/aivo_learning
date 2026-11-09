import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function RateOfChangeScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="rate_of_change" />; }
