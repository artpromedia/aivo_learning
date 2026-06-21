import * as React from "react";
import { View, Text, Image, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { Icon } from "@mobile/icons";
import { Card, Pill } from "@mobile/components/ui";

const CLOUD = require("@assets/cloud-coach.png");

const CHIPS = [
  { key: "unsure", bg: "#FEF7E6", color: "#9A6A1F" },
  { key: "explain", bg: "#EAF4FE", color: "#2563EB" },
  { key: "try", bg: "#E6F7F4", color: "#0D9488" },
  { key: "break", bg: "#F4F1FB", color: "#7C3AED" },
] as const;

/** Sprint step indicator: ✓ ✓ ● ○ (per the design). */
function StepDots() {
  const done = { bg: C.teal, line: C.teal };
  return (
    <View style={s.steps}>
      <View style={[s.stepDot, { backgroundColor: done.bg }]}><Icon name="check" size={11} color="#fff" /></View>
      <View style={[s.stepLine, { backgroundColor: done.line }]} />
      <View style={[s.stepDot, { backgroundColor: done.bg }]}><Icon name="check" size={11} color="#fff" /></View>
      <View style={[s.stepLine, { backgroundColor: "#C9C2DC" }]} />
      <View style={s.stepCurrent} />
      <View style={[s.stepLine, { backgroundColor: "#E0DAEE" }]} />
      <View style={s.stepTodo} />
    </View>
  );
}

export function Tutor({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const t = useTranslations("mobile.learner.tutor");
  const [reply, setReply] = React.useState<string | null>(null);
  const ticks = t.raw<string[]>("ticks") || [];

  const onChip = (key: string) => {
    if (key === "break") { setScreen("calm"); return; }
    setReply(t(`replies.${key}`));
  };

  const sprint = (
    <Card style={{ flexDirection: "row", alignItems: "center", marginBottom: 16, padding: 14 }}>
      <View>
        <Text style={{ fontWeight: "800", fontSize: 13, color: C.primary }}>{t("sprint")}{tablet ? " · Mathematics" : ""}</Text>
        <Text style={{ fontSize: 12, color: C.muted }}>{t("stepOf", { a: 3, b: 4 })}</Text>
      </View>
      <View style={{ marginLeft: "auto" }}><StepDots /></View>
    </Card>
  );

  const coach = (
    <View style={s.coachRow}>
      <Image source={CLOUD} style={s.coachImg} />
      <View style={s.coachBubble}>
        <Text style={s.coachGreeting}>{t("coachGreeting")}</Text>
        <Text style={s.problem}>{t("problem")}</Text>
        <View style={s.miniChips}>
          <Pill label={`🔊 ${t("readAloud")}`} />
          <Pill label={`↻ ${t("hearAgain")}`} />
        </View>
      </View>
    </View>
  );

  const student = (
    <View style={s.studentBubble}>
      <Text style={{ fontSize: 14, color: C.tealInk, lineHeight: 20 }}>{t("studentReply")}</Text>
      <Text style={{ fontSize: 10.5, color: "#5BA99B", marginTop: 4, textAlign: "right" }}>9:41 AM ✓✓</Text>
    </View>
  );

  const chips = (
    <View style={s.chipWrap}>
      {CHIPS.map((c) => (
        <Pressable key={c.key} onPress={() => onChip(c.key)} accessibilityRole="button" style={[s.chip, { backgroundColor: c.bg }]}>
          <Text style={{ fontWeight: "700", fontSize: 13, color: c.color }}>{t(`chips.${c.key}`)}</Text>
        </Pressable>
      ))}
    </View>
  );

  const replyBubble = reply ? (
    <View style={s.coachRow}>
      <Image source={CLOUD} style={[s.coachImg, { width: 36, height: 36 }]} />
      <View style={[s.coachBubble, { backgroundColor: C.primaryWash3, borderColor: "#E6DFF6" }]}>
        <Text style={{ fontSize: 13.5, color: C.ink3, fontWeight: "600", lineHeight: 20 }}>{reply}</Text>
      </View>
    </View>
  ) : null;

  const numberLine = (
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
      {tablet ? <View style={{ marginTop: 28 }}>{chips}{replyBubble}</View> : null}
    </Card>
  );

  const input = (
    <View style={s.inputRow}>
      <View style={s.micBtn}><Icon name="mic" size={17} color="#fff" /></View>
      <TextInput placeholder={t("placeholder")} placeholderTextColor={C.muted} style={s.input} />
      <Pressable onPress={() => setScreen("complete")} accessibilityRole="button" accessibilityLabel={t("send")} style={s.sendBtn}>
        <Icon name="send" size={17} color="#fff" />
      </Pressable>
    </View>
  );

  if (tablet) {
    return (
      <View>
        {sprint}
        <View style={s.twoCol}>
          <View style={{ flex: 1.1 }}>{coach}{student}</View>
          <View style={{ flex: 1 }}>{numberLine}</View>
        </View>
        {input}
      </View>
    );
  }

  return (
    <View>
      {sprint}
      {coach}
      {student}
      {numberLine}
      {chips}
      {replyBubble}
      {input}
    </View>
  );
}

const s = StyleSheet.create({
  steps: { flexDirection: "row", alignItems: "center", gap: 5 },
  stepDot: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  stepLine: { width: 18, height: 3 },
  stepCurrent: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primary },
  stepTodo: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", borderWidth: 2, borderColor: "#E0DAEE" },
  twoCol: { flexDirection: "row", gap: 18, alignItems: "flex-start" },
  coachRow: { flexDirection: "row", gap: 10, marginBottom: 14, alignItems: "flex-start" },
  coachImg: { width: 40, height: 40 },
  coachBubble: { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, borderTopLeftRadius: 4, padding: 15 },
  coachGreeting: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 16.5, color: C.ink, lineHeight: 22 },
  problem: { fontSize: 14.5, color: C.muted2, marginTop: 6, lineHeight: 21 },
  miniChips: { flexDirection: "row", gap: 7, marginTop: 12, flexWrap: "wrap" },
  studentBubble: { maxWidth: "80%", alignSelf: "flex-end", backgroundColor: C.tealWash, borderRadius: RADIUS.lg, borderBottomRightRadius: 4, padding: 13, marginBottom: 16 },
  lineTrack: { height: 4, backgroundColor: "#E2DCF0", borderRadius: 9999, marginVertical: 18, marginHorizontal: 4 },
  ticksRow: { flexDirection: "row", justifyContent: "space-between", position: "absolute", top: -9, left: 0, right: 0 },
  tickDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: "#fff", borderWidth: 3, borderColor: C.primary },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginBottom: 16 },
  chip: { borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: "#E6DFF6", borderRadius: 9999, paddingLeft: 14, paddingRight: 6, paddingVertical: 6 },
  micBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, fontSize: 14, color: C.ink, height: 38 },
  sendBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
});
