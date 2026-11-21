import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT } from "@mobile/theme";
import type { LinguaState } from "./types";

export function SpeechPanel({ speech, large }: { speech: NonNullable<LinguaState["display"]["speech"]>; large?: boolean }) {
  const t = useTranslations("learner.lesson.teaching.domains.lingua");
  const [expanded, setExpanded] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [acknowledgement, setAcknowledgement] = React.useState<{ kind: "participation"; observedSpeech: false } | null>(null);
  const body = [s.text, large && s.large];
  return <View style={s.root} testID="lingua-speech">
    <Text style={body}>{t("writtenMessage")}</Text><Text style={body} accessibilityLanguage="es">{speech.message}</Text>
    <Text style={body}>{t("purpose")}: {speech.purpose}</Text><Text style={body}>{t("audience")}: {speech.audience}</Text>
    <Text style={body}>{t("practiceOptions")}</Text><Text style={body}>{t("accentNote")}</Text>
    <Text style={body} testID="lingua-stress">{speech.focus}</Text><Text style={body}>{speech.contrast}</Text>
    <Pressable style={s.button} accessibilityRole="button" accessibilityLabel={t("syllables")} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}><Text style={body}>{t("syllables")}</Text></Pressable>
    {expanded && <View testID="lingua-syllables">{speech.words.map((pattern, i) => <Text style={body} key={i}>{pattern}</Text>)}</View>}
    <Text style={body}>{t("pauseGroups")}</Text>{speech.pauses.map((part, i) => <Text style={body} key={i}>{part.text} — {part.annotation}</Text>)}
    <Text style={body}>{t("selfRepair")}</Text><Text style={body} accessibilityLanguage="es">{speech.repair.original} → {speech.repair.repaired}</Text><Text style={body}>{speech.repair.reason}</Text>
    <Text style={body}>{t("alternativeExpression")}</Text><Text style={body} accessibilityLanguage="es">{speech.alternative}</Text>
    <Text style={body}>{t("typedEquivalent")}</Text><TextInput style={[s.button, ...body]} multiline accessibilityLabel={t("typedEquivalent")} accessibilityLanguage="es" value={typed} onChangeText={setTyped} />
    <Pressable style={s.button} accessibilityRole="button" accessibilityLabel={t("practised")} accessibilityState={{ disabled: !!acknowledgement }} disabled={!!acknowledgement} onPress={() => setAcknowledgement({ kind: "participation", observedSpeech: false })}><Text style={body}>{t("practised")}</Text></Pressable>
    {acknowledgement?.kind === "participation" && <Text style={body} accessibilityLiveRegion="polite" testID="lingua-participation">{t("participationNote")}</Text>}
  </View>;
}
const s = StyleSheet.create({ root: { minWidth: 0, gap: 12 }, text: { flexShrink: 1, fontFamily: FONT.body, fontSize: 16, lineHeight: 24, color: C.ink }, large: { fontSize: 22, lineHeight: 32 }, button: { minHeight: 48, minWidth: 0, padding: 12, borderWidth: 1, borderColor: C.border, borderRadius: 8 } });
