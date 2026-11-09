import { SignalView, type WaveState, type CircuitState } from "./SignalView";
import * as React from "react";
import { PhysicsView, type ForceState, type EnergyState } from "./PhysicsView";
import { FairTestView, type SparkModel, type SparkState } from "./FairTestView";
import { MeasurementView, type MeasurementState } from "./MeasurementView";
import { MatterView, type MatterState } from "./MatterView";
import { ReactionView, type ReactionState } from "./ReactionView";

export type DisplayModel = SparkModel<SparkState | MeasurementState | MatterState | ReactionState | ForceState | EnergyState | WaveState | CircuitState>;
export function SparkStateView({ state, task = false }: { state: SparkState | MeasurementState | MatterState | ReactionState | ForceState | EnergyState | WaveState | CircuitState; task?: boolean }) {
  return "wave" in state || "battery" in state ? <SignalView state={state} task={task} /> : "forces" in state || "storesBefore" in state ? <PhysicsView state={state} task={task} /> : "atom" in state ? <MatterView state={state} task={task} /> : "reactants" in state ? <ReactionView state={state} task={task} /> : "instrument" in state ? <MeasurementView state={state} task={task} /> : <FairTestView state={state} task={task} />;
}
