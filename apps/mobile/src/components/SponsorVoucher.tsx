import { useRef } from "react";
import { Pressable, View } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C } from "@mobile/theme";
import { useSponsorVoucher } from "@/lib/api/useSponsorVoucher";

export function SponsorVoucher({ learnerId, refresh, initialCode }: { learnerId: string; refresh: () => void; initialCode?: string }) {
  const t = useTranslations("familyVoucher");
  const initialVoucher = useRef(initialCode).current;
  const v = useSponsorVoucher(learnerId, refresh, initialVoucher);
  const disabled = v.busy || !v.code.trim() || (v.required && !v.attested);
  const message = v.receipt?.status === "redeemed" ? t("coverage", { name: v.receipt.sponsorName, tier: v.receipt.planId })
    : v.receipt?.status === "waitlisted" ? t("waitlist", { name: v.receipt.sponsorName, position: v.receipt.position })
    : v.failed ? t("failed") : "";
  return <View style={{ gap: 8, padding: 16 }}>
    <Text accessibilityRole="header">{t("title")}</Text>
    <Text>{t("privacyTitle")}</Text><Text>{t("privacy")}</Text>
    <TextInput testID="sponsor-voucher-code" accessibilityLabel={t("code")} placeholder={t("code")} autoCapitalize="characters" returnKeyType="done"
      editable={!v.busy && !v.receipt} defaultValue={initialVoucher} onChangeText={v.edit} clearButtonMode="while-editing" />
    {v.required && <Pressable testID="sponsor-voucher-attest" accessibilityRole="checkbox" accessibilityState={{ checked: v.attested }}
      disabled={v.busy} onPress={() => v.setAttested(!v.attested)}><Text>{v.prompt || t("attest")}</Text></Pressable>}
    {!v.receipt && <Pressable testID="sponsor-voucher-redeem" accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
      style={{ minHeight: 44, justifyContent: "center" }} onPress={v.redeem}><Text style={{ color: C.primary }}>{t("redeem")}</Text></Pressable>}
    {message && <Text accessibilityLiveRegion="polite">{message}</Text>}
  </View>;
}
