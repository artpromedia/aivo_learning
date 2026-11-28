import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import type { FamilyOverviewNoticeWire } from "@/lib/api/iepCanonical";
import { useNoticeReceipt } from "@/lib/iep/useNoticeReceipt";

export function FamilyNoticeReceipt({ learnerId, notice, offline, reload }: {
  learnerId: string; notice: FamilyOverviewNoticeWire; offline: boolean; reload: () => void;
}) {
  const t = useTranslations("iep.familyNoticeReceipt");
  const receipt = useNoticeReceipt(learnerId, notice, reload, offline);
  if (!receipt.available) return null;
  return <View style={{ gap: 6 }}>
    {notice.issuedAt && <Text>{t("issuedDate", { date: notice.issuedAt.slice(0, 10) })}</Text>}
    <Text>{t("purpose")}</Text>
    {receipt.recorded ? <Text accessibilityLiveRegion="polite">{t("recorded")}</Text> :
      <Pressable accessibilityRole="button" disabled={receipt.disabled} accessibilityState={{ disabled: receipt.disabled }}
        style={{ paddingVertical: 12 }} onPress={receipt.acknowledge}><Text style={{ fontWeight: "bold" }}>{t(receipt.label)}</Text></Pressable>}
    {receipt.failed && <Text accessibilityRole="alert">{t("error")}</Text>}
  </View>;
}
