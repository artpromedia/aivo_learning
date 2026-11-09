import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function SolidFigureScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="solid_figure" />; }
