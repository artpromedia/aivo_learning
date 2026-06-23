import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { Card, GradientButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/** In-app change password (reached from Settings). */
export function ChangePassword({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const [cur, setCur] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ text: string; ok: boolean } | null>(null);
  const strong = pw.length >= 8;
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
      setMessage({ ok: true, text: "Password updated." });
    } else {
      setMessage({ ok: false, text: res.error?.message ?? "Password could not be updated." });
    }
  };

  return (
    <View>
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>Settings</Text>
      </Pressable>

      <Text style={s.title}>Change password</Text>
      <Text style={s.sub}>Use at least 8 characters. You'll stay signed in on this device.</Text>

      {message ? (
        <View style={[s.banner, !message.ok && s.errorBanner]} accessibilityLiveRegion="polite">
          <Text style={[s.bannerText, !message.ok && s.errorText]}>{message.text}</Text>
        </View>
      ) : null}

      <Card>
        <Text style={s.label}>Current password</Text>
        <TextInput value={cur} onChangeText={setCur} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
        <Text style={[s.label, { marginTop: 14 }]}>New password</Text>
        <TextInput value={pw} onChangeText={setPw} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
        <Text style={[s.hint, { color: strong ? C.teal : C.slateMutedLight }]}>{strong ? "✓ Strong enough" : "At least 8 characters"}</Text>
        <Text style={[s.label, { marginTop: 6 }]}>Confirm new password</Text>
        <TextInput value={confirm} onChangeText={setConfirm} placeholder="••••••••" placeholderTextColor={C.slateMutedLight} secureTextEntry style={s.input} />
        {confirm.length > 0 && !match ? <Text style={[s.hint, { color: C.pink }]}>Passwords don't match</Text> : null}
      </Card>

      <View style={{ marginTop: 16, opacity: ready && !saving ? 1 : 0.45 }}>
        <GradientButton label={saving ? "Updating..." : "Update password"} onPress={update} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  back: { flexDirection: "row", alignItems: "center", gap: 4, marginBottom: 12 },
  backText: { fontWeight: "800", fontSize: 14, color: C.muted },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink },
  sub: { fontSize: 13.5, color: C.muted, marginTop: 2, marginBottom: 16, fontFamily: FONT.body },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  errorBanner: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" },
  errorText: { color: "#DC2626" },
  label: { fontWeight: "800", fontSize: 13, color: C.slateInk2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  hint: { fontSize: 12, fontWeight: "700", marginTop: 7 },
});
