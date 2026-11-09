import * as React from "react";
import { FairTestViewNative, type SparkModel, type SparkState } from "./FairTestViewNative";
import { MeasurementViewNative, type MeasurementState } from "./MeasurementViewNative";

export type DisplayModel = SparkModel<SparkState | MeasurementState>;
export function SparkStateView({ state, task = false, large = false }: { state: SparkState | MeasurementState; task?: boolean; large?: boolean }) {
  return "instrument" in state ? <MeasurementViewNative state={state} task={task} large={large} /> : <FairTestViewNative state={state} task={task} large={large} />;
}
