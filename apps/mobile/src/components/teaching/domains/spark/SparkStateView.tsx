import * as React from "react";
import { FairTestViewNative, type SparkModel, type SparkState } from "./FairTestViewNative";
import { MeasurementViewNative, type MeasurementState } from "./MeasurementViewNative";
import { MatterViewNative, type MatterState } from "./MatterViewNative";
import { ReactionViewNative, type ReactionState } from "./ReactionViewNative";

export type DisplayModel = SparkModel<SparkState | MeasurementState | MatterState | ReactionState>;
export function SparkStateView({ state, task = false, large = false }: { state: SparkState | MeasurementState | MatterState | ReactionState; task?: boolean; large?: boolean }) {
  return "atom" in state ? <MatterViewNative state={state} task={task} large={large} /> : "reactants" in state ? <ReactionViewNative state={state} task={task} large={large} /> : "instrument" in state ? <MeasurementViewNative state={state} task={task} large={large} /> : <FairTestViewNative state={state} task={task} large={large} />;
}
