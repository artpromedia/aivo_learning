import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { PASSWORD_MIN_LENGTH } from "@aivo/security/password-policy-shared";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { Card, GradientButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";
import { passwordPolicyMessage } from "@/lib/auth/passwordPolicyMessages";

/** In-app change password (reached from Settings). */
export function ChangePassword({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.pages.changePassword");
  const errorText = useErrorText();
  const tPolicy = useTranslations("auth.passwordPolicy");
  const [cur, setCur] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ text: string; ok: boolean } | null>(null);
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
      setMessage({ ok: false, text: reasonText ?? errorText(res.error, t("failed")) });
    }
  };

  return (
    <View>
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>{t("settings")}</Text>
      </Pressable>

      <Text style={s.title}>{t("title")}</Text>
      <Text style={s.sub}>{t("sub", { min: PASSWORD_MIN_LENGTH })}</Text>

      {message ? (
        <View style={[s.banner, !message.ok && s.errorBanner]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, !message.ok && s.errorText]}>{message.text}</Text>
        </View>
      ) : null}

      <Card>
        <Text style={s.label}>{t("current")}</Text>
        <TextInput value={cur} onChangeText={setCur} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
        <Text style={[s.label, { marginTop: 14 }]}>{t("new")}</Text>
        <TextInput value={pw} onChangeText={setPw} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
        <Text style={[s.hint, { color: strong ? C.teal : C.slateMutedLight }]}>{strong ? t("strong") : t("minChars", { min: PASSWORD_MIN_LENGTH })}</Text>
        <Text style={[s.label, { marginTop: 6 }]}>{t("confirm")}</Text>
        <TextInput value={confirm} onChangeText={setConfirm} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
        {confirm.length > 0 && !match ? <Text style={[s.hint, { color: C.pink }]}>{t("noMatch")}</Text> : null}
      </Card>

      <View style={{ marginTop: 16, opacity: ready && !saving ? 1 : 0.45 }}>
        <GradientButton label={saving ? t("updating") : t("update")} onPress={update} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.body },
  banner: { backgroundColor: C.successWash, borderWidth: 1, borderColor: C.successBorder, borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  errorBanner: { backgroundColor: C.dangerWash, borderColor: C.dangerBorder },
  errorText: { color: C.dangerInk },
  label: { fontWeight: "800", fontSize: 13, color: C.slateInk2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  hint: { fontSize: 12, fontWeight: "700", marginTop: 7 },
});
