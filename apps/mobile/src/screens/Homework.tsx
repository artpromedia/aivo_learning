import * as React from "react";
import { View, Text, Pressable, TextInput, ActivityIndicator, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { HomeworkAssignment } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { useLearnerProfile } from "@mobile/learnerProfile";
import { Bob } from "@mobile/components/Bob";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";

const CLOUD = require("@assets/cloud-coach.png");

/**
 * Homework Helper — REAL: a photo (camera/library, base64) or typed text is sent to
 * api.uploadHomework (tutor-svc OCR→adapt), which creates an assignment; we then hand off to the
 * tutor stage to work through it together. Recent assignments come from api.listHomework.
 */
export function Homework({ tablet }: { tablet?: boolean }) {
  const { setScreen, currentUser } = useApp();
  const { theme, a11y } = useLearnerProfile();
  const learnerId = currentUser?.userId ?? "liam";
  const past = useData<HomeworkAssignment[]>(() => api.listHomework(learnerId), [learnerId], []);
  const [busy, setBusy] = React.useState(false);
  const [typing, setTyping] = React.useState(false);
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const secStyle = [s.secondary, { backgroundColor: theme.card, borderColor: theme.cardBorder, minHeight: a11y.hitTarget }];

  const finish = (ok: boolean) => {
    setBusy(false);
    if (!ok) { setError("Hmm, that didn't work — let's try again."); return; }
    setError(null);
    setScreen("stage"); // hand off to the tutor to work through it together
  };
  const sendImage = async (base64?: string, mimeType?: string) => {
    if (!base64) return;
    setBusy(true); setError(null);
    const r = await api.uploadHomework(learnerId, { imageBase64: base64, mimeType: mimeType ?? "image/jpeg" });
    finish(r.status === "success");
  };
  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { setError("I need camera access to see your homework."); return; }
    const res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
  };
  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { setError("I need photo access to upload your homework."); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.6 });
    if (!res.canceled) await sendImage(res.assets[0]?.base64 ?? undefined, res.assets[0]?.mimeType ?? undefined);
  };
  const sendText = async () => {
    if (!text.trim() || busy) return;
    setBusy(true); setError(null);
    const r = await api.uploadHomework(learnerId, { textInput: text.trim() });
    finish(r.status === "success");
  };

  return (
    <View>
      <BackToHome />
      <View style={s.center}>
        <Bob source={CLOUD} size={tablet ? 130 : 104} />
        <Text style={[s.title, { color: theme.text }, tablet && { fontSize: 30 }]}>Got homework? Let's do it together!</Text>
        <Text style={[s.body, { color: theme.textMuted }]}>Show me your worksheet and I'll help you understand it — one step at a time. I never just give answers. 💜</Text>

        {error ? <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text> : null}

        {busy ? (
          <View style={[s.primary, s.busy, shadowPurple(12)]}><ActivityIndicator color="#fff" /><Text style={s.primaryText}>  Working on it…</Text></View>
        ) : (
          <Pressable onPress={takePhoto} accessibilityRole="button" style={[s.primary, shadowPurple(12)]}>
            <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: a11y.hitTarget }]}>
              <Icon name="calendar" size={18} color="#fff" />
              <Text style={s.primaryText}>Take a photo</Text>
            </LinearGradient>
          </Pressable>
        )}

        <Pressable onPress={pickPhoto} disabled={busy} accessibilityRole="button" style={secStyle}>
          <Icon name="resources" size={17} color={theme.accent} />
          <Text style={[s.secondaryText, { color: theme.accent }]}>Upload from device</Text>
        </Pressable>
        <Pressable onPress={() => setTyping((v) => !v)} disabled={busy} accessibilityRole="button" style={secStyle}>
          <Icon name="notes" size={17} color={theme.accent} />
          <Text style={[s.secondaryText, { color: theme.accent }]}>Type it instead</Text>
        </Pressable>

        {typing ? (
          <View style={{ width: "100%", marginTop: 4 }}>
            <TextInput value={text} onChangeText={setText} editable={!busy} multiline placeholder="Type your homework question here…"
              placeholderTextColor={theme.textMuted} style={[s.input, { backgroundColor: theme.card, borderColor: theme.cardBorder, color: theme.text }]} />
            <Pressable onPress={sendText} disabled={busy || !text.trim()} accessibilityRole="button" style={[s.primary, shadowPurple(12), (busy || !text.trim()) && { opacity: 0.6 }]}>
              <LinearGradient colors={GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[s.primaryGrad, { minHeight: a11y.hitTarget }]}>
                <Text style={s.primaryText}>Let's work on it  →</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}

        <DataStateInline />
      </View>
    </View>
  );

  function DataStateInline() {
    const list = past.data ?? [];
    if (!list.length) return null;
    return (
      <View style={{ width: "100%", marginTop: 22 }}>
        <Text style={[s.recentHead, { color: theme.text }]}>Recent homework</Text>
        <View style={{ gap: 10 }}>
          {list.slice(0, 5).map((a) => (
            <View key={a.id} style={[s.recentRow, { backgroundColor: theme.card, borderColor: theme.cardBorder }]}>
              <Text style={{ fontSize: 20 }}>📄</Text>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.recentTitle, { color: theme.text }]} numberOfLines={1}>{a.detectedSubject || a.subject} · {a.problemCount} problem{a.problemCount === 1 ? "" : "s"}</Text>
                <Text style={[s.recentMeta, { color: theme.textMuted }]}>{new Date(a.createdAt).toDateString()}</Text>
              </View>
              <Text style={[s.recentStatus, { color: a.status === "READY" ? C.teal : theme.textMuted }]}>{a.status}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
}

const s = StyleSheet.create({
  center: { alignItems: "center", maxWidth: 460, width: "100%", alignSelf: "center" },
  title: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 25, color: C.ink, textAlign: "center", marginTop: 4 },
  body: { fontSize: 14.5, color: C.ink2, textAlign: "center", marginTop: 8, marginBottom: 18, lineHeight: 21, fontFamily: FONT.body },
  error: { color: "#DC2626", fontWeight: "700", fontSize: 13.5, marginBottom: 12, textAlign: "center" },
  primary: { width: "100%", borderRadius: RADIUS.lg, overflow: "hidden", marginBottom: 12 },
  primaryGrad: { flexDirection: "row", gap: 10, height: 54, alignItems: "center", justifyContent: "center" },
  busy: { flexDirection: "row", height: 54, alignItems: "center", justifyContent: "center", backgroundColor: C.primary },
  primaryText: { color: "#fff", fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 17 },
  secondary: { width: "100%", flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#fff", borderWidth: 1, borderColor: C.borderSoft, borderRadius: RADIUS.lg, height: 52, marginBottom: 12 },
  secondaryText: { color: C.primary, fontWeight: "800", fontSize: 15 },
  input: { borderWidth: 1, borderRadius: RADIUS.lg, padding: 14, minHeight: 90, fontSize: 15, fontFamily: FONT.body, marginBottom: 12, textAlignVertical: "top" },
  recentHead: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, marginBottom: 10 },
  recentRow: { flexDirection: "row", alignItems: "center", gap: 11, borderWidth: 1, borderRadius: RADIUS.lg, padding: 12, ...shadow(2) },
  recentTitle: { fontWeight: "800", fontSize: 14 },
  recentMeta: { fontSize: 12, marginTop: 1 },
  recentStatus: { fontWeight: "800", fontSize: 11.5 },
});
