"use client";

import * as React from "react";
import * as api from "@/lib/api";
import type { LessonStageSession } from "@/lib/contracts/types";
import {
  describeResponse,
  isCorrectResponse,
  normalizeStageBeats,
  responseToTurnSignal,
  type RenderableStageBeat,
  type StageSurfaceResponse,
} from "./beatAdapter";

export type BeatRunnerStatus =
  | "idle"
  | "fetching"
  | "render"
  | "capture"
  | "tutorTurn"
  | "complete"
  | "error";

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
  thinking: boolean;
  reload: () => void;
  capture: (response: StageSurfaceResponse) => Promise<void>;
  requestHelp: (signal: "unsure" | "explain" | "stuck") => Promise<void>;
  next: () => void;
}

export function useBeatRunner(options: UseBeatRunnerOptions): UseBeatRunnerResult {
  const { learnerId, tutorId, topic, enabled = true } = options;
  const [status, setStatus] = React.useState<BeatRunnerStatus>("idle");
  const [session, setSession] = React.useState<LessonStageSession | null>(null);
  const [beats, setBeats] = React.useState<RenderableStageBeat[]>([]);
  const [beatIndex, setBeatIndex] = React.useState(0);
  const [tutorReply, setTutorReply] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setStatus("fetching");
    setError(null);
    setTutorReply(null);
    setBeatIndex(0);

    void api.startLessonSession(learnerId, tutorId, { topic }).then((result) => {
      if (cancelled) return;
      if (result.status !== "success" || !result.data) {
        setSession(null);
        setBeats([]);
        setStatus("error");
        setError(result.error?.message ?? "Could not start the lesson session.");
        return;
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

  const next = React.useCallback(() => {
    setTutorReply(null);
    setBeatIndex((idx) => {
      const nextIndex = idx + 1;
      if (nextIndex >= beats.length) {
        setStatus("complete");
        if (session) {
          void api.completeLessonStageSession(session.sessionId, {
            beatsCompleted: beats.length,
            beatsTotal: beats.length,
          });
        }
        return idx;
      }
      setStatus("render");
      return nextIndex;
    });
  }, [beats.length, session]);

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
      await api.advanceBeat(session.sessionId, {
        learnerId,
        beatId: currentBeat.id,
        beatIndex,
        surfaceType: currentBeat.surface.type,
        response: context,
        correct,
      });
      await runTutorTurn(responseToTurnSignal(response, correct), context, correct);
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
    thinking,
    reload: () => setReloadKey((key) => key + 1),
    capture,
    requestHelp,
    next,
  };
}
