import { View } from "react-native";
import { Text } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { stepperReducer } from "@aivo/lesson-shell/client";
import { KitNativeButton, useKitTranslations } from "./kitNativeUi";
import { NATIVE_TOKENS } from "@aivo/design-tokens";

export function StepperNative({
  register,
  value,
  min,
  max,
  step = 1,
  label,
  onChange,
}: {
  register: AgeBand;
  value: number;
  min: number;
  max: number;
  step?: number;
  label?: string;
  onChange: (value: number) => void;
}) {
  const t = useKitTranslations();
  const name = label ?? t("stepper");
  const model = { value, min, max, step };
  return (
    <View accessibilityRole="adjustable" accessibilityLabel={name} accessibilityValue={{ min, max, now: value }} style={{ flexDirection: "row", alignItems: "center", gap: NATIVE_TOKENS.register[register].gap }}>
      <KitNativeButton register={register} label={t("previous")} testID="workbench-stepper-decrement" disabled={value <= min} onPress={() => onChange(stepperReducer(model, { type: "decrement" }).value)} />
      <Text testID="workbench-stepper-value">{value}</Text>
      <KitNativeButton register={register} label={t("next")} testID="workbench-stepper-increment" disabled={value >= max} onPress={() => onChange(stepperReducer(model, { type: "increment" }).value)} />
    </View>
  );
}
