"use client";
import { useEffect, useMemo, useState } from "react";
import { ProfiledStudioAccess } from "./StudioLearnerAccess";
import { useRouter } from "next/navigation";
import { LessonSequenceScreen, StudioStatusScreen, type LessonSequence } from "@aivo/studio-slices/web";
import { createServedPorts } from "@aivo/studio-slices/core";
import { createLessonStudioApi, type StudioPrepareRequest } from "@/lib/studio-slices/api";
import { DiscoveryHoldScreen } from "@/components/learner/DiscoveryHoldScreen";

export function StudioSequenceClient({ learnerId, tenantId, occurrenceId, assignmentId, expectedGenerationId }: {
  learnerId: string; tenantId: string; occurrenceId: string; assignmentId?: string; expectedGenerationId?: string;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [prepared, setSequence] = useState<{ scope: string; sequence: LessonSequence } | null>(null);
  const [failure, setFailure] = useState<{ retryable: boolean; hold?: boolean; unavailable?: boolean } | null>(null);
  const scope = JSON.stringify([learnerId, tenantId, assignmentId ?? "", occurrenceId]);
  const sequence = prepared?.scope === scope ? prepared.sequence : null;
  const scopedApi = useMemo(() => ({ scope, api: createLessonStudioApi() }), [scope]);
  const api = scopedApi.api;
  const ports = useMemo(() => createServedPorts(api, () => setAttempt((n) => n + 1)), [api]);
  useEffect(() => {
    const controller = new AbortController();
    setSequence(null);
    setFailure(null);
    const request: StudioPrepareRequest = assignmentId
      ? { learnerId, assignmentId, occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) }
      : { learnerId, taskOccurrenceId: occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) };
    void api.prepare(request, controller.signal).then((document) => {
      if (!controller.signal.aborted) setSequence({ scope, sequence: document.sequence });
    }).catch((error) => {
      if (!controller.signal.aborted) {
        const code = (error as { code?: string })?.code;
        setFailure({
          retryable: (error as { state?: { retryable?: boolean } })?.state?.retryable === true,
          ...(code === "discovery_review_required" ? { hold: true } : {}),
          ...(code === "discovery_release_unavailable" ? { unavailable: true } : {}),
        });
      }
    });
    return () => controller.abort();
  }, [api, attempt, assignmentId, expectedGenerationId, learnerId, occurrenceId, scope]);
  useEffect(() => () => api.dispose(), [api]);
  const back = () => router.push("/learner");
  if (sequence) return <ProfiledStudioAccess key={scope} learnerId={learnerId}><LessonSequenceScreen key={`${scope}:${attempt}`} sequence={sequence} host={ports.host} ports={ports.ports} journey={ports.journey} onBack={back} backLabel="Back to Today" /></ProfiledStudioAccess>;
  if (failure?.hold) return <DiscoveryHoldScreen learnerId={learnerId} />;
  if (failure?.unavailable) return <DiscoveryHoldScreen learnerId={learnerId} temporary onRetry={() => setAttempt((n) => n + 1)} />;
  if (failure) return <StudioStatusScreen status="error" retryable={failure.retryable} onRetry={() => setAttempt((n) => n + 1)} onBack={back} />;
  return <StudioStatusScreen status="loading" onBack={back} />;
}
