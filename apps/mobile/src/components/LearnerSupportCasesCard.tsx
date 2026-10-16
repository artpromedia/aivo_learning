import * as React from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { api } from "@mobile/shared";
import type { LearnerSupportCase, LearnerSupportCaseList, SupportCaseEvidenceCounts } from "@/lib/api/support-cases";
import { C, FONT } from "@mobile/theme";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Card } from "@mobile/components/ui";

const TIMESTAMP_FIELDS = [
  ["createdAt", "createdAt"],
  ["updatedAt", "updatedAt"],
  ["lastSignalAt", "lastSignalAt"],
  ["assignedAt", "assignedAt"],
  ["acknowledgedAt", "acknowledgedAt"],
  ["nextActionDueAt", "nextActionDueAt"],
  ["reviewDeadlineAt", "reviewDeadlineAt"],
  ["resolvedAt", "resolvedAt"],
  ["closedAt", "closedAt"],
] as const satisfies ReadonlyArray<readonly [keyof LearnerSupportCase, string]>;

function evidenceCount(
  refs: SupportCaseEvidenceCounts,
  name: "finding" | "observation" | "recommendation",
): number | undefined {
  return refs[`${name}Count`];
}

function isStale(code: string): boolean {
  return code === "SVC_409" || code === "STALE_READ" || code === "VERSION_CONFLICT";
}

export function LearnerSupportCasesCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learnerSupportCases");
  const result = useData<LearnerSupportCaseList>(
    () => api.getLearnerSupportCases(learnerId),
    [learnerId],
    { cases: [] },
  );

  if (result.status === "loading") {
    return (
      <Card testID="learner-support-cases-card">
        <Text style={{ color: C.ink, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 }}>{t("title")}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 14 }}>
          <ActivityIndicator color={C.primary} />
          <Text style={{ color: C.muted, fontFamily: FONT.adultRegular }}>{t("loading")}</Text>
        </View>
      </Card>
    );
  }

  if (result.status === "error") {
    if (result.error?.code === "SVC_403" || result.error?.code === "FORBIDDEN") return null;
    const stale = isStale(result.error?.code ?? "");
    return (
      <Card testID="learner-support-cases-card">
        <Text style={{ color: C.ink, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 }}>{t("title")}</Text>
        <Text accessibilityRole="alert" style={{ marginTop: 8, color: C.muted, fontFamily: FONT.adultRegular }}>
          {stale ? t("stale") : t("unavailable")}
        </Text>
        <Pressable accessibilityRole="button" onPress={result.reload} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
          <Text style={{ color: C.primary, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("reload")}</Text>
        </Pressable>
      </Card>
    );
  }

  const cases = result.data?.cases;
  if (!cases) {
    return (
      <Card testID="learner-support-cases-card">
        <Text style={{ color: C.ink, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 }}>{t("title")}</Text>
        <Text accessibilityRole="alert" style={{ marginTop: 8, color: C.muted, fontFamily: FONT.adultRegular }}>{t("unavailable")}</Text>
        <Pressable accessibilityRole="button" onPress={result.reload} style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}>
          <Text style={{ color: C.primary, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("reload")}</Text>
        </Pressable>
      </Card>
    );
  }

  return (
    <Card testID="learner-support-cases-card">
      <Text style={{ color: C.ink, fontFamily: FONT.heading, fontWeight: "700", fontSize: 17 }}>{t("title")}</Text>
      {cases.length === 0 ? (
        <Text style={{ marginTop: 10, color: C.muted, fontFamily: FONT.adultRegular }}>{t("empty")}</Text>
      ) : cases.map((item) => (
        <View key={item.id} style={{ marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: C.border }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            <Text style={{ color: C.ink, fontFamily: FONT.adultRegular }}>{t("category")}: {item.category}</Text>
            <Text style={{ color: C.ink, fontFamily: FONT.adultRegular }}>{t("status")}: {item.status}</Text>
            <Text style={{ color: C.ink, fontFamily: FONT.adultRegular }}>{t("signalCount")}: {item.signalCount}</Text>
          </View>
          <Text style={{ marginTop: 10, color: C.muted, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t("evidenceCounts")}</Text>
          {([
            ["finding", "findingCount"],
            ["observation", "observationCount"],
            ["recommendation", "recommendationCount"],
          ] as const).map(([name, label]) => (
            <View key={name} style={{ flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
              <Text style={{ color: C.muted, fontFamily: FONT.adultRegular }}>{t(label)}</Text>
              <Text style={{ color: C.ink, fontFamily: FONT.adultRegular, fontWeight: "700" }}>
                {evidenceCount(item.evidenceRefs, name) ?? t("notReported")}
              </Text>
            </View>
          ))}
          {TIMESTAMP_FIELDS.map(([field, label]) => {
            const value = item[field];
            if (typeof value !== "string" || value.length === 0) return null;
            return (
              <View key={field} style={{ marginTop: 8 }}>
                <Text style={{ color: C.muted, fontFamily: FONT.adultRegular, fontWeight: "700" }}>{t(label)}</Text>
                <Text selectable style={{ color: C.ink, fontFamily: FONT.adultRegular }}>{value}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </Card>
  );
}
