"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LessonSequenceScreen, type LessonSequence } from "@aivo/studio-slices/web";
import { createServedPorts } from "@aivo/studio-slices/core";
import { createLessonStudioApi, type StudioPrepareRequest } from "@/lib/studio-slices/api";

export function StudioSequenceClient({ learnerId, tenantId, occurrenceId, assignmentId, expectedGenerationId }: {
  learnerId: string; tenantId: string; occurrenceId: string; assignmentId?: string; expectedGenerationId?: string;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [sequence, setSequence] = useState<LessonSequence | null>(null);
  const [failure, setFailure] = useState<{ retryable: boolean } | null>(null);
  const scope = JSON.stringify([learnerId, tenantId, assignmentId ?? "", occurrenceId]);
  const api = useMemo(() => createLessonStudioApi(), [scope]);
  const ports = useMemo(() => createServedPorts(api, () => setAttempt((n) => n + 1)), [api]);
  useEffect(() => {
    const controller = new AbortController();
    setSequence(null);
    setFailure(null);
    const request: StudioPrepareRequest = assignmentId
      ? { learnerId, assignmentId, occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) }
      : { learnerId, taskOccurrenceId: occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) };
    void api.prepare(request, controller.signal).then((document) => {
      if (!controller.signal.aborted) setSequence(document.sequence);
    }).catch((error) => {
      if (!controller.signal.aborted) setFailure({ retryable: (error as { state?: { retryable?: boolean } })?.state?.retryable === true });
    });
    return () => controller.abort();
  }, [api, attempt, assignmentId, expectedGenerationId, learnerId, occurrenceId]);
  useEffect(() => () => api.dispose(), [api]);
  const back = () => router.push("/learner");
  if (sequence) return <LessonSequenceScreen key={`${scope}:${attempt}`} sequence={sequence} host={ports.host} ports={ports.ports} journey={ports.journey} onBack={back} backLabel="Back to Today" />;
  if (failure) return <main className="mx-auto max-w-3xl p-6" role="alert">
    <h1>Let&apos;s get this ready</h1>
    <p>Your work is saved. Try again, or go back to Today.</p>
    {failure.retryable && <button type="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
    <button type="button" onClick={back}>Back to Today</button>
  </main>;
  return <main className="mx-auto max-w-3xl p-6" role="status">Getting your materials…</main>;
}
