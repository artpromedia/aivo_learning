import * as React from "react";
import { View } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { Card } from "@mobile/components/ui";
import { C, FONT } from "@mobile/theme";
import type { RepresentationExplanation } from "@/lib/api/explanations";

export function RepresentationExplanationPanel({ value }: { value: RepresentationExplanation | null }) {
  const t = useTranslations("redteamD01.representationExplanation");
  const kinds = useTranslations("redteamD01.representation");
  const kindLabels: Record<string, string> = { nature_example: kinds("nature"), plain_example: kinds("plain"), another_example: kinds("another"), simplify_words: kinds("simplifyWords"), show_me: kinds("show"), read_aloud: kinds("read"), break: kinds("break") };
  const text = { fontFamily: FONT.adult, fontSize: 14, color: C.ink };
  return <Card style={{ padding: 16, gap: 8 }}>
    <Text accessibilityRole="header" style={{ ...text, fontFamily: FONT.adultBold }}>{t("title")}</Text>
    {!value ? <Text style={text}>{t("unavailable")}</Text> : <View style={{ gap: 8 }}>
      <Text style={text}>{t("reportAsOf")}: {value.asOf}</Text>
      <Text style={text}>{t("profileFreshness")}: {t(value.profileFreshness.status)} · {t("profileAsOf")}: {value.profileFreshness.asOf ?? t("unknown")}</Text>
      {value.deliveries.length === 0 ? <Text style={text}>{t("empty")}</Text> : value.deliveries.map((delivery, index) => <View key={`${delivery.requestId}:${index}`} style={{ gap: 4 }}>
        <Text style={{ ...text, fontFamily: FONT.adultBold }}>{delivery.objectiveLabel} — {Object.prototype.hasOwnProperty.call(kindLabels, delivery.kind) ? kindLabels[delivery.kind] : delivery.kind}</Text>
        <Text style={text}>{t(delivery.status)} · {t("requestedBy")}: {t(delivery.requestedBy)}</Text>
        {delivery.deliveredAt ? <Text style={text}>{t("deliveredAt")}: {delivery.deliveredAt}</Text> : null}
        {delivery.failureCode ? <Text style={text}>{t("failureCode")}: {delivery.failureCode}</Text> : null}
        {delivery.reasons.length ? <Text style={text}>{t("reasons")}:</Text> : null}
        {delivery.reasons.map((reason, i) => <Text key={`${reason.code}:${i}`} style={text}>{reason.label}</Text>)}
      </View>)}
      {value.missingEvidence.length ? <Text style={text}>{t("missingEvidence")}:</Text> : null}
      {value.missingEvidence.map((item, i) => <Text key={`${item.code}:${i}`} style={text}>{item.label}</Text>)}
    </View>}
  </Card>;
}
