import * as React from "react";
import { View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { K_STAGES, stageIndexForPhase, type KPhase } from "./kModel";
import { kStyles as s } from "./kStyles";

/** Display-only six-stage meter (native twin of StageRoadmap variant "top"). */
export function KStageMeter({ phase }: { phase: KPhase }) {
  const t = useTranslations("learner.kindergarten");
  const current = stageIndexForPhase(phase);
  return (
    <View
      style={s.meter}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${t("roadmapLabel")}: ${t(`stages.${K_STAGES[current]}`)}`}
      accessibilityValue={{ min: 1, max: K_STAGES.length, now: current + 1 }}
      testID="k-stage-meter"
    >
      {K_STAGES.map((stage, i) => (
        <View key={stage} style={[s.seg, i < current && s.segDone, i === current && s.segCurrent]} />
      ))}
    </View>
  );
}
