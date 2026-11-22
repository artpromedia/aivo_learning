import { useScienceTranslations } from "../mathMessagesNative";
import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { DataTableChartNative } from "../../kit/DataTableChartNative";
import { LocaleNumberInputNative } from "../../kit/LocaleNumberInputNative";
import { ScanSliderNative } from "../../kit/ScanSliderNative";
import { SimControlsNative } from "../../kit/SimControlsNative";
import { StepperNative } from "../../kit/StepperNative";
import { WorkbenchFrameNative } from "../../kit/WorkbenchFrameNative";
import { useLocale} from "@mobile/i18n";
import { useTranslations } from "@mobile/i18n";
import { KitNativeButton } from "../../kit/kitNativeUi";

export function NativeScienceFrame({
  register,
  title,
  prompt,
  description,
  children,
}: {
  register: AgeBand;
  title: string;
  prompt: string;
  description: string;
  children: React.ReactNode;
}) {
  const size = NATIVE_TOKENS.register[register];
  return (
    <WorkbenchFrameNative register={register} title={title}>
      <View style={{ gap: size.gap }}>
        <Text style={{ color: NATIVE_TOKENS.workspace.ink, fontSize: size.typeBody }}>{prompt}</Text>
        <Text accessibilityLiveRegion="polite" testID="science-description" style={{ color: NATIVE_TOKENS.workspace.muted, fontSize: size.typeBody }}>
          {description}
        </Text>
        {children}
      </View>
    </WorkbenchFrameNative>
  );
}

export function NativeScienceStepper({
  register,
  label,
  value,
  onChange,
  min = 0,
  max = 999,
  step = 1,
  scan = false,
}: {
  register: AgeBand;
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  scan?: boolean;
}) {
  const locale = useLocale().locale;
  const t = useScienceTranslations();
  return (
    <View style={{ gap: NATIVE_TOKENS.register[register].gap }}>
      <Text style={{ color: NATIVE_TOKENS.workspace.ink }}>{label}</Text>
      {scan ? (
        <ScanSliderNative register={register} label={label} value={value} min={min} max={max} step={step} locale={locale} onChange={onChange} />
      ) : (
        <StepperNative register={register} label={label} value={value} min={min} max={max} step={step} onChange={onChange} />
      )}
      <View accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text>{t("value")}</Text>
        <Text accessibilityLiveRegion="polite">{value}</Text>
      </View>
    </View>
  );
}

export function NativeScienceQuantity({
  register,
  label,
  unit,
  value,
  onChange,
}: {
  register: AgeBand;
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const locale = useLocale().locale;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ flex: 1 }}>
        <LocaleNumberInputNative register={register} label={label} value={value} locale={locale} onChange={onChange} />
      </View>
      <Text accessibilityLabel={unit} style={{ color: NATIVE_TOKENS.workspace.ink, writingDirection: "ltr" }}>{unit}</Text>
    </View>
  );
}

export function NativeScienceCheck({
  register,
  disabled,
  onPress,
}: {
  register: AgeBand;
  disabled: boolean;
  onPress: () => void;
}) {
  const t = useScienceTranslations();
  return <KitNativeButton register={register} label={t("check")} testID="science-check" disabled={disabled} onPress={onPress} />;
}

export function NativeScienceSim({
  register,
  reducedMotion,
  totalSteps,
  onStep,
  onReset,
}: {
  register: AgeBand;
  reducedMotion: boolean;
  totalSteps: number;
  onStep: () => void;
  onReset: () => void;
}) {
  const t = useScienceTranslations();
  const tKit = useTranslations("learner.lesson.stage.kit");
  return (
    <View style={{ gap: NATIVE_TOKENS.register[register].gap }}>
      <SimControlsNative
        register={register}
        totalSteps={totalSteps}
        reducedMotion={reducedMotion}
        onStep={onStep}
      />
      <KitNativeButton
        register={register}
        label={t("runTrial")}
        testID="science-run-trial"
        onPress={onStep}
      />
      <KitNativeButton
        register={register}
        label={tKit("reset")}
        testID="science-reset-trials"
        onPress={onReset}
      />
    </View>
  );
}

export { DataTableChartNative };
