import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { useData } from "@mobile/useData";
import { api } from "@mobile/shared";
import type { BaselineReadiness } from "@/lib/api";
import { learnerDiscoveryReady } from "@/lib/readiness/model";
import { speak } from "@mobile/speak";
import { Icon } from "@mobile/icons";
import { MobileButton } from "@mobile/components/mobile-foundation";

/**
 * Learner home "Discovery is ready" card (FD-1) — the native twin of web
 * DiscoveryReadyCard. Calm and read-aloud; it renders only when the canonical
 * readiness projection says discovery can start and isn't finished, and
 * fails closed (renders nothing) on any read failure or an older projection.
 */
export function DiscoveryReadyCard({ learnerId, onStart }: { learnerId: string; onStart: () => void }) {
  const t = useTranslations("learner.discoveryReady");
  const readiness = useData<BaselineReadiness | null>(() => api.getBaselineReadiness(learnerId), [learnerId], null);
  if (readiness.status !== "success" || !learnerDiscoveryReady(readiness.data)) return null;
  const spoken = `${t("title")}. ${t("body")}`;
  return (
    <View style={s.card} testID="learner-discovery-ready">
      <View style={s.row}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text accessibilityRole="header" style={s.title}>{t("title")}</Text>
          <Text style={s.body}>{t("body")}</Text>
        </View>
        <Pressable
          onPress={() => speak(spoken)}
          accessibilityRole="button"
          accessibilityLabel={t("readAloud")}
          style={s.readAloud}
        >
          <Icon name="mic" size={22} color={C.actionBg} />
        </Pressable>
      </View>
      <View style={{ marginTop: 12 }}>
        <MobileButton label={t("cta")} onPress={onStart} testID="learner-discovery-ready-cta" />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.warmCardBorder, borderRadius: RADIUS.panel, padding: 18 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  title: { fontFamily: FONT.heading, fontSize: 20, lineHeight: 26, color: C.warmInk },
  body: { fontFamily: FONT.adultRegular, fontSize: 16, lineHeight: 24, marginTop: 4, color: C.warmInk },
  readAloud: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: C.warmCardBorder,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.card,
  },
});
