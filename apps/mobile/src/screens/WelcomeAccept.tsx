import * as React from "react";
import { View, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT_CTA, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { minLengthFor, precheckPassword } from "@aivo/security/password-policy-shared";
import { useApp } from "@mobile/AppContext";
import type { InvitePreview } from "@mobile/auth";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";

/**
 * Password-based invite acceptance for NEW accounts (district/school/sponsor staff
 * and school/NGO-provisioned guardians) — the mobile equivalent of the web
 * WelcomeAcceptForm. Creates/activates the account from the token + a chosen
 * password (no prior sign-in); a guardian is then routed into onboarding for
 * their child, staff to their role home (handled in AppContext.acceptPasswordInvite).
 */
export function WelcomeAccept({ token, invite, onBack }: { token: string; invite: InvitePreview | null; onBack: () => void }) {
  const t = useTranslations("mobile.pages.welcomeAccept");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const { acceptPasswordInvite } = useApp();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const ROLE_LABEL: Record<string, string> = {
    PARENT: t("roleParent"), DISTRICT_ADMIN: t("roleDistrictAdmin"),
    SCHOOL_ADMIN: t("roleSchoolAdmin"), SPED_LEAD: t("roleSpedLead"), TEACHER: t("roleTeacher"),
    THERAPIST: t("roleTherapist"), CAREGIVER: t("roleCaregiver"),
    NONPROFIT_ADMIN: t("roleNonprofitAdmin"), FOUNDATION_ADMIN: t("roleFoundationAdmin"),
  };

  const isGuardian = (invite?.role ?? "").toUpperCase() === "PARENT";
  const where = invite?.schoolName || invite?.districtName;
  const roleLabel = ROLE_LABEL[(invite?.role ?? "").toUpperCase()] ?? (invite?.role ?? "").toLowerCase();

  // Staff invites can carry internal roles with the longer 14-char minimum;
  // minLengthFor resolves the right threshold from the invite's role.
  const minLen = minLengthFor((invite?.role ?? "").toUpperCase());

  const submit = async () => {
    if (busy) return;
    const pre = precheckPassword(password, {
      role: (invite?.role ?? "").toUpperCase(),
      email: invite?.email,
      name: invite?.name,
    });
    if (!pre.ok) {
      setError(passwordPolicyMessage(tPolicy, pre.reasons, minLen) ?? t("pwTooShort", { min: minLen }));
      return;
    }
    if (password !== confirm) { setError(t("pwMismatch")); return; }
    setBusy(true);
    setError(null);
    const r = await acceptPasswordInvite(token, password);
    setBusy(false);
    if (!r.ok) setError(r.message);
    // On success AppContext flips authRole + routes; this screen unmounts.
  };

  return (
    <View style={s.wrap} testID="auth-invite-welcome">
      {/* The card IS the invitation chrome — the gate id stays visible on the
          identity branch (DDR-0001: "identity token → auth-invite-gate +
          auth-invite-welcome"); InviteGate has unmounted by now, so the id
          never co-renders twice. */}
      <View style={s.card} testID="auth-invite-gate">
        <View style={s.secure}><Icon name="lock" size={13} color={C.slateMuted} /><Text style={s.secureText}>{t("secure")}</Text></View>
        <Text style={s.title}>{isGuardian ? t("titleGuardian") : t("titleStaff")}</Text>
        <Text style={s.sub}>
          {isGuardian
            ? (where ? t("guardianSubWhere", { where }) : t("guardianSub"))
            : (where ? t("staffSubWhere", { where, role: roleLabel }) : t("staffSub", { role: roleLabel }))}
        </Text>
        {invite?.email ? (
          <View style={s.emailBox}><Text style={s.emailText}>{t("signingInAs")} <Text style={{ fontWeight: "800", color: C.slateInk }}>{invite.email}</Text></Text></View>
        ) : null}

        <Text style={s.label}>{t("createPassword")}</Text>
        <TextInput value={password} onChangeText={setPassword} editable={!busy} secureTextEntry autoCapitalize="none" placeholder={t("minChars", { min: minLen })} placeholderTextColor={C.slateMuted} accessibilityLabel={t("createPassword")} style={s.input} />
        <Text style={[s.label, { marginTop: 12 }]}>{t("confirmPassword")}</Text>
        <TextInput value={confirm} onChangeText={setConfirm} editable={!busy} secureTextEntry autoCapitalize="none" placeholder={t("reenter")} placeholderTextColor={C.slateMuted} accessibilityLabel={t("confirmPassword")} style={s.input} />

        {error ? <View style={s.errBox} accessibilityLiveRegion="polite"><Text style={s.errText}>{error}</Text></View> : null}

        <Pressable onPress={submit} disabled={busy} accessibilityRole="button" style={[s.cta, shadowPurple(10), busy && { opacity: 0.7 }]}>
          <LinearGradient colors={GRADIENT_CTA} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.ctaGrad}>
            <Text style={s.ctaText}>{busy ? t("settingUp") : isGuardian ? t("createAndStart") : t("createAccount")}</Text>
          </LinearGradient>
        </Pressable>
        <Pressable onPress={onBack} accessibilityRole="button" testID="auth-invite-back-to-sign-in" style={s.back}><Text style={s.backText}>{t("backToSignIn")}</Text></Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "center", padding: 18 },
  card: { backgroundColor: C.card, borderRadius: RADIUS.card, padding: 22, ...shadow(10) },
  secure: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  secureText: { fontWeight: "800", fontSize: 12.5, color: C.slateMuted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.slateInk },
  sub: { fontSize: 14, color: C.slateMuted, marginTop: 8, lineHeight: 20, fontFamily: FONT.adultRegular },
  emailBox: { backgroundColor: C.slateSurface, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 10, marginTop: 14 },
  emailText: { fontSize: 13, color: C.slateMuted },
  label: { fontWeight: "800", fontSize: 13, color: C.slateInk2, marginTop: 16, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 15, color: C.slateInk },
  errBox: { backgroundColor: C.dangerWash, borderWidth: 1, borderColor: C.dangerBorderSoft, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginTop: 14 },
  errText: { color: C.dangerInkBrick, fontWeight: "800", fontSize: 13.5 },
  cta: { borderRadius: RADIUS.lg, overflow: "hidden", marginTop: 20 },
  ctaGrad: { height: 54, alignItems: "center", justifyContent: "center" },
  ctaText: { color: C.white, fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5 },
  back: { alignItems: "center", padding: 14 },
  backText: { fontWeight: "800", fontSize: 14, color: C.slateMuted },
});
