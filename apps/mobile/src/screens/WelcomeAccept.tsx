import * as React from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import type { InvitePreview } from "@mobile/auth";
import { Icon } from "@mobile/icons";

const ROLE_LABEL: Record<string, string> = {
  PARENT: "parent / guardian", DISTRICT_ADMIN: "district administrator",
  SCHOOL_ADMIN: "school administrator", SPED_LEAD: "SPED lead", TEACHER: "teacher",
  THERAPIST: "therapist", CAREGIVER: "caregiver",
  NONPROFIT_ADMIN: "nonprofit administrator", FOUNDATION_ADMIN: "foundation administrator",
};

/**
 * Password-based invite acceptance for NEW accounts (district/school/sponsor staff
 * and school/NGO-provisioned guardians) — the mobile equivalent of the web
 * WelcomeAcceptForm. Creates/activates the account from the token + a chosen
 * password (no prior sign-in); a guardian is then routed into onboarding for
 * their child, staff to their role home (handled in AppContext.acceptPasswordInvite).
 */
export function WelcomeAccept({ token, invite, onBack }: { token: string; invite: InvitePreview | null; onBack: () => void }) {
  const { acceptPasswordInvite } = useApp();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isGuardian = (invite?.role ?? "").toUpperCase() === "PARENT";
  const where = invite?.schoolName || invite?.districtName;
  const roleLabel = ROLE_LABEL[(invite?.role ?? "").toUpperCase()] ?? (invite?.role ?? "").toLowerCase();

  const submit = async () => {
    if (busy) return;
    if (password.length < 8) { setError("Choose a password with at least 8 characters."); return; }
    if (password !== confirm) { setError("The two passwords don't match."); return; }
    setBusy(true);
    setError(null);
    const r = await acceptPasswordInvite(token, password);
    setBusy(false);
    if (!r.ok) setError(r.message);
    // On success AppContext flips authRole + routes; this screen unmounts.
  };

  return (
    <View style={s.wrap}>
      <View style={s.card}>
        <View style={s.secure}><Icon name="lock" size={13} color={C.slateMuted} /><Text style={s.secureText}>Secure invitation</Text></View>
        <Text style={s.title}>{isGuardian ? "Welcome to AIVO Learning" : "Set up your account"}</Text>
        <Text style={s.sub}>
          {isGuardian
            ? `You've been invited to set up your child's learning${where ? ` by ${where}` : ""}. Create a password, then we'll walk you through a short assessment.`
            : `You're joining${where ? ` ${where}` : ""} as a ${roleLabel}. Choose a password to finish setting up your account.`}
        </Text>
        {invite?.email ? (
          <View style={s.emailBox}><Text style={s.emailText}>Signing in as <Text style={{ fontWeight: "800", color: C.slateInk }}>{invite.email}</Text></Text></View>
        ) : null}

        <Text style={s.label}>Create a password</Text>
        <TextInput value={password} onChangeText={setPassword} editable={!busy} secureTextEntry autoCapitalize="none" placeholder="At least 8 characters" placeholderTextColor={C.slateMuted} accessibilityLabel="Create a password" style={s.input} />
        <Text style={[s.label, { marginTop: 12 }]}>Confirm password</Text>
        <TextInput value={confirm} onChangeText={setConfirm} editable={!busy} secureTextEntry autoCapitalize="none" placeholder="Re-enter password" placeholderTextColor={C.slateMuted} accessibilityLabel="Confirm password" style={s.input} />

        {error ? <View style={s.errBox} accessibilityLiveRegion="polite"><Text style={s.errText}>{error}</Text></View> : null}

        <Pressable onPress={submit} disabled={busy} accessibilityRole="button" style={[s.cta, shadowPurple(10), busy && { opacity: 0.7 }]}>
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
            <Text style={s.ctaText}>{busy ? "Setting up…" : isGuardian ? "Create account & start" : "Create account"}</Text>
          </LinearGradient>
        </Pressable>
        <Pressable onPress={onBack} accessibilityRole="button" style={s.back}><Text style={s.backText}>Back to sign-in</Text></Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "center", padding: 18 },
  card: { backgroundColor: "#fff", borderRadius: RADIUS.card, padding: 22, ...shadow(10) },
  secure: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  secureText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 8, lineHeight: 20, fontFamily: FONT.body },
  emailBox: { backgroundColor: C.slateSurface, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10, marginTop: 14 },
  emailText: { fontSize: 13, color: C.slateMuted },
  label: { fontWeight: "800", fontSize: 13, color: C.slateInk2, marginTop: 16, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 15, color: C.slateInk },
  errBox: { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#F6CDCD", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  errText: { color: "#B42318", fontWeight: "800", fontSize: 13.5 },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 20 },
  ctaGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5 },
  back: { alignItems: "center", padding: 14 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
});
