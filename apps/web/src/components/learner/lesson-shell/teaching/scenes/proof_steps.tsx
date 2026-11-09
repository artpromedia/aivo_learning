import * as React from "react";
import { BatchTwoScene, type BatchTwoSceneProps } from "./BatchTwoScene";
export function ProofStepsScene(props: Omit<BatchTwoSceneProps, "kind">) { return <BatchTwoScene {...props} kind="proof_steps" />; }
