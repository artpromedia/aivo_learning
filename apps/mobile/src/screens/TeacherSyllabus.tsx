import * as React from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { Card, GradientButton } from "@mobile/components/ui";

/**
 * Teacher syllabus upload — REAL: uploadSyllabus (family-svc write). The file picker is a follow-up
 * (needs expo-document-picker + expo-file-system); for now this uploads a placeholder document so
 * the endpoint is genuinely exercised.
 */
export function TeacherSyllabus() {
  const { currentUser } = useApp();
  const tid = currentUser?.tenantId ?? "family";
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);

  const upload = async () => {
    if (busy) return;
    const fn = name.trim() || "syllabus.pdf";
    setBusy(true);
    const res = await api.uploadSyllabus(tid, fn);
    setBusy(false);
    setBanner(res.status === "success" ? `Uploaded ${fn}.` : "Upload failed — try again.");
    if (res.status === "success") setName("");
  };

  return (
    <View>
      <Text style={s.title}>Syllabus</Text>
      <Text style={s.sub}>Upload a class syllabus so AIVO can align lessons to your scope &amp; sequence.</Text>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>✓ {banner}</Text></View> : null}
      <Card>
        <Text style={s.label}>File name</Text>
        <TextInput value={name} onChangeText={setName} editable={!busy} placeholder="e.g. Grade-5-Math.pdf" placeholderTextColor={C.muted} autoCapitalize="none" style={s.input} />
        <View style={{ marginTop: 12 }}><GradientButton label={busy ? "Uploading…" : "Upload syllabus"} icon="reports" onPress={upload} /></View>
        <Text style={s.note}>File picker coming soon — this currently uploads a placeholder document to wire the endpoint.</Text>
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  label: { fontWeight: "800", fontSize: 13, color: C.ink2, marginBottom: 9 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  note: { fontSize: 11.5, color: C.muted, marginTop: 12, lineHeight: 16 },
});
