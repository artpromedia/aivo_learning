import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { SageState } from "./sage-types";

export function SageSceneViewNative({ kind, state, large, mini = false }: { kind: string; state: SageState; large: boolean; mini?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.sage");
  const concealed = !state.reveal && (state.oral || state.mode.startsWith("encode"));
  const units = concealed ? [] : (state.units ?? []).slice(0, state.visibleUnits);
  return <View style={s.card} testID="sage-scene-view" accessibilityLabel={t("englishStudy")}>
    <Text style={s.meta}>{t("englishStudy")}</Text>
    {!state.oral && !state.mode.startsWith("encode") ? <Text style={[s.text, large && s.large]}>{state.content}</Text> : null}
    <View style={s.row} accessibilityLabel={t("units")}>
      {units.map((unit, index) => <View key={index} accessibilityState={{ selected: index === state.focusIndex }} style={[s.tile, index === state.focusIndex && s.focused]}><Text style={[s.text, large && s.large]}>{unit}</Text></View>)}
    </View>
    {state.reveal && !state.oral && state.sounds && !mini ? <Text style={s.text}>{state.sounds.map((sound) => `/${sound}/`).join(" • ")}</Text> : null}
  </View>;
}
const s = StyleSheet.create({
  card: { padding: 16, gap: 12, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, backgroundColor: C.bg },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tile: { minHeight: 44, minWidth: 44, padding: 8, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.md, justifyContent: "center", alignItems: "center" },
  focused: { borderColor: C.ink, borderWidth: 3 },
  text: { color: C.ink, fontFamily: FONT.body, fontSize: 16, lineHeight: 24 },
  large: { fontSize: 20, lineHeight: 30 },
  meta: { color: C.muted, fontFamily: FONT.body, fontSize: 14 },
});
