import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, View } from "react-native";
import { Text } from "../components/ApprovedType";
import Svg, { Ellipse, Line } from "react-native-svg";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  completeEntryCheck,
  entryCheckAccessCheck,
  getEntryCheck,
  pauseEntryCheck,
  postEntryCheckAttempt,
  resumeEntryCheck,
  skipEntryCheck,
  type EntryCheckAttemptRow,
  type EntryCheckProgress,
  type EntryCheckSession,
  type EntryCheckTask,
} from "@/lib/api/entry-check";
import {
  now as entryClock,
  offsetsForTaps,
  releaseEntryCheckAudio,
  runSoundCheck,
  scheduleTimingTask,
  type TimingSchedule,
} from "@mobile/lib/entryCheckAudio";
import { useApp, useLearnerApiId, useRouteIntent } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useErrorText } from "@mobile/lib/useErrorText";
import { C, FONT, RADIUS } from "@mobile/theme";
import { MobileButton, MobileCard, MobileHeader, MobileState, MobileThemeProvider } from "@mobile/components/mobile-foundation";
import { ScanTarget } from "@mobile/components/SwitchScan";

/**
 * D01 bounded entry check — native twin of web EntryCheckClient (brief P2b).
 * The SERVER owns the task bank, scoring and every status transition; this
 * screen renders `currentTask` projections and ✓/– progress only (never
 * correctness, never levels). Attempt keys persist in AsyncStorage so a
 * reload re-sends the SAME key.
 */

type TimingTask = Extract<EntryCheckTask, { kind: "timing" }>;

const storageKey = (sessionId: string) => `aivo.entryCheck.${sessionId}`;
async function keyFor(sessionId: string, taskRetry: string): Promise<string> {
  try {
    const all = JSON.parse((await AsyncStorage.getItem(storageKey(sessionId))) ?? "{}");
    if (!all[taskRetry]) {
      all[taskRetry] = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      await AsyncStorage.setItem(storageKey(sessionId), JSON.stringify(all));
    }
    return all[taskRetry];
  } catch {
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

/** Inline SVG note icons (q quarter, h half, w whole) — font notation
 * glyphs render as missing boxes on many devices. */
function NoteGlyph({ kind }: { kind: string }) {
  if (kind === "w") {
    return (
      <Svg viewBox="0 0 20 14" width={20} height={14}>
        <Ellipse cx={10} cy={7} rx={6.5} ry={4.5} fill="none" stroke={C.ink} strokeWidth={2} rotation={-15} origin="10,7" />
      </Svg>
    );
  }
  return (
    <Svg viewBox="0 0 14 30" width={11} height={24}>
      <Line x1={12} y1={3} x2={12} y2={22} stroke={C.ink} strokeWidth={2} strokeLinecap="round" />
      <Ellipse cx={7} cy={23} rx={5.5} ry={4} fill={kind === "h" ? "none" : C.ink} stroke={C.ink} strokeWidth={1.75} rotation={-20} origin="7,23" />
    </Svg>
  );
}

function Rail({ position, bound }: { position: number; bound: number }) {
  return (
    <View style={s.rail} accessibilityElementsHidden>
      {Array.from({ length: bound }, (_, i) => (
        <View key={i} style={[s.railDot, i < position ? s.railOn : null]}>
          <Text style={[s.railMark, i < position && { color: C.white }]}>{i < position ? "✓" : "–"}</Text>
        </View>
      ))}
    </View>
  );
}

export function EntryCheck() {
  const t = useTranslations();
  const { navigate } = useApp();
  const intent = useRouteIntent("entry-check");
  const sessionId = (intent?.params?.sessionId ?? intent?.params?.id ?? "") as string;
  // PIN learner mode: the learner's own id comes from the session —
  // activeLearnerId is an adult-view pick and is null here.
  const learnerId = useLearnerApiId() ?? "";
  const [session, setSession] = React.useState<EntryCheckSession | null>(null);
  const [attempts, setAttempts] = React.useState<EntryCheckAttemptRow[]>([]);
  const [progress, setProgress] = React.useState<EntryCheckProgress | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [uncertain, setUncertain] = React.useState(false);
  const [reduceMotion, setReduceMotion] = React.useState(false);
  const taps = React.useRef<number[]>([]);
  const [tapCount, setTapCount] = React.useState(0);
  const [beat, setBeat] = React.useState(-1);
  const [running, setRunning] = React.useState(false);
  const schedRef = React.useRef<TimingSchedule | null>(null);
  const [choice, setChoice] = React.useState<string | null>(null);
  const [scPhase, setScPhase] = React.useState<"idle" | "playing" | "heard">("idle");
  const scTaps = React.useRef<number[]>([]);
  const [scBeat, setScBeat] = React.useState(-1);
  const [latencyMs, setLatencyMs] = React.useState<number | null>(null);

  React.useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  const apply = React.useCallback((d: { session?: EntryCheckSession | null } & Partial<EntryCheckProgress>, att?: EntryCheckAttemptRow[]) => {
    setSession(d.session ?? null);
    if (d.currentTask !== undefined && typeof d.scoredCount === "number" && typeof d.bound === "number" && typeof d.position === "number") {
      setProgress({ scoredCount: d.scoredCount, bound: d.bound, position: d.position, inconclusiveRetriesLeft: d.inconclusiveRetriesLeft ?? null, currentTask: d.currentTask ?? null });
    }
    if (att) setAttempts(att);
    setError(null);
  }, []);

  const tRef = React.useRef(t);
  tRef.current = t;
  // Error display boundary (UI-STR-04): a recognised error.code resolves to
  // reviewed localized copy; error.message never reaches the screen.
  const errorText = useErrorText();
  const errorTextRef = React.useRef(errorText);
  errorTextRef.current = errorText;
  const load = React.useCallback(async () => {
    // Never call with an empty id — learners//… redirects then 404s.
    if (!learnerId) { setError(tRef.current("entryCheck.unavailable")); return; }
    const r = await getEntryCheck(learnerId, sessionId);
    if (r.status === "success" && r.data) apply(r.data, r.data.attempts);
    else setError(errorTextRef.current(r.error, tRef.current("entryCheck.unavailable")));
  }, [learnerId, sessionId, apply]);
  React.useEffect(() => { void load(); }, [load]);
  React.useEffect(() => () => { schedRef.current?.stop(); releaseEntryCheckAudio(); }, []);

  /* Web parity (EntryCheckClient): the sound check plays clicks, the learner
   * taps along, and the median offset becomes calibratedLatencyMs. Audio
   * "failed"/"declined" falls back to the visual set — an access barrier,
   * never a wrong answer. */
  const accessDone = async (audio: "ok" | "failed" | "declined", calibratedLatencyMs?: number) => {
    setBusy(true);
    if (audio === "ok" && calibratedLatencyMs != null) setLatencyMs(calibratedLatencyMs);
    const r = await entryCheckAccessCheck(learnerId, sessionId, audio, calibratedLatencyMs);
    setBusy(false);
    if (r.status === "success" && r.data) apply(r.data); else setError(errorText(r.error, t("entryCheck.unavailable")));
  };
  const playSoundCheck = async () => {
    setScPhase("playing");
    scTaps.current = [];
    setScBeat(-1);
    const latency = await runSoundCheck(setScBeat, scTaps.current);
    setScPhase(latency == null ? "idle" : "heard");
    if (latency == null) await accessDone("failed");
    else await accessDone("ok", Math.abs(latency));
  };

  if (!session) {
    return (
      <MobileThemeProvider tone="learner">
        <View style={s.wrap} testID="entry-check">
          {error ? (
            <MobileState kind="unavailable" title={t("entryCheck.unavailable")} reason={error} onRetry={() => void load()} testID="entry-check-load-unavailable" />
          ) : (
            <MobileState kind="loading" testID="entry-check-progress-loading" />
          )}
        </View>
      </MobileThemeProvider>
    );
  }

  const current = progress?.currentTask ?? null;
  const done = session.status === "completed" || session.status === "skipped";

  const submit = async (task: EntryCheckTask, input: Record<string, unknown>) => {
    setBusy(true);
    const retry = attempts.filter((a) => a.taskId === task.taskId).length;
    const attemptKey = await keyFor(sessionId, `${task.taskId}:${retry}`);
    const r = await postEntryCheckAttempt(learnerId, sessionId, { attemptKey, taskId: task.taskId, ...input });
    if (r.status !== "success" || !r.data) { setBusy(false); setError(errorText(r.error, t("entryCheck.unavailable"))); return; }
    setUncertain(r.data.result === "inconclusive");
    setChoice(null);
    await load();
    setBusy(false);
  };

  const act = async (fn: ReturnType<typeof pauseEntryCheck>) => {
    const r = await fn;
    if (r.status === "success" && r.data) apply(r.data);
    else setError(errorText(r.error, t("entryCheck.unavailable")));
  };

  /* Timing run: lead-in + tap beats through scheduleTimingTask (clicks when
   * the server set an auditory task); taps measured vs the recorded beat
   * times, the server scores. Audio that cannot start → playbackFailed. */
  const startTiming = (task: TimingTask) => {
    schedRef.current?.stop();
    taps.current = [];
    setTapCount(0);
    const s = scheduleTimingTask(
      { bpm: task.bpm, leadInBeats: task.leadInBeats, tapBeats: task.tapBeats, auditory: task.modality === "auditory" },
      (i) => { if (i >= 0) setBeat(i); },
    );
    if (!s) { void submit(task, { playbackFailed: true }); return; }
    schedRef.current = s;
    setRunning(true);
    setBeat(-1);
  };
  const tap = () => {
    if (running && schedRef.current) {
      taps.current.push(entryClock());
      setTapCount(taps.current.length);
    }
  };
  const finishTiming = (task: TimingTask) => {
    const s = schedRef.current;
    schedRef.current = null;
    setRunning(false);
    if (!s) return;
    // Stop the schedule on submit — pending beats must not keep firing
    // clicks (and timers) under the next task.
    s.stop();
    // A beat the player could not start was never audible — report the
    // failure instead of scoring taps against clicks the learner missed.
    if (s.playbackFailed()) { void submit(task, { playbackFailed: true }); return; }
    void submit(task, { tapOffsetsMs: offsetsForTaps(taps.current, s.beatTimes, task.leadInBeats), deviceLatencyMs: latencyMs });
  };

  return (
    <MobileThemeProvider tone="learner">
    <View style={s.wrap} testID="entry-check">
      <Text style={s.pill}>{t("entryCheck.headerPill")}</Text>
      <MobileHeader title={t("entryCheck.title", { domain: session.domain })} />
      <Text testID={busy ? "entry-check-progress-loading" : "entry-check-progress"} style={s.progress} accessibilityLiveRegion="polite">{t("entryCheck.progressText", { n: progress?.position ?? 0, bound: session.bound })}</Text>
      <Rail position={progress?.position ?? 0} bound={session.bound} />

      {(session.status === "offered" || session.status === "access_setup") && (
        <MobileCard style={s.card} testID="access-setup">
          <Text style={s.cardTitle}>{t("entryCheck.access.title")}</Text>
          <Text style={s.body}>{t("entryCheck.access.body")}</Text>
          {scPhase === "idle" ? (
            <Btn testID="sound-check-play" label={t("entryCheck.access.play")} disabled={busy} onPress={() => void playSoundCheck()} />
          ) : (
            <View>
              <Text style={s.body} accessibilityLiveRegion="polite">{t("entryCheck.access.tapAlong", { beat: Math.max(0, scBeat + 1) })}</Text>
              <ScanTarget onActivate={() => scTaps.current.push(entryClock())} label={t("entryCheck.access.tap")} radius={RADIUS.md}>
                <Pressable testID="sound-check-tap" accessibilityRole="button" onPressIn={() => scTaps.current.push(entryClock())}
                  style={[s.bigTap, scBeat < 0 && { opacity: 0.6 }]}>
                  <Text style={s.bigTapText}>{t("entryCheck.access.tap")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
          )}
          <ScanTarget onActivate={() => void accessDone("failed")} label={t("entryCheck.access.noSound")} enabled={!busy} radius={RADIUS.md}>
            <Pressable disabled={busy} onPress={() => void accessDone("failed")} accessibilityRole="button">
              <Text style={s.link}>{t("entryCheck.access.noSound")}</Text>
            </Pressable>
          </ScanTarget>
          <ScanTarget onActivate={() => void accessDone("declined")} label={t("entryCheck.access.skipSound")} enabled={!busy} radius={RADIUS.md}>
            <Pressable disabled={busy} onPress={() => void accessDone("declined")} accessibilityRole="button">
              <Text style={s.link}>{t("entryCheck.access.skipSound")}</Text>
            </Pressable>
          </ScanTarget>
          <Text style={s.note}>{t("entryCheck.access.visualNote")}</Text>
        </MobileCard>
      )}

      {session.status === "paused" && <Btn label={t("entryCheck.resume")} onPress={() => act(resumeEntryCheck(learnerId, sessionId))} />}

      {session.status === "active" && current && (
        <MobileCard style={s.card} testID={`task-${current.taskId}`}>
          {current.kind === "timing" ? (
            !running ? (
              <>
                <Text style={s.cardTitle}>{t("entryCheck.task.timing.title")}</Text>
                <Text style={s.body}>{current.modality === "visual_pulse" ? t("entryCheck.task.timing.visualBody") : t("entryCheck.task.timing.body")}</Text>
                <Btn testID="entry-check-timing-start" label={t("entryCheck.task.timing.start")} disabled={busy} onPress={() => startTiming(current)} />
              </>
            ) : (
              <>
                <View testID="pulse-ring" style={[s.ring, beat >= current.leadInBeats && s.ringOn, reduceMotion && { transform: [] }]}>
                  <Text style={[s.ringText, beat >= current.leadInBeats && { color: C.white }]}>{beat >= 0 ? beat + 1 : ""}</Text>
                </View>
                <Text style={s.body}>{beat < current.leadInBeats ? t("entryCheck.task.timing.leadIn") : t("entryCheck.task.timing.tapNow")}</Text>
                <ScanTarget onActivate={tap} label={t("entryCheck.task.timing.tap", { count: tapCount })} radius={RADIUS.md}>
                  <Pressable testID="timing-tap" accessibilityRole="button" onPressIn={tap} style={s.bigTap}>
                    <Text style={s.bigTapText}>{t("entryCheck.task.timing.tap", { count: tapCount })}</Text>
                  </Pressable>
                </ScanTarget>
                <Btn testID="entry-check-timing-submit" label={t("entryCheck.task.timing.submit")} disabled={busy || tapCount === 0} onPress={() => finishTiming(current)} />
              </>
            )
          ) : (
            <>
              <Text style={s.cardTitle}>{t("entryCheck.task.choice.title")}</Text>
              <Text style={s.body}>{t("entryCheck.task.choice.body")}</Text>
              <View style={s.pulseRow}>
                {current.pulse.map((p, i) => (
                  <View key={i} style={[s.pulseBar, { width: p >= 2 ? 36 : 18 }]} />
                ))}
              </View>
              {current.options.map((o) => {
                const patternLabel = o.pattern.map((p) => (p === "h" ? t("entryCheck.task.half") : t("entryCheck.task.quarter"))).join(", ");
                return (
                  <ScanTarget key={o.id} onActivate={() => setChoice(o.id)} label={patternLabel} enabled={!busy} radius={RADIUS.md}>
                    <Pressable testID={`choice-${o.id}`} disabled={busy} accessibilityRole="button" accessibilityState={{ selected: choice === o.id }}
                      onPress={() => setChoice(o.id)} style={[s.option, choice === o.id && s.optionOn]}>
                      <View style={{ alignItems: "center", justifyContent: "center", minHeight: 30 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                          {o.pattern.map((p, i) => <NoteGlyph key={i} kind={p} />)}
                        </View>
                      </View>
                      <Text style={s.optionName}>{patternLabel}</Text>
                    </Pressable>
                  </ScanTarget>
                );
              })}
              <Btn testID="entry-check-choice-submit" label={t("entryCheck.task.choice.submit")} disabled={busy || !choice} onPress={() => choice && void submit(current, { choiceId: choice })} />
            </>
          )}
          <ScanTarget onActivate={() => void submit(current, { playbackFailed: true })} label={t("entryCheck.task.cantPlay")} radius={RADIUS.md}>
            <Pressable onPress={() => void submit(current, { playbackFailed: true })} accessibilityRole="button">
              <Text style={s.link}>{t("entryCheck.task.cantPlay")}</Text>
            </Pressable>
          </ScanTarget>
        </MobileCard>
      )}

      {uncertain && (
        <View accessibilityLiveRegion="polite">
          <MobileCard style={s.calm}>
            <Text style={s.cardTitle}>{t("entryCheck.uncertain.title")}</Text>
            <Text style={s.body}>{t("entryCheck.uncertain.body")}</Text>
            <Text style={s.chipText}>{t("entryCheck.uncertain.chip")}</Text>
          </MobileCard>
        </View>
      )}

      {session.status === "active" && !current && (
        <Btn testID="entry-check-finish" label={t("entryCheck.finish")} disabled={busy} onPress={() => act(completeEntryCheck(learnerId, sessionId))} />
      )}

      {done && (
        <MobileCard style={s.card} testID="entry-check-done">
          <Text testID={session.status === "skipped" ? "entry-check-skipped" : "entry-check-completed"} style={s.cardTitle}>{t(session.status === "skipped" ? "entryCheck.skipped.title" : "entryCheck.complete.title")}</Text>
          <Text style={s.body}>{t(session.status === "skipped" ? "entryCheck.skipped.body" : "entryCheck.complete.body", { n: progress?.position ?? 0 })}</Text>
          {session.status === "completed" && <Text style={s.note}>{t("entryCheck.complete.notAssessed")}</Text>}
          <Btn testID="entry-check-back-today" label={t("learner.review.backToday")} onPress={() => navigate("home", { mode: "reset" })} />
        </MobileCard>
      )}

      {error ? (
        <MobileState kind="unavailable" title={t("entryCheck.unavailable")} reason={error} onRetry={() => void load()} />
      ) : null}
      {session.status === "active" && (
        <View style={s.row}>
          <Btn label={t("entryCheck.pause")} ghost onPress={() => act(pauseEntryCheck(learnerId, sessionId))} />
          <Btn label={t("entryCheck.skip")} ghost onPress={() => act(skipEntryCheck(learnerId, sessionId))} />
        </View>
      )}
    </View>
    </MobileThemeProvider>
  );
}

function Btn({ label, onPress, disabled, ghost, testID }: { label: string; onPress: () => void; disabled?: boolean; ghost?: boolean; testID?: string }) {
  return (
    <ScanTarget onActivate={onPress} label={label} enabled={!disabled} radius={RADIUS.md}>
      <MobileButton testID={testID} label={label} onPress={onPress} disabled={disabled} variant={ghost ? "outline" : "primary"} />
    </ScanTarget>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, gap: 14 },
  pill: { alignSelf: "flex-start", backgroundColor: C.primaryWash, color: C.muted, fontFamily: FONT.bodyBold, fontSize: 12, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, letterSpacing: 0.6 },
  title: { fontFamily: FONT.bodyBold, fontSize: 22, color: C.ink },
  body: { fontFamily: FONT.body, fontSize: 16, color: C.ink },
  progress: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
  rail: { flexDirection: "row", gap: 6 },
  railDot: { width: 24, height: 24, borderRadius: 6, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  railOn: { backgroundColor: C.primary },
  railMark: { fontSize: 12, fontWeight: "800", color: C.muted },
  card: { backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, padding: 16, gap: 10 },
  cardTitle: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  ring: { alignSelf: "center", width: 64, height: 64, borderRadius: 12, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  ringOn: { backgroundColor: C.primary },
  ringText: { fontFamily: FONT.bodyBold, fontSize: 22, color: C.muted },
  bigTap: { backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: 96, alignItems: "center", justifyContent: "center" },
  bigTapText: { fontFamily: FONT.bodyBold, fontSize: 22, color: C.white },
  pulseRow: { flexDirection: "row", gap: 6 },
  pulseBar: { height: 10, borderRadius: 6, backgroundColor: C.primary },
  option: { borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, alignItems: "center", gap: 4 },
  optionOn: { borderColor: C.primary, borderWidth: 2.5 },
  optionGlyph: { fontSize: 22, letterSpacing: 4, color: C.ink },
  optionName: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
  calm: { backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 14, gap: 6 },
  chipText: { fontFamily: FONT.bodyBold, fontSize: 12, color: C.muted },
  row: { flexDirection: "row", gap: 10 },
  btn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingVertical: 12, paddingHorizontal: 18, alignItems: "center" },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: C.border },
  btnText: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.white },
  link: { fontFamily: FONT.body, fontSize: 12, color: C.primary, textDecorationLine: "underline" },
  note: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
});
