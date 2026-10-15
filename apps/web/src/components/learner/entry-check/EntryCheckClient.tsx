"use client";
/**
 * D01 bounded entry check — the learner-facing flow (design handoff §15/§16,
 * brief P2b). The SERVER owns the task bank, scoring and every status
 * transition: this component renders `currentTask` projections, submits tap
 * offsets / choice ids, and shows results only as ✓/– progress (never
 * correctness, never levels). Attempt keys persist in sessionStorage so a
 * reload re-sends the SAME key (server-side idempotency).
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
  type EntryCheckProgress,
  type EntryCheckSession,
  type EntryCheckTask,
} from "@/lib/api/entry-check";
import { offsetsForTaps, runSoundCheck, scheduleTimingTask } from "./use-entry-check-audio";
import { BreakOfferDialog } from "@/components/learner/lesson-shell/BreakOfferDialog";

type TimingTask = Extract<EntryCheckTask, { kind: "timing" }>;
type ChoiceTask = Extract<EntryCheckTask, { kind: "choice" }>;

const storageKey = (sessionId: string) => `aivo.entryCheck.${sessionId}`;

function loadKeys(sessionId: string): Record<string, string> {
  try { return JSON.parse(sessionStorage.getItem(storageKey(sessionId)) ?? "{}"); } catch { return {}; }
}
function saveKey(sessionId: string, taskRetry: string, key: string) {
  const all = loadKeys(sessionId);
  all[taskRetry] = key;
  try { sessionStorage.setItem(storageKey(sessionId), JSON.stringify(all)); } catch { /* noop */ }
}
function uuid() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** ✓ attempted / – not yet: the rail never shows correctness. */
export function ActivityRail({ position, bound }: { position: number; bound: number }) {
  return (
    <div data-testid="entry-check-rail" aria-hidden="true" className="flex gap-1.5">
      {Array.from({ length: bound }, (_, i) => (
        <span
          key={i}
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-extrabold"
          style={{
            background: i < position ? "var(--aivo-primary, #7C3AED)" : "var(--learner-warm-chip, #F3EEE8)",
            color: i < position ? "#fff" : "var(--learner-warm-ink-faint, #9B8F7E)",
          }}
        >
          {i < position ? "✓" : "–"}
        </span>
      ))}
    </div>
  );
}

/** Inline SVG note icons for a pulse pattern: q quarter, h half, w whole.
 * Font-supplied notation glyphs render as missing boxes on many devices. */
function NoteGlyph({ kind }: { kind: "q" | "h" | "w" }) {
  if (kind === "w") {
    return (
      <svg viewBox="0 0 20 14" width="20" height="14" aria-hidden="true" focusable="false">
        <ellipse cx="10" cy="7" rx="6.5" ry="4.5" fill="none" stroke="currentColor" strokeWidth="2" transform="rotate(-15 10 7)" />
      </svg>
    );
  }
  const open = kind === "h";
  return (
    <svg viewBox="0 0 14 30" width="11" height="24" aria-hidden="true" focusable="false">
      <line x1="12" y1="3" x2="12" y2="22" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="7" cy="23" rx="5.5" ry="4" fill={open ? "none" : "currentColor"} stroke="currentColor" strokeWidth="1.75" transform="rotate(-20 7 23)" />
    </svg>
  );
}

function NotePattern({ pattern, labels }: { pattern: string[]; labels: Record<string, string> }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-hidden="true">
      {pattern.map((p, i) => (
        <NoteGlyph key={i} kind={p === "w" ? "w" : p === "h" ? "h" : "q"} />
      ))}
      <span className="sr-only">{pattern.map((p) => labels[p] ?? p).join(", ")}</span>
    </span>
  );
}

function namesFor(pattern: string[]): string {
  return pattern.map((p) => (p === "h" ? "half" : p === "w" ? "whole" : "quarter")).join(", ");
}

interface ClientState {
  session: EntryCheckSession | null;
  attempts: EntryCheckAttemptRow[];
  progress: EntryCheckProgress | null;
  error: string | null;
  uncertain: boolean;
  breakOffer: boolean;
}

const initial: ClientState = { session: null, attempts: [], progress: null, error: null, uncertain: false, breakOffer: false };

export function EntryCheckClient({ learnerId, sessionId }: { learnerId: string; sessionId: string }) {
  const t = useTranslations("entryCheck");
  const [st, setSt] = useState<ClientState>(initial);
  const [busy, setBusy] = useState(false);
  const merge = (patch: Partial<ClientState>) => setSt((s) => ({ ...s, ...patch }));

  const applyResponse = useCallback((data: any, attempts?: EntryCheckAttemptRow[]) => {
    setSt((s) => ({
      ...s,
      session: data.session ?? null,
      progress: data.currentTask !== undefined ? {
        scoredCount: data.scoredCount, bound: data.bound, position: data.position,
        inconclusiveRetriesLeft: data.inconclusiveRetriesLeft ?? null, currentTask: data.currentTask ?? null,
      } : null,
      // Transition responses may omit attempts — keep the previous list
      // rather than blanking it (Submit relies on it for the retry index).
      attempts: attempts ?? data.attempts ?? s.attempts,
      error: null,
    } as any));
  }, []);

  const load = useCallback(async () => {
    const r = await getEntryCheck(learnerId, sessionId);
    if (r.status === "success" && r.data) applyResponse(r.data, r.data.attempts);
    else merge({ error: r.error?.message ?? t("unavailable") });
  }, [learnerId, sessionId, applyResponse, t]);

  useEffect(() => { void load(); }, [load]);

  const attemptKeyFor = (taskId: string, retry: number) => {
    const k = `${taskId}:${retry}`;
    const all = loadKeys(sessionId);
    if (!all[k]) { all[k] = uuid(); saveKey(sessionId, k, all[k]); }
    return all[k];
  };

  const submit = async (task: EntryCheckTask, input: { tapOffsetsMs?: number[]; choiceId?: string; playbackFailed?: boolean }) => {
    setBusy(true);
    const retry = st.attempts.filter((a) => a.taskId === task.taskId).length;
    const r = await postEntryCheckAttempt(learnerId, sessionId, { attemptKey: attemptKeyFor(task.taskId, retry), taskId: task.taskId, ...input });
    setBusy(false);
    if (r.status !== "success" || !r.data) { merge({ error: r.error?.message ?? t("unavailable") }); return; }
    merge({ uncertain: r.data.result === "inconclusive" });
    await load();
  };

  const act = async (fn: Promise<any>) => {
    const r = await fn;
    if (r.status === "success" && r.data) applyResponse(r.data);
    else merge({ error: r.error?.message ?? t("unavailable") });
  };

  if (st.error && !st.session) {
    return (
      <div role="alert" className="mx-auto max-w-md rounded-card border p-5 text-center" style={{ borderColor: "var(--learner-warm-divider, #EDE7DF)" }}>
        <p className="font-heading text-lg font-semibold">{t("unavailable")}</p>
        <button type="button" className="mt-3 inline-flex min-h-11 items-center rounded-pill px-5 text-sm font-extrabold text-white" style={{ background: "var(--aivo-primary, #7C3AED)" }} onClick={() => { merge({ error: null }); void load(); }}>
          {t("retry")}
        </button>
      </div>
    );
  }
  if (!st.session) return <p className="p-6 text-center" aria-live="polite">{t("loading")}</p>;

  const { session, progress } = st;
  const current = progress?.currentTask ?? null;
  const done = session.status === "completed" || session.status === "skipped";

  return (
    <section data-testid="entry-check" className="mx-auto max-w-md">
      <header className="mb-4">
        <span data-testid="entry-check-pill" className="inline-flex items-center rounded-pill px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide" style={{ background: "var(--learner-warm-chip, #F3EEE8)", color: "var(--learner-warm-ink-soft, #6B6459)" }}>
          {t("headerPill")}
        </span>
        <h1 className="mt-2 font-heading text-2xl font-semibold">{t("title", { domain: session.domain })}</h1>
        <p aria-live="polite" className="mt-1 text-sm" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }}>
          {t("progressText", { n: progress?.position ?? 0, bound: session.bound })}
        </p>
        <ActivityRail position={progress?.position ?? 0} bound={session.bound} />
      </header>

      {session.status === "offered" || session.status === "access_setup" ? (
        <AccessSetupCard busy={busy} onDone={async (audio, latency) => {
          setBusy(true);
          const r = await entryCheckAccessCheck(learnerId, sessionId, audio, latency);
          setBusy(false);
          if (r.status === "success" && r.data) applyResponse(r.data);
          else merge({ error: r.error?.message ?? t("unavailable") });
        }} />
      ) : null}

      {session.status === "active" && current ? (
        <div className="rounded-card border p-5" style={{ borderColor: "var(--learner-warm-divider, #EDE7DF)", background: "var(--learner-warm-card, #FFF)" }}>
          {current.kind === "timing" ? (
            <RhythmTapTask task={current} busy={busy} onSubmit={(offsets, failed) => void submit(current, failed ? { playbackFailed: true } : { tapOffsetsMs: offsets })} />
          ) : (
            <NotationChoiceTask task={current} busy={busy} onSubmit={(choiceId, failed) => void submit(current, failed ? { playbackFailed: true } : { choiceId })} />
          )}
          <div className="mt-4 flex items-center justify-between text-sm">
            <button type="button" className="underline" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} onClick={() => merge({ breakOffer: true })}>
              {t("pause")}
            </button>
            <button type="button" className="underline" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} onClick={() => void act(skipEntryCheck(learnerId, sessionId))}>
              {t("skip")}
            </button>
          </div>
        </div>
      ) : null}

      {st.uncertain ? (
        <div role="status" className="mt-3 rounded-card p-4" style={{ background: "var(--learner-warm-chip, #F3EEE8)" }}>
          <p className="font-heading font-semibold">{t("uncertain.title")}</p>
          <p className="mt-1 text-sm">{t("uncertain.body")}</p>
          <span className="mt-2 inline-flex rounded-pill px-3 py-1 text-[11px] font-extrabold" style={{ background: "var(--learner-warm-card, #FFF)" }}>{t("uncertain.chip")}</span>
        </div>
      ) : null}

      {session.status === "active" && !current ? (
        <button type="button" disabled={busy} className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-pill text-[15px] font-extrabold text-white" style={{ background: "var(--aivo-primary, #7C3AED)" }} onClick={() => void act(completeEntryCheck(learnerId, sessionId))}>
          {t("finish")}
        </button>
      ) : null}

      {session.status === "paused" ? (
        <div className="rounded-card border p-5" style={{ borderColor: "var(--learner-warm-divider, #EDE7DF)" }}>
          <p className="font-heading font-semibold">{t("pausedTitle")}</p>
          <button type="button" className="mt-3 inline-flex min-h-11 items-center rounded-pill px-5 text-sm font-extrabold text-white" style={{ background: "var(--aivo-primary, #7C3AED)" }} onClick={() => void act(resumeEntryCheck(learnerId, sessionId))}>
            {t("resume")}
          </button>
        </div>
      ) : null}

      {done ? (
        <div data-testid="entry-check-done" className="rounded-card border p-5 text-center" style={{ borderColor: "var(--learner-warm-divider, #EDE7DF)" }}>
          <p className="font-heading text-lg font-semibold">{t(session.status === "skipped" ? "skipped.title" : "complete.title")}</p>
          <p className="mt-1 text-sm">{t(session.status === "skipped" ? "skipped.body" : "complete.body", { n: progress?.position ?? 0 })}</p>
          {session.status === "completed" ? <p className="mt-1 text-xs" style={{ color: "var(--learner-warm-ink-faint, #9B8F7E)" }}>{t("complete.notAssessed")}</p> : null}
        </div>
      ) : null}

      {st.error && st.session ? <p role="alert" className="mt-2 text-sm">{st.error}</p> : null}
      {st.breakOffer ? <BreakOfferDialog onAccept={() => { merge({ breakOffer: false }); void act(pauseEntryCheck(learnerId, sessionId)); }} onDecline={() => merge({ breakOffer: false })} /> : null}
    </section>
  );
}

/* ------------------------------ task parts ------------------------------ */

function AccessSetupCard({ busy, onDone }: { busy: boolean; onDone: (audio: "ok" | "failed" | "declined", latency?: number) => Promise<void> }) {
  const t = useTranslations("entryCheck.access");
  const [phase, setPhase] = useState<"idle" | "playing" | "heard" | "done">("idle");
  const taps = useRef<number[]>([]);
  const [beat, setBeat] = useState(-1);
  return (
    <div data-testid="access-setup" className="rounded-card border p-5" style={{ borderColor: "var(--learner-warm-divider, #EDE7DF)", background: "var(--learner-warm-card, #FFF)" }}>
      <p className="font-heading font-semibold">{t("title")}</p>
      <p className="mt-1 text-sm">{t("body")}</p>
      {phase === "idle" ? (
        <button type="button" disabled={busy} data-testid="sound-check-play" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-pill text-[15px] font-extrabold text-white" style={{ background: "var(--aivo-primary, #7C3AED)" }}
          onClick={async () => {
            setPhase("playing");
            taps.current = [];
            const latency = await runSoundCheck(setBeat, taps.current);
            setPhase(latency == null ? "idle" : "heard");
            if (latency == null) await onDone("failed");
            else await onDone("ok", Math.abs(latency));
          }}>
          {t("play")}
        </button>
      ) : (
        <div className="mt-4">
          <p aria-live="polite" className="text-sm">{t("tapAlong", { beat: Math.max(0, beat + 1) })}</p>
          <button type="button" data-testid="sound-check-tap" className="mt-2 flex min-h-20 w-full items-center justify-center rounded-card text-lg font-extrabold text-white" style={{ background: beat >= 0 ? "var(--aivo-primary, #7C3AED)" : "var(--learner-warm-ink-soft, #6B6459)" }}
            onClick={() => taps.current.push(performance.now())}>
            {t("tap")}
          </button>
        </div>
      )}
      <div className="mt-3 flex gap-3 text-sm">
        <button type="button" className="underline" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} onClick={() => void onDone("failed")}>{t("noSound")}</button>
        <button type="button" className="underline" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} onClick={() => void onDone("declined")}>{t("skipSound")}</button>
      </div>
      <p className="mt-2 text-xs" style={{ color: "var(--learner-warm-ink-faint, #9B8F7E)" }}>{t("visualNote")}</p>
    </div>
  );
}

function RhythmTapTask({ task, busy, onSubmit }: { task: TimingTask; busy: boolean; onSubmit: (offsets: number[], playbackFailed: boolean) => void }) {
  const t = useTranslations("entryCheck.task");
  const [beat, setBeat] = useState(-1);
  const [running, setRunning] = useState(false);
  const taps = useRef<number[]>([]);
  const sched = useRef<{ beatTimes: number[]; stop: () => void } | null>(null);
  const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  const start = () => {
    taps.current = [];
    const s = scheduleTimingTask({ bpm: task.bpm, leadInBeats: task.leadInBeats, tapBeats: task.tapBeats, auditory: task.modality === "auditory" }, (i) => setBeat(i));
    setRunning(true);
    sched.current = s;
    if (!s) onSubmit([], true); // audio scheduling failed → access_barrier
  };
  const tap = () => { if (sched.current) taps.current.push(performance.now()); };
  const finish = () => {
    const s = sched.current;
    sched.current = null;
    setRunning(false);
    if (!s) return;
    onSubmit(offsetsForTaps(taps.current, s.beatTimes, task.leadInBeats), false);
  };
  useEffect(() => () => sched.current?.stop(), []);

  return (
    <div data-testid={`task-${task.taskId}`}>
      <p className="font-heading font-semibold">{t("timing.title")}</p>
      <p className="mt-1 text-sm">{task.modality === "visual_pulse" ? t("timing.visualBody") : t("timing.body")}</p>
      {!running ? (
        <button type="button" disabled={busy} data-testid="timing-start" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-pill text-[15px] font-extrabold text-white" style={{ background: "var(--aivo-primary, #7C3AED)" }} onClick={start}>
          {t("timing.start")}
        </button>
      ) : (
        <div className="mt-4">
          <div data-testid="pulse-ring" aria-hidden="true" className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full text-lg font-extrabold"
            style={{
              background: beat >= task.leadInBeats ? "var(--aivo-primary, #7C3AED)" : "var(--learner-warm-chip, #F3EEE8)",
              color: beat >= task.leadInBeats ? "#fff" : "var(--learner-warm-ink-soft, #6B6459)",
              transform: !reduceMotion && beat >= 0 ? "scale(1.05)" : "scale(1)",
              transition: reduceMotion ? "none" : "transform 120ms",
            }}>
            {beat >= 0 ? beat + 1 : ""}
          </div>
          <p aria-live="polite" className="text-center text-sm">{beat < task.leadInBeats ? t("timing.leadIn") : t("timing.tapNow")}</p>
          <button type="button" data-testid="timing-tap" aria-keyshortcuts="Space Enter" className="mt-2 flex min-h-24 w-full items-center justify-center rounded-card text-xl font-extrabold text-white" style={{ background: "var(--aivo-primary, #7C3AED)" }} onClick={tap}>
            {t("timing.tap", { count: taps.current.length })}
          </button>
          <button type="button" disabled={busy || taps.current.length === 0} data-testid="timing-submit" className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-pill text-sm font-extrabold" style={{ border: "1.5px solid var(--learner-warm-control-border, #E4DCD2)" }} onClick={finish}>
            {t("timing.submit")}
          </button>
        </div>
      )}
      <button type="button" className="mt-3 text-sm underline" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} onClick={() => onSubmit([], true)}>
        {t("cantPlay")}
      </button>
    </div>
  );
}

function NotationChoiceTask({ task, busy, onSubmit }: { task: ChoiceTask; busy: boolean; onSubmit: (choiceId: string, playbackFailed: boolean) => void }) {
  const t = useTranslations("entryCheck.task");
  const [choice, setChoice] = useState<string | null>(null);
  return (
    <div data-testid={`task-${task.taskId}`}>
      <p className="font-heading font-semibold">{t("choice.title")}</p>
      <p className="mt-1 text-sm">{t("choice.body")}</p>
      <div aria-label={t("choice.pulse")} className="mt-3 flex gap-1">
        {task.pulse.map((p, i) => (
          <span key={i} aria-hidden="true" className="inline-block rounded-sm" style={{ width: p >= 2 ? 36 : 18, height: 10, background: "var(--aivo-primary, #7C3AED)" }} />
        ))}
        <span className="sr-only">{task.pulse.join(", ")}</span>
      </div>
      <div role="radiogroup" aria-label={t("choice.options")} className="mt-4 flex flex-col gap-2">
        {task.options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={choice === o.id}
            aria-label={namesFor(o.pattern)}
            data-testid={`choice-${o.id}`}
            className="flex min-h-14 items-center justify-center rounded-card text-2xl tracking-widest"
            style={{
              border: choice === o.id ? "2.5px solid var(--aivo-primary, #7C3AED)" : "1.5px solid var(--learner-warm-control-border, #E4DCD2)",
              background: "var(--learner-warm-card, #FFF)",
            }}
            onClick={() => setChoice(o.id)}
          >
            <NotePattern pattern={o.pattern} labels={{ q: t("task.quarter"), h: t("task.half"), w: t("task.whole") }} />
          </button>
        ))}
      </div>
      <button type="button" disabled={busy || !choice} data-testid="choice-submit" className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-pill text-[15px] font-extrabold text-white" style={{ background: "var(--aivo-primary, #7C3AED)", opacity: choice ? 1 : 0.5 }} onClick={() => choice && onSubmit(choice, false)}>
        {t("choice.submit")}
      </button>
      <button type="button" className="mt-3 text-sm underline" style={{ color: "var(--learner-warm-ink-soft, #6B6459)" }} onClick={() => onSubmit("", true)}>
        {t("cantPlay")}
      </button>
    </div>
  );
}
