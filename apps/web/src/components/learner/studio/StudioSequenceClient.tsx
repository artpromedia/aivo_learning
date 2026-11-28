"use client";
import { useEffect, useMemo, useState } from "react";
import { ProfiledStudioAccess } from "./StudioLearnerAccess";
import { useRouter } from "next/navigation";
import { LessonSequenceScreen, StudioStatusScreen, type LessonSequence } from "@aivo/studio-slices/web";
import { createServedPorts } from "@aivo/studio-slices/core";
import { createLessonStudioApi, type StudioPrepareRequest } from "@/lib/studio-slices/api";
import { DiscoveryHoldScreen } from "@/components/learner/DiscoveryHoldScreen";
import { LearningStudioHost, isUnifiedLearningStudioEnabled } from "./LearningStudioHost";
import {
  getCachedReserveEnvelopeFromWorker,
  queueWebReserveResponse,
  reserveEnvelopeToLessonEnvelope,
  type WebReserveEnvelope,
} from "@/lib/offline/reserveServiceWorker";

export function StudioSequenceClient({ learnerId, tenantId, occurrenceId, assignmentId, expectedGenerationId, unifiedStudioEnabled }: {
  learnerId: string; tenantId: string; occurrenceId: string; assignmentId?: string; expectedGenerationId?: string; unifiedStudioEnabled?: boolean;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [prepared, setPrepared] = useState<{ scope: string; sequence: LessonSequence; envelope?: unknown } | null>(null);
  const [offlineReserve, setOfflineReserve] = useState<{ scope: string; raw: WebReserveEnvelope } | null>(null);
  const [failure, setFailure] = useState<{ retryable: boolean; hold?: boolean; unavailable?: boolean } | null>(null);
  const scope = JSON.stringify([learnerId, tenantId, assignmentId ?? "", occurrenceId]);
  const activePrepared = prepared?.scope === scope ? prepared : null;
  const activeOfflineReserve = offlineReserve?.scope === scope ? offlineReserve.raw : null;
  const scopedApi = useMemo(() => ({ scope, api: createLessonStudioApi() }), [scope]);
  const api = scopedApi.api;
  const ports = useMemo(() => createServedPorts(api, () => setAttempt((n) => n + 1)), [api]);
  useEffect(() => {
    const controller = new AbortController();
    setPrepared(null);
    setOfflineReserve(null);
    setFailure(null);
    const request: StudioPrepareRequest = assignmentId
      ? { learnerId, assignmentId, occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) }
      : { learnerId, taskOccurrenceId: occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) };
    void api.prepare(request, controller.signal).then((document) => {
      if (!controller.signal.aborted) {
        setPrepared({
          scope,
          sequence: document.sequence,
          envelope: (document as { envelope?: unknown }).envelope,
        });
      }
    }).catch(async (error) => {
      if (controller.signal.aborted) return;
      const code = (error as { code?: string })?.code;
      const isHold = code === "discovery_review_required" || code === "discovery_release_unavailable";
      if (!isHold) {
        const cached = await getCachedReserveEnvelopeFromWorker({ learnerId }).catch(() => null);
        if (cached && !controller.signal.aborted) {
          setOfflineReserve({ scope, raw: cached });
          return;
        }
      }
      if (!controller.signal.aborted) {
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
  if (activePrepared) {
    const legacyScreen = (
      <LessonSequenceScreen
        key={`${scope}:${attempt}`}
        sequence={activePrepared.sequence}
        host={ports.host}
        ports={ports.ports}
        journey={ports.journey}
        onBack={back}
        backLabel="Back to Today"
      />
    );
    return (
      <ProfiledStudioAccess key={scope} learnerId={learnerId}>
        <div data-first-lesson-learner={learnerId}><LearningStudioHost
          enabled={isUnifiedLearningStudioEnabled(unifiedStudioEnabled)}
          envelope={activePrepared.envelope}
          delegateNavigation
          onBack={back}
          fallback={legacyScreen}
          renderStep={() => legacyScreen}
        /></div>
      </ProfiledStudioAccess>
    );
  }
  if (activeOfflineReserve) {
    const studioEnvelope = reserveEnvelopeToLessonEnvelope(activeOfflineReserve);
    return (
      <ProfiledStudioAccess key={`${scope}:offline`} learnerId={learnerId}>
        <div
          role="status"
          data-testid="studio-offline-reserve-banner"
          className="mx-auto mb-3 max-w-4xl rounded-xl border border-default bg-surface px-4 py-2 text-xs font-semibold text-ink"
        >
          Offline reserve lesson — your answers are saved on this device and will sync automatically when you reconnect.
        </div>
        <LearningStudioHost
          enabled
          learnerId={learnerId}
          envelope={studioEnvelope}
          onStepSubmit={(stepId, submission) => {
            queueWebReserveResponse({
              learnerId,
              envelopeId: activeOfflineReserve.envelopeId,
              reserveItemId: activeOfflineReserve.reserveItemId,
              tutorSlug: activeOfflineReserve.tutorSlug,
              stepId,
              response: submission,
              completed: false,
            });
          }}
          onComplete={() => {
            queueWebReserveResponse({
              learnerId,
              envelopeId: activeOfflineReserve.envelopeId,
              reserveItemId: activeOfflineReserve.reserveItemId,
              tutorSlug: activeOfflineReserve.tutorSlug,
              stepId: "complete",
              response: { completedOffline: true },
              completed: true,
            });
            back();
          }}
          onBack={back}
        />
      </ProfiledStudioAccess>
    );
  }
  if (failure?.hold) return <DiscoveryHoldScreen learnerId={learnerId} />;
  if (failure?.unavailable) return <DiscoveryHoldScreen learnerId={learnerId} temporary onRetry={() => setAttempt((n) => n + 1)} />;
  if (failure) return <StudioStatusScreen status="error" retryable={failure.retryable} onRetry={() => setAttempt((n) => n + 1)} onBack={back} />;
  return <StudioStatusScreen status="loading" onBack={back} />;
}
