import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { Card, GradientButton } from "@mobile/components/ui";
import { Icon } from "@mobile/icons";

/** In-app change password (reached from Settings). */
export function ChangePassword({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const [cur, setCur] = React.useState("");
  const [pw, setPw] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [saved, setSaved] = React.useState(false);
  const navTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const strong = pw.length >= 8;
  const match = pw.length > 0 && pw === confirm;
  const ready = cur.length > 0 && strong && match;

  React.useEffect(() => () => { if (navTimer.current) clearTimeout(navTimer.current); }, []);

  const update = () => {
    if (!ready || saved) return;
    // No backend in-app: confirm success, clear the fields, then return to Settings.
    setSaved(true);
    setCur(""); setPw(""); setConfirm("");
    navTimer.current = setTimeout(() => setScreen("settings"), 1200);
  };

  return (
    <View>
      <Pressable onPress={() => setScreen("settings")} style={s.back} accessibilityRole="button">
        <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="chevron" size={15} color={C.muted} /></View>
        <Text style={s.backText}>Settings</Text>
      </Pressable>

      <Text style={s.title}>Change password</Text>
      <Text style={s.sub}>Use at least 8 characters. You'll stay signed in on this device.</Text>

      {saved ? (
        <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ Password updated — returning to Settings…</Text></View>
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

      <View style={{ marginTop: 16, opacity: ready && !saved ? 1 : 0.45 }}>
        <GradientButton label={saved ? "Updated ✓" : "Update password"} onPress={update} />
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
  label: { fontWeight: "800", fontSize: 13, color: C.slateInk2, marginBottom: 8 },
  input: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 50, fontSize: 15, color: C.slateInk, fontWeight: "600" },
  hint: { fontSize: 12, fontWeight: "700", marginTop: 7 },
});
