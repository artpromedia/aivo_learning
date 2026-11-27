import * as React from "react";
import { View, Pressable } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { usePendingSuggestions, useSuggestionConnection } from "@mobile/lib/parentSuggestions";
import { SuggestionButton, suggestionStyles as s } from "@mobile/screens/ParentSuggestions";
import type { ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import { difficultyBands, difficultyChoices, useDifficultyDecision } from "@/lib/api/useDifficultyDecision";

type Row = Pick<ProfileRecommendation, "id" | "learnerId" | "proposedValue" | "difficultyDecision"> & { status?: string; followUpResponses?: ProfileRecommendation["followUpResponses"] };

export function DifficultyDecision({ row, offline, reload }: { row: Row; offline: boolean; reload: () => void }) {
  const t = useTranslations("difficultyReview");
  const form = useDifficultyDecision(row);
  const bands = difficultyBands(row);
  const terminal = !row.difficultyDecision?.canDecide ? "forbidden"
    : form.state === "saved" || form.state === "closed" || form.state === "forbidden" ? form.state : null;
  const disabled = offline || form.state === "busy";
  return <View style={s.stack}>
    {bands ? <Text style={s.text}>{t("level", bands)}</Text> : null}
    {terminal ? <View>
      <Text accessibilityLiveRegion="polite" style={s.text}>{t(terminal)}</Text>
      {terminal === "closed" ? <SuggestionButton id="difficulty-reload" label={t("retry")} onPress={reload} /> : null}
    </View> : <>
      <Text style={s.text}>{t("choice")}</Text>
      {difficultyChoices.map(option => <Pressable key={option} accessibilityRole="radio" disabled={disabled}
        accessibilityState={{ checked: form.choice === option, disabled }} onPress={() => form.setChoice(option)}
        style={[s.button, form.choice === option && s.primary]}>
        <Text style={form.choice === option ? s.primaryText : s.text}>{t(option)}</Text>
      </Pressable>)}
      <Text style={s.text}>{t("note")}</Text>
      <TextInput accessibilityLabel={t("note")} maxLength={500} multiline editable={!disabled} style={s.input}
        value={form.note} onChangeText={form.setNote} />
      {offline || form.state === "failed" ? <Text accessibilityLiveRegion="polite" style={s.text}>{t(offline ? "offline" : "failed")}</Text> : null}
      <SuggestionButton id="difficulty-submit" disabled={disabled || !form.choice} primary
        label={t(form.state === "busy" ? "busy" : "submit")} onPress={() => { void form.submit(); }} />
    </>}
  </View>;
}

export function DifficultyInbox({ learnerId, role }: { learnerId: string; role: "teacher" | "caregiver" }) {
  const t = useTranslations("difficultyReview");
  const connection = useSuggestionConnection();
  const { result, reload } = usePendingSuggestions(learnerId, connection.offline);
  if (connection.offline) return <Text style={s.text}>{t("offline")}</Text>;
  if (result?.status === "error") {
    if (result.error?.code === "SERVICE_UNCONFIGURED" || result.error?.code === "RECOMMENDATIONS_FORBIDDEN") return null;
    return <View style={s.panel}><Text style={s.heading}>{t("title")}</Text>
      <SuggestionButton id="difficulty-reload" label={t("retry")} onPress={reload} /></View>;
  }
  const rows = result?.data?.filter(rec => rec.learnerId === learnerId && rec.difficultyDecision) ?? [];
  if (!rows.length) return null;
  return <View style={s.panel}><Text style={s.heading}>{t("title")}</Text>
    {rows.map(row => <View key={row.id} style={s.stack}><Text style={s.heading}>{row.title}</Text>
      <Text style={s.text}>{(role === "caregiver" ? row.caregiverSummary : row.teacherSummary) || row.parentSummary}</Text>
      <DifficultyDecision row={row} offline={connection.offline} reload={reload} />
    </View>)}
  </View>;
}
