import * as React from "react";
import { View, Text, Image, Pressable, TextInput, StyleSheet } from "react-native";
import { C, FONT, RADIUS, shadow, shadowPurple } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Tutor } from "@mobile/shared";
import { useApp } from "@mobile/AppContext";
import { useData } from "@mobile/useData";
import { Icon } from "@mobile/icons";
import { BackToHome } from "@mobile/components/LearnerBits";
import { TutorSurfaceRenderer } from "@mobile/components/TutorSurfaceRenderer";
import { speak, stopSpeaking } from "@mobile/speak";
import { useBeatRunner } from "@/lib/tutor-stage/useBeatRunner";

const CLOUD = require("@assets/cloud-coach.png");

export function TutorStage({ tablet }: { tablet?: boolean }) {
  const { setScreen, currentUser, stageTutor } = useApp();
  const learnerId = currentUser?.userId ?? "liam";
  // Web parity (/learner/stage/[tutorId]): the stage resolves the learner's tutor
  // entitlements so the active tutor is shown by its real name/subject (and could
  // gate a locked tutor). Fall back to the capitalized id until it resolves.
  const tutors = useData<Tutor[]>(() => api.listTutorsForLearner(learnerId), [learnerId], []);
  const activeTutor = (tutors.data ?? []).find((t) => t.id === stageTutor);
  const tutorLabel = activeTutor?.name ?? stageTutor.charAt(0).toUpperCase() + stageTutor.slice(1);
  const runner = useBeatRunner({ learnerId, tutorId: stageTutor });
  const [draft, setDraft] = React.useState("");
  const [playing, setPlaying] = React.useState<"read" | "again" | null>(null);
  const playTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => () => {
    if (playTimer.current) clearTimeout(playTimer.current);
    stopSpeaking();
  }, []);

  const current = runner.currentBeat;
  const promptText = current
    ? [current.narration, current.surface.prompt, current.surface.instructions].filter(Boolean).join(" ")
    : "";

  const play = (which: "read" | "again") => {
    if (!promptText) return;
    if (playTimer.current) clearTimeout(playTimer.current);
    setPlaying(which);
    speak(promptText, { onDone: () => setPlaying(null) });
    playTimer.current = setTimeout(() => setPlaying(null), 10000);
  };

  const onSend = () => {
    const text = draft.trim();
    if (text && current && !runner.thinking && !runner.tutorReply) {
      void runner.capture({ kind: "free_text", value: text });
      setDraft("");
      return;
    }
    if (runner.status === "complete") setScreen("complete");
  };

  const sprint = (
    <View style={s.sprint}>
      <View style={{ flex: 1 }}>
        <Text style={[s.sprintTutor, { color: C.green }]}>{tutorLabel}</Text>
        <Text style={s.sprintStep}>
          {runner.status === "complete"
            ? "Session complete"
            : `Beat ${Math.min(runner.beatIndex + 1, Math.max(1, runner.beats.length))} of ${Math.max(1, runner.beats.length)}`}
        </Text>
      </View>
      <View style={s.steps}>
        <Dot kind={runner.beatIndex > 0 ? "done" : "current"} /><View style={[s.conn, { backgroundColor: runner.beatIndex > 0 ? C.tealDot : "#C9C2DC" }]} />
        <Dot kind={runner.beatIndex > 1 ? "done" : runner.beatIndex === 1 ? "current" : "todo"} /><View style={[s.conn, { backgroundColor: runner.beatIndex > 1 ? C.tealDot : "#C9C2DC" }]} />
        <Dot kind={runner.status === "complete" ? "done" : runner.beatIndex >= 2 ? "current" : "todo"} />
      </View>
    </View>
  );

  const coach = current ? (
    <View style={s.coachRow}>
      <Image source={CLOUD} style={s.coachImg} />
      <View style={s.bubble}>
        <Text style={s.prompt}>{current.narration || current.surface.prompt}</Text>
        {current.narration ? <Text style={s.subPrompt}>{current.surface.prompt}</Text> : null}
        <View style={s.miniChips}>
          <Pressable onPress={() => play("read")} disabled={playing !== null} accessibilityRole="button"
            accessibilityLabel="Read aloud" accessibilityState={{ busy: playing === "read" }}
            style={[s.miniChip, playing === "read" && s.miniChipOn]}>
            <Text style={[s.miniChipText, playing === "read" && s.miniChipTextOn]}>{playing === "read" ? "Playing..." : "Read aloud"}</Text>
          </Pressable>
          <Pressable onPress={() => play("again")} disabled={playing !== null} accessibilityRole="button"
            accessibilityLabel="Hear again" accessibilityState={{ busy: playing === "again" }}
            style={[s.miniChip, playing === "again" && s.miniChipOn]}>
            <Text style={[s.miniChipText, playing === "again" && s.miniChipTextOn]}>{playing === "again" ? "Playing..." : "Hear again"}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  ) : null;

  const surface = current ? (
    <TutorSurfaceRenderer
      beat={current}
      disabled={runner.thinking || Boolean(runner.tutorReply)}
      onCapture={(response) => void runner.capture(response)}
    />
  ) : null;

  const chips = current ? (
    <View style={s.chipWrap}>
      <Pressable onPress={() => void runner.requestHelp("unsure")} accessibilityRole="button" style={[s.chip, { backgroundColor: "#FEF7E6" }]}>
        <Text style={[s.chipText, { color: "#9A6A1F" }]}>I'm not sure</Text>
      </Pressable>
      <Pressable onPress={() => void runner.requestHelp("explain")} accessibilityRole="button" style={[s.chip, { backgroundColor: "#EAF4FE" }]}>
        <Text style={[s.chipText, { color: "#2563EB" }]}>Explain</Text>
      </Pressable>
      <Pressable onPress={runner.next} accessibilityRole="button" style={[s.chip, { backgroundColor: "#EAF7EF" }]}>
        <Text style={[s.chipText, { color: "#0D9488" }]}>Next</Text>
      </Pressable>
      <Pressable onPress={() => setScreen("calm")} accessibilityRole="button" style={[s.chip, { backgroundColor: "#F4F1FB" }]}>
        <Text style={[s.chipText, { color: "#7C3AED" }]}>Break</Text>
      </Pressable>
    </View>
  ) : null;

  const replyBubble = (runner.thinking || runner.tutorReply) ? (
    <View style={s.coachRow}>
      <Image source={CLOUD} style={[s.coachImg, { width: 34, height: 34 }]} />
      <View style={[s.bubble, { backgroundColor: "#F6F1FE", borderColor: "#E6DFF6" }]}>
        <Text style={s.replyText}>{runner.thinking ? "..." : runner.tutorReply}</Text>
        {runner.tutorReply ? (
          <Pressable onPress={runner.next} accessibilityRole="button" style={s.nextBtn}>
            <Text style={s.nextBtnText}>Next</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  ) : null;

  const body = runner.status === "fetching" ? (
    <View style={s.loading}><Text style={s.loadingText}>Starting lesson...</Text></View>
  ) : runner.status === "error" ? (
    <View style={s.loading}>
      <Text style={s.loadingText}>{runner.error ?? "Lesson unavailable."}</Text>
      <Pressable onPress={runner.reload} style={s.nextBtn}><Text style={s.nextBtnText}>Try again</Text></Pressable>
    </View>
  ) : runner.status === "complete" ? (
    <View style={s.complete}>
      <Text style={s.completeTitle}>Lesson complete</Text>
      <Text style={s.completeBody}>Your work was saved for this session.</Text>
      <Pressable onPress={() => setScreen("complete")} style={s.completeBtn}>
        <Text style={s.completeBtnText}>Continue</Text>
      </Pressable>
    </View>
  ) : tablet ? (
    <View style={s.twoCol}>
      <View style={{ flex: 1.1 }}>{coach}{replyBubble}</View>
      <View style={{ flex: 1 }}>{surface}{chips}</View>
    </View>
  ) : (
    <>{coach}{surface}{chips}{replyBubble}</>
  );

  const composer = runner.status !== "complete" ? (
    <View style={s.composer}>
      {/* Voice input is not wired in this build — a mic-shaped circle that does
          nothing reads as a real button. Removed until speech capture is real
          (tracked in docs/platform-completion/p2-p3-backlog.md). */}
      <TextInput
        value={draft}
        onChangeText={setDraft}
        editable={!runner.thinking && !runner.tutorReply}
        placeholder="Type your answer or ask anything..."
        placeholderTextColor={C.muted}
        style={s.input}
        onSubmitEditing={onSend}
        returnKeyType="send"
      />
      <Pressable onPress={onSend} accessibilityRole="button" accessibilityLabel="Send" style={s.circleBtn}>
        <Icon name="send" size={17} color="#fff" />
      </Pressable>
    </View>
  ) : null;

  return (
    <View>
      <BackToHome />
      {sprint}
      {body}
      {composer}
    </View>
  );
}

function Dot({ kind }: { kind: "done" | "current" | "todo" }) {
  if (kind === "done") return <View style={[s.dot, { backgroundColor: C.tealDot }]}><Icon name="check" size={11} color="#fff" /></View>;
  if (kind === "current") return <View style={s.dotCur}><Text style={{ color: "#fff", fontSize: 11 }}>*</Text></View>;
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
  prompt: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 19, color: C.ink, lineHeight: 25 },
  subPrompt: { fontSize: 15.5, color: C.ink2, marginTop: 6, fontFamily: FONT.body },
  miniChips: { flexDirection: "row", gap: 7, marginTop: 12 },
  miniChip: { backgroundColor: C.primaryWash2, borderRadius: RADIUS.pill, paddingHorizontal: 11, paddingVertical: 6 },
  miniChipOn: { backgroundColor: C.primary },
  miniChipText: { fontSize: 12, fontWeight: "700", color: C.primary },
  miniChipTextOn: { color: "#fff" },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginBottom: 16 },
  chip: { borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 11 },
  chipText: { fontWeight: "700", fontSize: 13 },
  replyText: { fontSize: 14, color: "#3A2E5E", fontWeight: "600", lineHeight: 20, fontFamily: FONT.body },
  nextBtn: { marginTop: 10, alignSelf: "flex-start", borderRadius: RADIUS.md, backgroundColor: "#fff", paddingHorizontal: 14, paddingVertical: 9 },
  nextBtnText: { color: C.primary, fontSize: 13, fontWeight: "800" },
  loading: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 18, marginBottom: 16, ...shadow(2) },
  loadingText: { color: C.ink, fontFamily: FONT.body, fontWeight: "700" },
  complete: { backgroundColor: "#fff", borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 18, marginBottom: 16, ...shadow(2) },
  completeTitle: { fontFamily: FONT.headingMd, fontWeight: "800", fontSize: 22, color: C.ink },
  completeBody: { marginTop: 6, fontFamily: FONT.body, color: C.muted, fontWeight: "600" },
  completeBtn: { marginTop: 14, alignSelf: "flex-start", borderRadius: RADIUS.md, backgroundColor: C.primary, paddingHorizontal: 16, paddingVertical: 10 },
  completeBtnText: { color: "#fff", fontWeight: "800" },
  composer: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.primaryWash2, borderWidth: 1, borderColor: "#E6DFF6", borderRadius: RADIUS.pill, paddingLeft: 14, paddingRight: 6, paddingVertical: 6 },
  circleBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.primary, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, fontSize: 14, color: C.ink, height: 38, fontFamily: FONT.body },
});
