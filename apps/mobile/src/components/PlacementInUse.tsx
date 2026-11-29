import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { placementConsentFacts, placementNoticeLines, type PlacementNoticeLine } from "@/lib/placement/placement-in-use";

/**
 * E2E-11: on a placement suggestion nobody has answered, say which level
 * lessons use meanwhile, that it is provisional, what is proposed, and where
 * the reminders stand. The lines and their wording come from the same module
 * and the same messages as the web card (apps/web PlacementInUseNotice).
 *
 * Renders nothing when the payload carries no placement facts. It never
 * guesses a level.
 */
export function PlacementInUse({ recommendation }: { recommendation: { id: string; placementConsent?: unknown } }) {
  const t = useTranslations("difficultyReview");
  const lines = placementNoticeLines(placementConsentFacts(recommendation));
  if (lines.length === 0) return null;
  // Dates are formatted by the message itself ({date, date, medium}) in the viewer's locale.
  const text = (line: PlacementNoticeLine) =>
    t(line.key, { ...(line.values ?? {}), ...(line.date ? { date: new Date(line.date) } : {}) });
  return (
    <View testID={`placement-in-use-${recommendation.id}`} style={s.box}>
      {lines.map((line) => (
        <Text key={line.id} testID={`placement-in-use-${line.id}`} style={line.id === "inUse" ? s.level : s.line}>
          {text(line)}
        </Text>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  box: { padding: 12, gap: 4, borderWidth: 1, borderColor: C.border, borderRadius: 8, backgroundColor: C.card },
  level: { fontFamily: FONT.heading, fontSize: 15, lineHeight: 22, color: C.ink },
  line: { fontFamily: FONT.body, fontSize: 14, lineHeight: 21, color: C.ink },
});
