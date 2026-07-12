import * as React from "react";
import { View, Text, Pressable, Image, ScrollView, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { PendingInvite, Role } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { Icon } from "@mobile/icons";

const CLOUD = require("@assets/cloud-coach.png");

const ROLE_LABEL: Record<PendingInvite["role"], string> = {
  teacher: "Teacher",
  caregiver: "Caregiver",
  therapist: "Therapist",
};

const ROLE_PERMS: Record<PendingInvite["role"], string[]> = {
  teacher: ["Progress & mastery for this learner", "IEP goals and reviews", "Messages with the family"],
  therapist: ["Therapy goals & sessions", "Progress evidence", "Messages with the family"],
  caregiver: ["Learner progress to cheer on", "Calendar & reminders", "Messages with the family"],
};

/**
 * Care-team invitation acceptance (AcceptInvite.dc.html). Accepting signs in as the
 * invited role and hands off to the shared assessment for the child, so the
 * teacher / caregiver / therapist provides the SAME instrument the parent did.
 *
 * Real Track-2 flow: family-svc returns the PENDING invitations addressed to the
 * signed-in user's verified email via /api/family/collaboration/pending-invites.
 * Accept and Decline are both real, audited server mutations, scoped to exactly
 * one invitation: the deep link's single-use `token` when present, otherwise the
 * (role, learner) of the invitation shown on screen — never "all pending".
 */
export function AcceptInvite({ token, onAccept, onCancel }: { token?: string; onAccept: (role: Role, learner: { id: string; name: string }) => void; onCancel: () => void }) {
  const r = useData<PendingInvite[]>(() => api.listPendingInvites(), [], []);
  const invites = r.data ?? [];
  const [idx, setIdx] = React.useState(0);
  const v = invites[idx];

  React.useEffect(() => { if (idx >= invites.length) setIdx(0); }, [invites.length, idx]);

  const [busy, setBusy] = React.useState<"accept" | "decline" | null>(null);
  const [acceptErr, setAcceptErr] = React.useState<string | null>(null);
  const onAcceptPress = async () => {
    if (!v || busy) return;
    setBusy("accept");
    setAcceptErr(null);
    // Inspect the Result — a failed accept (expired invite, family-svc error)
    // must NOT hand the user into the learner flow as if they joined the team.
    const res = await api.acceptInvite(token, { role: v.role, learnerId: v.learnerId });
    setBusy(null);
    if (res.status !== "success" || (res.data?.accepted.length ?? 0) === 0) {
      setAcceptErr("We couldn't accept this invitation. It may have expired — please ask for a new one.");
      return;
    }
    onAccept(v.role, { id: v.learnerId, name: `Learner ${v.learnerId.slice(0, 6)}` });
  };

  // Decline is a real server mutation (family-svc flips the row to DECLINED and
  // notifies the inviting parent) — never a silent local dismissal.
  const onDeclinePress = async () => {
    if (!v || busy) return;
    setBusy("decline");
    setAcceptErr(null);
    const res = await api.declineInvite(token, { role: v.role, learnerId: v.learnerId });
    setBusy(null);
    if (res.status !== "success") {
      setAcceptErr("We couldn't decline this invitation right now — check your connection and try again.");
      return;
    }
    onCancel();
  };

  return (
    <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
      <View style={s.top}>
        <Text style={s.brand}>AIVO Learning</Text>
        <View style={s.secure}><Icon name="lock" size={13} color={C.slateMuted} /><Text style={s.secureText}>Secure invitation</Text></View>
      </View>

      <View style={s.card}>
        <Image source={CLOUD} style={s.cloud} />
        {r.status === "loading" ? (
          <View style={{ paddingVertical: 24 }}>
            <ActivityIndicator color={C.primary} />
            <Text style={[s.sub, { marginTop: 10 }]}>Looking up your invitation…</Text>
          </View>
        ) : r.status === "error" ? (
          <>
            <Text style={s.title}>We couldn't load your invitation</Text>
            <Text style={s.sub}>Please check your connection and try again.</Text>
            <Pressable onPress={onCancel} style={s.decline}><Text style={s.declineText}>Back to sign-in</Text></Pressable>
          </>
        ) : !v ? (
          <>
            <Text style={s.title}>No pending invitations</Text>
            <Text style={s.sub}>Once a parent or teacher invites you, it'll show up here. Make sure you're signed in with the email address they used.</Text>
            <Pressable onPress={onCancel} style={s.decline}><Text style={s.declineText}>Back to sign-in</Text></Pressable>
          </>
        ) : (
          <>
            <View style={s.pill}><Icon name="students" size={13} color={C.teal} /><Text style={s.pillText}>You're invited as {ROLE_LABEL[v.role]}</Text></View>
            <Text style={s.title}>Join the care team</Text>
            <Text style={s.sub}>You've been invited to support a learner. Accept to provide a quick baseline so the team has a shared starting point.</Text>

            <View style={s.seeBox}>
              <Text style={s.seeHead}>WHAT YOU'LL BE ABLE TO SEE</Text>
              {ROLE_PERMS[v.role].map((line) => (
                <View key={line} style={s.seeRow}>
                  <Icon name="check" size={15} color={C.teal} strokeWidth={2.6} />
                  <Text style={s.seeText}>{line}</Text>
                </View>
              ))}
            </View>

            <View style={s.emailBox}>
              <View style={s.emailIcon}><Icon name="mail" size={15} color={C.primary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.email}>Invited as {ROLE_LABEL[v.role]}</Text>
                <Text style={s.expiry}>{v.invitedAt ? `Invitation sent ${new Date(v.invitedAt).toLocaleDateString()}` : "Pending invitation"}</Text>
              </View>
            </View>

            {acceptErr && <Text style={s.acceptErr} accessibilityLiveRegion="polite">{acceptErr}</Text>}
            <Pressable onPress={onAcceptPress} disabled={busy !== null} accessibilityRole="button" accessibilityState={{ busy: busy === "accept" }} style={[s.cta, shadowPurple(10), busy && { opacity: 0.7 }]}>
              <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
                <Text style={s.ctaText}>{busy === "accept" ? "Accepting…" : "Accept & provide assessment"}</Text>
              </LinearGradient>
            </Pressable>
            <Pressable onPress={onDeclinePress} disabled={busy !== null} accessibilityRole="button" accessibilityState={{ busy: busy === "decline" }} style={s.decline}>
              <Text style={s.declineText}>{busy === "decline" ? "Declining…" : "Decline invitation"}</Text>
            </Pressable>

            <View style={s.note}>
              <Icon name="shield" size={13} color={C.slateMuted} />
              <Text style={s.noteText}>The inviting family controls your access and can change or remove it anytime. You'll only ever see what they share.</Text>
            </View>
          </>
        )}
      </View>

      {invites.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
          {invites.map((iv, i) => (
            <Pressable key={`${iv.role}-${iv.learnerId}`} onPress={() => setIdx(i)} style={[s.tab, idx === i && s.tabActive]}>
              <Text style={[s.tabText, idx === i && s.tabTextActive]}>{ROLE_LABEL[iv.role]}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1, padding: 18, paddingBottom: 30 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  brand: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 18, color: C.primary },
  secure: { flexDirection: "row", alignItems: "center", gap: 6 },
  secureText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 22, alignItems: "center", ...shadow(10) },
  cloud: { width: 88, height: 88, resizeMode: "contain", marginBottom: 6 },
  pill: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.tealWash, borderRadius: RADIUS.pill, paddingHorizontal: 12, paddingVertical: 6, marginBottom: 12 },
  pillText: { fontWeight: "800", fontSize: 12.5, color: C.teal },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.slateInk, textAlign: "center" },
  sub: { fontSize: 14, color: C.slateMuted, textAlign: "center", marginTop: 8, lineHeight: 20, fontFamily: FONT.body },
  seeBox: { alignSelf: "stretch", backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 16, marginTop: 18 },
  seeHead: { fontWeight: "800", fontSize: 11, color: C.slateMutedLight, letterSpacing: 0.8, marginBottom: 11 },
  seeRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  seeText: { fontSize: 14, color: C.slateInk2, fontWeight: "700" },
  emailBox: { alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 13, marginTop: 12 },
  emailIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  email: { fontWeight: "800", fontSize: 13.5, color: C.slateInk },
  expiry: { fontSize: 12, color: C.slateMuted, marginTop: 1 },
  cta: { alignSelf: "stretch", borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 20 },
  ctaGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5 },
  decline: { alignItems: "center", padding: 14 },
  declineText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
  acceptErr: { color: "#DC2626", fontSize: 13, textAlign: "center", marginBottom: 8 },
  note: { flexDirection: "row", gap: 9, marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.slateBorderSoft },
  noteText: { flex: 1, fontSize: 12, color: C.slateMuted, lineHeight: 17 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.pill, backgroundColor: "#fff", borderWidth: 1, borderColor: C.slateBorder },
  tabActive: { backgroundColor: C.primary, borderColor: C.primary },
  tabText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  tabTextActive: { color: "#fff" },
});
