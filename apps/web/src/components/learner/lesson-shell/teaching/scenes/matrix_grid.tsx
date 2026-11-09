import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function MatrixGridScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="matrix_grid" />; }
