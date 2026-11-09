import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function RightTriangleScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="right_triangle" />; }
