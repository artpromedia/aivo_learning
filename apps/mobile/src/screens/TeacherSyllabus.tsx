import * as React from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { Card, GradientButton } from "@mobile/components/ui";

export function TeacherSyllabus() {
  const { currentUser } = useApp();
  const tenantId = currentUser?.tenantId ?? "family";
  const [name, setName] = React.useState("");
  const [content, setContent] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);

  const upload = async () => {
    const text = content.trim();
    if (busy || !text) return;
    const fileName = name.trim() || "syllabus.txt";
    setBusy(true);
    const res = await api.uploadSyllabus(tenantId, fileName, toBase64Utf8(text), "text/plain");
    setBusy(false);
    setBanner(res.status === "success" ? `Uploaded ${fileName}.` : (res.error?.message ?? "Upload failed - try again."));
    if (res.status === "success") {
      setName("");
      setContent("");
    }
  };

  return (
    <View>
      <Text style={s.title}>Syllabus</Text>
      <Text style={s.sub}>Upload class scope and sequence so AIVO can align lessons to what you teach.</Text>
      {banner ? <View style={s.banner} accessibilityLiveRegion="polite"><Text style={s.bannerText}>{banner}</Text></View> : null}
      <Card>
        <Text style={s.label}>File name</Text>
        <TextInput value={name} onChangeText={setName} editable={!busy} placeholder="e.g. Grade-5-Math.txt" placeholderTextColor={C.muted} autoCapitalize="none" style={s.input} />
        <Text style={[s.label, { marginTop: 14 }]}>Syllabus content</Text>
        <TextInput
          value={content}
          onChangeText={setContent}
          editable={!busy}
          multiline
          placeholder="Paste units, standards, pacing notes, or scope and sequence."
          placeholderTextColor={C.muted}
          style={[s.input, s.multiline]}
        />
        <View style={{ marginTop: 12, opacity: content.trim() ? 1 : 0.45 }}>
          <GradientButton label={busy ? "Uploading..." : "Upload syllabus"} icon="reports" onPress={upload} />
        </View>
        <Text style={s.note}>The uploaded text is sent to the same family-service syllabus endpoint used by web.</Text>
      </Card>
    </View>
  );
}

function toBase64Utf8(input: string): string {
  const bytes: number[] = [];
  for (const ch of input) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp <= 0x7f) bytes.push(cp);
    else if (cp <= 0x7ff) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp <= 0xffff) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += alphabet[a >> 2];
    out += alphabet[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : alphabet[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : alphabet[c & 63];
  }
  return out;
}

const s = StyleSheet.create({
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 23, color: C.ink, marginBottom: 2 },
  sub: { fontSize: 13.5, color: C.muted, marginBottom: 14, lineHeight: 19 },
  banner: { backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#C7F0DF", borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 14 },
  bannerText: { color: C.teal, fontWeight: "800", fontSize: 13.5 },
  label: { fontWeight: "800", fontSize: 13, color: C.ink2, marginBottom: 9 },
  input: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: RADIUS.md, paddingHorizontal: 14, height: 48, fontSize: 14.5, color: C.ink, fontWeight: "600" },
  multiline: { height: 132, paddingTop: 12, textAlignVertical: "top" },
  note: { fontSize: 11.5, color: C.muted, marginTop: 12, lineHeight: 16 },
});
