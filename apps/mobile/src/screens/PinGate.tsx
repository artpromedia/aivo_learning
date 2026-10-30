import * as React from "react";
import { View, Text, Pressable, Image, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { PinPad } from "@mobile/components/PinPad";

const CLOUD = require("@assets/cloud-coach.png");

/** Kid-safe PIN entry. The entered code is passed to onUnlock for real verification (identity-svc);
 *  errors (wrong/locked PIN) surface via the `error` prop.
 *
 *  Identity discipline (handoff §04.4): the CALLER decides which learner this
 *  gate belongs to and passes `learnerId`; the root carries it as the record
 *  attribute so a flow can prove WHICH child's gate opened — a gate addressed
 *  to a specific learner never falls back to roster order. `pin-gate-root` /
 *  `pin-gate-title` are additive; the historical auth-pin-* ids stay. */
export function PinGate({ name, learnerId, bg, img, onUnlock, error, onExit }: { name: string; learnerId: string; bg: string; img?: number; onUnlock: (pin: string) => void; error?: string; onExit: () => void }) {
  const t = useTranslations("mobile.pages.pinGate");
  return (
    <View style={s.wrap} testID="pin-gate-root" accessibilityValue={{ text: learnerId }}>
      <View style={s.top} testID="auth-pin-screen">
        <Pressable onPress={onExit} style={s.exit} testID="auth-pin-exit"><Text style={s.exitText}>←  {t("exitToParent")}</Text></Pressable>
        <View style={s.kidsafe}><Text style={s.kidsafeText}>🔒 {t("kidSafe")}</Text></View>
      </View>
      <View style={s.center}>
        <Image source={CLOUD} style={s.cloud} />
        <View style={s.hi}>
          {img ? <Image source={img} style={s.avatarImg} /> : <View style={[s.avatar, { backgroundColor: bg }]}><Text style={s.avatarText}>{name[0] ?? ""}</Text></View>}
          <Text style={s.hiText} testID="pin-gate-title" accessibilityRole="header">{t("hi", { name })}</Text>
        </View>
        <Text style={s.title}>{t("title")}</Text>
        <Text style={s.sub}>{t("sub")}</Text>
        <View style={{ height: 18 }} />
        <PinPad onComplete={onUnlock} />
        {error ? <Text style={s.error} accessibilityLiveRegion="polite" testID="auth-pin-error">{error}</Text> : null}
        <Text style={s.forgot}>{t("forgot")}<Text style={{ color: C.primary }}>{t("askGrownUp")}</Text></Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, padding: 18 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  exit: { backgroundColor: C.card, borderWidth: 1, borderColor: C.borderSoft, borderRadius: 9999, paddingHorizontal: 14, paddingVertical: 8 },
  exitText: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
  kidsafe: { flexDirection: "row", alignItems: "center" },
  kidsafeText: { fontWeight: "800", fontSize: 13, color: C.slateMuted },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  cloud: { width: 100, height: 100, resizeMode: "contain" },
  hi: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
  avatar: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  avatarImg: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.primaryWash3, resizeMode: "cover" },
  avatarText: { color: C.white, fontWeight: "800", fontSize: 13 },
  hiText: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink2 },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 28, color: C.ink, marginTop: 6 },
  sub: { fontSize: 14, color: C.muted, textAlign: "center", marginTop: 4, fontFamily: FONT.body },
  forgot: { fontSize: 13, color: C.muted, fontWeight: "700", marginTop: 22 },
  error: { color: C.dangerInk, fontWeight: "800", fontSize: 13.5, marginTop: 14, textAlign: "center" },
});
