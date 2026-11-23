import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { getSessionAdaptiveSummary, type SessionAdaptiveSummary } from "@/lib/api/adaptive-learning";
import { profileGradeText } from "@/components/parent/learning-profile/grade-label";
import { C, FONT } from "@mobile/theme";
import { useTranslations, useLocale } from "@mobile/i18n";
import { formatDate } from "@mobile/i18n-format";
import { useData, present } from "@mobile/useData";
import { Card, Tag } from "@mobile/components/ui";

export function LessonEvidenceExplainerNative({ summary }: { summary: SessionAdaptiveSummary }) {
  const t = useTranslations("adultEvidence");
  const adult = useTranslations("learnerOutcome.adult");
  const meta = useTranslations("mobile.components.learnerMeta");
  const role = useTranslations("adaptive.role");
  const status = useTranslations("adaptive.targetStatus");
  const { locale } = useLocale();
  const pending = t("pending");
  const text = (value: string | null | undefined) => value?.trim() ? value : pending;
  const num = (value: number | null | undefined) => typeof value === "number" && Number.isFinite(value) ? new Intl.NumberFormat(locale).format(value) : pending;
  const c = summary.contract;
  const targetGrade = profileGradeText(meta, c?.targetGrade, "");
  const bridge = summary.bridge;
  const bridgeWork = bridge || c?.targetStatus === "bridge_only" || summary.conformance?.servedRole === "bridge";
  const skill = (row: { skillId: string; standardCode?: string | null }) => t("skillReference", { reference: text(row.standardCode ?? row.skillId) });
  const result = (row: { attempted: number; correct: number }) => t("result", { correct: num(row.correct), attempted: num(row.attempted) });
  const line = (value: string, key?: string) => <Text key={key} style={s.body}>{value}</Text>;
  const heading = (value: string) => <Text accessibilityRole="header" style={s.heading}>{value}</Text>;
  return <Card testID="lesson-evidence-explainer-native">
    <View style={{ gap: 12 }}>
      {heading(t("title"))}
      {line(t("completedAt", { date: summary.completedAt && Number.isFinite(Date.parse(summary.completedAt)) ? formatDate(locale, summary.completedAt) : pending }))}
      {heading(t("why"))}
      {!c ? line(t("noContract")) : <>
        {line(t("officialTarget", { objective: text(c.objectiveText) }))}
        {line(t("enrolledGrade", { grade: text(c.targetGrade) }))}
        {line(t("standards", { codes: c.standardCodes?.length ? c.standardCodes.join(", ") : pending }))}
        {heading(t("targetStatus"))}{c.targetStatus ? <Tag label={status(c.targetStatus)} /> : line(pending)}
        {line(t("workingBand", { band: text(c.objectiveGradeBand) }))}
        {heading(t("prerequisites"))}
        {c.bridgeSkills?.length ? c.bridgeSkills.map((row) => line(text(row.title), row.id)) : line(c.bridgeSkills ? t("noPrerequisites") : pending)}
      </>}
      {line(t("bridgeKind", { kind: bridge?.kind ? t(`bridgeKinds.${bridge.kind}`) : pending }))}
      {line(t("plannedSessions", { low: num(bridge?.plannedSessions?.low), high: num(bridge?.plannedSessions?.high) }))}
      {bridgeWork && <View testID="adult-bridge-credit-native" style={{ gap: 6 }}>
        {line(targetGrade ? t("bridgeNoCredit", { targetGrade }) : t("bridgeNoCreditUnknown"))}
        {line(t("reentry"))}
      </View>}
      {heading(t("counted"))}
      {heading(t("independent"))}
      {summary.independent?.length ? summary.independent.map((row) => <View key={row.skillId}>{line(`${skill(row)} — ${result(row)}`)}{row.isBridge && line(t("prerequisiteEvidence"))}</View>) : line(summary.independent ? t("noIndependent") : pending)}
      {heading(t("supported"))}{line(t("supportedSeparate"))}
      {summary.supported?.length ? summary.supported.map((row) => <View key={row.skillId}>
        {line(`${skill(row)} — ${row.reason === "access_barrier" ? t("notCounted") : result(row)}`)}
        {line(row.reason ? t(`reasons.${row.reason}`) : pending)}
        {line(t("hints", { count: num(row.hintsUsed) }))}
        {row.isBridge && line(t("prerequisiteEvidence"))}
      </View>) : line(summary.supported ? t("noSupported") : pending)}
      {heading(t("uncertain"))}
      {summary.uncertain?.length ? summary.uncertain.map((row) => <View key={row.skillId}>{line(`${skill(row)} — ${t("observations", { observed: num(row.observations), required: num(row.required) })}`)}{line(text(row.reason))}</View>) : line(summary.uncertain ? t("noUncertain") : pending)}
      {heading(t("accommodations"))}{line(t("didNotLower"))}
      {c?.requiredAccommodations?.length ? c.requiredAccommodations.map((item) => line(item, item)) : line(c?.requiredAccommodations ? t("noAccommodations") : pending)}
      {summary.supported?.some((row) => row.reason === "access_barrier") && <View testID="adult-access-barrier-native" accessibilityLabel={t("accessBarrier")}>
        {heading(t("accessBarrier"))}{line(adult("required_accommodation_unavailable"))}{line(t("educatorResponsible"))}{line(t("notCounted"))}
      </View>}
      {heading(t("scoring"))}{line(t("policy", { version: text(summary.policyVersion) }))}
      {heading(t("servedRole"))}{summary.conformance?.servedRole ? <Tag label={role(summary.conformance.servedRole)} /> : line(pending)}
      <Tag label={t(summary.conformance?.fullyVerified === true ? "verified" : "unverified")} />
      {heading(t("next"))}
      {summary.nextChanges?.length ? summary.nextChanges.map((change, index) => <View key={index}>{line(`${change.kind ? t(`changes.${change.kind}`) : pending}: ${text(change.what)}`)}{line(text(change.why))}</View>) : line(summary.nextChanges ? t("noChanges") : pending)}
      {(["transferChecks", "retentionChecks"] as const).map((key) => <View key={key}>
        {heading(t(key))}{line(summary.lastingVsDone?.[key]?.tracked === false ? t("notTracked") : pending)}{line(text(summary.lastingVsDone?.[key]?.note))}
      </View>)}
    </View>
  </Card>;
}

export function SessionEvidenceExplainerNative({ learnerId, sessionId }: { learnerId: string; sessionId: string }) {
  const t = useTranslations("adultEvidence");
  const read = useData<SessionAdaptiveSummary | null>(() => learnerId && sessionId ? getSessionAdaptiveSummary(learnerId, sessionId) : present(null), [learnerId, sessionId], null);
  if (read.status === "loading") return <Text accessibilityLiveRegion="polite">{t("loading")}</Text>;
  if (read.status !== "success" || !read.data || read.data.sessionId !== sessionId) return <Text accessibilityLiveRegion="polite">{t("unavailable")}</Text>;
  return <LessonEvidenceExplainerNative summary={read.data} />;
}
const s = StyleSheet.create({
  heading: { color: C.ink, fontFamily: FONT.adultBold, fontSize: 17 },
  body: { color: C.ink, fontFamily: FONT.adultRegular, fontSize: 15 },
});
