import * as React from "react";
import { View, Text, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { api, useResult } from "@mobile/shared";
import type { BaselineReadiness } from "@/lib/api";
import { contributionSummaryFor } from "@/lib/readiness/model";
import { MobileButton } from "@mobile/components/mobile-foundation";

/**
 * What a submitted adult assessment counted toward and where the learner's
 * discovery stands (FD-1) — native twin of web ContributionNextSteps. Renders
 * only from the canonical readiness projection, which assessment-svc narrows
 * to the contributor's own rows; a failed read says so and offers a retry.
 */
export function ContributionNextSteps({
  learnerId,
  learnerName,
  role,
}: {
  learnerId: string;
  learnerName: string;
  role: string;
}) {
  const t = useTranslations("assessmentEcosystem.nextSteps");
  const readiness = useResult<BaselineReadiness>(() => api.getBaselineReadiness(learnerId), [learnerId]);
  const summary = readiness.status === "success" && readiness.data ? contributionSummaryFor(readiness.data, role) : null;
  return (
    <View style={s.box} testID="contribution-next-steps">
      <Text accessibilityRole="header" style={s.title}>{t("title")}</Text>
      {readiness.status === "loading" ? (
        <Text style={s.body}>{t("loading")}</Text>
      ) : !summary ? (
        <View accessibilityLiveRegion="polite">
          <Text style={s.body}>{t("unavailable")}</Text>
          <View style={{ marginTop: 8 }}>
            <MobileButton label={t("retry")} variant="outline" onPress={readiness.reload} testID="contribution-next-steps-retry" />
          </View>
        </View>
      ) : (
        <View accessibilityLiveRegion="polite" testID={`contribution-next-steps-${summary.state}`}>
          <Text style={s.body}>{t(`counted.${summary.counted}`, { name: learnerName })}</Text>
          <Text style={s.state}>{t(`state.${summary.state}`, { name: learnerName })}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  box: { alignSelf: "stretch", borderWidth: 1, borderColor: C.warmCardBorder, backgroundColor: C.card, borderRadius: RADIUS.panel, padding: 14, marginTop: 14 },
  title: { fontFamily: FONT.heading, fontSize: 16, color: C.warmInk },
  body: { fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 21, marginTop: 6, color: C.warmInk },
  state: { fontFamily: FONT.adultBold, fontSize: 14, lineHeight: 21, marginTop: 8, color: C.warmInk },
});
