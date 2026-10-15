"use client";
/**
 * D01 bounded entry check — the learner-facing flow (design handoff §15/§16).
 *
 * The SERVER scores every attempt and owns every status transition — this
 * component submits tap offsets / choices and renders the returned result
 * only as ✓/– on the ActivityRail (no correctness, no levels). A failed
 * write renders an honest retry state; it never marks an attempt itself.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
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

type Task = { taskId: string; constructId: string; modality: string; kind: "timing" | "choice" | "pitch" };

/** EC-MUSIC@v1 packaged opportunities, in cadence order. */
const TASKS: Task[] = [
  { taskId: "timing-taps-1", constructId: "rhythm_timing", modality: "auditory", kind: "timing" },
  { taskId: "notation-choice-1", constructId: "rhythm_notation", modality: "visual", kind: "choice" },
  { taskId: "timing-taps-2", constructId: "rhythm_timing", modality: "auditory", kind: "timing" },
  { taskId: "pitch-disc-1", constructId: "pitch_discrimination", modality: "auditory", kind: "pitch" },
  { taskId: "pitch-disc-2", constructId: "pitch_discrimination", modality: "auditory", kind: "pitch" },
];

function uuid() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** ✓ / – per recorded attempt — never correctness. */
export function ActivityRail({ attempts, bound }: { attempts: EntryCheckAttemptRow[]; bound: number }) {
  return (
    <div data-testid="entry-check-rail" aria-hidden="true" className="flex gap-1.5">
      {Array.from({ length: bound }, (_, i) => (
        <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < attempts.length ? "bg-[var(--primary,#6C5CE7)]" : "bg-slate-200"}`} />
      ))}
    </div>
  );
}

export function EntryCheckClient({ learnerId, sessionId }: { learnerId: string; sessionId: string }) {
  const t = useTranslations("entryCheck");
  const [session, setSession] = useState<EntryCheckSession | null>(null);
  const [attempts, setAttempts] = useState<EntryCheckAttemptRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [taps, setTaps] = useState<number[]>([]);
  const beatAt = useRef<number | null>(null);
  const attemptKeys = useRef(new Map<string, string>());

  const load = useCallback(async () => {
    const r = await getEntryCheck(learnerId, sessionId);
    if (r.status === "success" && r.data) {
      setSession(r.data.session);
      setAttempts(r.data.attempts);
    } else setError(r.error?.message ?? t("unavailable"));
  }, [learnerId, sessionId, t]);

  useEffect(() => { void load(); }, [load]);

  const current = TASKS.find((tk) => !attempts.some((a) => a.taskId === tk.taskId));

  const keyFor = (taskId: string, retry: number) => {
    const k = `${taskId}:${retry}`;
    if (!attemptKeys.current.has(k)) attemptKeys.current.set(k, uuid());
    return attemptKeys.current.get(k)!;
  };

  const submit = async (task: Task, input: { tapOffsetsMs?: number[]; deviceLatencyMs?: number | null; playbackFailed?: boolean }) => {
    setSubmitting(true);
    const retry = attempts.filter((a) => a.taskId === task.taskId).length;
    const r = await postEntryCheckAttempt(learnerId, sessionId, {
      attemptKey: keyFor(task.taskId, retry),
      taskId: task.taskId,
      modality: task.modality,
      ...input,
    });
    setSubmitting(false);
    if (r.status !== "success") { setError(r.error?.message ?? t("unavailable")); return; }
    await load();
  };

  const act = async (fn: () => Promise<{ status: string; data?: { session: EntryCheckSession }; error?: { message: string } }>) => {
    const r = await fn() as any;
    if (r.status === "success" && r.data) setSession(r.data.session); else setError(r.error?.message ?? t("unavailable"));
  };

  if (error && !session) return <p role="alert">{t("unavailable")}</p>;
  if (!session) return <p>{t("loading")}</p>;

  const done = session.status === "completed" || session.status === "skipped";

  return (
    <section data-testid="entry-check" className="mx-auto max-w-md">
      <h1 className="text-xl font-extrabold">{t("title", { domain: session.domain })}</h1>
      <ActivityRail attempts={attempts} bound={session.bound} />

      {session.status === "offered" || session.status === "access_setup" ? (
        <div className="mt-4 flex flex-col gap-3">
          <p>{t("accessPrompt")}</p>
          <button disabled={submitting} onClick={async () => { setSubmitting(true); const r = await entryCheckAccessCheck(learnerId, sessionId, "auditory"); setSubmitting(false); if (r.status === "success" && r.data) setSession(r.data); else setError(r.error?.message ?? t("unavailable")); }}>
            {t("accessOk")}
          </button>
          <button disabled={submitting} onClick={async () => { setSubmitting(true); const r = await entryCheckAccessCheck(learnerId, sessionId, "visual", ["no_audio_output"]); setSubmitting(false); if (r.status === "success" && r.data) setSession(r.data); else setError(r.error?.message ?? t("unavailable")); }}>
            {t("accessNoSound")}
          </button>
        </div>
      ) : null}

      {session.status === "paused" ? (
        <button className="mt-4" onClick={() => act(() => resumeEntryCheck(learnerId, sessionId))}>{t("resume")}</button>
      ) : null}

      {session.status === "active" && current ? (
        <div className="mt-4 flex flex-col gap-3" data-testid={`task-${current.taskId}`}>
          {current.kind === "timing" ? (
            <>
              <p>{t("tapPrompt")}</p>
              <button
                disabled={submitting}
                onClick={() => {
                  const now = performance.now();
                  if (beatAt.current == null) { beatAt.current = now; setTaps([]); return; }
                  setTaps((prev) => [...prev, Math.round(now - beatAt.current!)]);
                }}
              >
                {t("tapButton", { count: taps.length })}
              </button>
              <button disabled={submitting || taps.length === 0} onClick={() => { void submit(current, { tapOffsetsMs: taps, deviceLatencyMs: 0 }); setTaps([]); beatAt.current = null; }}>
                {t("tapSubmit")}
              </button>
            </>
          ) : (
            <>
              <p>{current.kind === "pitch" ? t("pitchPrompt") : t("choicePrompt")}</p>
              <button disabled={submitting} onClick={() => void submit(current, {})}>{t("choiceA")}</button>
              <button disabled={submitting} onClick={() => void submit(current, {})}>{t("choiceB")}</button>
            </>
          )}
          <button className="text-sm underline" disabled={submitting} onClick={() => void submit(current, { playbackFailed: true })}>
            {t("cantPlay")}
          </button>
        </div>
      ) : null}

      {session.status === "active" && !current ? (
        <button className="mt-4" disabled={submitting} onClick={() => act(() => completeEntryCheck(learnerId, sessionId))}>{t("finish")}</button>
      ) : null}

      {done ? <p className="mt-4" data-testid="entry-check-done">{t(session.status === "skipped" ? "skipped" : "done")}</p> : null}
      {error ? <p role="alert" className="mt-2 text-sm">{error} <button onClick={() => { setError(null); void load(); }}>{t("retry")}</button></p> : null}

      {session.status === "active" ? (
        <div className="mt-6 flex gap-4 text-sm">
          <button onClick={() => act(() => pauseEntryCheck(learnerId, sessionId))}>{t("pause")}</button>
          <button onClick={() => act(() => skipEntryCheck(learnerId, sessionId))}>{t("skip")}</button>
        </div>
      ) : null}
    </section>
  );
}
