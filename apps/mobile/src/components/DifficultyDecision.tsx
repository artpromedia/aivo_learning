import * as React from "react";
import { View, Pressable } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { useLocale, useTranslations } from "@mobile/i18n";
import { useSuggestionConnection } from "@mobile/lib/parentSuggestions";
import { SuggestionButton, suggestionStyles as s, useSuggestionsWithFollowUps } from "@mobile/screens/ParentSuggestions";
import type { ProfileRecommendation } from "@/lib/api/recommendation-approvals";
import { difficultyBands, difficultyChoices, useDifficultyDecision } from "@/lib/api/useDifficultyDecision";

type Row = Pick<ProfileRecommendation, "id" | "learnerId" | "proposedValue" | "difficultyDecision"> & { status?: string; followUpResponses?: ProfileRecommendation["followUpResponses"] };

const choices = [
  ...difficultyChoices.filter(choice => choice !== "decline"),
  "narrower_scope",
  "slower_pace",
  "extra_scaffolding",
  "modality_preference",
  "decline",
] as const;

export function DifficultyDecision({ row, offline, reload }: { row: Row; offline: boolean; reload: () => void }) {
  const t = useTranslations("difficultyReview");
  const { locale } = useLocale();
  const form = useDifficultyDecision(row);
  const bands = difficultyBands(row);
  const terminal = !form.allowed ? "forbidden"
    : form.state === "saved" || form.state === "closed" || form.state === "forbidden" ? form.state : null;
  const busy = form.state === "busy";
  const disabled = offline || busy;
  const scopeRequired = form.choice === "narrower_scope";
  const incomplete = !form.postApproval && (!form.choice || (scopeRequired && !form.skillStrand.trim()));
  return <View style={s.stack}>
    {bands ? <Text style={s.text}>{t("level", bands)}</Text> : null}
    {form.postApproval || form.followUps.length > 0 ? <Text style={s.text}>{t("approvalStands")}</Text> : null}
    {form.followUps.length > 0 ? <View style={s.card}>
      <Text accessibilityRole="header" style={s.text}>{t("followUpResponses")}</Text>
      {form.followUps.map((response, index) => <View key={`${response.actorId}-${response.recordedAt}-${index}`}>
        <Text style={s.text}>{new Date(response.recordedAt).toLocaleDateString(locale)}</Text>
        {response.context.freeText ? <Text style={s.text}>{response.context.freeText}</Text> : null}
      </View>)}
    </View> : null}
    {terminal ? <View>
      <Text accessibilityLiveRegion="polite" style={s.text}>{t(terminal)}</Text>
      {terminal === "closed" ? <SuggestionButton id="difficulty-reload" label={t("retry")} onPress={reload} /> : null}
    </View> : <>
      {!form.postApproval ? <>
        <Text style={s.text}>{t("choice")}</Text>
        {choices.map(option => <Pressable key={option} accessibilityRole="radio" disabled={disabled}
          accessibilityState={{ checked: form.choice === option, disabled }} onPress={() => form.setChoice(option)}
          style={[s.button, form.choice === option && s.primary, disabled && s.disabled]}>
          <Text style={[s.text, form.choice === option && s.primaryText]}>{t(option)}</Text>
        </Pressable>)}
        {scopeRequired ? <>
          <Text style={s.text}>{t("skillStrand")}</Text>
          <TextInput accessibilityLabel={t("skillStrand")} maxLength={120} editable={!disabled} style={[s.input, { minHeight: 44 }]}
            value={form.skillStrand} onChangeText={form.setSkillStrand} />
        </> : null}
      </> : null}
      <Text style={s.text}>{t("note")}</Text>
      <TextInput accessibilityLabel={t("note")} maxLength={500} multiline editable={!disabled} style={s.input}
        value={form.note} onChangeText={form.setNote} />
      {offline || form.state === "failed" ? <Text accessibilityLiveRegion="polite" style={s.text}>{t(offline ? "offline" : "failed")}</Text> : null}
      <SuggestionButton id="difficulty-submit" disabled={offline || incomplete} busy={busy} primary
        label={t(busy ? "busy" : form.postApproval ? "recordFollowUp" : "submit")} onPress={() => { void form.submit(); }} />
    </>}
  </View>;
}

export function DifficultyInbox({ learnerId, role }: { learnerId: string; role: "teacher" | "caregiver" }) {
  const t = useTranslations("difficultyReview");
  const connection = useSuggestionConnection();
  const { result, reload } = useSuggestionsWithFollowUps(learnerId, connection.offline);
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
