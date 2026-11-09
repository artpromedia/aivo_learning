import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function FunctionFamilyScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="function_family" />; }
