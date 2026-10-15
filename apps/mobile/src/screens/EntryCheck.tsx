import * as React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  completeEntryCheck,
  entryCheckAccessCheck,
  getEntryCheck,
  pauseEntryCheck,
  postEntryCheckAttempt,
  resumeEntryCheck,
  skipEntryCheck,
  type EntryCheckAttemptRow,
  type EntryCheckSession,
} from "@/lib/api/entry-check";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import { Skeleton } from "@mobile/components/StateKit";

/**
 * D01 bounded entry check — native twin of web EntryCheckClient. The SERVER
 * scores every attempt and owns every status transition; this screen renders
 * ✓/– progress only (never correctness, never levels).
 */
const TASKS = [
  { taskId: "timing-taps-1", constructId: "rhythm_timing", modality: "auditory", kind: "timing" as const },
  { taskId: "notation-choice-1", constructId: "rhythm_notation", modality: "visual", kind: "choice" as const },
  { taskId: "timing-taps-2", constructId: "rhythm_timing", modality: "auditory", kind: "timing" as const },
  { taskId: "pitch-disc-1", constructId: "pitch_discrimination", modality: "auditory", kind: "pitch" as const },
  { taskId: "pitch-disc-2", constructId: "pitch_discrimination", modality: "auditory", kind: "pitch" as const },
];

function uuid() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function Rail({ attempts, bound }: { attempts: EntryCheckAttemptRow[]; bound: number }) {
  return (
    <View style={s.rail} accessibilityElementsHidden>
      {Array.from({ length: bound }, (_, i) => (
        <View key={i} style={[s.dot, i < attempts.length ? s.dotOn : null]} />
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
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const taps = React.useRef<number[]>([]);
  const keys = React.useRef(new Map<string, string>());

  const load = React.useCallback(async () => {
    const r = await getEntryCheck(learnerId, sessionId);
    if (r.status === "success" && r.data) { setSession(r.data.session); setAttempts(r.data.attempts); }
    else setError(r.error?.message ?? t("entryCheck.unavailable"));
  }, [learnerId, sessionId]);
  React.useEffect(() => { void load(); }, [load]);

  if (!session) {
    return <View style={s.wrap}>{error ? <Text style={s.body}>{error}</Text> : <Skeleton lines={4} />}</View>;
  }

  const current = TASKS.find((tk) => !attempts.some((a) => a.taskId === tk.taskId));
  const done = session.status === "completed" || session.status === "skipped";

  const keyFor = (taskId: string, retry: number) => {
    const k = `${taskId}:${retry}`;
    if (!keys.current.has(k)) keys.current.set(k, uuid());
    return keys.current.get(k)!;
  };

  const submit = async (task: (typeof TASKS)[number], input: Record<string, unknown>) => {
    setBusy(true);
    const r = await postEntryCheckAttempt(learnerId, sessionId, {
      attemptKey: keyFor(task.taskId, attempts.filter((a) => a.taskId === task.taskId).length),
      taskId: task.taskId,
      modality: task.modality,
      ...input,
    });
    setBusy(false);
    if (r.status !== "success") { setError(r.error?.message ?? t("entryCheck.unavailable")); return; }
    await load();
  };

  const act = async (fn: Promise<{ status: string; data?: { session: EntryCheckSession }; error?: { message: string } }>) => {
    const r = await fn as any;
    if (r.status === "success" && r.data) setSession(r.data.session); else setError(r.error?.message ?? t("entryCheck.unavailable"));
  };

  return (
    <View style={s.wrap} testID="entry-check">
      <Text style={s.title}>{t("entryCheck.title", { domain: session.domain })}</Text>
      <Rail attempts={attempts} bound={session.bound} />

      {(session.status === "offered" || session.status === "access_setup") && (
        <View style={s.stack}>
          <Text style={s.body}>{t("entryCheck.accessPrompt")}</Text>
          <Btn label={t("entryCheck.accessOk")} disabled={busy} onPress={async () => { setBusy(true); const r = await entryCheckAccessCheck(learnerId, sessionId, "auditory"); setBusy(false); if (r.status === "success" && r.data) setSession(r.data); else setError(r.error?.message ?? t("entryCheck.unavailable")); }} />
          <Btn label={t("entryCheck.accessNoSound")} disabled={busy} onPress={async () => { setBusy(true); const r = await entryCheckAccessCheck(learnerId, sessionId, "visual", ["no_audio_output"]); setBusy(false); if (r.status === "success" && r.data) setSession(r.data); else setError(r.error?.message ?? t("entryCheck.unavailable")); }} />
        </View>
      )}

      {session.status === "paused" && <Btn label={t("entryCheck.resume")} onPress={() => act(resumeEntryCheck(learnerId, sessionId))} />}

      {session.status === "active" && current && (
        <View style={s.stack} testID={`task-${current.taskId}`}>
          {current.kind === "timing" ? (
            <>
              <Text style={s.body}>{t("entryCheck.tapPrompt")}</Text>
              <Btn label={t("entryCheck.tapButton", { count: taps.current.length })} disabled={busy} onPress={() => { taps.current = [...taps.current, Date.now() % 2000]; }} />
              <Btn label={t("entryCheck.tapSubmit")} disabled={busy || taps.current.length === 0} onPress={() => { void submit(current, { tapOffsetsMs: taps.current, deviceLatencyMs: 0 }); taps.current = []; }} />
            </>
          ) : (
            <>
              <Text style={s.body}>{current.kind === "pitch" ? t("entryCheck.pitchPrompt") : t("entryCheck.choicePrompt")}</Text>
              <Btn label={t("entryCheck.choiceA")} disabled={busy} onPress={() => void submit(current, {})} />
              <Btn label={t("entryCheck.choiceB")} disabled={busy} onPress={() => void submit(current, {})} />
            </>
          )}
          <Pressable onPress={() => void submit(current, { playbackFailed: true })} accessibilityRole="button">
            <Text style={s.link}>{t("entryCheck.cantPlay")}</Text>
          </Pressable>
        </View>
      )}

      {session.status === "active" && !current && (
        <Btn label={t("entryCheck.finish")} disabled={busy} onPress={() => act(completeEntryCheck(learnerId, sessionId))} />
      )}

      {done && <Text style={s.body} testID="entry-check-done">{t(session.status === "skipped" ? "entryCheck.skipped" : "entryCheck.done")}</Text>}

      {session.status === "active" && (
        <View style={s.row}>
          <Btn label={t("entryCheck.pause")} onPress={() => act(pauseEntryCheck(learnerId, sessionId))} />
          <Btn label={t("entryCheck.skip")} onPress={() => act(skipEntryCheck(learnerId, sessionId))} />
        </View>
      )}
    </View>
  );
}

function Btn({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={[s.btn, disabled && { opacity: 0.5 }]}>
      <Text style={s.btnText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { padding: 20, gap: 14 },
  title: { fontFamily: FONT.bodyBold, fontSize: 20, color: C.ink },
  body: { fontFamily: FONT.body, fontSize: 15, color: C.ink },
  rail: { flexDirection: "row", gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primaryWash },
  dotOn: { backgroundColor: C.primary },
  stack: { gap: 10 },
  row: { flexDirection: "row", gap: 10, marginTop: 8 },
  btn: { backgroundColor: C.primary, borderRadius: RADIUS.md, paddingVertical: 12, paddingHorizontal: 18, alignItems: "center" },
  btnText: { fontFamily: FONT.bodyBold, fontSize: 15, color: "#fff" },
  link: { fontFamily: FONT.body, fontSize: 13, color: C.primary, textDecorationLine: "underline" },
});
