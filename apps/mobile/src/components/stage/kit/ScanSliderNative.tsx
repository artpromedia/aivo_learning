import { View } from "react-native";
import { Text } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { formatLocaleNumber, stepperReducer } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { KitNativeButton, useKitTranslations } from "./kitNativeUi";

export function ScanSliderNative({
  register,
  value,
  min,
  max,
  step = 1,
  locale = "en",
  label,
  onChange,
}: {
  register: AgeBand;
  value: number;
  min: number;
  max: number;
  step?: number;
  locale?: string;
  label?: string;
  onChange: (value: number) => void;
}) {
  const t = useKitTranslations();
  const size = NATIVE_TOKENS.register[register];
  const model = { value, min, max, step };
  return (
    <View accessibilityRole="adjustable" accessibilityLabel={label ?? t("slider")} accessibilityValue={{ min, max, now: value, text: formatLocaleNumber(value, locale) }} style={{ flexDirection: "row", alignItems: "center", gap: size.gap }}>
      <KitNativeButton register={register} label={t("previous")} testID="workbench-slider-decrement" disabled={value <= min} onPress={() => onChange(stepperReducer(model, { type: "decrement" }).value)} />
      <Text testID="workbench-slider-value" style={{ color: NATIVE_TOKENS.workspace.ink, fontSize: size.typeBody }}>{formatLocaleNumber(value, locale)}</Text>
      <KitNativeButton register={register} label={t("next")} testID="workbench-slider-increment" disabled={value >= max} onPress={() => onChange(stepperReducer(model, { type: "increment" }).value)} />
    </View>
  );
}
