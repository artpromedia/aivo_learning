import * as React from "react";
import { View, Text, Image, Pressable, TextInput, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { C, FONT, GRADIENT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { useApp } from "@mobile/AppContext";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";
import { speak, stopSpeaking } from "@mobile/speak";

const CLOUD = require("@assets/cloud-coach.png");

// Default stage: Sage · English Language Arts (per LearnerApp.dc.html goReading).
const TUTOR = { name: "Sage", subject: "English Language Arts", color: "#10B981" };
const PROMPT = "The little frog feels joyful today!";
const SUBPROMPT = "Which word means joyful?";
const CHOICES = [
  { label: "Glad", correct: true },
  { label: "Tired", correct: false },
  { label: "Fast", correct: false },
];
const CHIPS = [
  { key: "unsure", label: "🤔 I'm not sure", bg: "#FEF7E6", color: "#9A6A1F", reply: "That's totally okay! Let's break it into small steps. Read the sentence again — how do you think the frog feels? 💜" },
  { key: "explain", label: "❓ Can you explain?", bg: "#EAF4FE", color: "#2563EB", reply: "Sure! \"Joyful\" means very happy. Which of the words also means happy? Take your time." },
  { key: "try", label: "👍 Yes, let's try", bg: "#EAF7EF", color: "#0D9488", reply: "Love that energy! 🌟 Tap the word that means the same as joyful — I'll be right here." },
  { key: "break", label: "😌 I need a break", bg: "#F4F1FB", color: "#7C3AED", reply: "" },
];

export function TutorStage({ tablet }: { tablet?: boolean }) {
  const { setScreen } = useApp();
  const [picked, setPicked] = React.useState<number | null>(null);
  const [reply, setReply] = React.useState<string | null>(null);
  // Real text-to-speech (expo-speech). The "playing…" chip tracks the active utterance and
  // clears on done; a safety timeout guards against a missing onDone on some platforms.
  const [playing, setPlaying] = React.useState<"read" | "again" | null>(null);
  const playTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => { if (playTimer.current) clearTimeout(playTimer.current); stopSpeaking(); }, []);
  const play = (which: "read" | "again") => {
    if (playTimer.current) clearTimeout(playTimer.current);
    setPlaying(which);
    speak(`${PROMPT} ${SUBPROMPT}`, { onDone: () => setPlaying(null) });
    playTimer.current = setTimeout(() => setPlaying(null), 10000);
  };

  const onChip = (key: string, r: string) => { if (key === "break") setScreen("calm"); else setReply(r); };

  const sprint = (
    <View style={s.sprint}>
      <View style={{ flex: 1 }}>
        <Text style={[s.sprintTutor, { color: TUTOR.color }]}>{TUTOR.name} · {TUTOR.subject}</Text>
        <Text style={s.sprintStep}>Sprint HW-2 · Step 3 of 4</Text>
      </View>
      <View style={s.steps}>
        <Dot kind="done" /><View style={[s.conn, { backgroundColor: C.tealDot }]} />
        <Dot kind="done" /><View style={[s.conn, { backgroundColor: "#C9C2DC" }]} />
        <Dot kind="current" /><View style={[s.conn, { backgroundColor: "#E0DAEE" }]} />
        <Dot kind="todo" />
      </View>
    </View>
  );

  const coach = (
    <View style={s.coachRow}>
      <Image source={CLOUD} style={s.coachImg} />
      <View style={s.bubble}>
        <Text style={s.prompt}>{PROMPT}</Text>
        <Text style={s.subPrompt}>{SUBPROMPT}</Text>
        <View style={s.miniChips}>
          <Pressable onPress={() => play("read")} disabled={playing !== null} accessibilityRole="button"
            accessibilityLabel="Read aloud" accessibilityState={{ busy: playing === "read" }}
            style={[s.miniChip, playing === "read" && s.miniChipOn]}>
            <Text style={[s.miniChipText, playing === "read" && s.miniChipTextOn]}>{playing === "read" ? "🔊 Playing…" : "🔊 Read aloud"}</Text>
          </Pressable>
          <Pressable onPress={() => play("again")} disabled={playing !== null} accessibilityRole="button"
            accessibilityLabel="Hear again" accessibilityState={{ busy: playing === "again" }}
            style={[s.miniChip, playing === "again" && s.miniChipOn]}>
            <Text style={[s.miniChipText, playing === "again" && s.miniChipTextOn]}>{playing === "again" ? "↻ Playing…" : "↻ Hear again"}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  const choices = (
    <View style={{ gap: 11, marginBottom: 16 }}>
      {CHOICES.map((c, i) => {
        const revealed = picked !== null;
        const isCorrect = revealed && c.correct;
        const isWrongPick = revealed && i === picked && !c.correct;
        return (
          <Pressable key={c.label} onPress={() => setPicked(i)} accessibilityRole="button"
            style={[s.choice, isCorrect && s.choiceCorrect, isWrongPick && s.choiceWrong]}>
            <Text style={s.choiceText}>{c.label}</Text>
            {isCorrect ? <View style={s.choiceCheck}><Icon name="check" size={14} color="#fff" strokeWidth={2.6} /></View> : null}
          </Pressable>
        );
      })}
    </View>
  );

  const chips = (
    <View style={s.chipWrap}>
      {CHIPS.map((c) => (
        <Pressable key={c.key} onPress={() => onChip(c.key, c.reply)} accessibilityRole="button" style={[s.chip, { backgroundColor: c.bg }]}>
          <Text style={{ fontWeight: "700", fontSize: 13, color: c.color }}>{c.label}</Text>
        </Pressable>
      ))}
    </View>
  );

  const replyBubble = reply ? (
    <View style={s.coachRow}>
      <Image source={CLOUD} style={[s.coachImg, { width: 34, height: 34 }]} />
      <View style={[s.bubble, { backgroundColor: "#F6F1FE", borderColor: "#E6DFF6" }]}>
        <Text style={s.replyText}>{reply}</Text>
      </View>
    </View>
  ) : null;

  const composer = (
    <View style={s.composer}>
      <View style={s.circleBtn}><Icon name="mic" size={17} color="#fff" /></View>
      <TextInput placeholder="Type your answer or ask anything…" placeholderTextColor={C.muted} style={s.input} />
      <Pressable onPress={() => setScreen("complete")} accessibilityRole="button" accessibilityLabel="Send" style={s.circleBtn}>
        <Icon name="send" size={17} color="#fff" />
      </Pressable>
    </View>
  );

  return (
    <View>
      <BackToHome />
      {sprint}
      {tablet ? (
        <View style={s.twoCol}>
          <View style={{ flex: 1.1 }}>{coach}{replyBubble}</View>
          <View style={{ flex: 1 }}>{choices}{chips}</View>
        </View>
      ) : (
        <>{coach}{choices}{chips}{replyBubble}</>
      )}
      {composer}
    </View>
  );
}

function Dot({ kind }: { kind: "done" | "current" | "todo" }) {
  if (kind === "done") return <View style={[s.dot, { backgroundColor: C.tealDot }]}><Icon name="check" size={11} color="#fff" /></View>;
  if (kind === "current") return <View style={s.dotCur}><Text style={{ color: "#fff", fontSize: 11 }}>★</Text></View>;
  return <View style={[s.dot, { backgroundColor: "#fff", borderWidth: 2, borderColor: "#E0DAEE" }]} />;
}

const s = StyleSheet.create({
  sprint: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14, marginBottom: 16, ...shadow(3) },
  sprintTutor: { fontWeight: "800", fontSize: 13.5 },
  sprintStep: { fontSize: 12, color: C.muted, fontFamily: FONT.body },
  steps: { flexDirection: "row", alignItems: "center" },
  dot: { width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  dotCur: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primary, alignItems: "center", justifyContent: "center", ...shadowPurple(5) },
  conn: { width: 14, height: 3 },
  twoCol: { flexDirection: "row", gap: 18, alignItems: "flex-start" },
  coachRow: { flexDirection: "row", gap: 10, marginBottom: 14, alignItems: "flex-start" },
  coachImg: { width: 40, height: 40, resizeMode: "contain" },
  bubble: { flex: 1, backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, borderTopLeftRadius: 4, padding: 15, ...shadow(2) },
  prompt: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 19, color: C.ink, lineHeight: 25 },
  subPrompt: { fontSize: 15.5, color: C.ink2, marginTop: 6, fontFamily: FONT.body },
  miniChips: { flexDirection: "row", gap: 7, marginTop: 12 },
  miniChip: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6 },
  miniChipOn: { backgroundColor: C.primary },
  miniChipText: { fontSize: 12, fontWeight: "700", color: C.primary },
  miniChipTextOn: { color: "#fff" },
  choice: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: "#fff", borderWidth: 1.5, borderColor: "#EFEAFA", borderRadius: RADIUS.md, paddingHorizontal: 16, paddingVertical: 15 },
  choiceCorrect: { borderColor: C.green, backgroundColor: "#F1FBF6" },
  choiceWrong: { backgroundColor: "#FBFAFE" },
  choiceText: { fontFamily: FONT.headingMd, fontWeight: "600", fontSize: 18, color: C.ink },
  choiceCheck: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginBottom: 16 },
  chip: { borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  replyText: { fontSize: 14, color: "#3A2E5E", fontWeight: "600", lineHeight: 20, fontFamily: FONT.body },
  composer: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: "#E6DFF6", borderRadius: RADIUS.pill, paddingLeft: 14, paddingRight: 6, paddingVertical: 6 },
  circleBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, fontSize: 14, color: C.ink, height: 38, fontFamily: FONT.body },
});
