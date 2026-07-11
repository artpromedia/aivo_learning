import * as React from "react";
import { View, Text, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, ROLE_BADGE } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Invite, Role } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { Bob } from "@mobile/components/Bob";
import { DataState } from "@mobile/components/StateKit";
import { HeadingText } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

/**
 * Invitation accept flow — wired to getInvite + respondToInvite (landing → done). Responsive:
 * a bottom sheet on phone, a centered modal on tablet (per MobileApp vs MobileAppTablet).
 */
export function InviteSheet({ role, open, onClose, tablet }: { role: Role; open: boolean; onClose: () => void; tablet?: boolean }) {
  const t = useTranslations("mobile.invite");
  const tr = useTranslations(`mobile.invite.roles.${role}`);
  const badge = ROLE_BADGE[role];
  const [done, setDone] = React.useState(false);
  const [acceptErr, setAcceptErr] = React.useState<string | null>(null);
  const r = useData<Invite | null>(() => api.getInvite("invite-demo"), [open], null);
  const perms = tr.raw<string[]>("perms") || [];

  React.useEffect(() => { if (!open) { setDone(false); setAcceptErr(null); } }, [open]);

  // Real Track-2 accept: family-svc matches the signed-in user's PENDING invites by email
  // (the bearer token carries it) and flips them to ACCEPTED. A failed accept (expired
  // invite, family-svc unreachable) must NOT show the "you're on the team" state.
  const accept = async () => {
    setAcceptErr(null);
    const res = await api.acceptInvite();
    if (res.status !== "success") { setAcceptErr(res.error?.message ?? t("acceptError")); return; }
    setDone(true);
  };

  const primaryBtn = (label: string, onPress: () => void) => (
    <Pressable onPress={onPress} style={{ borderRadius: RADIUS.md, overflow: "hidden", marginBottom: 9 }}>
      <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.primary}>
        <Text style={s.primaryText}>{label}</Text>
      </LinearGradient>
    </Pressable>
  );

  const inner = done ? (
    <View style={{ alignItems: "center", paddingVertical: 8 }}>
      <View style={s.doneCircle}><Icon name="check" size={32} color="#10B981" strokeWidth={2.4} /></View>
      <HeadingText style={{ fontSize: 21, marginBottom: 6 }}>{t("doneTitle")}</HeadingText>
      <Text style={s.center}>{t("doneBody")}</Text>
      <View style={{ width: "100%", marginTop: 18 }}>{primaryBtn(t("goDashboard"), onClose)}</View>
    </View>
  ) : (
    <DataState<Invite | null> r={r} isEmpty={() => false}>
      {() => (
        <View>
          <View style={{ alignItems: "center" }}>
            <Bob source={CLOUD} size={tablet ? 100 : 84} />
            <View style={[s.roleChip, { backgroundColor: badge.bg }]}>
              <Text style={{ color: badge.color, fontSize: 11.5, fontWeight: "800" }}>{t("invitedAs", { role: tr("roleLabel") })}</Text>
            </View>
          </View>
          <HeadingText style={{ fontSize: tablet ? 23 : 20, textAlign: "center", marginBottom: 6, lineHeight: 28 }}>{tr("title")}</HeadingText>
          <Text style={[s.center, { marginBottom: 16 }]}>{tr("blurb")}</Text>
          <View style={s.permBox}>
            <Text style={s.permHead}>{t("willSee")}</Text>
            {perms.map((p, i) => (
              <View key={i} style={s.permRow}>
                <View style={s.permCheck}><Icon name="check" size={13} color="#10B981" strokeWidth={2.6} /></View>
                <Text style={{ fontSize: 13, color: C.ink2, fontWeight: "600" }}>{p}</Text>
              </View>
            ))}
          </View>
          {acceptErr ? (
            <View style={s.errBanner} accessibilityLiveRegion="polite"><Text style={s.errBannerText}>{acceptErr}</Text></View>
          ) : null}
          {primaryBtn(t("accept"), accept)}
          <Pressable onPress={onClose} style={s.decline}><Text style={{ color: C.muted, fontWeight: "800", fontSize: 14 }}>{t("decline")}</Text></Pressable>
        </View>
      )}
    </DataState>
  );

  if (tablet) {
    return (
      <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
        <Pressable style={s.centerScrim} onPress={onClose}>
          {/* Center card absorbs the press so taps inside don't trigger the scrim's close. */}
          <Pressable style={s.centerCard} onPress={undefined}>
            <ScrollView showsVerticalScrollIndicator={false}>{inner}</ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    );
  }

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.grabber} />
        <ScrollView showsVerticalScrollIndicator={false}>{inner}</ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(28,23,51,0.45)" },
  centerScrim: { flex: 1, backgroundColor: "rgba(28,23,51,0.45)", alignItems: "center", justifyContent: "center", padding: 30 },
  centerCard: { width: 480, maxWidth: "100%", maxHeight: "90%", backgroundColor: "#fff", borderRadius: RADIUS.xxl, padding: 30 },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "88%", backgroundColor: "#fff", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 30 },
  grabber: { width: 42, height: 5, borderRadius: 9999, backgroundColor: "#E0DAEE", alignSelf: "center", marginBottom: 14 },
  center: { fontSize: 13.5, color: C.muted2, textAlign: "center", lineHeight: 20 },
  roleChip: { borderRadius: 9999, paddingHorizontal: 12, paddingVertical: 5, marginBottom: 10 },
  permBox: { backgroundColor: "#FAF8FE", borderWidth: 1, borderColor: "#ECE7F6", borderRadius: RADIUS.md, padding: 14, marginBottom: 16 },
  permHead: { fontSize: 10.5, fontWeight: "800", letterSpacing: 0.5, textTransform: "uppercase", color: "#A8A0BC", marginBottom: 8 },
  permRow: { flexDirection: "row", alignItems: "center", gap: 9, paddingVertical: 5 },
  permCheck: { width: 22, height: 22, borderRadius: 7, backgroundColor: "#ECFDF5", alignItems: "center", justifyContent: "center" },
  primary: { padding: 15, alignItems: "center" },
  primaryText: { color: "#fff", fontFamily: FONT.heading, fontWeight: "600", fontSize: 16 },
  decline: { padding: 12, alignItems: "center" },
  doneCircle: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#ECFDF5", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  errBanner: { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FECACA", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 10 },
  errBannerText: { color: "#B91C1C", fontWeight: "800", fontSize: 13 },
});
