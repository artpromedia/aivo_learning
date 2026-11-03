export interface StepperModel {
  value: number;
  min: number;
  max: number;
  step: number;
}

export type StepperAction =
  | { type: "increment" }
  | { type: "decrement" }
  | { type: "set"; value: number };

export function normalizeStepper(model: StepperModel): StepperModel {
  const step = Number.isFinite(model.step) && model.step > 0 ? model.step : 1;
  const min = Math.min(model.min, model.max);
  const max = Math.max(model.min, model.max);
  const precision = 10 ** Math.min(8, (String(step).split(".")[1] ?? "").length);
  const clamp = (value: number) => Math.min(max, Math.max(min, value));
  return { value: Math.round(clamp(model.value) * precision) / precision, min, max, step };
}

export function stepperReducer(model: StepperModel, action: StepperAction): StepperModel {
  const current = normalizeStepper(model);
  const value =
    action.type === "increment"
      ? current.value + current.step
      : action.type === "decrement"
        ? current.value - current.step
        : action.value;
  return normalizeStepper({ ...current, value });
}

export function stepperSwitchScanOrder(): readonly ["decrement", "increment"] {
  return ["decrement", "increment"];
}
