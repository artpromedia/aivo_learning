import { AccessSurface, access } from "@mobile/components/auth/accessStyles";
import { AccessPasswordField } from "@mobile/components/auth/AccessPasswordField";
import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE } from "@mobile/theme";
import { PASSWORD_MIN_LENGTH } from "@aivo/security/password-policy-shared";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { isDenied } from "@/lib/errors/presentation";
import { MobileButton, MobileCard, MobileHeader, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";

/** In-app change password (reached from Settings). */
export function ChangePassword(_props: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.pages.changePassword");
  const tAuthA = useTranslations("mobileLearnerAuthA.changePassword");
  const tErrors = useTranslations("errors");
  const errorText = useErrorText();
  const tPolicy = useTranslations("auth.passwordPolicy");
  const [cur, setCur] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ text: string; ok: boolean; denied?: boolean } | null>(null);
  const strong = pw.length >= PASSWORD_MIN_LENGTH;
  const match = pw.length > 0 && pw === confirm;
  const ready = cur.length > 0 && strong && match;

  const update = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setMessage(null);
    const res = await api.changePassword(cur, pw);
    setSaving(false);
    if (res.status === "success") {
      setCur(""); setPw(""); setConfirm("");
      setMessage({ ok: true, text: t("updated") });
    } else {
      // identity-svc explains policy rejections (breach/reuse/strength) via
      // reasons[] in the error details; show those over the generic line.
      const details = res.error?.details as { reasons?: string[]; minLength?: number } | undefined;
      const reasonText = passwordPolicyMessage(tPolicy, details?.reasons, details?.minLength ?? PASSWORD_MIN_LENGTH);
      setMessage({
        ok: false,
        denied: isDenied(res.error),
        text: reasonText ?? errorText(res.error, t("failed")),
      });
    }
  };

  return (
    <MobileThemeProvider tone="adult">
      <AccessSurface.Provider value>
      <View style={s.root}>
        <MobileHeader
          title={tAuthA("title")}
          subtitle={t("sub", { min: PASSWORD_MIN_LENGTH })}
          onBack={() => setScreen("settings")}
        />

        {message ? (
          <View style={[s.message, message.ok ? s.successMessage : s.errorMessage]} accessibilityLiveRegion="polite">
            <Text style={[s.messageText, !message.ok && s.errorText]}>
              {message.denied ? tErrors("denied") : message.text}
            </Text>
          </View>
        ) : null}

        <MobileCard style={s.formCard}>
          <AccessPasswordField
            label={t("current")}
            value={cur}
            onChangeText={setCur}
            placeholder="••••••••"
            purpose="current"
            testID="change-password-current"
          />
          <AccessPasswordField
            label={t("new")}
            value={pw}
            onChangeText={setPw}
            placeholder="••••••••"
            hint={strong ? t("strong") : t("minChars", { min: PASSWORD_MIN_LENGTH })}
            testID="change-password-new"
          />
          <AccessPasswordField
            label={t("confirm")}
            value={confirm}
            onChangeText={setConfirm}
            placeholder="••••••••"
            error={confirm.length > 0 && !match ? t("noMatch") : undefined}
            testID="change-password-confirm"
          />
        </MobileCard>

        <MobileButton
          label={saving ? t("updating") : t("update")}
          onPress={update}
          disabled={!ready}
          loading={saving}
          testID="change-password-submit"
        />
      </View>
      </AccessSurface.Provider>
    </MobileThemeProvider>
  );
}

const s = StyleSheet.create({
  root: { alignSelf: "center", maxWidth: 540, width: "100%", gap: SPACE.md },
  title: { fontFamily: FONT.heading, fontSize: 24, color: C.ink },
  sub: { fontFamily: FONT.bodyMd, fontSize: 14, color: C.muted, marginTop: SPACE.xs },
  message: { borderWidth: 1, borderRadius: RADIUS.card, padding: SPACE.md },
  messageText: { fontFamily: FONT.adultBold, fontSize: 14, color: C.successInk },
  successMessage: { backgroundColor: C.successWash, borderColor: C.successBorder },
  errorMessage: { backgroundColor: C.dangerWash, borderColor: C.dangerBorder },
  errorText: { color: C.dangerInk },
  formCard: access.section,
});
