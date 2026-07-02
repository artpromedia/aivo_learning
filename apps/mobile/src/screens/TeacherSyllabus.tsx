import * as React from "react";
import { View, Text, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { SyllabusUploadList } from "@mobile/shared";
import { useData } from "@mobile/useData";
import { Card, GradientButton } from "@mobile/components/ui";

export function TeacherSyllabus() {
  const [name, setName] = React.useState("");
  const [content, setContent] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [banner, setBanner] = React.useState<string | null>(null);
  // Web parity (/teacher/syllabus): the page lists the teacher's real uploads
  // with their honest alignment outcome (matched tutor subjects, or "stored").
  const uploads = useData<SyllabusUploadList>(() => api.listSyllabusUploads(), [], { uploads: [], alignedSubjects: [] });

  const upload = async () => {
    const text = content.trim();
    if (busy || !text) return;
    const fileName = name.trim() || "syllabus.txt";
    setBusy(true);
    const res = await api.uploadSyllabus(fileName, toBase64Utf8(text), "text/plain");
    setBusy(false);
    if (res.status === "success") {
      const matched = (res.data?.alignment ?? []).map((a) => a.subject);
      setBanner(
        matched.length
          ? `Uploaded ${fileName} — matched to ${matched.join(", ")}.`
          : `Uploaded ${fileName} — stored, no tutor subjects matched yet.`,
      );
      setName("");
      setContent("");
      uploads.reload();
    } else {
      setBanner(res.error?.message ?? "Upload failed - try again.");
    }
  };

  return (
    <View>
      <Text style={s.title}>Syllabus</Text>
      <Text style={s.sub}>Upload your class syllabus — AIVO matches it to the tutor subjects it covers.</Text>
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

      {uploads.data && uploads.data.uploads.length > 0 ? (
        <View style={{ marginTop: 16 }}>
          <Text style={s.listHead}>Your uploads</Text>
          <View style={{ gap: 10 }}>
            {uploads.data.uploads.map((u) => (
              <Card key={u.id}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={{ fontSize: 18 }}>📄</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.fileName} numberOfLines={1}>{u.filename}</Text>
                    <Text style={s.fileMeta}>{new Date(u.uploadedAt).toDateString()}</Text>
                  </View>
                  <View style={[s.statusChip, u.status === "aligned" ? s.statusAligned : s.statusStored]}>
                    <Text style={[s.statusChipText, { color: u.status === "aligned" ? "#047857" : "#B45309" }]}>
                      {u.status === "aligned" ? "Aligned" : "No subject match"}
                    </Text>
                  </View>
                </View>
                {u.alignment.length > 0 ? (
                  <View style={s.chipRow}>
                    {u.alignment.map((a) => (
                      <View key={`${u.id}-${a.subject}`} style={s.alignChip}>
                        <Text style={s.alignChipText}>{a.subject} · {a.tutorName}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Card>
            ))}
          </View>
        </View>
      ) : null}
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
  listHead: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16, color: C.ink, marginBottom: 10 },
  fileName: { fontWeight: "800", fontSize: 14, color: C.ink },
  fileMeta: { fontSize: 11.5, color: C.muted, marginTop: 1 },
  statusChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusAligned: { borderColor: "#C7F0DF", backgroundColor: "#ECFDF5" },
  statusStored: { borderColor: "#FCD9A8", backgroundColor: "#FFF7ED" },
  statusChipText: { fontWeight: "800", fontSize: 11.5 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 10 },
  alignChip: { borderWidth: 1, borderColor: C.border, backgroundColor: "#F8FAFC", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  alignChipText: { fontWeight: "700", fontSize: 11.5, color: C.ink2 },
});
