import * as React from "react";
import { Animated, Text, View } from "react-native";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import type { LearnerSnapshotV1 } from "@aivo/tutor-surface-protocol";
import { useTranslations } from "@mobile/i18n";
import type { StagePreferences } from "../../../../../packages/stage-ui/src/learner-stage-types";
import { StageAction } from "./StageAction.native";

/** Coach-slot guidance: one line plus explicit Repeat / Show me / Break where the activity allows; never waits on chat. */
export function CompanionGuidanceNative({ text, allowedActions, onRepeat, onShow, onBreak, preferences, minimumTarget, style, status }: { text: string; allowedActions: LearnerSnapshotV1["allowedActions"]; onRepeat?: () => void; onShow?: () => void; onBreak?: () => void; preferences: StagePreferences; minimumTarget?: number; style: object; status?: React.ReactNode }) {
  const t = useTranslations("stageAudio");
  const opacity = React.useRef(new Animated.Value(1)).current;
  React.useEffect(() => {
    if (preferences.reducedMotion) { opacity.setValue(1); return; }
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: T.motion.panel, useNativeDriver: true }).start();
  }, [text, preferences.reducedMotion, opacity]);
  const action = (id: string, label: string, onPress?: () => void) => onPress ? <StageAction actionId={id} label={label} preferences={preferences} minimumTarget={minimumTarget} onPress={onPress}>{label}</StageAction> : null;
  return <View testID="companion-guidance" accessibilityLabel={t("companion")} style={{ gap: T.geometry.gap }}>
    <Animated.Text style={[style, { opacity }]}>{text}</Animated.Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: T.geometry.gap }}>
      {allowedActions.includes("replay") && action("companion-repeat", t("repeat"), onRepeat)}
      {allowedActions.includes("help") && action("companion-show", t("show"), onShow)}
      {allowedActions.includes("break") && action("companion-break", t("break"), onBreak)}
    </View>
    {status}
  </View>;
}
