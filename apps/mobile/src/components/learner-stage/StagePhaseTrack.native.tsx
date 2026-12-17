import * as React from "react";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { slotToV2Beat, type ExperienceVersion, type V2Beat } from "@aivo/lesson-shell/client";
import type { StageTheme } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { useTranslations } from "@mobile/i18n";

const PHASES = ["learn", "practice", "check"] as const;
const V2_BEATS: readonly V2Beat[] = ["start", "watch", "together", "my_turn", "extra", "show"] as const;

export function phaseGroupIndexNative(stageIndex: number): 0 | 1 | 2 {
  if (stageIndex <= 1) return 0;
  if (stageIndex <= 3) return 1;
  return 2;
}

export function StagePhaseTrackNative({
  stageIndex,
  theme = "light",
  experienceVersion = "v1",
  slotId,
}: {
  stageIndex: number;
  theme?: StageTheme;
  experienceVersion?: ExperienceVersion;
  slotId?: string | null;
}) {
  const palette = T.themes[theme];
  const t = useTranslations("familyOfferCopy");
  const tBeats = useTranslations("learner.lesson.beats");

  if (experienceVersion === "v2") {
    const activeBeat = slotToV2Beat(slotId ?? `s${Math.min(8, Math.max(1, stageIndex + 1))}`);
    const activeIdx = Math.max(0, V2_BEATS.indexOf(activeBeat));
    return (
      <View
        testID="stage-beat-track-v2"
        accessible
        accessibilityLabel={tBeats("progress", { beat: tBeats(activeBeat) })}
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap" }}
      >
        {V2_BEATS.map((beat, idx) => {
          const isCurrent = idx === activeIdx;
          const isPast = idx < activeIdx;
          return (
            <View
              key={beat}
              testID={`stage-beat-${beat}`}
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              {idx > 0 && (
                <View style={{ width: 12, height: 1, backgroundColor: palette.line }} />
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
                  fontSize: 13,
                  color: isCurrent ? palette.accent : palette.muted,
                }}
              >
                {tBeats(beat)}
              </Text>
            </View>
          );
        })}
      </View>
    );
  }

  const active = phaseGroupIndexNative(stageIndex);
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
