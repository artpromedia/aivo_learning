import * as React from "react";
import { FairTestView, type SparkModel, type SparkState } from "./FairTestView";
import { MeasurementView, type MeasurementState } from "./MeasurementView";

export type DisplayModel = SparkModel<SparkState | MeasurementState>;
export function SparkStateView({ state, task = false }: { state: SparkState | MeasurementState; task?: boolean }) {
  return "instrument" in state ? <MeasurementView state={state} task={task} /> : <FairTestView state={state} task={task} />;
}
