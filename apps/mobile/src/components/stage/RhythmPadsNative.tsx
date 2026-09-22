/**
 * RhythmPadsNative — the rhythm echo primitive on Expo: "Hear the beat"
 * lights the pads in order at the beat step, the learner echoes by
 * tapping. No native audio dependency — by design the lights carry the
 * beat (the sound contract makes every cue optional). Wrong-order taps
 * get the oops copy, a replay and a reset — never a red X.
 */
import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell";
import { isAnswerNotSent, type AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";
import { C, ART } from "@mobile/theme";

export interface RhythmPadsNativeProps {
  scene: ClientSceneSpec;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: "tap" | "type" | "voice",
    opts?: { hintsUsed?: number },
  ) => Promise<(Pick<AnswerResponse, "result" | "feedback"> & Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay">>) | AnswerNotSent | null | void>;
  /** "I'm stuck" (C03): the SERVER's next rung — recorded server-side, returns the stored scene's nudge. */
  onStuck?: () => Promise<{ kind: string; text: string } | null | void> | { kind: string; text: string } | null | void;
  /** LearnerEvent stream (same payload shapes as web's StageScene emitter):
   *  each echo tap logs stage_tap_count — a wrong-order tap resets locally
   *  (replay, never a server miss), so the tap stream is the durable
   *  evidence of the echo work. */
  onLearnerEvent?: (type: string, payload: Record<string, string | number | boolean>) => void;
}

const PADS = [
  { emoji: "🥁", key: "padDrum" },
  { emoji: "👏", key: "padClap" },
  { emoji: "🔔", key: "padBell" },
] as const;
const BEAT_MS = 520;

export function RhythmPadsNative({ scene, tutor, awaitingNext, onAnswer, onLearnerEvent, onStuck }: RhythmPadsNativeProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const pattern = React.useMemo(
    () => (scene.answer.kind === "echo" ? scene.answer.pattern : []),
    [scene.answer],
  );
  const [lit, setLit] = React.useState(-1);
  const [playing, setPlaying] = React.useState(false);
  const [echoed, setEchoed] = React.useState<number[]>([]);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [coachLine, setCoachLine] = React.useState(() => scene.greet ?? scene.prompt);
  /** An echo that was sent and got no verdict: kept on the board, resent on demand. */
  const [unverified, setUnverified] = React.useState<number[] | null>(null);
  const submittedRef = React.useRef(false);
  const timersRef = React.useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const onLearnerEventRef = React.useRef(onLearnerEvent);
  onLearnerEventRef.current = onLearnerEvent;
  const emitEvent = React.useCallback(
    (type: string, payload: Record<string, string | number | boolean> = {}) => {
      onLearnerEventRef.current?.(type, { sceneId: scene.sceneId, ...payload });
    },
    [scene.sceneId],
  );

  React.useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  const playPattern = React.useCallback(() => {
    if (playing) return;
    setPlaying(true);
    setEchoed([]);
    pattern.forEach((pad, i) => {
      timersRef.current.push(
        setTimeout(() => {
          setLit(pad);
          timersRef.current.push(setTimeout(() => setLit(-1), BEAT_MS - 140));
          if (i === pattern.length - 1) {
            timersRef.current.push(
              setTimeout(() => {
                setPlaying(false);
                setCoachLine(t("yourTurn"));
              }, BEAT_MS),
            );
          }
        }, BEAT_MS * i),
      );
    });
  }, [pattern, playing, t]);

  const tapPad = (pad: number) => {
    if (awaitingNext || playing || submittedRef.current) return;
    setLit(pad);
    timersRef.current.push(setTimeout(() => setLit(-1), 180));
    const position = echoed.length;
    // Echo tap evidence (design event dictionary): pad identity + the tap's
    // ordinal in the current echo attempt, stamped with the sceneId.
    emitEvent("stage_tap_count", { itemId: `pad-${pad}`, count: position + 1 });
    if (pattern[position] === pad) {
      const next = [...echoed, pad];
      setEchoed(next);
      if (next.length === pattern.length) submitEcho(next);
      return;
    }
    setCoachLine(scene.oops || scene.prompt);
    setEchoed([]);
    timersRef.current.push(setTimeout(playPattern, 900));
  };

  /** The full echo is the raw snapshot; the SERVER decides and credits. */
  const submitEcho = (echo: number[]) => {
    submittedRef.current = true;
    setUnverified(null);
    setCoachLine(t("checking"));
    void Promise.resolve(onAnswer({ sceneResponse: { echoed: echo } }, "tap", { hintsUsed }))
      .then((verdict) => {
        if (isAnswerNotSent(verdict)) {
          // Refused by the host (busy / advanced): not offline; the echo stays.
          submittedRef.current = false;
          setCoachLine(scene.prompt);
          return;
        }
        if (!verdict) {
          // Sent, no verdict landed: awaiting verification, never a win. The
          // echo stays on the board and "Send it again" resends it.
          setUnverified(echo);
          setCoachLine(t("unverified"));
          return;
        }
        if (verdict.result === "incorrect") {
          submittedRef.current = false;
          setEchoed([]);
          // The nudge, when it arrives, is the SERVER's revealed hint.
          setCoachLine(scene.oops || verdict.revealHint || scene.prompt);
          return;
        }
        // The scene's win line is the verdict's feedback (never on the wire scene).
        setCoachLine(verdict.feedback);
      })
      .catch(() => {
        setUnverified(echo);
        setCoachLine(t("unverified"));
      });
  };

  const askHint = () => {
    setHintsUsed((h) => h + 1);
    // One-rung ladder natively — always the nudge (rung 0), same payload
    // shape as the web Stage's help emitter. The SERVER serves and records
    // it (the wire scene carries no nudge copy).
    void Promise.resolve(onStuck?.())
      .then((support) => {
        if (support?.text) setCoachLine(support.text);
        emitEvent("stage_help_request", { rung: 0, served: Boolean(support) });
      })
      .catch(() => emitEvent("stage_help_request", { rung: 0, served: false }));
  };

  return (
    <View style={r.card}>
      <Text style={r.status} accessibilityLiveRegion="polite">
        {coachLine}
      </Text>
      <View style={r.progress} accessibilityElementsHidden>
        {pattern.map((pad, i) => (
          <View key={i} style={[r.progressDot, i < echoed.length && r.progressDone]}>
            <Text style={{ fontSize: 13 }}>{i < echoed.length ? PADS[pad].emoji : "·"}</Text>
          </View>
        ))}
      </View>
      {/* Switch-scan (design §10): every pad and both controls are targets. */}
      <View style={r.padsRow}>
        {PADS.map((pad, i) => (
          <ScanTarget
            key={pad.key}
            onActivate={() => tapPad(i)}
            label={t("a11yPad", { name: t(pad.key) })}
            enabled={!awaitingNext && !playing}
            radius={20}
          >
            <Pressable
              disabled={awaitingNext || playing}
              onPress={() => tapPad(i)}
              accessibilityRole="button"
              accessibilityLabel={t("a11yPad", { name: t(pad.key) })}
              style={[r.pad, lit === i && r.padLit]}
            >
              <Text style={{ fontSize: 30 }}>{pad.emoji}</Text>
              <Text style={r.padLabel}>{t(pad.key)}</Text>
            </Pressable>
          </ScanTarget>
        ))}
      </View>
      <View style={r.actionsRow}>
        <ScanTarget onActivate={playPattern} label={t("hearBeat")} enabled={!awaitingNext && !playing} radius={999}>
          <Pressable
            disabled={awaitingNext || playing}
            onPress={playPattern}
            accessibilityRole="button"
            style={[r.hearBtn, { backgroundColor: tutor.color }, (awaitingNext || playing) && { opacity: 0.6 }]}
          >
            <Text style={r.hearBtnText}>🎧 {t("hearBeat")}</Text>
          </Pressable>
        </ScanTarget>
        <ScanTarget onActivate={askHint} label={t("hint")} radius={999}>
          <Pressable onPress={askHint} accessibilityRole="button" style={r.hintBtn}>
            <Text style={[r.hintBtnText, { color: tutor.color }]}>{t("hint")}</Text>
          </Pressable>
        </ScanTarget>
      </View>
      {unverified ? (
        <View style={r.actionsRow}>
          <ScanTarget onActivate={() => submitEcho(unverified)} label={t("retrySend")} enabled={!awaitingNext} radius={999}>
            <Pressable
              disabled={awaitingNext}
              onPress={() => submitEcho(unverified)}
              accessibilityRole="button"
              style={[r.hearBtn, { backgroundColor: tutor.color }, awaitingNext && { opacity: 0.6 }]}
              testID="pads-retry-send"
            >
              <Text style={r.hearBtnText}>{t("retrySend")}</Text>
            </Pressable>
          </ScanTarget>
        </View>
      ) : null}
    </View>
  );
}

const r = StyleSheet.create({
  card: { backgroundColor: ART.purple950, borderRadius: 18, padding: 14, gap: 12 },
  status: { color: "rgba(255,255,255,.92)", fontWeight: "700", fontSize: 14.5, lineHeight: 20 },
  progress: { flexDirection: "row", justifyContent: "center", gap: 8 },
  progressDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: "rgba(255,255,255,.15)", alignItems: "center", justifyContent: "center" },
  progressDone: { backgroundColor: "rgba(255,255,255,.9)" },
  padsRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10 },
  pad: { width: 88, height: 88, borderRadius: 20, borderWidth: 2, borderColor: "rgba(255,255,255,.35)", backgroundColor: "rgba(255,255,255,.1)", alignItems: "center", justifyContent: "center", gap: 2 },
  padLit: { borderColor: C.warnBorder, backgroundColor: "rgba(255,255,255,.35)" },
  padLabel: { color: "rgba(255,255,255,.85)", fontWeight: "800", fontSize: 11 },
  actionsRow: { flexDirection: "row", justifyContent: "center", gap: 8 },
  hearBtn: { height: 46, paddingHorizontal: 20, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  hearBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  hintBtn: { height: 46, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "rgba(255,255,255,.9)", alignItems: "center", justifyContent: "center" },
  hintBtnText: { fontWeight: "800", fontSize: 13 },
});
