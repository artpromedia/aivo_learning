"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { createSimControlsState, describeSimState, simControlsReducer } from "@aivo/lesson-shell/client";
import { controlStyle, registerTarget } from "./kitStyles";

export interface SimControlsProps {
  register: AgeBand;
  totalSteps: number;
  reducedMotion: boolean;
  currentStep?: number;
  disabled?: boolean;
  onStep?: (step: number) => void;
  onPlay?: () => void;
  onPause?: () => void;
  onReset?: () => void;
}

export function SimControls({
  register,
  totalSteps,
  reducedMotion,
  currentStep,
  disabled = false,
  onStep,
  onPlay,
  onPause,
  onReset,
}: SimControlsProps) {
  const t = useTranslations("learner.lesson.stage.kit");
  const [state, dispatch] = React.useReducer(
    simControlsReducer,
    createSimControlsState(totalSteps, reducedMotion),
  );
  React.useEffect(() => {
    dispatch({ type: "set-reduced-motion", value: reducedMotion });
  }, [reducedMotion]);
  const buttonStyle = {
    ...controlStyle,
    minHeight: registerTarget(register),
    minWidth: registerTarget(register),
  };
  return (
    <div role="group" aria-label={t("title")} style={{ display: "flex", flexWrap: "wrap", gap: `var(--register-${register}-gap)` }}>
      <button type="button" style={buttonStyle} disabled={disabled || reducedMotion} onClick={() => { dispatch({ type: "play" }); onPlay?.(); }}>
        {t("play")}
      </button>
      <button type="button" style={buttonStyle} disabled={disabled || reducedMotion} onClick={() => { dispatch({ type: "pause" }); onPause?.(); }}>
        {t("pause")}
      </button>
      <button type="button" style={buttonStyle} disabled={disabled} onClick={() => {
        dispatch({ type: "step" });
        onStep?.(Math.min(totalSteps, (currentStep ?? state.step) + 1));
      }}>
        {t("step")}
      </button>
      <button type="button" style={buttonStyle} disabled={disabled} onClick={() => { dispatch({ type: "reset" }); onReset?.(); }}>
        {t("reset")}
      </button>
      <p aria-live="polite" role="status" style={{ flexBasis: "100%" }}>
        {reducedMotion ? t("reducedMotion") : describeSimState(currentStep === undefined ? state : { ...state, step: currentStep }, t("step"))}
      </p>
    </div>
  );
}
