import { AccessSurface, access } from "@mobile/components/auth/accessStyles";
import { AccessPasswordField } from "@mobile/components/auth/AccessPasswordField";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import * as React from "react";
import { View, Image, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { MobileButton, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { UnitNotice } from "@mobile/components/mobile-learner-auth-b";
import { minLengthFor, precheckPassword } from "@aivo/security/password-policy-shared";
import { useApp } from "@mobile/AppContext";
import { acceptFailureState } from "@mobile/inviteResolution";
import type { InvitePreview } from "@mobile/auth";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";

const LOGO = require("@assets/aivo-logo-purple.png");

/**
 * Password-based invite acceptance for NEW accounts (district/school/sponsor staff
 * and school/NGO-provisioned guardians) — the mobile equivalent of the web
 * WelcomeAcceptForm. Creates/activates the account from the token + a chosen
 * password. Guardians then review their existing access, and staff open their
 * role home (handled in AppContext.acceptPasswordInvite).
 */
export function WelcomeAccept({ token, invite, onBack }: { token: string; invite: InvitePreview | null; onBack: () => void }) {
  const t = useTranslations("mobile.pages.welcomeAccept");
  const tPolicy = useTranslations("auth.passwordPolicy");
  const tBrand = useTranslations("mobileFoundation");
  const gate = useTranslations("mobile.pages.inviteGate");
  const { acceptPasswordInvite } = useApp();
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [signInRequired, setSignInRequired] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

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
    if (!r.ok) {
      // The password endpoint returns identity's error code as the message.
      if (acceptFailureState({ status: r.status, code: r.message }) === "sign_in_required") {
        setPassword("");
        setConfirm("");
        setSignInRequired(true);
      } else setError(r.message);
    }
    // On success AppContext flips authRole + routes; this screen unmounts.
  };

  return (
    <MobileThemeProvider tone="adult">
    <AccessSurface.Provider value>
    <KeyboardAwareScrollView keyboardShouldPersistTaps="handled" bottomOffset={24} contentContainerStyle={access.scroll} testID="auth-invite-welcome">
      {/* The card IS the invitation chrome — the gate id stays visible on the
          identity branch (DDR-0001: "identity token → auth-invite-gate +
          auth-invite-welcome"); InviteGate has unmounted by now, so the id
          never co-renders twice. */}
      <View style={s.card} testID="auth-invite-gate">
        <Image source={LOGO} style={s.logo} resizeMode="contain" accessibilityRole="image" accessibilityLabel={tBrand("brand")} />
        <View style={s.secure}><Icon name="lock" size={16} color={C.muted} /><Text style={s.secureText}>{t("secure")}</Text></View>
        {signInRequired ? (
          <View testID="auth-invite-gate-signin" accessibilityLiveRegion="polite">
            <Text style={s.title} accessibilityRole="header">{gate("signInTitle")}</Text>
          </View>
        ) : (
          <>
            <Text style={s.title} accessibilityRole="header">{t("createPassword")}</Text>
            {invite?.email ? (
              <View style={s.emailBox}><Text style={s.emailText}>{t("signingInAs")} <Text style={s.emailStrong}>{invite.email}</Text></Text></View>
            ) : null}

            <AccessPasswordField label={t("createPassword")} value={password} onChangeText={setPassword} editable={!busy} placeholder={t("minChars", { min: minLen })} accessibilityLabel={t("createPassword")} />
            <AccessPasswordField label={t("confirmPassword")} value={confirm} onChangeText={setConfirm} editable={!busy} placeholder={t("reenter")} accessibilityLabel={t("confirmPassword")} />

            {error ? <UnitNotice tone="danger">{error}</UnitNotice> : null}

            <MobileButton onPress={() => void submit()} disabled={busy} loading={busy} label={busy ? t("settingUp") : t("createAccount")} />
          </>
        )}
        <MobileButton variant="outline" onPress={onBack} testID="auth-invite-back-to-sign-in" label={t("backToSignIn")} />
      </View>
    </KeyboardAwareScrollView>
    </AccessSurface.Provider>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  card: access.card,
  logo: { width: 112, height: 36 },
  secure: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  secureText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.muted },
  title: access.title,
  sub: { fontFamily: FONT.adult, fontSize: 16, lineHeight: 24, color: C.muted },
  emailBox: { padding: SPACE.md, borderRadius: RADIUS.card, backgroundColor: C.warmSoftBg, borderWidth: 1, borderColor: C.border },
  emailText: { fontFamily: FONT.adult, fontSize: 14, color: C.muted },
  emailStrong: { fontFamily: FONT.adultBold, color: C.ink },
});
