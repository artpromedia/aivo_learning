import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function VectorPlaneScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="vector_plane" />; }
