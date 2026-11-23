import { View } from "react-native";
import { Text, TextInput } from "../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { parseLocaleNumber } from "@aivo/lesson-shell/client";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { useKitTranslations } from "./kitNativeUi";

export function LocaleNumberInputNative({
  register,
  value,
  locale,
  label,
  onChange,
}: {
  register: AgeBand;
  value: string;
  locale: string;
  label?: string;
  onChange: (value: string) => void;
}) {
  const t = useKitTranslations();
  const size = NATIVE_TOKENS.register[register];
  const invalid = value.trim() !== "" && !parseLocaleNumber(value, locale).ok;
  return (
    <View style={{ gap: size.gap }}>
      <Text style={{ color: NATIVE_TOKENS.workspace.ink }}>{label ?? t("value")}</Text>
      <TextInput
        testID="workbench-number-input"
        accessibilityLabel={label ?? t("value")}
        accessibilityHint={invalid ? t("invalidNumber") : undefined}
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        style={{
          minHeight: size.target,
          minWidth: size.target,
          width: "100%",
          paddingHorizontal: size.pad,
          borderColor: NATIVE_TOKENS.workspace.border,
          borderWidth: 1,
          borderRadius: NATIVE_TOKENS.radius.md,
          color: NATIVE_TOKENS.workspace.ink,
          fontSize: size.typeBody,
        }}
      />
      {invalid && <Text accessibilityLiveRegion="polite">{t("invalidNumber")}</Text>}
    </View>
  );
}
