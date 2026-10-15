import * as React from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from "react-native";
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
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Skeleton } from "@mobile/components/StateKit";

/**
 * D01 bounded entry check — native twin of web EntryCheckClient (brief P2b).
 * The SERVER owns the task bank, scoring and every status transition; this
 * screen renders `currentTask` projections and ✓/– progress only (never
 * correctness, never levels). Attempt keys persist in AsyncStorage so a
 * reload re-sends the SAME key.
 */

type TimingTask = Extract<EntryCheckTask, { kind: "timing" }>;
type ChoiceTask = Extract<EntryCheckTask, { kind: "choice" }>;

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
          <Text style={[s.railMark, i < position && { color: "#fff" }]}>{i < position ? "✓" : "–"}</Text>
        </View>
      ))}
    </View>
  );
}

export function EntryCheck() {
  const t = useTranslations();
  const app = useApp();
  const intent = useRouteIntent("entry-check");
  const sessionId = (intent?.params?.sessionId ?? intent?.params?.id ?? "") as string;
  const learnerId = app.activeLearnerId ?? "";
  const [session, setSession] = React.useState<EntryCheckSession | null>(null);
  const [attempts, setAttempts] = React.useState<EntryCheckAttemptRow[]>([]);
  const [progress, setProgress] = React.useState<EntryCheckProgress | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [uncertain, setUncertain] = React.useState(false);
  const [reduceMotion, setReduceMotion] = React.useState(false);
  const taps = React.useRef<number[]>([]);
  const [beat, setBeat] = React.useState(-1);
  const [running, setRunning] = React.useState(false);
  const sched = React.useRef<number[]>([]);
  const timers = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  const [choice, setChoice] = React.useState<string | null>(null);

  React.useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  const apply = React.useCallback((d: any, att?: EntryCheckAttemptRow[]) => {
    setSession(d.session ?? null);
    if (d.currentTask !== undefined) {
      setProgress({ scoredCount: d.scoredCount, bound: d.bound, position: d.position, inconclusiveRetriesLeft: d.inconclusiveRetriesLeft ?? null, currentTask: d.currentTask ?? null });
    }
    if (att) setAttempts(att);
    setError(null);
  }, []);

  const load = React.useCallback(async () => {
    const r = await getEntryCheck(learnerId, sessionId);
    if (r.status === "success" && r.data) apply(r.data, r.data.attempts);
    else setError(r.error?.message ?? t("entryCheck.unavailable"));
  }, [learnerId, sessionId, apply, t]);
  React.useEffect(() => { void load(); }, [load]);
  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (!session) {
    return <View style={s.wrap}>{error ? <Text style={s.body}>{error}</Text> : <Skeleton lines={4} />}</View>;
  }

  const current = progress?.currentTask ?? null;
  const done = session.status === "completed" || session.status === "skipped";

  const submit = async (task: EntryCheckTask, input: Record<string, unknown>) => {
    setBusy(true);
    const retry = attempts.filter((a) => a.taskId === task.taskId).length;
    const attemptKey = await keyFor(sessionId, `${task.taskId}:${retry}`);
    const r = await postEntryCheckAttempt(learnerId, sessionId, { attemptKey, taskId: task.taskId, ...input });
    setBusy(false);
    if (r.status !== "success" || !r.data) { setError(r.error?.message ?? t("entryCheck.unavailable")); return; }
    setUncertain(r.data.result === "inconclusive");
    setChoice(null);
    await load();
  };

  const act = async (fn: Promise<any>) => {
    const r = await fn;
    if (r.status === "success" && r.data) apply(r.data);
    else setError(r.error?.message ?? t("entryCheck.unavailable"));
  };

  /* Visual-pulse timing run: schedules lead-in + tap beats on timers; taps are
   * measured vs the scheduled beat times and the server scores them. */
  const startTiming = (task: TimingTask) => {
    const beatMs = (60 / task.bpm) * 1000;
    const total = task.leadInBeats + task.tapBeats;
    const start = Date.now() + 120;
    sched.current = Array.from({ length: total }, (_, i) => start + i * beatMs);
    taps.current = [];
    timers.current.forEach(clearTimeout);
    timers.current = sched.current.map((bt, i) => setTimeout(() => setBeat(i), Math.max(0, bt - Date.now())));
    setRunning(true);
    setBeat(-1);
  };
  const tap = () => { if (running) taps.current.push(Date.now()); };
  const finishTiming = (task: TimingTask) => {
    timers.current.forEach(clearTimeout);
    setRunning(false);
    const tapBeats = sched.current.slice(task.leadInBeats);
    const offsets = taps.current.map((p) => {
      const nearest = tapBeats.reduce((b, x) => (Math.abs(x - p) < Math.abs(b - p) ? x : b), tapBeats[0] ?? p);
      return Math.round(p - nearest);
    });
    void submit(task, { tapOffsetsMs: offsets });
  };

  return (
    <View style={s.wrap} testID="entry-check">
      <Text style={s.pill}>{t("entryCheck.headerPill")}</Text>
      <Text style={s.title}>{t("entryCheck.title", { domain: session.domain })}</Text>
      <Text style={s.progress} accessibilityLiveRegion="polite">{t("entryCheck.progressText", { n: progress?.position ?? 0, bound: session.bound })}</Text>
      <Rail position={progress?.position ?? 0} bound={session.bound} />

      {(session.status === "offered" || session.status === "access_setup") && (
        <View style={s.card} testID="access-setup">
          <Text style={s.cardTitle}>{t("entryCheck.access.title")}</Text>
          <Text style={s.body}>{t("entryCheck.access.body")}</Text>
          <Btn label={t("entryCheck.accessOk")} disabled={busy} onPress={async () => {
            setBusy(true);
            const r = await entryCheckAccessCheck(learnerId, sessionId, "ok", 0);
            setBusy(false);
            if (r.status === "success" && r.data) apply(r.data); else setError(r.error?.message ?? t("entryCheck.unavailable"));
          }} />
          <Btn label={t("entryCheck.access.noSound")} ghost disabled={busy} onPress={async () => {
            setBusy(true);
            const r = await entryCheckAccessCheck(learnerId, sessionId, "failed");
            setBusy(false);
            if (r.status === "success" && r.data) apply(r.data); else setError(r.error?.message ?? t("entryCheck.unavailable"));
          }} />
          <Pressable onPress={async () => { const r = await entryCheckAccessCheck(learnerId, sessionId, "declined"); if (r.status === "success" && r.data) apply(r.data); }} accessibilityRole="button">
            <Text style={s.link}>{t("entryCheck.access.skipSound")}</Text>
          </Pressable>
          <Text style={s.note}>{t("entryCheck.access.visualNote")}</Text>
        </View>
      )}

      {session.status === "paused" && <Btn label={t("entryCheck.resume")} onPress={() => act(resumeEntryCheck(learnerId, sessionId))} />}

      {session.status === "active" && current && (
        <View style={s.card} testID={`task-${current.taskId}`}>
          {current.kind === "timing" ? (
            !running ? (
              <>
                <Text style={s.cardTitle}>{t("entryCheck.task.timing.title")}</Text>
                <Text style={s.body}>{current.modality === "visual_pulse" ? t("entryCheck.task.timing.visualBody") : t("entryCheck.task.timing.body")}</Text>
                <Btn label={t("entryCheck.task.timing.start")} disabled={busy} onPress={() => startTiming(current)} />
              </>
            ) : (
              <>
                <View testID="pulse-ring" style={[s.ring, beat >= current.leadInBeats && s.ringOn, reduceMotion && { transform: [] }]}>
                  <Text style={[s.ringText, beat >= current.leadInBeats && { color: "#fff" }]}>{beat >= 0 ? beat + 1 : ""}</Text>
                </View>
                <Text style={s.body}>{beat < current.leadInBeats ? t("entryCheck.task.timing.leadIn") : t("entryCheck.task.timing.tapNow")}</Text>
                <Pressable testID="timing-tap" accessibilityRole="button" onPress={tap} style={s.bigTap}>
                  <Text style={s.bigTapText}>{t("entryCheck.task.timing.tap", { count: taps.current.length })}</Text>
                </Pressable>
                <Btn label={t("entryCheck.task.timing.submit")} disabled={busy || taps.current.length === 0} onPress={() => finishTiming(current)} />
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
              {current.options.map((o) => (
                <Pressable key={o.id} testID={`choice-${o.id}`} accessibilityRole="button" accessibilityState={{ selected: choice === o.id }}
                  onPress={() => setChoice(o.id)} style={[s.option, choice === o.id && s.optionOn]}>
                  <View style={{ alignItems: "center", justifyContent: "center", minHeight: 30 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                      {o.pattern.map((p, i) => <NoteGlyph key={i} kind={p} />)}
                    </View>
                  </View>
                  <Text style={s.optionName}>{o.pattern.map((p) => (p === "h" ? t("entryCheck.task.half") : t("entryCheck.task.quarter"))).join(", ")}</Text>
                </Pressable>
              ))}
              <Btn label={t("entryCheck.task.choice.submit")} disabled={busy || !choice} onPress={() => choice && void submit(current, { choiceId: choice })} />
            </>
          )}
          <Pressable onPress={() => void submit(current, { playbackFailed: true })} accessibilityRole="button">
            <Text style={s.link}>{t("entryCheck.task.cantPlay")}</Text>
          </Pressable>
        </View>
      )}

      {uncertain && (
        <View style={s.calm} accessibilityLiveRegion="polite">
          <Text style={s.cardTitle}>{t("entryCheck.uncertain.title")}</Text>
          <Text style={s.body}>{t("entryCheck.uncertain.body")}</Text>
          <Text style={s.chipText}>{t("entryCheck.uncertain.chip")}</Text>
        </View>
      )}

      {session.status === "active" && !current && (
        <Btn label={t("entryCheck.finish")} disabled={busy} onPress={() => act(completeEntryCheck(learnerId, sessionId))} />
      )}

      {done && (
        <View style={s.card} testID="entry-check-done">
          <Text style={s.cardTitle}>{t(session.status === "skipped" ? "entryCheck.skipped.title" : "entryCheck.complete.title")}</Text>
          <Text style={s.body}>{t(session.status === "skipped" ? "entryCheck.skipped.body" : "entryCheck.complete.body", { n: progress?.position ?? 0 })}</Text>
          {session.status === "completed" && <Text style={s.note}>{t("entryCheck.complete.notAssessed")}</Text>}
        </View>
      )}

      {error ? <Text style={s.body}>{error}</Text> : null}
      {session.status === "active" && (
        <View style={s.row}>
          <Btn label={t("entryCheck.pause")} ghost onPress={() => act(pauseEntryCheck(learnerId, sessionId))} />
          <Btn label={t("entryCheck.skip")} ghost onPress={() => act(skipEntryCheck(learnerId, sessionId))} />
        </View>
      )}
    </View>
  );
}

function Btn({ label, onPress, disabled, ghost }: { label: string; onPress: () => void; disabled?: boolean; ghost?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[s.btn, ghost && s.btnGhost, disabled && { opacity: 0.5 }]}>
      <Text style={[s.btnText, ghost && { color: C.ink }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, gap: 14 },
  pill: { alignSelf: "flex-start", backgroundColor: C.primaryWash, color: C.muted, fontFamily: FONT.bodyBold, fontSize: 11, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, textTransform: "uppercase", letterSpacing: 0.6 },
  title: { fontFamily: FONT.bodyBold, fontSize: 20, color: C.ink },
  body: { fontFamily: FONT.body, fontSize: 15, color: C.ink },
  progress: { fontFamily: FONT.body, fontSize: 13, color: C.muted },
  rail: { flexDirection: "row", gap: 6 },
  railDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  railOn: { backgroundColor: C.primary },
  railMark: { fontSize: 11, fontWeight: "800", color: C.muted },
  card: { backgroundColor: C.card, borderRadius: RADIUS.md, borderWidth: 1, borderColor: C.border, padding: 16, gap: 10 },
  cardTitle: { fontFamily: FONT.bodyBold, fontSize: 16, color: C.ink },
  ring: { alignSelf: "center", width: 64, height: 64, borderRadius: 32, backgroundColor: C.primaryWash, alignItems: "center", justifyContent: "center" },
  ringOn: { backgroundColor: C.primary },
  ringText: { fontFamily: FONT.bodyBold, fontSize: 20, color: C.muted },
  bigTap: { backgroundColor: C.primary, borderRadius: RADIUS.md, minHeight: 96, alignItems: "center", justifyContent: "center" },
  bigTapText: { fontFamily: FONT.bodyBold, fontSize: 20, color: "#fff" },
  pulseRow: { flexDirection: "row", gap: 6 },
  pulseBar: { height: 10, borderRadius: 4, backgroundColor: C.primary },
  option: { borderWidth: 1.5, borderColor: C.border, borderRadius: RADIUS.md, padding: 12, alignItems: "center", gap: 4 },
  optionOn: { borderColor: C.primary, borderWidth: 2.5 },
  optionGlyph: { fontSize: 22, letterSpacing: 4, color: C.ink },
  optionName: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
  calm: { backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 14, gap: 6 },
  chipText: { fontFamily: FONT.bodyBold, fontSize: 11, color: C.muted },
  row: { flexDirection: "row", gap: 10 },
  btn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingVertical: 12, paddingHorizontal: 18, alignItems: "center" },
  btnGhost: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: C.border },
  btnText: { fontFamily: FONT.bodyBold, fontSize: 15, color: "#fff" },
  link: { fontFamily: FONT.body, fontSize: 13, color: C.primary, textDecorationLine: "underline" },
  note: { fontFamily: FONT.body, fontSize: 12, color: C.muted },
});
