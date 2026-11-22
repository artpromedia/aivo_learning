/**
 * RhythmPadsNative — the rhythm echo primitive on Expo: "Hear the beat"
 * lights the pads in order at the beat step, the learner echoes by
 * tapping. No native audio dependency — by design the lights carry the
 * beat (the sound contract makes every cue optional). Wrong-order taps
 * get the oops copy, a replay and a reset — never a red X.
 */
import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View, findNodeHandle } from "react-native";
import { Text } from "../ApprovedType";
import type { ClientSceneSpec } from "@aivo/content-pack/scene-client";
import type { AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell/client";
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
  /**
   * D01 §1: the screen's connectivity. `true` → a lost response is an ONLINE
   * loss and the coach line says so ("we couldn't sync it … when you're
   * ready"); otherwise the offline copy ("back online"). Absent → offline copy.
   */
  online?: boolean;
  /**
   * D01 §1: the verdict the HOST landed for this step's last attempt (the
   * shared hook's reconnect resend of the same attempt key). Rendered exactly
   * like a verdict from the pads' own submission, but only while the pads
   * hold an unverified echo — once per attempt key, never over a verdict
   * already rendered from their own promise.
   */
  hostVerdict?: { attemptKey: string; verdict: RhythmPadsNativeVerdict } | null;
  /**
   * D01 §1: the sync card shows the DEFINITIVE refusal with the screen's
   * exit; the pads keep the echo on the board but offer no "Send it again"
   * into the same refusal.
   */
  hostUnavailable?: boolean;
  /**
   * D01 §1 (fix 4): the shared hook has a send of this step's attempt on
   * the wire (its own reconnect resend of the held echo): "Send it again"
   * is disabled until that verdict lands, so a tap can never be refused as
   * "busy" and the verdict is always rendered here.
   */
  hostPending?: boolean;
}

/** The verdict fields the pads render (win = `feedback`, wrong = `revealHint`). */
export type RhythmPadsNativeVerdict = Pick<AnswerResponse, "result" | "feedback"> & Partial<Pick<AnswerResponse, "revealHint" | "revealAnotherWay">>;

const PADS = [
  { emoji: "🥁", key: "padDrum" },
  { emoji: "👏", key: "padClap" },
  { emoji: "🔔", key: "padBell" },
] as const;
const BEAT_MS = 520;

export function RhythmPadsNative({ scene, tutor, awaitingNext, onAnswer, onLearnerEvent, onStuck, online, hostVerdict, hostUnavailable, hostPending }: RhythmPadsNativeProps) {
  const t = useTranslations("learner.lesson.stage.band");
  const tStage = useTranslations("learner.lesson.stage");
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

  // D01 §1: what "not checked yet" says depends on WHY — an online loss
  // invites a resend now, an offline one waits for the connection, and a
  // definitive refusal (the card's "unavailable" + exit) offers no resend.
  const unverifiedCopy = hostUnavailable ? tStage("unverifiedOnline") : online === true ? t("unverifiedOnline") : t("unverified");
  React.useEffect(() => {
    if (unverified) setCoachLine(unverifiedCopy);
  }, [unverified, unverifiedCopy]);
  // Fix 4 (verify-3 F3): on an ONLINE loss the pads' own "Send it again" IS
  // the retry control for the retryable sync failure (the sync card renders
  // nothing for a scene-owned loss), so the reader's focus moves to it once
  // per held echo — the rule the AttemptSyncCard follows for its own retry.
  const retryRef = React.useRef<View | null>(null);
  React.useEffect(() => {
    if (!unverified || online !== true || hostUnavailable) return;
    const tag = retryRef.current ? findNodeHandle(retryRef.current) : null;
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unverified]);

  /** Render a landed verdict — from the pads' own submission or the host's resend of the same echo. */
  const renderVerdict = (verdict: RhythmPadsNativeVerdict) => {
    setUnverified(null);
    if (verdict.result === "incorrect") {
      submittedRef.current = false;
      setEchoed([]);
      // The nudge, when it arrives, is the SERVER's revealed hint.
      setCoachLine(scene.oops || verdict.revealHint || scene.prompt);
      return;
    }
    // The scene's win line is the verdict's feedback (never on the wire scene).
    setCoachLine(verdict.feedback);
  };

  /** The full echo is the raw snapshot; the SERVER decides and credits. `resend`: "Send it again" of the held echo. */
  const submitEcho = (echo: number[], resend = false) => {
    submittedRef.current = true;
    setUnverified(null);
    setCoachLine(t("checking"));
    void Promise.resolve(onAnswer({ sceneResponse: { echoed: echo } }, "tap", { hintsUsed }))
      .then((verdict) => {
        if (isAnswerNotSent(verdict)) {
          // Refused by the host (busy / advanced): not offline; the echo
          // stays. A resend the host refused because ITS resend of the same
          // echo is still on the wire keeps the echo unverified, so the
          // verdict that resend lands is rendered here (`hostVerdict`).
          if (resend) {
            setUnverified(echo);
            return;
          }
          submittedRef.current = false;
          setCoachLine(scene.prompt);
          return;
        }
        if (!verdict) {
          // Sent, no verdict landed: awaiting verification, never a win. The
          // echo stays on the board and "Send it again" resends it.
          setUnverified(echo);
          setCoachLine(unverifiedCopy);
          return;
        }
        renderVerdict(verdict);
      })
      .catch(() => {
        setUnverified(echo);
        setCoachLine(unverifiedCopy);
      });
  };

  // D01 §1: a verdict the HOST landed for the echo these pads are holding as
  // unverified (the hook's reconnect resend of the same attempt key) renders
  // exactly like one from the pads' own submission — once per attempt key,
  // and only while an unverified echo is held (never over a verdict already
  // rendered from the pads' own promise, never while their own resend is on
  // the wire, since `submitEcho` clears the held echo first).
  const renderVerdictRef = React.useRef(renderVerdict);
  renderVerdictRef.current = renderVerdict;
  const unverifiedRef = React.useRef(unverified);
  unverifiedRef.current = unverified;
  const appliedHostKeyRef = React.useRef<string | null>(null);
  const hostKey = hostVerdict?.attemptKey ?? null;
  React.useEffect(() => {
    if (!hostVerdict || !hostKey || appliedHostKeyRef.current === hostKey) return;
    appliedHostKeyRef.current = hostKey;
    if (!unverifiedRef.current) return;
    renderVerdictRef.current(hostVerdict.verdict);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hostKey]);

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
      {unverified && !hostUnavailable ? (
        <View style={r.actionsRow}>
          <ScanTarget onActivate={() => submitEcho(unverified, true)} label={t("retrySend")} enabled={!awaitingNext && !hostPending} radius={999}>
            <Pressable
              ref={retryRef}
              disabled={awaitingNext || !!hostPending}
              onPress={() => submitEcho(unverified, true)}
              accessibilityRole="button"
              style={[r.hearBtn, { backgroundColor: tutor.color }, (awaitingNext || hostPending) && { opacity: 0.6 }]}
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
  hearBtnText: { color: C.white, fontWeight: "800", fontSize: 15 },
  hintBtn: { height: 46, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "rgba(255,255,255,.9)", alignItems: "center", justifyContent: "center" },
  hintBtnText: { fontWeight: "800", fontSize: 13 },
});
