"use client";

import * as React from "react";
import { quotaWarningLevel } from "@aivo/billing-entitlements";
import * as api from "@/lib/api";
import type { LessonStageSession, QuotaWarningLevel } from "@/lib/contracts/types";
import {
  buildCompletionObservationPayload,
  newAttemptId,
  responseKeyOf,
  responseKindOf,
  type CapturedBeat,
} from "./completionObservation";
import {
  describeResponse,
  isCorrectResponse,
  normalizeStageBeats,
  responseToTurnSignal,
  type RenderableStageBeat,
  type StageSurfaceResponse,
} from "./beatAdapter";

/** Live weekly-quota state for metered (Free-plan) sessions. */
export interface StageQuotaState {
  remainingSeconds: number | null;
  warningLevel: QuotaWarningLevel;
  exhausted: boolean;
  resetsAt: string | null;
}

/** Structured context from a failed session start (403 gates carry these). */
export interface StageStartErrorDetails {
  reason: string | null;
  resetsAt: string | null;
}

function toWarningLevel(value: unknown, remaining: number | null): QuotaWarningLevel {
  if (value === "none" || value === "fifteen_minutes" || value === "five_minutes" || value === "exhausted") {
    return value;
  }
  return quotaWarningLevel(remaining);
}

export type BeatRunnerStatus =
  | "idle"
  | "fetching"
  | "render"
  | "capture"
  | "tutorTurn"
  /** Final beat done — the completion write is in flight. */
  | "saving"
  /** Completion write confirmed by the server. */
  | "complete"
  /** Completion write FAILED — the lesson is done but not saved; retry available. */
  | "completeError"
  | "withdrawn"
  | "error";

export interface StageWithdrawal {
  phase: "start" | "resume" | "complete";
  incidentId: string | null;
  savedWorkPolicy: string | null;
  replacementAvailable: boolean;
}

export interface UseBeatRunnerOptions {
  learnerId: string;
  tutorId: string;
  topic?: string;
  enabled?: boolean;
}

export interface UseBeatRunnerResult {
  status: BeatRunnerStatus;
  session: LessonStageSession | null;
  beats: RenderableStageBeat[];
  currentBeat: RenderableStageBeat | null;
  beatIndex: number;
  progress: number;
  tutorReply: string | null;
  error: string | null;
  /** Structured details from a failed start (e.g. reason "quota_exhausted" + resetsAt). */
  errorDetails: StageStartErrorDetails | null;
  withdrawal: StageWithdrawal | null;
  /** Weekly-quota snapshot for metered sessions (null on unlimited plans). */
  usage: StageQuotaState | null;
  thinking: boolean;
  reload: () => void;
  capture: (response: StageSurfaceResponse) => Promise<void>;
  requestHelp: (signal: "unsure" | "explain" | "stuck") => Promise<void>;
  next: () => void;
  /** Re-attempt the completion write after a "completeError". */
  retryCompletion: () => void;
}

export function useBeatRunner(options: UseBeatRunnerOptions): UseBeatRunnerResult {
  const { learnerId, tutorId, topic, enabled = true } = options;
  const [status, setStatus] = React.useState<BeatRunnerStatus>("idle");
  const [session, setSession] = React.useState<LessonStageSession | null>(null);
  const [beats, setBeats] = React.useState<RenderableStageBeat[]>([]);
  const [beatIndex, setBeatIndex] = React.useState(0);
  const [tutorReply, setTutorReply] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [errorDetails, setErrorDetails] = React.useState<StageStartErrorDetails | null>(null);
  const [withdrawal, setWithdrawal] = React.useState<StageWithdrawal | null>(null);
  const [usage, setUsage] = React.useState<StageQuotaState | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  // Authoritative local correctness tally — sent with the completion write so
  // the server can roll real evidence into mastery/engagement even if a
  // per-beat telemetry write was lost.
  const statsRef = React.useRef({ attempted: 0, correct: 0 });
  // CC-08: per-beat OBSERVATIONS (item id, response identity, advisory
  // verdict, time-on-beat, capture time). The completion write submits
  // these — never a mastery value — and the server re-grades them against
  // the plan it served. One attempt id per completion attempt (idempotency).
  const capturesRef = React.useRef<CapturedBeat[]>([]);
  const beatShownAtRef = React.useRef<number>(Date.now());
  const sessionStartedAtRef = React.useRef<string>(new Date().toISOString());
  const attemptIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setStatus("fetching");
    setError(null);
    setErrorDetails(null);
    setWithdrawal(null);
    setUsage(null);
    setTutorReply(null);
    setBeatIndex(0);
    statsRef.current = { attempted: 0, correct: 0 };
    capturesRef.current = [];
    attemptIdRef.current = null;
    sessionStartedAtRef.current = new Date().toISOString();
    beatShownAtRef.current = Date.now();

    void api.startLessonSession(learnerId, tutorId, { topic }).then((result) => {
      if (cancelled) return;
      if (result.status !== "success" || !result.data) {
        setSession(null);
        setBeats([]);
        const quarantineDetails = result.error?.details as { reasonCode?: unknown; incidentId?: unknown; savedWorkPolicy?: unknown; replacementRef?: unknown } | undefined;
        if (result.error?.code === "SVC_409" && quarantineDetails?.reasonCode === "CONTENT_QUARANTINED") {
          setWithdrawal({
            phase: "start",
            incidentId: typeof quarantineDetails.incidentId === "string" ? quarantineDetails.incidentId : null,
            savedWorkPolicy: typeof quarantineDetails.savedWorkPolicy === "string" ? quarantineDetails.savedWorkPolicy : null,
            replacementAvailable: Boolean(quarantineDetails.replacementRef),
          });
          setStatus("withdrawn");
          return;
        }
        setStatus("error");
        setError(result.error?.message ?? "Could not start the lesson session.");
        // The create-403 gates carry structured context (reason
        // "quota_exhausted", resetsAt) — surface it so the stage can render a
        // friendly quota screen instead of a generic error.
        const details = result.error?.details as { reason?: unknown; resetsAt?: unknown } | undefined;
        setErrorDetails({
          reason: typeof details?.reason === "string" ? details.reason : null,
          resetsAt: typeof details?.resetsAt === "string" ? details.resetsAt : null,
        });
        return;
      }
      if (result.data.contentStatus?.quarantined === true) {
        setSession(null);
        setBeats([]);
        setWithdrawal({
          phase: "resume",
          incidentId: result.data.contentStatus.incidentId ?? null,
          savedWorkPolicy: result.data.contentStatus.savedWorkPolicy ?? null,
          replacementAvailable: Boolean(result.data.contentStatus.replacementRef),
        });
        setStatus("withdrawn");
        return;
      }
      // Metered (Free-plan) sessions carry a quota reservation — track it so
      // the stage can show gentle 15/5-minute warnings and end kindly.
      const su = result.data.usage;
      if (su && su.remainingSeconds !== undefined) {
        const remaining = su.remainingSeconds ?? null;
        setUsage({
          remainingSeconds: remaining,
          warningLevel: quotaWarningLevel(remaining),
          exhausted: remaining != null && remaining <= 0,
          resetsAt: su.resetsAt ?? null,
        });
      }
      const normalized = normalizeStageBeats(result.data.stagePlan.beats);
      setSession(result.data);
      setBeats(normalized);
      // Resume from the persisted beat cursor: continue at the first not-yet-completed beat.
      const completed = result.data.beatProgress?.completedBeatIds?.length ?? 0;
      const resumeIndex = Math.min(Math.max(completed, 0), normalized.length);
      setBeatIndex(Math.min(resumeIndex, Math.max(normalized.length - 1, 0)));
      setStatus(normalized.length === 0 || resumeIndex >= normalized.length ? "complete" : "render");
    });

    return () => {
      cancelled = true;
    };
  }, [enabled, learnerId, reloadKey, topic, tutorId]);

  const currentBeat = beats[beatIndex] ?? null;
  const thinking = status === "capture" || status === "tutorTurn";
  const progress = beats.length === 0 ? 1 : Math.min(1, beatIndex / beats.length);

  // Completion is a checked write, not fire-and-forget: the celebration screen
  // must only appear once the server confirmed the session was saved — a
  // failed write surfaces an honest error state with retry instead.
  const finishSession = React.useCallback(
    async (sessionId: string, beatsTotal: number) => {
      setStatus("saving");
      setError(null);
      // The attempt id is stable across retries of the SAME completion so the
      // server treats a retry as a replay (idempotent), never a second count.
      attemptIdRef.current ??= newAttemptId();
      const contentVersion = session?.contentVersion ?? null;
      const observation = contentVersion
        ? buildCompletionObservationPayload({
            sessionId,
            attemptId: attemptIdRef.current,
            contentVersion,
            curriculumVersionId: session?.curriculumVersionId ?? null,
            startedAt: session?.startedAt ?? sessionStartedAtRef.current,
            completedAt: new Date().toISOString(),
            activeMs: Date.now() - Date.parse(session?.startedAt ?? sessionStartedAtRef.current),
            captures: capturesRef.current,
          })
        : undefined;
      // CC-08: with the v2 observation the server re-grades every captured
      // item against the keys it served — the runtime's own tally is NOT
      // sent (client-claimed counts never reach mastery). Only a session
      // started before the contract (no server-issued contentVersion) still
      // sends the deprecated count-only body, which the server treats as
      // XP/quality signals and never as mastery evidence.
      const result = await api.completeLessonStageSession(
        sessionId,
        observation
          ? { beatsCompleted: beatsTotal, beatsTotal }
          : {
              beatsCompleted: beatsTotal,
              beatsTotal,
              correctAnswers: statsRef.current.correct,
              attemptedAnswers: statsRef.current.attempted,
            },
        observation,
      );
      if (result.status === "success") {
        if (result.data?.observation?.quarantined) {
          setWithdrawal({
            phase: "complete",
            incidentId: result.data.observation.quarantined.incidentId,
            savedWorkPolicy: result.data.observation.quarantined.savedWorkPolicy,
            replacementAvailable: Boolean(result.data.observation.quarantined.replacementRef),
          });
          setStatus("withdrawn");
          return;
        }
        setStatus("complete");
      } else {
        setStatus("completeError");
        setError(result.error?.message ?? "Could not save the lesson session.");
      }
    },
    [session],
  );

  const next = React.useCallback(() => {
    setTutorReply(null);
    if (beatIndex + 1 >= beats.length) {
      if (session) {
        void finishSession(session.sessionId, beats.length);
      } else {
        setStatus("complete");
      }
      return;
    }
    setBeatIndex(beatIndex + 1);
    beatShownAtRef.current = Date.now();
    setStatus("render");
  }, [beatIndex, beats.length, finishSession, session]);

  const retryCompletion = React.useCallback(() => {
    if (!session || status === "saving") return;
    void finishSession(session.sessionId, beats.length);
  }, [beats.length, finishSession, session, status]);

  const runTutorTurn = React.useCallback(
    async (signal: string, responseContext?: Record<string, unknown>, correct?: boolean) => {
      setStatus("tutorTurn");
      const result = await api.tutorTurn(learnerId, {
        tutorId,
        signal,
        correct,
        context: responseContext,
      });
      setTutorReply(
        result.status === "success" && result.data?.utterance
          ? result.data.utterance
          : "Nice effort. Try the next step when you are ready.",
      );
      setStatus("render");
    },
    [learnerId, tutorId],
  );

  const capture = React.useCallback(
    async (response: StageSurfaceResponse) => {
      if (!currentBeat || !session || thinking) return;
      setStatus("capture");
      const correct = isCorrectResponse(currentBeat, response);
      const context = {
        beatId: currentBeat.id,
        surfaceType: currentBeat.surface.type,
        sourceSurfaceType: currentBeat.sourceSurfaceType,
        response,
        responseText: describeResponse(response),
        validationIssues: currentBeat.validationIssues,
        fallback: currentBeat.isFallback,
      };
      statsRef.current.attempted += 1;
      if (correct) statsRef.current.correct += 1;
      const capturedAtMs = Date.now();
      capturesRef.current.push({
        beatId: currentBeat.id,
        responseKind: responseKindOf(response.kind),
        responseKey: responseKeyOf(response as { kind: string; choiceId?: string; value?: unknown }),
        ...(typeof correct === "boolean" ? { correct } : {}),
        responseMs: Math.max(0, capturedAtMs - beatShownAtRef.current),
        capturedAt: new Date(capturedAtMs).toISOString(),
      });
      beatShownAtRef.current = capturedAtMs;
      const advanced = await api.advanceBeat(session.sessionId, {
        learnerId,
        beatId: currentBeat.id,
        beatIndex,
        surfaceType: currentBeat.surface.type,
        response: context,
        correct,
      });
      if (advanced.status !== "success") {
        // A lost per-beat write must not block the learner mid-lesson — the
        // completion write carries the authoritative local tally — but it is
        // no longer silently ignored.
        console.warn("advanceBeat write failed; completion tally will backfill", advanced.error);
      } else if (advanced.data?.usage) {
        // Server-side quota heartbeat: remaining seconds / warning level /
        // exhausted for metered sessions — drives the gentle time warnings.
        const bu = advanced.data.usage;
        setUsage((prev) => ({
          remainingSeconds: bu.remainingSeconds,
          warningLevel: toWarningLevel(bu.warningLevel, bu.remainingSeconds),
          exhausted: Boolean(bu.exhausted) || (bu.remainingSeconds != null && bu.remainingSeconds <= 0),
          resetsAt: prev?.resetsAt ?? null,
        }));
      }
      const signal = responseToTurnSignal(response, correct);
      if (signal === null) {
        setTutorReply(null);
        setStatus("render");
        return;
      }
      await runTutorTurn(signal, context, correct);
    },
    [beatIndex, currentBeat, learnerId, runTutorTurn, session, thinking],
  );

  const requestHelp = React.useCallback(
    async (signal: "unsure" | "explain" | "stuck") => {
      if (!currentBeat || thinking) return;
      await runTutorTurn(signal, {
        beatId: currentBeat.id,
        surfaceType: currentBeat.surface.type,
        prompt: currentBeat.surface.prompt,
      });
    },
    [currentBeat, runTutorTurn, thinking],
  );

  return {
    status,
    session,
    beats,
    currentBeat,
    beatIndex,
    progress,
    tutorReply,
    error,
    errorDetails,
    withdrawal,
    usage,
    thinking,
    reload: () => setReloadKey((key) => key + 1),
    capture,
    requestHelp,
    next,
    retryCompletion,
  };
}
