import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { api, useResult } from "@mobile/shared";
import type { BaselineReadiness } from "@/lib/api";
import { getAdultNextAction, type AdultNextActionV1 } from "@/lib/api/onboarding-projection";
import { contributionSummaryFor } from "@/lib/readiness/model";
import { MobileButton } from "@mobile/components/mobile-foundation";

/**
 * What a submitted adult assessment counted toward and where the learner's
 * discovery stands (FD-1) — native twin of web ContributionNextSteps. Renders
 * only from two canonical reads that assessment-svc narrows to the
 * contributor's own rows: the readiness projection and the adult's next
 * action. The next action decides for a requirement addressed to a whole role
 * ("any teacher"), which has no member row in readiness until a submission is
 * confirmed. A failed read says so and offers a retry; the panel never guesses.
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
  const nextAction = useResult<AdultNextActionV1>(() => getAdultNextAction(learnerId), [learnerId]);
  const obligations = nextAction.status === "success" && nextAction.data ? nextAction.data.obligations : null;
  const read = readiness.status === "success" && readiness.data ? contributionSummaryFor(readiness.data, role, obligations) : null;
  // Without the next action, "no row of your own" cannot be told apart from a
  // role-wide requirement that is this adult's: show unavailable, not a guess.
  const summary = read && !(obligations === null && read.counted === "context_only") ? read : null;
  const reload = () => {
    readiness.reload();
    nextAction.reload();
  };
  return (
    <View style={s.box} testID="contribution-next-steps">
      <Text accessibilityRole="header" style={s.title}>{t("title")}</Text>
      {readiness.status === "loading" || nextAction.status === "loading" ? (
        <Text style={s.body}>{t("loading")}</Text>
      ) : !summary ? (
        <View accessibilityLiveRegion="polite">
          <Text style={s.body}>{t("unavailable")}</Text>
          <View style={{ marginTop: 8 }}>
            <MobileButton label={t("retry")} variant="outline" onPress={reload} testID="contribution-next-steps-retry" />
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
