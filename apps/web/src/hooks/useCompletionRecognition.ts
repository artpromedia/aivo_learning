"use client";
import { useEffect, useState } from "react";
import { LearnerRecognitionProjectionSchema, type CeremonyState } from "@aivo/tutor-surface-protocol";
import { ceremonyFromCompletion } from "@aivo/stage-runtime/learner/recognition";
import { getCompletionRecognition } from "@/lib/api/completion-recognition";
import type { CompleteLessonShellResult } from "@/lib/api/lesson-shell";

let activeAccount: string | null = null;
const reads = new Map<string, ReturnType<typeof getCompletionRecognition>>();

export function useCompletionRecognition(accountId: string, learnerId: string, sessionId: string, complete?: CompleteLessonShellResult | null): CeremonyState {
  const local = complete?.sessionId === sessionId && complete.settlement === "settlement-pending";
  const parsed = LearnerRecognitionProjectionSchema.safeParse(complete?.sessionId === sessionId ? complete.learnerRecognition : undefined);
  const supplied = !local && parsed.success && parsed.data.receipt.sessionId === sessionId ? parsed.data : undefined;
  const needsRead = !supplied;
  const key = JSON.stringify([accountId, learnerId, sessionId]);
  const [recovered, setRecovered] = useState<{ key: string; state: CeremonyState } | null>(null);
  useEffect(() => {
    if (activeAccount !== accountId) { reads.clear(); setRecovered(null); activeAccount = accountId; }
    if (!accountId || !sessionId || local || !needsRead) return;
    let cancelled = false;
    let read = reads.get(key);
    if (!read) { read = getCompletionRecognition(sessionId); reads.set(key, read); }
    void read.then((result) => {
      if (cancelled || activeAccount !== accountId) return;
      if (result.status === "success" && result.data) {
        setRecovered({ key, state: ceremonyFromCompletion({ sessionId, learnerRecognition: result.data }) });
      } else if (result.status === "error" && result.error?.code === "SVC_409") {
        setRecovered({ key, state: { kind: "resume-needed", sessionId } });
      }
    });
    return () => { cancelled = true; };
  }, [accountId, key, local, sessionId, needsRead]);
  if (local) return { kind: "saving", sessionId, queued: true };
  if (supplied) return ceremonyFromCompletion({ sessionId, learnerRecognition: supplied });
  return activeAccount === accountId && recovered?.key === key ? recovered.state : { kind: "saving", sessionId, queued: false };
}
