import { SignalViewNative, type WaveState, type CircuitState } from "./SignalViewNative";
import * as React from "react";
import { PhysicsViewNative, type ForceState, type EnergyState } from "./PhysicsViewNative";
import { FairTestViewNative, type SparkModel, type SparkState } from "./FairTestViewNative";
import { MeasurementViewNative, type MeasurementState } from "./MeasurementViewNative";
import { MatterViewNative, type MatterState } from "./MatterViewNative";
import { ReactionViewNative, type ReactionState } from "./ReactionViewNative";
import { FieldViewNative, type FieldState } from "./FieldViewNative";

export type DisplayModel = SparkModel<SparkState | MeasurementState | MatterState | ReactionState | ForceState | EnergyState | WaveState | CircuitState | FieldState>;
export function SparkStateView({ state, task = false, large = false }: { state: SparkState | MeasurementState | MatterState | ReactionState | ForceState | EnergyState | WaveState | CircuitState | FieldState; task?: boolean; large?: boolean }) {
  return "record" in state ? <FieldViewNative state={state} task={task} large={large} /> : "wave" in state || "battery" in state ? <SignalViewNative state={state} task={task} large={large} /> : "forces" in state || "storesBefore" in state ? <PhysicsViewNative state={state} task={task} large={large} /> : "atom" in state ? <MatterViewNative state={state} task={task} large={large} /> : "reactants" in state ? <ReactionViewNative state={state} task={task} large={large} /> : "instrument" in state ? <MeasurementViewNative state={state} task={task} large={large} /> : <FairTestViewNative state={state} task={task} large={large} />;
}
