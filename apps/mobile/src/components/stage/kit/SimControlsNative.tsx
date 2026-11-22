import * as React from "react";
import { View } from "react-native";
import { Text } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { createSimControlsState, describeSimState, simControlsReducer } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { KitNativeButton, useKitTranslations } from "./kitNativeUi";

export function SimControlsNative({
  register,
  totalSteps,
  reducedMotion,
  onStep,
}: {
  register: AgeBand;
  totalSteps: number;
  reducedMotion: boolean;
  onStep?: (step: number) => void;
}) {
  const t = useKitTranslations();
  const [state, dispatch] = React.useReducer(simControlsReducer, createSimControlsState(totalSteps, reducedMotion));
  React.useEffect(() => dispatch({ type: "set-reduced-motion", value: reducedMotion }), [reducedMotion]);
  const size = NATIVE_TOKENS.register[register];
  return (
    <View style={{ gap: size.gap }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: size.gap }}>
        <KitNativeButton register={register} label={t("play")} testID="workbench-sim-play" disabled={reducedMotion} onPress={() => dispatch({ type: "play" })} />
        <KitNativeButton register={register} label={t("pause")} testID="workbench-sim-pause" onPress={() => dispatch({ type: "pause" })} />
        <KitNativeButton register={register} label={t("step")} testID="workbench-sim-step" onPress={() => {
          dispatch({ type: "step" });
          onStep?.(Math.min(totalSteps, state.step + 1));
        }} />
        <KitNativeButton register={register} label={t("reset")} testID="workbench-sim-reset" onPress={() => dispatch({ type: "reset" })} />
      </View>
      <Text accessibilityLiveRegion="polite" testID="workbench-sim-state">
        {reducedMotion ? t("reducedMotion") : describeSimState(state, t("step"))}
      </Text>
    </View>
  );
}
