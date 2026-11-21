import * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { LinguaState } from "./types";

export function ComposerPanel({ composer, large }: { composer: NonNullable<LinguaState["display"]["composer"]>; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-composer">
    <Text style={body}>{composer.notice}</Text>
    <View style={s.root} testID="lingua-composer-plan">{composer.plan.map((line, i) => <Text key={i} style={body}>{line}</Text>)}</View>
    <Text style={body}>{t("originalText")}</Text>
    <Text style={body} accessibilityLanguage="es" testID="lingua-composer-original">{composer.original}</Text>
    {composer.sources.length > 0 && <View style={s.root} testID="lingua-composer-sources"><Text style={body}>{t("evidence")}</Text>{composer.sources.map((source, i) => <View key={i} style={s.root}><Text style={body} accessibilityLanguage="es">{source.label}</Text><Text style={body} accessibilityLanguage="es">{source.excerpt}</Text></View>)}</View>}
    <Text style={body}>{composer.meaningTitle}</Text>
    <Text style={body} accessibilityLanguage="es" testID="lingua-composer-span">{composer.selection || composer.from}</Text>
    {!!composer.meaningDraft && <View style={s.card} testID="lingua-composer-meaning">
      <Text style={body}>{composer.effect}</Text><Text style={body}>{composer.reason}</Text>
      <Text style={body} accessibilityLanguage="es" testID="lingua-composer-revised">{composer.meaningDraft}</Text>
    </View>}
    {!!composer.finalDraft && <View style={s.card} testID="lingua-composer-form">
      <Text style={body}>{composer.formTitle}</Text>
      <Text style={body} accessibilityLanguage="es" testID="lingua-composer-correction">{composer.formBefore} → {composer.formAfter}</Text>
      <Text style={body}>{composer.formReason}</Text>
      <Text style={body} accessibilityLanguage="es" testID="lingua-composer-final">{composer.finalDraft}</Text>
    </View>}
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12, direction: "ltr" }, card: { minWidth: 0, gap: 8, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.md, padding: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink, writingDirection: "ltr", textAlign: "left" }, large: { fontSize: 22, lineHeight: 32 } });
