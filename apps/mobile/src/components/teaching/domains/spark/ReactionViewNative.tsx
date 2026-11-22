import * as React from "react";
import { View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { LabRecordNative, styles, type LabState } from "./MatterViewNative";

export interface ReactionState extends LabState { reactants: { formula: string; coefficient: number }[] }
export function ReactionViewNative({ state, task = false, large = false }: { state: ReactionState; task?: boolean; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.spark");
  return <View style={styles.card} testID="spark-reactions">
    <Text accessibilityRole="header" style={[styles.text, large && styles.large]}>{state.title} · {t(`${state.source}Data`)}</Text>
    <LabRecordNative state={state} task={task} large={large} />
  </View>;
}
