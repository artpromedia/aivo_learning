import * as React from "react";
import { View, Image, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { MobileButton, MobileField, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { UnitNotice } from "@mobile/components/mobile-learner-auth-b";
import { minLengthFor, precheckPassword } from "@aivo/security/password-policy-shared";
import { useApp } from "@mobile/AppContext";
import type { InvitePreview } from "@mobile/auth";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";

const LOGO = require("@assets/aivo-logo-purple.png");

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
  const tBrand = useTranslations("mobileFoundation");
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
    <MobileThemeProvider tone="adult">
    <View style={s.wrap} testID="auth-invite-welcome">
      {/* The card IS the invitation chrome — the gate id stays visible on the
          identity branch (DDR-0001: "identity token → auth-invite-gate +
          auth-invite-welcome"); InviteGate has unmounted by now, so the id
          never co-renders twice. */}
      <View style={s.card} testID="auth-invite-gate">
        <Image source={LOGO} style={s.logo} resizeMode="contain" accessibilityRole="image" accessibilityLabel={tBrand("brand")} />
        <View style={s.secure}><Icon name="lock" size={16} color={C.muted} /><Text style={s.secureText}>{t("secure")}</Text></View>
        <Text style={s.title} accessibilityRole="header">{isGuardian ? t("titleGuardian") : t("titleStaff")}</Text>
        <Text style={s.sub}>
          {isGuardian
            ? (where ? t("guardianSubWhere", { where }) : t("guardianSub"))
            : (where ? t("staffSubWhere", { where, role: roleLabel }) : t("staffSub", { role: roleLabel }))}
        </Text>
        {invite?.email ? (
          <View style={s.emailBox}><Text style={s.emailText}>{t("signingInAs")} <Text style={s.emailStrong}>{invite.email}</Text></Text></View>
        ) : null}

        <MobileField label={t("createPassword")} value={password} onChangeText={setPassword} editable={!busy} secureTextEntry autoCapitalize="none" placeholder={t("minChars", { min: minLen })} accessibilityLabel={t("createPassword")} />
        <MobileField label={t("confirmPassword")} value={confirm} onChangeText={setConfirm} editable={!busy} secureTextEntry autoCapitalize="none" placeholder={t("reenter")} accessibilityLabel={t("confirmPassword")} />

        {error ? <UnitNotice tone="danger">{error}</UnitNotice> : null}

        <MobileButton onPress={() => void submit()} disabled={busy} loading={busy} label={busy ? t("settingUp") : isGuardian ? t("createAndStart") : t("createAccount")} />
        <MobileButton variant="outline" onPress={onBack} testID="auth-invite-back-to-sign-in" label={t("backToSignIn")} />
      </View>
    </View>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "center", alignItems: "center", padding: SPACE.lg, backgroundColor: C.bg },
  card: { width: "100%", maxWidth: 480, gap: SPACE.md, padding: SPACE.xl, borderRadius: RADIUS.panel, borderWidth: 1, borderColor: C.border, backgroundColor: C.card },
  logo: { width: 112, height: 36 },
  secure: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  secureText: { fontFamily: FONT.bodyBold, fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontSize: 26, color: C.ink },
  sub: { fontFamily: FONT.bodyMd, fontSize: 16, lineHeight: 24, color: C.muted },
  emailBox: { padding: SPACE.md, borderRadius: RADIUS.card, backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.border },
  emailText: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted },
  emailStrong: { fontFamily: FONT.bodyBold, color: C.ink },
});
