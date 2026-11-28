import { Pressable, View } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { studioCommunicationSymbols } from "@aivo/aac-bridge/studio-symbols";
import { StudioVocabularyContext, StudioActionScanContext } from "@aivo/studio-slices/native";
import * as React from "react";
import { usePracticeCoach, type PracticeCoachProps } from "@aivo/studio-slices/core";

export function PracticeCoach({ attempt, feedback, hint, onRevise, canRevise = true }: PracticeCoachProps) {
  const t = useTranslations("practiceCoach");
  const vocabulary = React.useContext(StudioVocabularyContext);
  const scan = React.useContext(StudioActionScanContext);
  const cue = usePracticeCoach(attempt);
  const [mode, setMode] = React.useState<"write" | "voice" | "aac">();
  const [draft, setDraft] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const action = (key: string, act: () => void) => (<Pressable key={key} accessibilityRole="button" onPress={act} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: C.primary }}>{t(key)}</Text></Pressable>);
  if (!attempt) return null;
  return <View style={{ gap: 6 }}>
    {cue && <Text accessibilityLiveRegion="polite">{t(cue)}</Text>}
    {feedback && <Text>{feedback}</Text>}
    {hint && <Text>{t("hint", { hint })}</Text>}
    {attempt.outcome === "revise" && onRevise && canRevise && action("revise", onRevise)}
    <Text>{t("optional")}</Text>
    {(["write", "voice", "aac"] as const).map(key => action(key, () => { setMode(key); setSaved(false); }))}
    {mode && !saved && <>
      {mode === "voice" && <Text>{t("dictate")}</Text>}
      {mode === "aac" && studioCommunicationSymbols(vocabulary.symbols, ["noticed", "changed", "compared", "checked"].map(id => ({ id, label: t(id) })), vocabulary.locale).map(symbol => {
          const select = () => setDraft(current => (current + " " + symbol.label).trim().slice(0, 500));
          const control = <Pressable key={symbol.id} accessibilityRole="button" accessibilityLabel={symbol.label} onPress={select} style={{ minHeight: 44 }}>
            <Text>{symbol.glyph} {symbol.label}</Text></Pressable>;
          return scan ? scan(control, symbol.label, true) : control;
        })}
      <TextInput accessibilityLabel={t("reflection")} multiline maxLength={500} value={draft} onChangeText={setDraft}
          key={mode} autoFocus={mode === "voice"} style={{ minHeight: 44, borderColor: C.muted, borderWidth: 1 }} />
      {draft.trim() ? action("keep", () => setSaved(true)) : null}
    </>}
    {saved && <Text>{t("myNote", { note: draft })}</Text>}
  </View>;
}
