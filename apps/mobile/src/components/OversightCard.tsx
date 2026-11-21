import * as React from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Text } from "./ApprovedType";
import type { LearnerOversight, OversightOutcome } from "@aivo/lesson-shell/client";
import { getLearnerOversight } from "@/lib/api/profile-visibility";
import { C, FONT } from "@mobile/theme";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Card } from "@mobile/components/ui";

/**
 * Native parity for the web OversightPanel (adult-oversight/1). Every state
 * the server distinguishes stays distinguishable; a failed read is never
 * drawn as zero progress and never hides the card.
 */
export function OversightCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("oversight");
  const res = useData<LearnerOversight | null>(() => getLearnerOversight(learnerId), [learnerId], null);
  const chip = (reason: OversightOutcome | undefined) => (
    <Text testID="oversight-state-chip" style={{ fontFamily: FONT.adultRegular, fontWeight: "700", fontSize: 12, color: reason ? C.warnInkDeep : C.muted }}>
      {t(`state.${reason ?? "ok"}`)}
    </Text>
  );
  let body: React.ReactNode;
  if (res.status === "loading") body = <ActivityIndicator color={C.primary} accessibilityLabel={t("loading")} />;
  else if (res.status !== "success" || !res.data) {
    const code = res.status === "error" ? res.error?.code ?? "" : "";
    const reason: OversightOutcome = code === "SVC_403" || code === "SVC_401" || code === "access_revoked" ? "unauthorized" : "service_unavailable";
    body = (
      <View accessibilityRole="text" style={{ gap: 6 }}>
        {chip(reason)}
        <Text style={{ fontFamily: FONT.adultRegular, color: C.muted }}>{t(`stateHelp.${reason}`)}</Text>
        {reason === "service_unavailable" ? (
          <Pressable accessibilityRole="button" onPress={res.reload} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ fontFamily: FONT.adultRegular, fontWeight: "700", color: C.primary }}>{t("retry")}</Text>
          </Pressable>
        ) : null}
      </View>
    );
  } else {
    const subjects = res.data.subjects.data ?? [];
    const subjectsReason = res.data.subjects.reason;
    body = (
      <View style={{ gap: 10 }}>
        {subjectsReason ? (
          <View style={{ gap: 4 }}>
            {chip(subjectsReason)}
            <Text style={{ fontFamily: FONT.adultRegular, color: C.muted }}>{t(`stateHelp.${subjectsReason}`)}</Text>
          </View>
        ) : null}
        {res.data.subjects.data && subjects.length === 0 ? <Text style={{ fontFamily: FONT.adultRegular, color: C.muted }}>{t("stateHelp.no_data")}</Text> : null}
        {subjects.map((s) => (
          <View key={s.tutorSlug} testID={`oversight-subject-${s.tutorSlug}`} style={{ gap: 2 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
              <Text style={{ fontFamily: FONT.adultRegular, fontWeight: "700", color: C.ink, textTransform: "capitalize" }}>{s.subject}</Text>
              {chip(s.reason)}
            </View>
            {s.objectiveText ? <Text style={{ fontFamily: FONT.adultRegular, color: C.muted }}>{s.objectiveText}</Text> : null}
            <Text style={{ fontFamily: FONT.adultRegular, color: C.muted, fontSize: 12 }}>
              {s.lastActivityAt ? t("lastActivity", { date: new Date(s.lastActivityAt).toLocaleDateString() }) : t("noActivity")}
              {s.openGaps > 0 ? ` · ${t("openGaps", { count: s.openGaps })}` : ""}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <Card>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.adultRegular, fontWeight: "700", fontSize: 16, color: C.ink }}>{t("title")}</Text>
      <Text style={{ fontFamily: FONT.adultRegular, color: C.muted, fontSize: 12.5, marginBottom: 8 }}>{t("subtitle")}</Text>
      {body}
    </Card>
  );
}
