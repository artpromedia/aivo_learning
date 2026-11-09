export interface SimControlsState {
  step: number;
  totalSteps: number;
  playing: boolean;
  reducedMotion: boolean;
}

export type SimControlsAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "step" }
  | { type: "reset" }
  | { type: "set-reduced-motion"; value: boolean };

export function createSimControlsState(totalSteps: number, reducedMotion = false): SimControlsState {
  return {
    step: 0,
    totalSteps: Math.max(0, Math.floor(totalSteps)),
    playing: false,
    reducedMotion,
  };
}

export function simControlsReducer(
  state: SimControlsState,
  action: SimControlsAction,
): SimControlsState {
  switch (action.type) {
    case "play":
      return state.reducedMotion ? state : { ...state, playing: true };
    case "pause":
      return { ...state, playing: false };
    case "step":
      return { ...state, playing: false, step: Math.min(state.totalSteps, state.step + 1) };
    case "reset":
      return { ...state, playing: false, step: 0 };
    case "set-reduced-motion":
      return {
        ...state,
        reducedMotion: action.value,
        playing: action.value ? false : state.playing,
      };
  }
}

export function describeSimState(state: SimControlsState, stepLabel = "Step"): string {
  return `${stepLabel} ${Math.min(state.step + 1, Math.max(1, state.totalSteps))} of ${state.totalSteps}`;
}
