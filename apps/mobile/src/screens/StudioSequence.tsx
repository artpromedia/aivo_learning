import * as React from "react";
import { Text, View } from "react-native";
import type { LessonSequence } from "@aivo/studio-slices/native";
import { StudioStatusScreen } from "@aivo/studio-slices/native";
import { createServedPorts } from "@aivo/studio-slices/core";
import { createLessonStudioApi, type StudioPrepareRequest } from "@mobile/lib/studioSlices/api";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { useStudioAudio } from "./useStudioAudio";
import { StudioAccess } from "@mobile/lib/studioSlices/StudioAccess";
import { StudioSliceNativeSequence } from "@mobile/lib/studioSlices/StudioSliceNative";
import { DiscoveryHoldScreen } from "@mobile/components/DiscoveryHoldScreen";
import { LearningStudioHost, isUnifiedLearningStudioEnabled } from "@mobile/components/studio/LearningStudioHost";
import {
  MOBILE_OFFLINE_RESERVE_PREFIX,
  openOfflineMobileReserveEnvelope,
  queueOfflineMobileReserveResponse,
} from "@mobile/lib/offline";
import type { OfflineReserveEnvelope } from "@mobile/lib/reserveOfflineSync";
import { reserveEnvelopeToLessonEnvelope } from "@/lib/offline/reserveServiceWorker";

export function StudioSequence() {
  const audio = useStudioAudio();
  const t = useTranslations("mobileStudio");
  const { currentUser, goBack, navigate, role } = useApp();
  const learnerId = currentUser?.userId;
  const tenantId = currentUser?.tenantId;
  const intent = useRouteIntent("studio");
  const occurrenceId = intent?.params.occurrenceId ?? "";
  const offlineEntry = occurrenceId.startsWith(MOBILE_OFFLINE_RESERVE_PREFIX);
  const offlineEnvelopeId = offlineEntry && intent?.source === "internal_link"
    ? occurrenceId.slice(MOBILE_OFFLINE_RESERVE_PREFIX.length) : null;
  const assignmentId = intent?.query.assignmentId;
  const expectedGenerationId = intent?.query.expectedGenerationId;
  const scope = JSON.stringify([learnerId, tenantId, occurrenceId, assignmentId]);
  const activeScope = React.useRef<string | null>(scope);
  React.useEffect(() => {
    activeScope.current = scope;
    return () => { activeScope.current = null; };
  }, [scope]);
  const scopedApi = React.useMemo(() => ({ scope, api: createLessonStudioApi() }), [scope]);
  const api = scopedApi.api;
  const [attempt, setAttempt] = React.useState(0);
  const [prepared, setPrepared] = React.useState<{ sequence: LessonSequence; envelope?: unknown } | null>(null);
  const [offlineReserve, setOfflineReserve] = React.useState<OfflineReserveEnvelope | null>(null);
  const [failure, setFailure] = React.useState<{ retryable: boolean; hold?: boolean; unavailable?: boolean } | null>(null);
  const ports = React.useMemo(() => createServedPorts(api, () => setAttempt((n) => n + 1)), [api]);
  React.useEffect(() => {
    if (!learnerId || role !== "learner" || !occurrenceId) return;
    const controller = new AbortController();
    setPrepared(null);
    setOfflineReserve(null);
    setFailure(null);
    const loadOfflineReserve = async (envelopeId?: string) => {
      if (!tenantId) return false;
      const local = await openOfflineMobileReserveEnvelope(learnerId, {
        tenantId,
        envelopeId,
        signal: controller.signal,
      });
      if (!local || controller.signal.aborted) return false;
      setOfflineReserve(local);
      return true;
    };
    if (offlineEntry) {
      if (offlineEnvelopeId) void loadOfflineReserve(offlineEnvelopeId).then(opened => {
        if (!opened && !controller.signal.aborted) setFailure({ retryable: false });
      });
      else setFailure({ retryable: false });
      return () => controller.abort();
    }
    const request: StudioPrepareRequest = assignmentId
      ? { learnerId, assignmentId, occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) }
      : { learnerId, taskOccurrenceId: occurrenceId, ...(attempt === 0 && expectedGenerationId ? { expectedGenerationId } : {}) };
    void api.prepare(request, controller.signal).then((document) => {
      if (!controller.signal.aborted) {
        setPrepared({
          sequence: document.sequence,
          envelope: (document as { envelope?: unknown }).envelope,
        });
      }
    }).catch(async (error) => {
      if (controller.signal.aborted) return;
      const code = (error as { code?: string })?.code;
      if ((error instanceof TypeError || code === "lesson_generation_unavailable") && await loadOfflineReserve()) return;
      if (!controller.signal.aborted) {
        setFailure({
          retryable: (error as { state?: { retryable?: boolean } })?.state?.retryable === true,
          ...(code === "discovery_review_required" ? { hold: true } : {}),
          ...(code === "discovery_release_unavailable" ? { unavailable: true } : {}),
        });
      }
    });
    return () => controller.abort();
  }, [api, attempt, assignmentId, learnerId, tenantId, expectedGenerationId, occurrenceId, offlineEntry, offlineEnvelopeId, role]);
  React.useEffect(() => () => api.dispose(), [api]);
  const back = () => { if (!goBack()) navigate("home"); };
  const backLabel = t("backToToday");
  if (!currentUser || role !== "learner") return <StudioStatusScreen status="error" onBack={back} backLabel={backLabel} />;
  if (failure?.hold) return <DiscoveryHoldScreen learnerId={currentUser.userId} />;
  if (failure?.unavailable) return <DiscoveryHoldScreen learnerId={currentUser.userId} temporary onRetry={() => setAttempt((n) => n + 1)} />;
  if (prepared) {
    const legacyScreen = (
      <StudioSliceNativeSequence
        {...audio}
        key={`${scope}:${attempt}`}
        sequence={prepared.sequence}
        host={ports.host}
        ports={ports.ports}
        journey={ports.journey}
        onBack={back}
        backLabel={backLabel}
      />
    );
    return (
      <StudioAccess learnerId={currentUser.userId}>
        <LearningStudioHost
          enabled={isUnifiedLearningStudioEnabled()}
          envelope={prepared.envelope}
          delegateNavigation
          onBack={back}
          fallback={legacyScreen}
          renderStep={() => legacyScreen}
        />
      </StudioAccess>
    );
  }
  if (offlineReserve?.learnerId === currentUser.userId && offlineReserve.tenantId === currentUser.tenantId
      && (!offlineEntry || offlineReserve.envelopeId === offlineEnvelopeId)) {
    const studioEnvelope = reserveEnvelopeToLessonEnvelope(offlineReserve);
    const queueResponse = (stepId: string, response: unknown, completed = false) =>
      queueOfflineMobileReserveResponse({
        ...(completed ? { id: `reserve-completion:${offlineReserve.reserveItemId}` } : {}),
        learnerId: currentUser.userId,
        envelopeId: offlineReserve.envelopeId,
        reserveItemId: offlineReserve.reserveItemId,
        tutorSlug: offlineReserve.tutorSlug,
        stepId,
        response,
        completed,
      });
    return (
      <StudioAccess learnerId={currentUser.userId}>
        <View
          testID="studio-offline-reserve-banner"
          accessibilityRole="alert"
          style={{ paddingHorizontal: 14, paddingVertical: 8 }}
        >
          <Text>
            {t("offlineReserveBanner")}
          </Text>
        </View>
        <LearningStudioHost
          key={studioEnvelope.envelopeId}
          enabled
          envelope={studioEnvelope}
          onStepSubmit={queueResponse}
          onSkipStep={(stepId, reason) => queueResponse(stepId, { kind: "skip", reason })}
          onComplete={async () => {
            await queueResponse("complete", { completedOffline: true }, true);
            if (activeScope.current === scope) back();
          }}
          onBack={back}
        />
      </StudioAccess>
    );
  }
  if (failure || !occurrenceId) return <StudioStatusScreen status="error" retryable={failure?.retryable} onRetry={() => setAttempt((n) => n + 1)} onBack={back} backLabel={backLabel} />;
  return <StudioStatusScreen status="loading" onBack={back} backLabel={backLabel} />;
}
