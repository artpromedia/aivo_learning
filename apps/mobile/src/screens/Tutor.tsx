import * as React from "react";
import { View, Text, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { Card } from "@mobile/components/ui";

const CHIPS = [
  { key: "unsure", bg: "#FEF7E6", color: "#9A6A1F" },
  { key: "explain", bg: "#EAF4FE", color: "#2563EB" },
  { key: "try", bg: "#E6F7F4", color: "#0D9488" },
  { key: "break", bg: "#F4F1FB", color: "#7C3AED" },
] as const;

export function Tutor() {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.learner.tutor");
  const [reply, setReply] = React.useState<string | null>(null);
  const ticks = t.raw<string[]>("ticks") || [];

  const onChip = (key: string) => {
    if (key === "break") { setScreen("calm"); return; }
    setReply(t(`replies.${key}`));
  };

  return (
    <View>
      {/* sprint progress header */}
      <Card style={{ flexDirection: "row", alignItems: "center", marginBottom: 16, padding: 14 }}>
        <View>
          <Text style={{ fontWeight: "800", fontSize: 13, color: C.primary }}>{t("sprint")}</Text>
          <Text style={{ fontSize: 12, color: C.muted }}>{t("stepOf", { a: 3, b: 4 })}</Text>
        </View>
      </Card>

      {/* coach bubble */}
      <View style={s.coachRow}>
        <Text style={{ fontSize: 30 }}>☁️</Text>
        <View style={s.coachBubble}>
          <Text style={s.coachGreeting}>{t("coachGreeting")}</Text>
          <Text style={s.problem}>{t("problem")}</Text>
          <View style={s.miniChips}>
            <View style={s.miniChip}><Text style={s.miniChipText}>🔊 {t("readAloud")}</Text></View>
            <View style={s.miniChip}><Text style={s.miniChipText}>↻ {t("hearAgain")}</Text></View>
          </View>
        </View>
      </View>

      {/* learner reply */}
      <View style={s.studentBubble}>
        <Text style={{ fontSize: 14, color: "#1C4D45", lineHeight: 20 }}>{t("studentReply")}</Text>
        <Text style={{ fontSize: 10.5, color: "#5BA99B", marginTop: 4, textAlign: "right" }}>9:41 AM ✓✓</Text>
      </View>

      {/* number line */}
      <Card style={{ marginBottom: 16 }}>
        <Text style={{ fontWeight: "800", fontSize: 13.5, color: C.ink, marginBottom: 16 }}>{t("useNumberLine")}</Text>
        <View style={s.lineTrack}>
          <View style={s.ticksRow}>
            {ticks.map((k, i) => (
              <View key={i} style={{ alignItems: "center", gap: 5 }}>
                <View style={s.tickDot} />
                <Text style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 11, color: C.muted2 }}>{k}</Text>
              </View>
            ))}
          </View>
        </View>
      </Card>

      {/* answer chips */}
      <View style={s.chipWrap}>
        {CHIPS.map((c) => (
          <Pressable key={c.key} onPress={() => onChip(c.key)} accessibilityRole="button" style={[s.chip, { backgroundColor: c.bg }]}>
            <Text style={{ fontWeight: "700", fontSize: 13, color: c.color }}>{t(`chips.${c.key}`)}</Text>
          </Pressable>
        ))}
      </View>

      {reply ? (
        <View style={s.coachRow}>
          <Text style={{ fontSize: 26 }}>☁️</Text>
          <View style={[s.coachBubble, { backgroundColor: "#F6F1FE", borderColor: "#E6DFF6" }]}>
            <Text style={{ fontSize: 13.5, color: "#3A2E5E", fontWeight: "600", lineHeight: 20 }}>{reply}</Text>
          </View>
        </View>
      ) : null}

      {/* answer input */}
      <View style={s.inputRow}>
        <View style={s.micBtn}><Icon name="mic" size={17} color="#fff" /></View>
        <TextInput placeholder={t("placeholder")} placeholderTextColor={C.muted} style={s.input} />
        <Pressable onPress={() => setScreen("complete")} accessibilityRole="button" accessibilityLabel={t("send")} style={s.sendBtn}>
          <Icon name="send" size={17} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  coachRow: { flexDirection: "row", gap: 10, marginBottom: 14, alignItems: "flex-start" },
  coachBubble: { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: 16, borderTopLeftRadius: 4, padding: 15 },
  coachGreeting: { fontFamily: FONT.heading, fontWeight: "600", fontSize: 16.5, color: C.ink, lineHeight: 22 },
  problem: { fontSize: 14.5, color: C.muted2, marginTop: 6, lineHeight: 21 },
  miniChips: { flexDirection: "row", gap: 7, marginTop: 12, flexWrap: "wrap" },
  miniChip: { backgroundColor: C.primaryWash2, borderRadius: 9999, paddingHorizontal: 11, paddingVertical: 6 },
  miniChipText: { fontSize: 12, fontWeight: "700", color: C.primary },
  studentBubble: { maxWidth: "80%", alignSelf: "flex-end", backgroundColor: C.tealWash, borderRadius: 16, borderBottomRightRadius: 4, padding: 13, marginBottom: 16 },
  lineTrack: { height: 4, backgroundColor: "#E2DCF0", borderRadius: 9999, marginVertical: 18, marginHorizontal: 4 },
  ticksRow: { flexDirection: "row", justifyContent: "space-between", position: "absolute", top: -9, left: 0, right: 0 },
  tickDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: "#fff", borderWidth: 3, borderColor: C.primary },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginBottom: 16 },
  chip: { borderRadius: 13, paddingHorizontal: 14, paddingVertical: 11 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: "#E6DFF6", borderRadius: 9999, paddingLeft: 14, paddingRight: 6, paddingVertical: 6 },
  micBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, fontSize: 14, color: C.ink, height: 38 },
  sendBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
});
