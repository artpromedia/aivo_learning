import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";

export function MediationPanel({ mediation, large }: { mediation: NonNullable<LinguaState["display"]["mediation"]>; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-mediation">
    <Text style={body}>{mediation.notice}</Text><Text style={body}>{mediation.audience}</Text><Text style={body}>{mediation.purpose}</Text>
    {mediation.cards.map((card, i) => <View key={i} style={s.card} testID="lingua-mediation-source">
      <Text style={body} accessibilityLanguage="es">{card.title}</Text>
      <Text style={body} accessibilityLanguage="es">{card.who} · {card.where} · {card.when}</Text>
      <Text style={body} accessibilityLanguage="es" testID="lingua-mediation-text">{card.text}</Text>
    </View>)}
    {!!mediation.selected && <View style={s.card} testID="lingua-mediation-relay">
      <Text style={body} accessibilityLanguage={mediation.selectedLanguage} testID="lingua-mediation-selected">{mediation.selected}</Text>
      <Text style={body}>{mediation.relation}</Text><Text style={body}>{mediation.reason}</Text>
      {mediation.citations.length > 0 && <View style={s.root} testID="lingua-mediation-evidence"><Text style={body}>{t("evidence")}</Text>{mediation.citations.map((citation, i) => <View key={i} style={s.root}><Text style={body}>{citation.label}</Text><Text style={body} accessibilityLanguage="es">{citation.text}</Text></View>)}</View>}
    </View>}
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12, direction: "ltr" }, card: { minWidth: 0, gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, writingDirection: "ltr", textAlign: "left" }, large: { fontSize: 22, lineHeight: 32 } });
