import * as React from "react";
import { FairTestView, type SparkModel, type SparkState } from "./FairTestView";
import { MeasurementView, type MeasurementState } from "./MeasurementView";
import { MatterView, type MatterState } from "./MatterView";
import { ReactionView, type ReactionState } from "./ReactionView";

export type DisplayModel = SparkModel<SparkState | MeasurementState | MatterState | ReactionState>;
export function SparkStateView({ state, task = false }: { state: SparkState | MeasurementState | MatterState | ReactionState; task?: boolean }) {
  return "atom" in state ? <MatterView state={state} task={task} /> : "reactants" in state ? <ReactionView state={state} task={task} /> : "instrument" in state ? <MeasurementView state={state} task={task} /> : <FairTestView state={state} task={task} />;
}
