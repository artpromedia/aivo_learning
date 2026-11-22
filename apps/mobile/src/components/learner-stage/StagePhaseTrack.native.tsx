import * as React from "react";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { StageTheme } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { useTranslations } from "@mobile/i18n";

const PHASES = ["learn", "practice", "check"] as const;

export function phaseGroupIndexNative(stageIndex: number): 0 | 1 | 2 {
  if (stageIndex <= 1) return 0;
  if (stageIndex <= 3) return 1;
  return 2;
}

export function StagePhaseTrackNative({
  stageIndex,
  theme = "light",
}: {
  stageIndex: number;
  theme?: StageTheme;
}) {
  const palette = T.themes[theme];
  const active = phaseGroupIndexNative(stageIndex);
  const t = useTranslations("familyOfferCopy");
  return (
    <View
      testID="stage-phase-track"
      accessible
      accessibilityLabel={t("lessonProgress", { phase: t(PHASES[active]) })}
      style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap" }}
    >
      {PHASES.map((phase, idx) => {
        const isCurrent = idx === active;
        const isPast = idx < active;
        return (
          <View key={phase} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {idx > 0 && (
              <View style={{ width: 16, height: 1, backgroundColor: palette.line }} />
            )}
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                borderWidth: 1.5,
                borderColor: isCurrent || isPast ? palette.accent : palette.muted,
                backgroundColor: isCurrent || isPast ? palette.accent : "transparent",
              }}
            />
            <Text
              style={{
                fontFamily: "DMSans_700Bold",
                fontSize: 14,
                color: isCurrent ? palette.accent : palette.muted,
              }}
            >
              {t(phase)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
